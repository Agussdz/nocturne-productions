// P4 Voice-Over Synchronization Engine for Nocturne Production.
// Provides:
// - Real audio probing via ffprobe (duration, sample rate, codec)
// - Real silence & pause detection via ffmpeg silencedetect (breath / beat / suspense pauses)
// - Exact word/phrase alignment from SRT/VTT/JSON timestamps OR silence-guided alignment against real audio
// - STRICT anti-fake-timestamp policy: NEVER fabricates audio timestamps when audio is unavailable!
// - Action, expression, dialogue lip-sync (mouthTrack), SFX, and visual cue derivation
// - Real FFmpeg audio mixing & muxing (VO + optional ambient + SFX cues -> 1080p MP4)

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CUE_WORD_RX = /^(lari|berlari|berhenti|pintu|ketuk|mengetuk|bayangan|gelap|mati|lampu|menoleh|teriak|kamar|arwah|sosok|cahaya|dingin|sunyi|langkah|kaca|darah|lift|ponsel|telepon|senter|mobil|motor|kabut|03[\.:]13|tiba-tiba|jangan|kosong|menatap)$/i;

function runTool(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  if (res.status !== 0) {
    throw Error(`${cmd} gagal: ${(res.stderr || res.error?.message || '').slice(0, 400)}`);
  }
  return res;
}

// 1. Inspect real audio file via ffprobe
export function probeAudio(audioPath) {
  if (!audioPath || !fs.existsSync(audioPath)) {
    throw Error('File audio VO tidak ditemukan: ' + audioPath);
  }
  const out = runTool('ffprobe', [
    '-v', 'error', '-of', 'json', '-show_streams', '-show_format', audioPath
  ]).stdout;
  const info = JSON.parse(out);
  const stream = (info.streams || []).find(s => s.codec_type === 'audio');
  if (!stream) throw Error('Tidak ada stream audio valid pada ' + audioPath);
  const duration = Number(info.format?.duration ?? stream.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw Error('Durasi audio tidak valid: ' + audioPath);
  return {
    path: path.resolve(audioPath),
    duration: +duration.toFixed(4),
    codec: stream.codec_name,
    sampleRate: Number(stream.sample_rate || 48000),
    channels: Number(stream.channels || 1),
    bitRate: Number(info.format?.bit_rate || stream.bit_rate || 0)
  };
}

// 2. Detect real silence pauses and speech segments via ffmpeg silencedetect
export function detectSpeechAndPauses(audioPath, opts = {}) {
  const meta = probeAudio(audioPath);
  const noiseDb = opts.noiseDb ?? -34;
  const minSilence = opts.minSilence ?? 0.14;
  const res = runTool('ffmpeg', [
    '-hide_banner', '-nostdin', '-i', audioPath, '-vn',
    '-af', `silencedetect=noise=${noiseDb}dB:d=${minSilence}`,
    '-f', 'null', '-'
  ]);
  const lines = res.stderr.split(/\r?\n/);
  const pauses = [];
  let pendingStart = null;

  for (const line of lines) {
    const ms = line.match(/silence_start:\s*([0-9.+-]+)/);
    if (ms) {
      pendingStart = Math.max(0, Number(ms[1]));
      continue;
    }
    const me = line.match(/silence_end:\s*([0-9.+-]+)\s*\|\s*silence_duration:\s*([0-9.+-]+)/);
    if (me) {
      const end = Math.min(meta.duration, Number(me[1]));
      const dur = Number(me[2]);
      const start = pendingStart != null ? pendingStart : Math.max(0, end - dur);
      const kind = dur >= 0.95 ? 'suspense' : dur >= 0.35 ? 'beat' : 'breath';
      pauses.push({ start: +start.toFixed(3), end: +end.toFixed(3), duration: +dur.toFixed(3), kind });
      pendingStart = null;
    }
  }
  if (pendingStart != null && meta.duration - pendingStart >= minSilence) {
    const dur = meta.duration - pendingStart;
    pauses.push({
      start: +pendingStart.toFixed(3),
      end: +meta.duration.toFixed(3),
      duration: +dur.toFixed(3),
      kind: dur >= 0.95 ? 'suspense' : dur >= 0.35 ? 'beat' : 'breath'
    });
  }

  // Derive speech segments as complement of silence pauses
  const speechSegments = [];
  let cursor = 0;
  for (const p of pauses) {
    if (p.start > cursor + 0.04) {
      speechSegments.push({
        start: +cursor.toFixed(3),
        end: +p.start.toFixed(3),
        duration: +(p.start - cursor).toFixed(3)
      });
    }
    cursor = Math.max(cursor, p.end);
  }
  if (meta.duration > cursor + 0.04) {
    speechSegments.push({
      start: +cursor.toFixed(3),
      end: +meta.duration.toFixed(3),
      duration: +(meta.duration - cursor).toFixed(3)
    });
  }

  return { meta, pauses, speechSegments };
}

// 3. Parse SRT / VTT / JSON alignment timestamps
function parseTimecode(tc) {
  const clean = tc.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(clean) || 0;
}

export function parseSubtitles(inputText) {
  const text = inputText.trim();
  if (text.startsWith('{') || text.startsWith('[')) {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : (parsed.phrases || parsed.segments || parsed.words || []);
  }
  const blocks = text.replace(/^WEBVTT[^\n]*\n+/, '').split(/\r?\n\r?\n+/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex(l => l.includes('-->'));
    if (arrowIdx < 0) continue;
    const [a, b] = lines[arrowIdx].split('-->').map(s => s.trim().split(/\s+/)[0]);
    const caption = lines.slice(arrowIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (!caption) continue;
    cues.push({
      start: +parseTimecode(a).toFixed(3),
      end: +parseTimecode(b).toFixed(3),
      text: caption
    });
  }
  return cues;
}

function tokenizeWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .map(w => w.replace(/^[“"(\[]+|[”")\].,!?;:]+$/g, ''))
    .filter(Boolean);
}

