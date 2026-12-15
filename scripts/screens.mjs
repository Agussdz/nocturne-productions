// Reusable Dynamic Device Screen Engine for Nocturne Production (P3).
// Runs inside the renderer page (Three.js scene) and can also paint Vehicle Interior dashboards.
// Supports: smartphone, laptop, monitor, tv, cctv, elevator, clock, dashboard.

export function installDeviceScreens(shot) {
  const { T, scene, ground } = window.production;
  window.deviceScreens = new Map();
  window.screenTracks = [];

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function formatClock(baseSec, t, frozen = false) {
    const total = Math.floor(baseSec + (frozen ? 0 : t));
    const hh = ((Math.floor(total / 3600) % 24) + 24) % 24;
    const mm = ((Math.floor(total / 60) % 60) + 60) % 60;
    const ss = ((total % 60) + 60) % 60;
    return {
      hm: String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'),
      hms: String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0')
    };
  }

  function evalState(cfg, t) {
    const state = {
      mode: cfg.mode || 'app',
      power: cfg.power ?? 1,
      battery: cfg.battery ?? 64,
      signal: cfg.signal ?? 3,
      noSignal: cfg.noSignal ?? false,
      glitch: cfg.glitch ?? 0,
      brightness: cfg.brightness ?? 1,
      floor: cfg.floor ?? 3,
      direction: cfg.direction ?? 0,
      litButtons: Array.isArray(cfg.litButtons) ? [...cfg.litButtons] : [],
      notification: cfg.notification || null,
      caller: cfg.caller || 'Nomor Tidak Dikenal',
      callState: cfg.callState || 'incoming',
      title: cfg.title || 'NOCTURNE',
      headline: cfg.headline || 'WISMA KEMUNING DITUTUP SEJAK 1984',
      body: cfg.body || 'Warga sekitar melaporkan lampu menara kerap menyala sendiri pukul 03.13.',
      messages: cfg.messages || [],
      cctvLabel: cfg.cctvLabel || 'CAM-04  KORIDOR LT.3',
      cctvAlert: cfg.cctvAlert ?? false,
      cctvFigure: cfg.cctvFigure ?? 0,
      speed: cfg.speed ?? 0,
      gear: cfg.gear ?? 'D',
      rpm: cfg.rpm ?? 0.2,
      warning: cfg.warning || '',
      mapProgress: cfg.mapProgress ?? 0.35,
      mapDestination: cfg.mapDestination || 'Wisma Kemuning',
      clockStart: cfg.clockStart ?? (22 * 3600 + 14 * 60),
      clockFrozen: cfg.clockFrozen ?? false,
      scroll: cfg.scroll ?? 0,
      lidAngle: cfg.lidAngle ?? 1.82,
      activeTouch: null
    };
    for (const ev of (cfg.events || [])) {
      if (t >= ev.at) {
        for (const [k, v] of Object.entries(ev)) {
          if (k === 'at' || k === 'lerp') continue;
          if (k === 'addMessage') state.messages = [...state.messages, v];
          else if (k === 'litButton') {
            if (!state.litButtons.includes(v)) state.litButtons = [...state.litButtons, v];
          } else state[k] = v;
        }
      }
    }
    // Smooth interpolation for numeric keys when provided
    const keys = cfg.keys || [];
    if (keys.length) {
      const numeric = ['power', 'glitch', 'brightness', 'scroll', 'mapProgress', 'cctvFigure', 'lidAngle', 'battery'];
      for (const k of numeric) {
        const ks = keys.filter(x => k in x);
        if (!ks.length) continue;
        const i = ks.findIndex(x => x.at >= t);
        if (i <= 0) state[k] = i === 0 ? ks[0][k] : ks[ks.length - 1][k];
        else {
          const a = ks[i - 1], b = ks[i];
          const u = (t - a.at) / Math.max(1e-5, b.at - a.at);
          state[k] = a[k] + (b[k] - a[k]) * u;
        }
      }
    }
    for (const touch of (cfg.touches || [])) {
      const dt = t - touch.at;
      if (dt >= 0 && dt <= (touch.duration || 0.45)) {
        state.activeTouch = { x: touch.x, y: touch.y, u: dt / (touch.duration || 0.45) };
      }
    }
    return state;
  }

  function paintScreen(ctx, w, h, cfg, st, t, mediaEl) {
    ctx.save();
    ctx.fillStyle = '#070a0d';
    ctx.fillRect(0, 0, w, h);

    if (st.power <= 0.02 || st.mode === 'off') {
      // Subtle dark glass reflection when off
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, 'rgba(130,165,180,0.09)');
      g.addColorStop(0.5, 'rgba(30,40,48,0.02)');
      g.addColorStop(1, 'rgba(110,145,160,0.06)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return { r: 0.05, g: 0.06, b: 0.08, lum: 0 };
    }

    const clk = formatClock(st.clockStart, t, st.clockFrozen);
    let tint = { r: 0.55, g: 0.72, b: 0.85, lum: 0.55 };
    const isPortrait = h > w;

    // Status bar helper for phone/laptop/app
    function drawStatusBar(barH) {
      ctx.fillStyle = 'rgba(12,18,24,0.88)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillStyle = '#e7edf2';
      ctx.font = `bold ${Math.round(barH * 0.56)}px monospace`;
      ctx.textBaseline = 'middle';
      ctx.fillText(clk.hm, w * 0.04, barH * 0.52);

      // Signal bars or No Signal
      const sigX = w * 0.60;
      if (st.noSignal || st.signal <= 0) {
        ctx.fillStyle = '#ef5350';
        ctx.font = `bold ${Math.round(barH * 0.40)}px sans-serif`;
        ctx.fillText('NO SIG', w * 0.42, barH * 0.52);
      } else {
        for (let i = 0; i < 4; i++) {
          const bh = barH * (0.22 + i * 0.14);
          ctx.fillStyle = i < st.signal ? '#a9e8d2' : '#394a52';
          ctx.fillRect(sigX + i * barH * 0.24, barH * 0.78 - bh, barH * 0.16, bh);
        }
      }
      // Battery icon + percentage
      const bat = Math.max(0, Math.min(100, Math.round(st.battery)));
      const bx = w * 0.86, by = barH * 0.25, bw = w * 0.095, bh = barH * 0.5;
      ctx.strokeStyle = bat <= 15 ? '#ff5252' : '#dfe8ee';
      ctx.lineWidth = Math.max(2, barH * 0.06);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = bat <= 15 ? '#ff5252' : bat <= 30 ? '#ffca64' : '#7ae3a7';
      ctx.fillRect(bx + 3, by + 3, Math.max(2, (bw - 6) * bat / 100), bh - 6);
      ctx.fillStyle = '#dfe8ee';
      ctx.font = `bold ${Math.round(barH * 0.44)}px monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(bat + '%', bx - 6, barH * 0.52);
      ctx.textAlign = 'left';
    }

    if (st.mode === 'chat') {
      const barH = Math.round(h * 0.085);
      const headH = Math.round(h * 0.11);
      ctx.fillStyle = '#111920';
      ctx.fillRect(0, 0, w, h);
      drawStatusBar(barH);
      ctx.fillStyle = '#1a2a33';
      ctx.fillRect(0, barH, w, headH);
      ctx.fillStyle = '#f2e0b6';
      ctx.font = `bold ${Math.round(headH * 0.42)}px sans-serif`;
      ctx.fillText(st.title || 'Pesan Masuk', w * 0.06, barH + headH * 0.46);
      ctx.fillStyle = st.noSignal ? '#ef6a5b' : '#85d6b8';
      ctx.font = `${Math.round(headH * 0.28)}px sans-serif`;
      ctx.fillText(st.noSignal ? 'Tidak ada jaringan...' : 'terakhir dilihat 03.13', w * 0.06, barH + headH * 0.78);

      const visible = (st.messages || []).filter(m => (m.at ?? 0) <= t);
      let y = barH + headH + h * 0.04 - st.scroll * h * 0.4;
      const fontSize = Math.round((isPortrait ? w : h) * 0.056);
      ctx.font = `${fontSize}px sans-serif`;
      for (const msg of visible) {
        const me = !!msg.me;
        const text = String(msg.text || '');
        const maxW = w * 0.74;
        const words = text.split(' ');
        const lines = [];
        let line = '';
        for (const word of words) {
          const test = line ? line + ' ' + word : word;
          if (ctx.measureText(test).width > maxW - 24 && line) { lines.push(line); line = word; }
          else line = test;
        }
        if (line) lines.push(line);
        const bh = lines.length * (fontSize * 1.28) + fontSize * 1.2;
        const bw = Math.min(maxW, Math.max(...lines.map(l => ctx.measureText(l).width)) + 34);
        const bx = me ? w - bw - w * 0.05 : w * 0.05;
        ctx.fillStyle = me ? '#234b44' : '#222b36';
        ctx.beginPath();
        ctx.roundRect(bx, y, bw, bh, 14);
        ctx.fill();
        ctx.strokeStyle = me ? '#3c776b' : '#3a4959';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#f3f1e8';
        lines.forEach((l, li) => ctx.fillText(l, bx + 15, y + fontSize * 1.05 + li * fontSize * 1.28));
        ctx.fillStyle = '#9db4bc';
        ctx.font = `${Math.round(fontSize * 0.62)}px monospace`;
        ctx.fillText(msg.time || clk.hm, bx + bw - fontSize * 2.4, y + bh - fontSize * 0.35);
        ctx.font = `${fontSize}px sans-serif`;
        y += bh + h * 0.025;
      }
      tint = { r: 0.42, g: 0.72, b: 0.88, lum: 0.65 };
    } else if (st.mode === 'call') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#101c26');
      grad.addColorStop(1, '#26141a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      drawStatusBar(Math.round(h * 0.08));
      const pulse = 0.5 + 0.5 * Math.sin(t * 7);
      ctx.strokeStyle = `rgba(240,198,120,${0.25 + 0.5 * pulse})`;
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(w / 2, h * 0.36, w * (0.15 + i * 0.065 + pulse * 0.025), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#243542';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.36, w * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f7e5bc';
      ctx.textAlign = 'center';
      ctx.font = `bold ${Math.round(w * 0.075)}px sans-serif`;
      ctx.fillText(st.caller, w / 2, h * 0.58);
      ctx.fillStyle = st.callState === 'active' ? '#7ce8b4' : '#f29e74';
      ctx.font = `bold ${Math.round(w * 0.052)}px monospace`;
      ctx.fillText(st.callState === 'active' ? formatClock(0, t, false).hms : 'PANGGILAN MASUK...', w / 2, h * 0.65);
      // Answer / decline buttons
      ctx.fillStyle = '#c93c36';
      ctx.beginPath(); ctx.arc(w * 0.28, h * 0.82, w * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2d9d68';
      ctx.beginPath(); ctx.arc(w * 0.72, h * 0.82, w * 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'left';
      tint = { r: 0.78, g: 0.55, b: 0.45, lum: 0.7 };
    } else if (st.mode === 'news') {
      ctx.fillStyle = '#ece4d0';
      ctx.fillRect(0, 0, w, h);
      const barH = Math.round(h * 0.085);
      drawStatusBar(barH);
      ctx.fillStyle = '#6c1f1e';
      ctx.fillRect(0, barH, w, h * 0.1);
      ctx.fillStyle = '#fae7bc';
      ctx.font = `bold ${Math.round(h * 0.055)}px Georgia, serif`;
      ctx.fillText('ARSIP BERITA NUSANTARA', w * 0.05, barH + h * 0.068);
      const scrollY = st.scroll * h * 0.35;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, barH + h * 0.1, w, h); ctx.clip();
      ctx.fillStyle = '#1b1918';
      ctx.font = `bold ${Math.round((isPortrait ? w : h) * 0.068)}px Georgia, serif`;
      const words = st.headline.split(' ');
      let y = barH + h * 0.17 - scrollY, line = '';
      for (const word of words) {
        const test = line ? line + ' ' + word : word;
        if (ctx.measureText(test).width > w * 0.9 && line) { ctx.fillText(line, w * 0.05, y); y += h * 0.065; line = word; }
        else line = test;
      }
      if (line) { ctx.fillText(line, w * 0.05, y); y += h * 0.055; }
      // Atmospheric thumbnail box
      ctx.fillStyle = '#243138';
      ctx.fillRect(w * 0.05, y, w * 0.9, h * 0.27);
      ctx.fillStyle = '#8b4330';
      ctx.fillRect(w * 0.25, y + h * 0.08, w * 0.5, h * 0.19);
      ctx.fillStyle = '#f5ca6d';
      for (let i = 0; i < 4; i++) ctx.fillRect(w * (0.31 + i * 0.11), y + h * 0.13, w * 0.06, h * 0.07);
      y += h * 0.33;
      ctx.fillStyle = '#2d2825';
      ctx.font = `${Math.round((isPortrait ? w : h) * 0.044)}px Georgia, serif`;
      for (const part of st.body.match(/.{1,38}(\s|$)/g) || [st.body]) {
        ctx.fillText(part.trim(), w * 0.05, y);
        y += h * 0.052;
      }
      ctx.restore();
      tint = { r: 0.94, g: 0.88, b: 0.75, lum: 0.85 };
    } else if (st.mode === 'map') {
      ctx.fillStyle = '#142228';
      ctx.fillRect(0, 0, w, h);
      const barH = Math.round(h * 0.08);
      drawStatusBar(barH);
      // Contour grid
      ctx.strokeStyle = '#223a42';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        ctx.beginPath(); ctx.moveTo(0, barH + i * h * 0.1); ctx.lineTo(w, barH + i * h * 0.1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i * w * 0.12, barH); ctx.lineTo(i * w * 0.12, h); ctx.stroke();
      }
      // Winding route
      ctx.strokeStyle = '#4ad1b0';
      ctx.lineWidth = Math.max(5, w * 0.018);
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const u = i / 30;
        const rx = w * (0.5 + 0.2 * Math.sin(u * 5.2));
        const ry = h * (0.86 - u * 0.64);
        if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
      }
      ctx.stroke();
      // Current vehicle marker
      const mu = Math.max(0, Math.min(1, st.mapProgress));
      const mx = w * (0.5 + 0.2 * Math.sin(mu * 5.2));
      const my = h * (0.86 - mu * 0.64);
      ctx.fillStyle = 'rgba(74,209,176,0.28)';
      ctx.beginPath(); ctx.arc(mx, my, w * (0.045 + 0.02 * Math.sin(t * 6)), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b9ffec';
      ctx.beginPath(); ctx.arc(mx, my, w * 0.022, 0, Math.PI * 2); ctx.fill();
      // Destination pin
      const dx = w * (0.5 + 0.2 * Math.sin(5.2)), dy = h * 0.22;
      ctx.fillStyle = '#ef5350';
      ctx.beginPath(); ctx.arc(dx, dy, w * 0.028, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5dfb6';
      ctx.font = `bold ${Math.round(h * 0.045)}px sans-serif`;
      ctx.fillText(st.mapDestination, Math.min(w * 0.56, dx + 14), dy + 6);
      if (st.noSignal) {
        ctx.fillStyle = 'rgba(145,28,28,0.88)';
        ctx.fillRect(w * 0.08, h * 0.78, w * 0.84, h * 0.12);
        ctx.fillStyle = '#fff1d0';
        ctx.font = `bold ${Math.round(h * 0.045)}px monospace`;
        ctx.fillText('GPS TERPUTUS • SINYAL HILANG', w * 0.13, h * 0.855);
      }
      tint = { r: 0.35, g: 0.78, b: 0.72, lum: 0.6 };
    } else if (st.mode === 'cctv') {
      ctx.fillStyle = '#0c1412';
      ctx.fillRect(0, 0, w, h);
      // Night-vision corridor perspective
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.04, w * 0.5, h * 0.5, w * 0.65);
      grad.addColorStop(0, '#365448');
      grad.addColorStop(0.55, '#192b24');
      grad.addColorStop(1, '#080e0c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(130,210,170,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(w * 0.32, h * 0.26, w * 0.36, h * 0.44);
      for (const [x0, y0, x1, y1] of [[0, 0, w * 0.32, h * 0.26], [w, 0, w * 0.68, h * 0.26], [0, h, w * 0.32, h * 0.7], [w, h, w * 0.68, h * 0.7]]) {
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      // Optional ghostly silhouette on CCTV
      if (st.cctvFigure > 0.05) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, st.cctvFigure);
        ctx.fillStyle = '#050807';
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 0.44, w * 0.045, h * 0.075, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(w * 0.445, h * 0.5, w * 0.11, h * 0.22);
        ctx.fillStyle = '#d7ffe8';
        ctx.beginPath();
        ctx.arc(w * 0.482, h * 0.435, w * 0.008, 0, Math.PI * 2);
        ctx.arc(w * 0.518, h * 0.435, w * 0.008, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Scanlines + static grain
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 2);
      // REC dot & HUD
      const blink = Math.floor(t * 2) % 2 === 0;
      if (blink) {
        ctx.fillStyle = '#ff3d3d';
        ctx.beginPath(); ctx.arc(w * 0.07, h * 0.1, h * 0.028, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#c8f5dc';
      ctx.font = `bold ${Math.round(h * 0.065)}px monospace`;
      ctx.fillText('REC  ' + st.cctvLabel, w * 0.11, h * 0.12);
      ctx.fillText(clk.hms, w * 0.05, h * 0.92);
      if (st.cctvAlert) {
        ctx.fillStyle = blink ? '#ff4f4f' : '#ff9f43';
        ctx.fillText('GERAKAN TERDETEKSI', w * 0.52, h * 0.92);
      }
      tint = { r: 0.38, g: 0.78, b: 0.58, lum: 0.52 };
    } else if (st.mode === 'elevator') {
      ctx.fillStyle = '#181a1d';
      ctx.fillRect(0, 0, w, h);
      // Top LED floor display
      ctx.fillStyle = '#090a0c';
      ctx.fillRect(w * 0.12, h * 0.06, w * 0.76, h * 0.24);
      ctx.strokeStyle = '#5c5244';
      ctx.lineWidth = 4;
      ctx.strokeRect(w * 0.12, h * 0.06, w * 0.76, h * 0.24);
      ctx.fillStyle = '#ff5436';
      ctx.font = `bold ${Math.round(h * 0.15)}px monospace`;
      ctx.textAlign = 'center';
      const arrow = st.direction > 0 ? '▲ ' : st.direction < 0 ? '▼ ' : '';
      ctx.fillText(arrow + String(st.floor).padStart(2, '0'), w * 0.5, h * 0.23);
      // Floor button grid
      const buttons = cfg.buttons || [6, 5, 4, 3, 2, 1, 'G', 'B'];
      const cols = 2, rows = Math.ceil(buttons.length / 2);
      buttons.forEach((lbl, idx) => {
        const col = idx % cols, row = Math.floor(idx / cols);
        const bx = w * (0.31 + col * 0.38);
        const by = h * (0.4 + row * (0.52 / Math.max(1, rows)));
        const lit = st.litButtons.includes(lbl) || st.litButtons.includes(String(lbl));
        ctx.fillStyle = lit ? '#ffbe4f' : '#2a2d33';
        ctx.beginPath(); ctx.arc(bx, by, w * 0.11, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = lit ? '#fff0bd' : '#736c60';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = lit ? '#1e1612' : '#d5cfc2';
        ctx.font = `bold ${Math.round(w * 0.11)}px monospace`;
        ctx.fillText(String(lbl), bx, by + w * 0.04);
      });
      ctx.textAlign = 'left';
      tint = { r: 0.95, g: 0.45, b: 0.25, lum: 0.55 };
    } else if (st.mode === 'clock') {
      ctx.fillStyle = '#090a0d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2d3138';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      const red = cfg.color || '#ff3b2f';
      ctx.fillStyle = red;
      ctx.shadowColor = red;
      ctx.shadowBlur = 18;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `bold ${Math.round(h * 0.54)}px monospace`;
      const showColon = st.clockFrozen || Math.floor(t * 2) % 2 === 0;
      const str = (cfg.showSeconds ? clk.hms : clk.hm).replaceAll(':', showColon ? ':' : ' ');
      ctx.fillText(str, w * 0.5, h * 0.53);
      ctx.shadowBlur = 0;
      ctx.textAlign = 'left';
      tint = { r: 0.95, g: 0.26, b: 0.2, lum: 0.48 };
    } else if (st.mode === 'dashboard') {
      ctx.fillStyle = '#0d1b21';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#9cf5d8';
      ctx.font = `bold ${Math.round(h * 0.46)}px monospace`;
      ctx.fillText(String(Math.round(st.speed)).padStart(3, '0'), w * 0.08, h * 0.62);
      ctx.font = `bold ${Math.round(h * 0.16)}px monospace`;
      ctx.fillText('KM/H', w * 0.46, h * 0.6);
      // RPM bar
      const bars = 24;
      for (let i = 0; i < bars; i++) {
        ctx.fillStyle = i / bars > st.rpm ? '#233a3d' : i > 19 ? '#ef5638' : '#ffe399';
        ctx.fillRect(w * (0.06 + i * 0.036), h * 0.12, w * 0.025, h * 0.11);
      }
      ctx.fillStyle = '#f3dfaf';
      ctx.font = `bold ${Math.round(h * 0.16)}px monospace`;
      ctx.fillText(`${st.gear}   •   ${clk.hm}`, w * 0.08, h * 0.86);
      if (st.warning) {
        ctx.fillStyle = '#ff5244';
        ctx.fillText('! ' + st.warning, w * 0.55, h * 0.86);
      }
      tint = { r: 0.42, g: 0.88, b: 0.74, lum: 0.55 };
    } else if (st.mode === 'video' && !mediaEl) {
      // Procedural dark-noir video playback fallback (animated corridor footage with moving grain & timeline bar)
      ctx.fillStyle = '#0e151a';
      ctx.fillRect(0, 0, w, h);
      const pan = Math.sin(t * 1.4) * w * 0.08;
      const g = ctx.createRadialGradient(w * 0.5 + pan, h * 0.44, w * 0.03, w * 0.5 + pan, h * 0.44, w * 0.55);
      g.addColorStop(0, '#5a7068');
      g.addColorStop(0.55, '#1d2b2e');
      g.addColorStop(1, '#080c0f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Animated silhouette passing across video frame
      const sx = w * (0.28 + 0.44 * ((t * 0.25) % 1));
      ctx.fillStyle = '#07090b';
      ctx.beginPath(); ctx.ellipse(sx, h * 0.42, w * 0.04, h * 0.075, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(sx - w * 0.045, h * 0.48, w * 0.09, h * 0.26);
      // Video playback progress bar & timecode
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, h * 0.84, w, h * 0.16);
      ctx.fillStyle = '#3c4a52';
      ctx.fillRect(w * 0.06, h * 0.90, w * 0.88, h * 0.025);
      ctx.fillStyle = '#e85845';
      ctx.fillRect(w * 0.06, h * 0.90, w * 0.88 * Math.min(1, (t % 10) / 10), h * 0.025);
      ctx.fillStyle = '#f2e8cf';
      ctx.font = `bold ${Math.round(h * 0.055)}px monospace`;
      ctx.fillText('▶ REKAMAN_03.MP4   ' + formatClock(0, t, false).hms, w * 0.06, h * 0.88);
      tint = { r: 0.48, g: 0.65, b: 0.68, lum: 0.58 };
    } else if ((st.mode === 'photo' || st.mode === 'video') && mediaEl) {
      try {
        ctx.drawImage(mediaEl, 0, 0, w, h);
      } catch {
        ctx.fillStyle = '#18242b';
        ctx.fillRect(0, 0, w, h);
      }
      tint = { r: 0.75, g: 0.75, b: 0.75, lum: 0.6 };
    } else {
      // Generic app / photo illustration fallback
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#13242c');
      grad.addColorStop(1, '#0c151a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const barH = Math.round(h * 0.085);
      drawStatusBar(barH);
      ctx.fillStyle = '#f3dfaf';
      ctx.font = `bold ${Math.round(h * 0.07)}px sans-serif`;
      ctx.fillText(st.title, w * 0.06, barH + h * 0.1);
      ctx.fillStyle = '#b4d6ce';
      ctx.font = `${Math.round(h * 0.048)}px sans-serif`;
      ctx.fillText(st.headline, w * 0.06, barH + h * 0.22);
      ctx.fillStyle = '#8fa9b0';
      ctx.font = `${Math.round(h * 0.038)}px sans-serif`;
      ctx.fillText(st.body.slice(0, 48), w * 0.06, barH + h * 0.32);
      tint = { r: 0.45, g: 0.72, b: 0.82, lum: 0.58 };
    }

    // Notification banner overlay
    if (st.notification) {
      const nh = h * 0.14;
      ctx.fillStyle = 'rgba(20,26,33,0.95)';
      ctx.beginPath();
      ctx.roundRect(w * 0.04, h * 0.095, w * 0.92, nh, 12);
      ctx.fill();
      ctx.strokeStyle = '#f4c76b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#f4c76b';
      ctx.font = `bold ${Math.round(nh * 0.32)}px sans-serif`;
      ctx.fillText(st.notification.title || 'NOTIFIKASI', w * 0.08, h * 0.14);
      ctx.fillStyle = '#f4f0e6';
      ctx.font = `${Math.round(nh * 0.3)}px sans-serif`;
      ctx.fillText(st.notification.text || '', w * 0.08, h * 0.195);
    }

    // Touch ripple feedback
    if (st.activeTouch) {
      const tx = st.activeTouch.x * w, ty = st.activeTouch.y * h, u = st.activeTouch.u;
      ctx.strokeStyle = `rgba(255,235,175,${1 - u})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(tx, ty, w * (0.02 + u * 0.09), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Glitch distortion
    if (st.glitch > 0.01) {
      const amt = Math.min(1, st.glitch);
      const bands = Math.ceil(4 + amt * 14);
      for (let i = 0; i < bands; i++) {
        const y = hash(Math.floor(t * 24) + i * 13.7) * h;
        const bh = 3 + hash(i * 9.3 + t) * (h * 0.07 * amt);
        const shift = (hash(i * 5.1 + Math.floor(t * 30)) - 0.5) * w * 0.22 * amt;
        ctx.fillStyle = i % 2 ? `rgba(255,60,90,${0.32 * amt})` : `rgba(80,255,220,${0.28 * amt})`;
        ctx.fillRect(shift, y, w, bh);
      }
      if (amt > 0.45) {
        ctx.fillStyle = `rgba(255,255,255,${0.18 * amt})`;
        for (let k = 0; k < 60; k++) {
          ctx.fillRect(hash(k + t * 50) * w, hash(k * 3 + t * 31) * h, 8, 3);
        }
      }
    }

    // Power fade
    if (st.power < 0.99) {
      ctx.fillStyle = `rgba(5,7,9,${1 - st.power})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
    return {
      r: tint.r,
      g: tint.g,
      b: tint.b,
      lum: tint.lum * st.power * st.brightness
    };
  }

  // Expose reusable painter for Vehicle Interior dashboards too
  window.paintNocturneScreen = paintScreen;

  const hasPhys = typeof T.MeshPhysicalMaterial === 'function';
  const aoC = document.createElement('canvas'); aoC.width = aoC.height = 64;
  const aox = aoC.getContext('2d');
  const aog = aox.createRadialGradient(32, 32, 4, 32, 32, 30);
  aog.addColorStop(0, 'rgba(4,3,8,0.78)'); aog.addColorStop(1, 'rgba(4,3,8,0)');
  aox.fillStyle = aog; aox.fillRect(0, 0, 64, 64);
  const aoMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(aoC), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });

  function makeInkMesh(geo, color, matOpts = {}) {
    const mat = hasPhys
      ? new T.MeshPhysicalMaterial({
          color, metalness: matOpts.metalness ?? 0.45, roughness: matOpts.roughness ?? 0.24,
          clearcoat: 0.65, clearcoatRoughness: 0.14, envMapIntensity: 1.05, side: T.DoubleSide, ...matOpts
        })
      : new T.MeshPhongMaterial({ color, shininess: 24, side: T.DoubleSide, ...matOpts });
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const edges = new T.EdgesGeometry(geo, 30);
    mesh.add(new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0x15121a, transparent: true, opacity: 0.78 })));
    return mesh;
  }

  function buildDeviceRig(cfg) {
    const type = cfg.device || 'smartphone';
    const root = new T.Group();
    root.name = 'device_' + (cfg.key || type);
    const canvas = document.createElement('canvas');
    const portrait = type === 'smartphone' || type === 'elevator';
    canvas.width = cfg.resW || (portrait ? 384 : 512);
    canvas.height = cfg.resH || (portrait ? 640 : 320);
    const ctx = canvas.getContext('2d');
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const screenMat = new T.MeshBasicMaterial({ map: tex });
    const bodyCol = cfg.bodyColor || (type === 'elevator' ? 0x3b3d42 : 0x16191f);
    const trimCol = 0x2c3038;

    let sw = 0.08, sh = 0.15, screenMesh, lidPivot = null, touchAnchor = new T.Vector3(0, 0, 0.02);

    if (type === 'smartphone') {
      sw = cfg.screenWidth || 0.082; sh = cfg.screenHeight || 0.155;
      const body = makeInkMesh(new T.BoxGeometry(sw + 0.014, sh + 0.022, 0.014), bodyCol);
      root.add(body);
      screenMesh = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screenMesh.position.z = 0.0085;
      root.add(screenMesh);
      touchAnchor.set(0, -sh * 0.1, 0.015);
    } else if (type === 'laptop') {
      sw = cfg.screenWidth || 0.34; sh = cfg.screenHeight || 0.21;
      const base = makeInkMesh(new T.BoxGeometry(sw + 0.03, 0.018, sh + 0.03), bodyCol);
      base.position.set(0, 0.009, 0);
      root.add(base);
      const keys = makeInkMesh(new T.BoxGeometry(sw * 0.88, 0.004, sh * 0.56), 0x16191f);
      keys.position.set(0, 0.02, -sh * 0.08);
      root.add(keys);
      lidPivot = new T.Group();
      lidPivot.position.set(0, 0.018, -(sh + 0.03) / 2);
      const lid = makeInkMesh(new T.BoxGeometry(sw + 0.03, sh + 0.024, 0.012), bodyCol);
      lid.position.set(0, (sh + 0.024) / 2, 0.006);
      lidPivot.add(lid);
      screenMesh = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screenMesh.position.set(0, (sh + 0.024) / 2, 0.0135);
      lidPivot.add(screenMesh);
      root.add(lidPivot);
      touchAnchor.set(0, 0.03, 0.02);
    } else if (type === 'monitor' || type === 'tv' || type === 'cctv') {
      sw = cfg.screenWidth || (type === 'tv' ? 0.96 : type === 'cctv' ? 0.56 : 0.52);
      sh = cfg.screenHeight || sw * 0.58;
      const depth = type === 'tv' ? 0.08 : 0.05;
      const standH = type === 'tv' ? 0.12 : 0.14;
      const base = makeInkMesh(new T.BoxGeometry(sw * 0.42, 0.02, 0.18), trimCol);
      base.position.y = 0.01;
      root.add(base);
      const standAO = new T.Mesh(new T.PlaneGeometry(sw * 0.62, 0.30), aoMat);
      standAO.rotation.x = -Math.PI / 2; standAO.position.y = 0.004;
      root.add(standAO);
      const neck = makeInkMesh(new T.BoxGeometry(0.06, standH, 0.05), trimCol);
      neck.position.set(0, standH / 2 + 0.01, -0.02);
      root.add(neck);
      const frame = makeInkMesh(new T.BoxGeometry(sw + 0.06, sh + 0.06, depth), bodyCol);
      frame.position.set(0, standH + sh / 2 + 0.02, 0);
      root.add(frame);
      screenMesh = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screenMesh.position.set(0, standH + sh / 2 + 0.02, depth / 2 + 0.004);
      root.add(screenMesh);
      touchAnchor.set(0, standH + sh / 2, depth / 2 + 0.02);
    } else if (type === 'elevator') {
      sw = cfg.screenWidth || 0.22; sh = cfg.screenHeight || 0.42;
      const plate = makeInkMesh(new T.BoxGeometry(sw + 0.04, sh + 0.05, 0.03), 0x6b675c);
      root.add(plate);
      screenMesh = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screenMesh.position.z = 0.017;
      root.add(screenMesh);
      touchAnchor.set(0, -sh * 0.12, 0.025);
    } else {
      // Digital clock or standalone dashboard module
      sw = cfg.screenWidth || 0.38; sh = cfg.screenHeight || 0.16;
      const box = makeInkMesh(new T.BoxGeometry(sw + 0.04, sh + 0.04, 0.06), bodyCol);
      root.add(box);
      screenMesh = new T.Mesh(new T.PlaneGeometry(sw, sh), screenMat);
      screenMesh.position.z = 0.032;
      root.add(screenMesh);
    }

    // Dynamic PointLight radiating from screen onto nearby faces & surroundings
    const emitRange = cfg.emitRange ?? (type === 'tv' ? 4.2 : type === 'laptop' || type === 'monitor' ? 2.8 : 1.9);
    const emitScale = cfg.emitIntensity ?? (type === 'tv' ? 1.8 : type === 'smartphone' ? 1.25 : 1.4);
    const glow = new T.PointLight(0x88ccff, 0, emitRange, 1.8);
    if (screenMesh) {
      const lp = screenMesh.position.clone();
      lp.z += 0.09;
      (lidPivot || root).add(glow);
      glow.position.copy(lp);
    } else {
      root.add(glow);
    }

    const scale = cfg.scale ?? 1;
    root.scale.setScalar(scale);
    const x = cfg.x ?? 0, z = cfg.z ?? 0;
    const baseY = cfg.y ?? (ground ? ground(x, z) : 0);
    root.position.set(x, baseY, z);
    root.rotation.set(cfg.pitch || 0, cfg.yaw || 0, cfg.roll || 0);
    scene.add(root);

    let mediaEl = null;
    if (cfg.imageDataUrl) {
      mediaEl = new Image();
      mediaEl.src = cfg.imageDataUrl;
    }

    const rig = {
      key: cfg.key || ('screen_' + window.deviceScreens.size),
      type,
      root,
      canvas,
      ctx,
      tex,
      lidPivot,
      glow,
      touchAnchor,
      cfg,
      lastState: null,
      update(t) {
        const st = evalState(cfg, t);
        rig.lastState = st;
        if (lidPivot) {
          // lidAngle: 0 = closed (Math.PI/2), 1.82 rad = open (~104 deg)
          lidPivot.rotation.x = Math.PI / 2 - st.lidAngle;
        }
        const info = paintScreen(ctx, canvas.width, canvas.height, cfg, st, t, mediaEl);
        tex.needsUpdate = true;
        glow.color.setRGB(info.r, info.g, info.b);
        glow.intensity = info.lum * emitScale;
      },
      worldAnchor(localOffset) {
        root.updateMatrixWorld(true);
        const v = (localOffset ? new T.Vector3(...localOffset) : touchAnchor.clone());
        return v.applyMatrix4(root.matrixWorld);
      }
    };
    window.deviceScreens.set(rig.key, rig);
    window.screenTracks.push(t => rig.update(t));
    rig.update(0);
    return rig;
  }

  for (const cfg of (shot.screens || [])) buildDeviceRig(cfg);
}
