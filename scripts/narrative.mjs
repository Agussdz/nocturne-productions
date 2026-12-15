// P4 Narrative Intelligence Engine for Nocturne Production.
// Analyzes Indonesian horror, mystery, urban legend, and mythology scripts/VO into a structured
// Story Bible (characters, ghosts + human identity, locations mapped to dedicated Bank Style
// studios, time, weather, props, emotions, causality, audience knowledge vs hidden info, clues,
// foreshadowing, climax, plot twist, and supernatural rules).

const LOCATION_RULES = [
  { rx: /\b(atrium|lobi hotel|resepsi|resepsionis)\b/i, studio: 'interior-anthology', preset: 24, kind: 'interior', note: 'Atrium / lobi hotel berdetail tinggi' },
  { rx: /\b(lorong|koridor|kamar hotel|pintu kamar)\b/i, studio: 'interior-anthology', preset: 31, kind: 'interior', note: 'Lorong hotel beludru dengan pintu & lampu dinding' },
  { rx: /\b(lift|elevator)\b/i, studio: 'interior-anthology', preset: 34, kind: 'interior', note: 'Lift sangkar kuningan + dinding tombol' },
  { rx: /\b(pos satpam|pos jaga|cctv|ruang keamanan)\b/i, studio: 'interior-anthology', preset: 97, kind: 'interior', note: 'Pos satpam & meja pengawas' },
  { rx: /\b(kantor|ruang kerja|arsip|meja tulis)\b/i, studio: 'interior-anthology', preset: 22, kind: 'interior', note: 'Kantor kolonial / ruang arsip' },
  { rx: /\b(ruang tamu|rumah kayu|limasan|dapur|kamar tidur|rumah)\b/i, studio: 'house-interior', preset: 0, kind: 'interior', note: 'Interior rumah Indonesia autentik' },
  { rx: /\b(rumah sakit|igd|bangsal|klinik|ruang jenazah)\b/i, studio: 'interior-hospital', preset: 0, kind: 'interior', note: 'Interior rumah sakit' },
  { rx: /\b(dalam mobil|kabin|setir|spion|dashboard)\b/i, studio: 'vehicle-interior', preset: 5, kind: 'cabin', note: 'Kabin kendaraan sinkron dunia (cabinSync)' },
  { rx: /\b(jalan|bukit|menanjak|tikungan|perjalanan|berkendara|motor|mobil)\b/i, studio: 'road-highway', preset: 17, kind: 'world', note: 'Jalan prosedural P2/P3 (bukit, tikungan, desa, hotel)' },
  { rx: /\b(hotel belanda|wisma|penginapan|fasad hotel)\b/i, studio: 'hotel', preset: 0, kind: 'exterior', note: 'Eksterior hotel atau hotel prosedural di world' },
  { rx: /\b(hutan|gubuk|rimba|serambi|curug|pepohonan)\b/i, studio: 'forest', preset: 21, kind: 'exterior', note: 'Hutan tropis & gubuk kayu' },
  { rx: /\b(telaga|danau|rawa|sungai|air terjun)\b/i, studio: 'lake-and-swamp', preset: 0, kind: 'exterior', note: 'Danau, telaga atau rawa berpantulan' },
  { rx: /\b(desa|kampung|gang|perkampungan)\b/i, studio: 'village', preset: 0, kind: 'exterior', note: 'Permukiman desa Indonesia' },
  { rx: /\b(terbengkalai|reruntuhan|gedung tua|pabrik kosong)\b/i, studio: 'abandoned-building', preset: 0, kind: 'exterior', note: 'Bangunan terbengkalai' },
  { rx: /\b(kuburan|makam|keramat|angker|pesugihan)\b/i, studio: 'indonesian-horror', preset: 0, kind: 'exterior', note: 'Lokasi horor khas Indonesia' }
];

const WEATHER_KEYWORDS = [
  { rx: /\b(badai|petir|halilintar|angin kencang)\b/i, weather: 'Badai' },
  { rx: /\b(hujan|gerimis|basah|tetesan)\b/i, weather: 'Hujan' },
  { rx: /\b(kabut|berkabut|halimun|embun tebal)\b/i, weather: 'Kabut' },
  { rx: /\b(mendung|gelap|kelabu)\b/i, weather: 'Mendung' },
  { rx: /\b(gaib|mistis|merah darah|janggal)\b/i, weather: 'Gaib' },
  { rx: /\b(horor|mencekam|sunyi mencekam)\b/i, weather: 'Horor' }
];