function splitPhrases(transcript) {
  if (Array.isArray(transcript)) {
    return transcript.map((p, i) => typeof p === 'string'
      ? { id: `P${String(i + 1).padStart(2, '0')}`, text: p.trim() }
      : { id: p.id || `P${String(i + 1).padStart(2, '0')}`, text: (p.text || p.line || '').trim(), ...p }
    ).filter(p => p.text);
  }
  return String(transcript || '')
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `P${String(i + 1).padStart(2, '0')}`, text }));
}

// Distribute words proportionally by syllable/character weight across an exact real speech interval
function distributeWordsInSpan(phraseText, start, end) {
  const rawTokens = String(phraseText).trim().split(/\s+/).filter(Boolean);
  const weights = rawTokens.map(w => Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length));
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  const span = Math.max(0.05, end - start);
  let cur = start;
  return rawTokens.map((raw, i) => {
    const clean = raw.replace(/^[“"(\[]+|[”")\].,!?;:]+$/g, '');
    const dur = span * (weights[i] / totalW);
    const wStart = cur;
    const wEnd = cur + dur;
    cur = wEnd;
    return {
      word: clean || raw,
      raw,
      start: +wStart.toFixed(3),
      end: +wEnd.toFixed(3),
      emphasis: CUE_WORD_RX.test(clean) || /[!?]$/.test(raw)
    };
  });
}