const TIME_KEYWORDS = [
  { rx: /\b(dini hari|03[\.:]13|03[\.:]00|jam tiga|subuh gelap|tengah malam)\b/i, label: 'Dini hari', hour: 23.5 },
  { rx: /\b(malam|larut|gelap gulita)\b/i, label: 'Malam', hour: 22.0 },
  { rx: /\b(magrib|senja|petang|menjelang malam)\b/i, label: 'Senja', hour: 18.2 },
  { rx: /\b(sore)\b/i, label: 'Sore', hour: 16.5 },
  { rx: /\b(pagi|fajar|subuh)\b/i, label: 'Pagi', hour: 7.5 },
  { rx: /\b(siang|terik)\b/i, label: 'Siang', hour: 13.0 }
];

const EMOTION_KEYWORDS = [
  { rx: /\b(teriak|panik|berlari|kabur|gemetar|terengah)\b/i, emotion: 'panic' },
  { rx: /\b(terkejut|kaget|membeku|terkesiap|menatap ngeri|tiba-tiba)\b/i, emotion: 'shock' },
  { rx: /\b(takut|ngeri|merinding|bulu kuduk|mencekam|was-was|berdebar)\b/i, emotion: 'dread' },
  { rx: /\b(curiga|aneh|janggal|ragu|hening|sunyi|mendengar)\b/i, emotion: 'uneasy' },
  { rx: /\b(penasaran|mencari|memeriksa|mendekat|membaca|melihat)\b/i, emotion: 'curious' },
  { rx: /\b(lega|tenang|selamat|menghela napas)\b/i, emotion: 'relief' },
  { rx: /\b(kosong|menghipnotis|terpaku|diam membeku|menatap tajam)\b/i, emotion: 'stillHorror' }
];

const PROP_KEYWORDS = [
  { rx: /\b(ponsel|hp|telepon|pesan|chat)\b/i, prop: 'smartphone' },
  { rx: /\b(laptop|komputer|arsip berita)\b/i, prop: 'laptop' },
  { rx: /\b(cctv|monitor|layar keamanan)\b/i, prop: 'cctv' },
  { rx: /\b(tv|televisi)\b/i, prop: 'tv' },
  { rx: /\b(senter|sorot lampu)\b/i, prop: 'flashlight' },
  { rx: /\b(pintu|gagang pintu|kusen)\b/i, prop: 'door' },
  { rx: /\b(sakelar|lampu)\b/i, prop: 'switch' },
  { rx: /\b(lift|tombol lift)\b/i, prop: 'elevator' },
  { rx: /\b(jam|03[\.:]13|jam dinding)\b/i, prop: 'clock' },
  { rx: /\b(mobil|mpv|sedan|taksi)\b/i, prop: 'car' },
  { rx: /\b(motor|sepeda motor)\b/i, prop: 'motorcycle' },
  { rx: /\b(tas|koper|ransel)\b/i, prop: 'bag' },
  { rx: /\b(buku|catatan|kunci)\b/i, prop: 'pickup' }
];

const GHOST_KEYWORDS = /\b(arwah|hantu|sosok|kuntilanak|pocong|genderuwo|penunggu|bayangan hitam|makhluk|roh|siluet)\b/i;

export function inferStudioForLocation(text = '') {
  for (const rule of LOCATION_RULES) {
    if (rule.rx.test(text)) {
      return { studio: rule.studio, preset: rule.preset, kind: rule.kind, note: rule.note };
    }
  }
  return { studio: 'forest', preset: 21, kind: 'exterior', note: 'Default hutan malam Nocturne' };
}

function detectFirst(text, list, fallback) {
  for (const item of list) {
    if (item.rx.test(text)) return item;
  }
  return fallback;
}

function extractPropsFromText(text) {
  const found = [];
  for (const p of PROP_KEYWORDS) {
    if (p.rx.test(text)) found.push(p.prop);
  }
  return [...new Set(found)];
}

// Build complete Story Bible from structured brief and/or raw Indonesian narration text.
export function analyzeNarrative(input = {}) {
  const title = input.title || 'Episode Nocturne Tanpa Judul';
  const rawScript = typeof input === 'string' ? input : (input.script || '');
  const rawBeats = Array.isArray(input.beats) && input.beats.length
    ? input.beats
    : rawScript
        .split(/(?<=[.!?])\s+|\r?\n+/)
        .map(s => s.trim())
        .filter(Boolean)
        .map((text, idx) => ({ id: `B${String(idx + 1).padStart(2, '0')}`, text }));

  // Normalize characters into protagonists, supporting, npcs, ghosts (with humanIdentity link)
  const castInput = Array.isArray(input.cast) ? input.cast : [];
  const protagonists = [];
  const supporting = [];
  const npcs = [];
  const ghosts = [];

  for (const c of castInput) {
    const role = (c.tier || c.roleType || 'supporting').toLowerCase();
    const entry = {
      id: c.id || c.castId || c.name,
      name: c.name || c.id,
      role: c.role || role,
      studio: c.studio || (role === 'ghost' ? 'ghost' : 'human'),
      heightMeters: c.heightMeters ?? 1.68,
      outfit: c.outfit ?? null,
      identity: c.identity || '',
      ghostId: c.ghostId ?? null,
      humanIdentity: c.humanIdentity || null
    };
    if (role === 'protagonist' || role === 'utama') protagonists.push(entry);
    else if (role === 'npc') npcs.push(entry);
    else if (role === 'ghost' || role === 'arwah' || entry.studio === 'ghost') ghosts.push(entry);
    else supporting.push(entry);
  }

  // Auto-detect mention of supernatural entity if cast didn't list one yet
  const fullText = [rawScript, ...rawBeats.map(b => b.text || '')].join(' ');
  if (!ghosts.length && GHOST_KEYWORDS.test(fullText)) {
    ghosts.push({
      id: 'ARWAH_1',
      name: 'Sosok Misterius',
      role: 'arwah',
      studio: 'ghost',
      humanIdentity: input.ghostHumanIdentity || 'Perlu ditetapkan di Tahap 1',
      autoDetected: true
    });
  }

  // Locations registry (explicit + inferred from beat text)
  const locationsMap = new Map();
  for (const loc of (input.locations || [])) {
    const inferred = inferStudioForLocation(loc.name || loc.description || '');
    locationsMap.set(loc.id || loc.name, {
      id: loc.id || loc.name,
      name: loc.name || loc.id,
      studio: loc.studio || inferred.studio,
      preset: loc.preset ?? inferred.preset,
      kind: loc.kind || inferred.kind,
      anchors: loc.anchors || [],
      note: loc.note || inferred.note
    });
  }

  // Analyze each narrative beat sequentially, tracking causality & audience knowledge ledger
  const audienceKnownSet = new Set(input.initialAudienceKnows || []);
  const hiddenSet = new Set(input.hiddenInfo || []);
  const allProps = new Set(input.props || []);
  const allTimes = new Set();
  const allWeathers = new Set();
  const clues = [...(input.clues || [])];
  const foreshadowing = [...(input.foreshadowing || [])];
  const causalityChain = [];
  const supernaturalRules = [...(input.supernaturalRules || [])];

  let lastLocId = [...locationsMap.keys()][0] || null;
  let lastWeather = input.defaultWeather || 'Kabut';
  let lastTime = { label: 'Malam', hour: input.defaultHour ?? 22.5 };

  const beats = rawBeats.map((raw, i) => {
    const text = raw.text || raw.line || '';
    const inferredLoc = inferStudioForLocation(raw.locationName || text);
    let locId = raw.location || null;
    if (!locId) {
      // Check if an existing location matches text
      for (const [lid, lobj] of locationsMap.entries()) {
        if (text.toLowerCase().includes((lobj.name || '').toLowerCase()) && lobj.name) {
          locId = lid;
          break;
        }
      }
      if (!locId && LOCATION_RULES.some(r => r.rx.test(text))) {
        locId = `LOC_${inferredLoc.studio.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_${inferredLoc.preset}`;
        if (!locationsMap.has(locId)) {
          locationsMap.set(locId, {
            id: locId,
            name: raw.locationName || inferredLoc.note,
            studio: inferredLoc.studio,
            preset: inferredLoc.preset,
            kind: inferredLoc.kind,
            anchors: [],
            note: inferredLoc.note
          });
        }
      }
      locId = locId || lastLocId || 'LOC_MAIN';
    }
    if (!locationsMap.has(locId)) {
      locationsMap.set(locId, {
        id: locId,
        name: raw.locationName || inferredLoc.note,
        studio: inferredLoc.studio,
        preset: inferredLoc.preset,
        kind: inferredLoc.kind,
        anchors: [],
        note: inferredLoc.note
      });
    }
    lastLocId = locId;

    const detectedTime = detectFirst(text, TIME_KEYWORDS, null);
    const timeOfDay = raw.timeOfDay || detectedTime?.label || lastTime.label;
    const hour = raw.hour ?? detectedTime?.hour ?? lastTime.hour;
    lastTime = { label: timeOfDay, hour };
    allTimes.add(timeOfDay);

    const detectedWeather = detectFirst(text, WEATHER_KEYWORDS, null);
    const weather = raw.weather || detectedWeather?.weather || lastWeather;
    lastWeather = weather;
    allWeathers.add(weather);

    const detectedEmo = detectFirst(text, EMOTION_KEYWORDS, { emotion: 'uneasy' });
    const emotion = raw.emotion || detectedEmo.emotion;

    const beatProps = [...new Set([...(raw.props || []), ...extractPropsFromText(text)])];
    for (const p of beatProps) allProps.add(p);

    for (const k of (raw.revealsToAudience || [])) {
      audienceKnownSet.add(k);
      hiddenSet.delete(k);
    }
    for (const h of (raw.keepHidden || [])) hiddenSet.add(h);

    if (raw.clue) clues.push({ beat: raw.id || `B${i + 1}`, detail: raw.clue, payoffBeat: raw.payoffBeat || null });
    if (raw.foreshadow) foreshadowing.push({ beat: raw.id || `B${i + 1}`, detail: raw.foreshadow, payoffBeat: raw.payoffBeat || null });

    const cause = raw.cause || (i > 0 ? `Kelanjutan dari ${rawBeats[i - 1].id || `B${i}`}` : 'Situasi pembuka');
    const effect = raw.effect || (emotion === 'panic' || emotion === 'shock' ? 'Meningkatkan ketegangan & memicu reaksi fisik' : 'Menggerakkan investigasi/alur');
    causalityChain.push({ beat: raw.id || `B${String(i + 1).padStart(2, '0')}`, cause, effect });

    return {
      id: raw.id || `B${String(i + 1).padStart(2, '0')}`,
      index: i,
      text,
      location: locId,
      timeOfDay,
      hour,
      weather,
      characters: raw.characters || raw.castIds || protagonists.map(p => p.id),
      props: beatProps,
      emotion,
      cause,
      effect,
      audienceKnows: [...audienceKnownSet],
      hiddenInfo: [...hiddenSet],
      supernaturalRuleTriggered: raw.supernaturalRule || null,
      isClimax: !!raw.isClimax,
      isTwist: !!raw.isTwist,
      intentionalStillness: !!raw.intentionalStillness,
      actionType: raw.actionType || null,
      start: raw.start, seconds: raw.seconds, speaker: raw.speaker, shotType: raw.shotType, cut: raw.cut
    };
  });

  const climax = input.climax || beats.find(b => b.isClimax)?.id || (beats.length ? beats[Math.max(0, beats.length - 2)].id : null);
  const plotTwist = input.plotTwist || beats.find(b => b.isTwist)?.text || null;

  return {
    title,
    stage: input.stage ?? 1,
    protagonists,
    supporting,
    npcs,
    ghosts,
    locations: [...locationsMap.values()],
    timesOfDay: [...allTimes],
    weather: [...allWeathers],
    props: [...allProps],
    emotions: [...new Set(beats.map(b => b.emotion))],
    causalityChain,
    clues,
    foreshadowing,
    climax,
    plotTwist,
    supernaturalRules,
    beats
  };
}