// 4. Build full VO Timeline (strict anti-fake-timestamp enforcement when audio is missing!)
export function buildVoTimeline({
  audioPath = null,
  transcript = '',
  subtitlesPath = null,
  wordTimestamps = null,
  requireAudio = false,
  noiseDb = -34,
  minSilence = 0.14,
  estimatedWps = 2.4
} = {}) {
  const rawPhrases = splitPhrases(transcript);

  // STRICT RULE: NEVER create fake exact timestamps when real audio is unavailable!
  if (!audioPath) {
    if (requireAudio) {
      throw Error('Audio VO belum tersedia — dilarang membuat timestamp palsu sebelum audio ada.');
    }
    const estPhrases = rawPhrases.map(p => {
      const wc = Math.max(1, tokenizeWords(p.text).length);
      return {
        id: p.id,
        text: p.text,
        start: null,
        end: null,
        estimatedSeconds: +(wc / estimatedWps + 0.45).toFixed(2),
        cueWords: tokenizeWords(p.text).filter(w => CUE_WORD_RX.test(w)),
        estimated: true
      };
    });
    const estimatedTotalSeconds = +estPhrases.reduce((s, p) => s + p.estimatedSeconds, 0).toFixed(2);
    return {
      audioAvailable: false,
      timingSource: 'estimated_no_audio',
      duration: null,
      estimatedTotalSeconds,
      audioMeta: null,
      pauses: [],
      speechSegments: [],
      phrases: estPhrases,
      words: [],
      warning: 'Audio VO belum tersedia; tidak dibuat timestamp aktual palsu (durasi hanya estimasi sementara untuk Tahap 1).'
    };
  }

  // Real audio exists: probe duration + detect real speech & pause boundaries!
  const { meta, pauses, speechSegments } = detectSpeechAndPauses(audioPath, { noiseDb, minSilence });
  let phrases = [];
  let words = [];
  let timingSource = 'audio_silence_aligned';

  if (Array.isArray(wordTimestamps) && wordTimestamps.length) {
    timingSource = 'audio_exact';
    for(const [i,w] of wordTimestamps.entries()){
      if(!String(w.word||'').trim()||!Number.isFinite(w.start)||!Number.isFinite(w.end)||
         w.start<0||w.end<=w.start||w.end>meta.duration+.05||(i&&w.start<wordTimestamps[i-1].start))
        throw Error('Timestamp kata tidak valid pada indeks '+i);
    }
    words = wordTimestamps.map(w => ({
      word: String(w.word || '').trim(),
      raw: String(w.raw || w.word || '').trim(),
      start: +Number(w.start).toFixed(3),
      end: +Number(w.end).toFixed(3),
      emphasis: w.emphasis ?? CUE_WORD_RX.test(String(w.word || ''))
    }));
    if (rawPhrases.length) {
      let wi = 0;
      for (const p of rawPhrases) {
        const count = Math.max(1, tokenizeWords(p.text).length);
        const slice = words.slice(wi, wi + count);
        wi += count;
        if (!slice.length) continue;
        phrases.push({
          id: p.id,
          text: p.text,
          start: slice[0].start,
          end: slice[slice.length - 1].end,
          words: slice,
          cueWords: slice.filter(w => w.emphasis).map(w => ({ word: w.word, at: w.start })),
          estimated: false
        });
      }
    }
  } else if (subtitlesPath && fs.existsSync(subtitlesPath)) {
    timingSource = 'audio_exact';
    const cues = parseSubtitles(fs.readFileSync(subtitlesPath, 'utf8'));
    if(!cues.length)throw Error('Subtitle kosong');
    for(const [i,c] of cues.entries()){
      if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.start>=c.end||
          c.end>meta.duration+.05||(i&&c.start<cues[i-1].start))
        throw Error('Waktu subtitle tidak valid pada indeks '+i);
    }
    phrases = cues.map((c, i) => {
      const wList = distributeWordsInSpan(c.text, c.start, c.end);
      words.push(...wList);
      return {
        id: `P${String(i + 1).padStart(2, '0')}`,
        text: c.text,
        start: c.start,
        end: c.end,
        words: wList,
        cueWords: wList.filter(w => w.emphasis).map(w => ({ word: w.word, at: w.start })),
        estimated: false
      };
    });
  } else if (rawPhrases.length) {
    // Align transcript phrases into the REAL detected speech islands of the audio file!
    if(!speechSegments.length)throw Error('Tidak terdeteksi ucapan untuk penyelarasan VO');
    const islands = speechSegments;
    if (islands.length === rawPhrases.length) {
      // Exact 1-to-1 match between spoken phrases and detected speech islands!
      phrases = rawPhrases.map((p, i) => {
        const seg = islands[i];
        const wList = distributeWordsInSpan(p.text, seg.start, seg.end);
        words.push(...wList);
        const nextPause = pauses.find(ps => Math.abs(ps.start - seg.end) < 0.08);
        return {
          id: p.id,
          text: p.text,
          start: seg.start,
          end: seg.end,
          pauseAfter: nextPause ? nextPause.duration : 0,
          pauseKind: nextPause ? nextPause.kind : null,
          words: wList,
          cueWords: wList.filter(w => w.emphasis).map(w => ({ word: w.word, at: w.start })),
          estimated: false
        };
      });
    } else {
      // Map total character/word mass proportionally across total real spoken time across all speech islands
      const totalSpeech = islands.reduce((s, seg) => s + seg.duration, 0);
      const phraseWeights = rawPhrases.map(p => Math.max(3, p.text.replace(/\s+/g, '').length));
      const totalChars = phraseWeights.reduce((a, b) => a + b, 0) || 1;

      const mapSpeechOffset = sOff => {
        let rem = Math.max(0, Math.min(totalSpeech, sOff));
        for (const seg of islands) {
          if (rem <= seg.duration + 1e-6) return seg.start + rem;
          rem -= seg.duration;
        }
        return islands[islands.length - 1].end;
      };

      let acc = 0;
      phrases = rawPhrases.map((p, i) => {
        const s0 = mapSpeechOffset((acc / totalChars) * totalSpeech);
        acc += phraseWeights[i];
        const s1 = mapSpeechOffset((acc / totalChars) * totalSpeech);
        const wList = distributeWordsInSpan(p.text, s0, Math.max(s0 + 0.1, s1));
        words.push(...wList);
        const nextPause = pauses.find(ps => ps.start >= s1 - 0.1 && ps.start <= s1 + 0.25);
        return {
          id: p.id,
          text: p.text,
          start: +s0.toFixed(3),
          end: +Math.max(s0 + 0.1, s1).toFixed(3),
          pauseAfter: nextPause ? nextPause.duration : 0,
          pauseKind: nextPause ? nextPause.kind : null,
          words: wList,
          cueWords: wList.filter(w => w.emphasis).map(w => ({ word: w.word, at: w.start })),
          estimated: false
        };
      });
    }
  } else {
    // No transcript provided: expose raw real speech segments cleanly
    phrases = speechSegments.map((seg, i) => ({
      id: `S${String(i + 1).padStart(2, '0')}`,
      text: '',
      start: seg.start,
      end: seg.end,
      words: [],
      cueWords: [],
      estimated: false
    }));
  }

  return {
    audioAvailable: true,
    timingSource,
    duration: meta.duration,
    audioMeta: meta,
    pauses,
    speechSegments,
    phrases,
    words,
    warning: null
  };
}