// Validate logical & dramatic integrity of a Story Bible
export function validateNarrative(storyBible) {
  const issues = [];
  const warnings = [];

  if (!storyBible.beats?.length) {
    issues.push({ code: 'NO_BEATS', msg: 'Narasi belum memiliki beat/frasa cerita' });
  }
  for (const g of (storyBible.ghosts || [])) {
    if (!g.humanIdentity) {
      warnings.push({ code: 'GHOST_NO_HUMAN_ID', msg: `Arwah ${g.id} belum memiliki catatan identitas manusianya` });
    }
  }
  for (const loc of (storyBible.locations || [])) {
    if (loc.studio === 'nocturne-317') {
      warnings.push({
        code: 'LEGACY_STUDIO_317',
        msg: `Lokasi ${loc.id} memakai nocturne-317; utamakan interior-anthology, house-interior, atau interior-hospital untuk hasil lebih detail`
      });
    }
  }
  // Verify hiddenInfo is not accidentally exposed verbatim in earlier beat text before reveal
  for (const beat of (storyBible.beats || [])) {
    for (const secret of (beat.hiddenInfo || [])) {
      if (secret.length >= 6 && beat.text.toLowerCase().includes(secret.toLowerCase()) && !beat.isTwist) {
        warnings.push({
          code: 'PREMATURE_SPOILER',
          beat: beat.id,
          msg: `Informasi tersembunyi "${secret}" muncul di teks beat ${beat.id} sebelum momen pengungkapan`
        });
      }
    }
  }
  if (!storyBible.supernaturalRules?.length && storyBible.ghosts?.length) {
    warnings.push({ code: 'NO_SUPERNATURAL_RULES', msg: 'Cerita memiliki arwah tetapi belum merumuskan aturan supernaturalnya' });
  }
  if (!storyBible.climax) {
    warnings.push({ code: 'NO_CLIMAX', msg: 'Titik klimaks cerita belum ditetapkan' });
  }

  return { ok: issues.length === 0, issues, warnings };
}

// Render Tahap 1 (Diskusi) structured brief in Indonesian for creator review
export function formatStage1Brief(storyBible, voSummary = null) {
  const lines = [];
  lines.push(`# Tahap 1 • Bedah Cerita — ${storyBible.title}`);
  lines.push('');
  lines.push(`- **Status Waktu VO**: ${voSummary?.audioAvailable ? `Audio aktual (${voSummary.duration.toFixed(2)} dtk, sumber: ${voSummary.timingSource})` : 'Perkiraan sementara (audio VO belum tersedia — belum ada timestamp aktual)'}`);
  lines.push(`- **Tokoh Utama**: ${storyBible.protagonists.map(p => `${p.name} (${p.role})`).join(', ') || '-'}`);
  lines.push(`- **Tokoh Sampingan / NPC**: ${[...storyBible.supporting, ...storyBible.npcs].map(p => `${p.name} (${p.role})`).join(', ') || '-'}`);
  lines.push(`- **Arwah & Identitas Manusia**: ${storyBible.ghosts.map(g => `${g.name} ← ${g.humanIdentity || '?'}`).join(', ') || '-'}`);
  lines.push(`- **Lokasi & Studio**: ${storyBible.locations.map(l => `${l.name} [${l.studio} #${l.preset}]`).join(', ')}`);
  lines.push(`- **Properti Kunci**: ${storyBible.props.join(', ') || '-'}`);
  lines.push(`- **Aturan Supernatural**: ${storyBible.supernaturalRules.join('; ') || '-'}`);
  lines.push(`- **Klimaks**: ${storyBible.climax || '-'} | **Plot Twist**: ${storyBible.plotTwist || '-'}`);
  lines.push('');
  lines.push('| Beat | Frasa | Lokasi & Cuaca | Emosi | Sebab → Akibat | Diketahui vs Tersembunyi |');
  lines.push('|---|---|---|---|---|---|');
  for (const b of storyBible.beats) {
    lines.push(`| ${b.id} | ${b.text.replace(/\|/g, '/')} | ${b.location} (${b.timeOfDay}, ${b.weather}) | ${b.emotion} | ${b.cause} → ${b.effect} | Tahu: ${b.audienceKnows.slice(-2).join(', ') || '-'} / Sembunyi: ${b.hiddenInfo.slice(0, 2).join(', ') || '-'} |`);
  }
  return lines.join('\n');
}