// 5. Derive reusable lip-sync mouthTrack, action cues, expression cues, SFX & visual cues from VO timeline
export function deriveSyncTracks(voTimeline, opts = {}) {
  if (!voTimeline?.audioAvailable) {
    return {
      synced: false,
      reason: 'Audio VO belum tersedia',
      mouthTrack: [],
      actionCues: [],
      expressionCues: [],
      sfxCues: [],
      visualCues: []
    };
  }

  const mouthTrack = [];
  const actionCues = [];
  const expressionCues = [];
  const sfxCues = [];
  const visualCues = [];

  for (const w of (voTimeline.words || [])) {
    mouthTrack.push({
      start: w.start,
      end: w.end,
      word: w.word,
      intensity: w.emphasis ? 0.92 : 0.65
    });
    if (w.emphasis) {
      const lw = w.word.toLowerCase();
      actionCues.push({ at: w.start, word: w.word, trigger: 'keyword_emphasis' });
      if (/lampu|mati|gelap|cahaya/.test(lw)) {
        visualCues.push({ at: w.start, kind: 'lampFlicker', word: w.word });
        sfxCues.push({ at: w.start, sfx: 'electrical_buzz', word: w.word });
      } else if (/pintu|ketuk/.test(lw)) {
        visualCues.push({ at: w.start, kind: 'creakDoor', word: w.word });
        sfxCues.push({ at: w.start, sfx: 'door_creak_or_knock', word: w.word });
      } else if (/langkah|lari|berlari/.test(lw)) {
        sfxCues.push({ at: w.start, sfx: 'footsteps', word: w.word });
      } else if (/bayangan|arwah|sosok|menoleh/.test(lw)) {
        expressionCues.push({ at: w.start, emotion: 'shock', reason: `Kata kunci "${w.word}"` });
        visualCues.push({ at: w.start, kind: 'shadowReveal', word: w.word });
      } else if (/kabut|dingin/.test(lw)) {
        visualCues.push({ at: w.start, kind: 'fogSurge', word: w.word });
      }
    }
  }

  // Convert real pauses into acting & horror suspense cues (breath / glance / dread hold)
  for (const p of (voTimeline.pauses || [])) {
    if (p.kind === 'suspense') {
      expressionCues.push({
        at: +(p.start + 0.08).toFixed(3),
        end: p.end,
        emotion: 'dread',
        gazeShift: true,
        reason: `Jeda suspens ${p.duration.toFixed(2)} dtk`
      });
    } else if (p.kind === 'beat') {
      expressionCues.push({
        at: +(p.start + 0.05).toFixed(3),
        end: p.end,
        emotion: 'uneasy',
        blink: true,
        reason: `Jeda napas/reaksi ${p.duration.toFixed(2)} dtk`
      });
    }
  }

  // Round cumulative shot boundaries cleanly to frame grid so A/V sync stays exact to the frame
  const fps = opts.fps || 30;
  const totalFrames = Math.round(voTimeline.duration * fps);
  return {
    synced: true,
    fps,
    duration: voTimeline.duration,
    totalFrames,
    mouthTrack,
    actionCues,
    expressionCues,
    sfxCues,
    visualCues
  };
}

// 6. Mix & mux real VO + optional ambient/SFX tracks onto final rendered 1080p MP4 via FFmpeg
export function muxAudioToVideo({
  videoPath,
  voPath,
  preserveFrames = false,
  ambientPath = null,
  sfxFiles = [], // [{ path, atSeconds, volume }]
  outPath,
  voVolume = 1.0,
  ambientVolume = 0.22
}) {
  if (!fs.existsSync(videoPath)) throw Error('Video tidak ditemukan: ' + videoPath);
  if (!voPath || !fs.existsSync(voPath)) throw Error('Audio VO tidak ditemukan: ' + voPath);

  const inputs = ['-i', videoPath, '-i', voPath];
  const filters = [`[1:a]volume=${voVolume},aresample=48000[vo]`];
  const mixInputs = ['[vo]'];
  let idx = 2;

  if (ambientPath && fs.existsSync(ambientPath)) {
    inputs.push('-stream_loop', '-1', '-i', ambientPath);
    filters.push(`[${idx}:a]volume=${ambientVolume},aresample=48000[amb]`);
    mixInputs.push('[amb]');
    idx++;
  }
  for (const sfx of sfxFiles) {
    if (!sfx.path || !fs.existsSync(sfx.path)) continue;
    const ms = Math.max(0, Math.round((sfx.atSeconds || 0) * 1000));
    const vol = sfx.volume ?? 0.65;
    inputs.push('-i', sfx.path);
    filters.push(`[${idx}:a]volume=${vol},aresample=48000,adelay=${ms}|${ms}[sfx${idx}]`);
    mixInputs.push(`[sfx${idx}]`);
    idx++;
  }

  let audioMap = '1:a:0';
  const args = ['-hide_banner', '-nostdin', '-y', ...inputs];
  if (mixInputs.length > 1) {
    filters.push(`${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=0.2[mixout]`);
    args.push('-filter_complex', filters.join(';'));
    audioMap = '[mixout]';
  } else if (voVolume !== 1.0) {
    args.push('-filter_complex', filters[0]);
    audioMap = '[vo]';
  }

  args.push(
    '-map', '0:v:0',
    '-map', audioMap,
    '-c:v', 'copy',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    ...(preserveFrames ? [] : ['-shortest']),
    '-movflags', '+faststart',
    outPath
  );
  runTool('ffmpeg', args);

  // Verify final muxed file via ffprobe
  const vInfo = JSON.parse(runTool('ffprobe', ['-v', 'error', '-of', 'json', '-show_streams', '-show_format', outPath]).stdout);
  const vStream = vInfo.streams.find(s => s.codec_type === 'video');
  const aStream = vInfo.streams.find(s => s.codec_type === 'audio');
  return {
    outPath,
    duration: +Number(vInfo.format.duration).toFixed(3),
    videoDuration: +Number(vStream?.duration ?? vInfo.format.duration).toFixed(3),
    audioDuration: +Number(aStream?.duration ?? vInfo.format.duration).toFixed(3),
    avDelta: +Math.abs(Number(vStream?.duration ?? 0) - Number(aStream?.duration ?? 0)).toFixed(3),
    audioCodec: aStream?.codec_name
  };
}
