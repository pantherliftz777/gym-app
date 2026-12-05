/* FitFuel Social PR Card & Data Export Engine */
(function() {
  'use strict';

  const _recentDownloads = new Map();
  let _activePRDownload = false;

  const PR_THEMES = {
    'midnight-gold': {
      label: 'Midnight Gold',
      bgTop: '#060913',
      bgBottom: '#0d1526',
      glowA: 'rgba(245, 158, 11, 0.34)',
      glowB: 'rgba(56, 189, 248, 0.28)',
      accent: '#fbbf24',
      accentSoft: 'rgba(251, 191, 36, 0.16)',
      accentBorder: 'rgba(251, 191, 36, 0.55)',
      secondary: '#38bdf8',
      cardBg: 'rgba(15, 23, 42, 0.80)',
      tileBg: 'rgba(15, 23, 42, 0.72)'
    },
    'cyber-emerald': {
      label: 'Cyber Emerald',
      bgTop: '#04120e',
      bgBottom: '#0a1f1c',
      glowA: 'rgba(16, 185, 129, 0.36)',
      glowB: 'rgba(34, 211, 238, 0.26)',
      accent: '#10b981',
      accentSoft: 'rgba(16, 185, 129, 0.16)',
      accentBorder: 'rgba(52, 211, 153, 0.55)',
      secondary: '#22d3ee',
      cardBg: 'rgba(8, 28, 24, 0.82)',
      tileBg: 'rgba(12, 36, 31, 0.74)'
    },
    'solar-flame': {
      label: 'Solar Flame',
      bgTop: '#12070d',
      bgBottom: '#1e1024',
      glowA: 'rgba(244, 63, 94, 0.36)',
      glowB: 'rgba(251, 146, 60, 0.28)',
      accent: '#fb7185',
      accentSoft: 'rgba(244, 63, 94, 0.16)',
      accentBorder: 'rgba(251, 113, 133, 0.55)',
      secondary: '#fb923c',
      cardBg: 'rgba(24, 14, 28, 0.82)',
      tileBg: 'rgba(34, 18, 36, 0.72)'
    }
  };

  function readStoreJson(primaryKey, legacyKey, fallback) {
    try {
      const rawPrimary = localStorage.getItem(primaryKey);
      if (rawPrimary) return JSON.parse(rawPrimary);
      if (legacyKey) {
        const rawLegacy = localStorage.getItem(legacyKey);
        if (rawLegacy) return JSON.parse(rawLegacy);
      }
    } catch (e) {}
    return fallback;
  }

  function triggerSingleBlobDownload(blob, fileName) {
    if (!blob || !fileName) return false;
    const now = Date.now();
    const lastTs = _recentDownloads.get(fileName) || 0;
    if (now - lastTs < 1200) {
      return false;
    }
    _recentDownloads.set(fileName, now);

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { document.body.removeChild(a); } catch (e) {}
      URL.revokeObjectURL(url);
    }, 350);
    return true;
  }

  function downloadFile(content, fileName, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    return triggerSingleBlobDownload(blob, fileName);
  }

  function normalizeWorkoutsList() {
    const raw = readStoreJson('ff_workoutsDone', 'fitfuel_workouts', []);
    return Array.isArray(raw) ? raw : [];
  }

  function normalizeFoodEntries() {
    const logObj = readStoreJson('ff_log', 'fitfuel_food_log', {});
    if (Array.isArray(logObj)) return logObj;
    const entries = [];
    if (logObj && typeof logObj === 'object') {
      for (const [dateKey, dayData] of Object.entries(logObj)) {
        if (Array.isArray(dayData)) {
          dayData.forEach(item => entries.push({ date: dateKey, ...item }));
        } else if (dayData && typeof dayData === 'object') {
          for (const [mealName, mealList] of Object.entries(dayData)) {
            if (Array.isArray(mealList)) {
              mealList.forEach(item => entries.push({ date: dateKey, meal: mealName, ...item }));
            }
          }
        }
      }
    }
    return entries;
  }

  // 1. Export Workouts CSV
  function exportWorkoutsCSV() {
    const workouts = normalizeWorkoutsList();
    const headers = ['Date', 'Routine', 'Focus', 'Duration_Min', 'Exercise', 'Sets', 'Reps', 'Weight_KG', 'Volume_KG'];
    const rows = [headers.join(',')];

    for (const w of workouts) {
      const d = w.date || new Date().toISOString().slice(0, 10);
      const routine = `"${String(w.name || w.title || w.focus || 'Workout Session').replace(/"/g, '""')}"`;
      const focus = `"${String(w.focus || 'Strength').replace(/"/g, '""')}"`;
      const dur = Number(w.duration || w.mins || 45);
      const moves = Array.isArray(w.moves) ? w.moves : (Array.isArray(w.exercises) ? w.exercises : null);
      if (moves && moves.length) {
        for (const ex of moves) {
          const name = `"${String(ex.name || ex.title || 'Exercise').replace(/"/g, '""')}"`;
          const sets = Number(ex.sets || 3) || 3;
          const reps = Number(ex.reps || 10) || 10;
          const weight = Number(ex.weight || ex.weightKg || 0) || 0;
          const vol = Math.round(sets * reps * weight);
          rows.push([d, routine, focus, dur, name, sets, reps, weight, vol].join(','));
        }
      } else {
        const sets = Number(w.sets || 12) || 12;
        const vol = Number(w.volume || 0) || 0;
        rows.push([d, routine, focus, dur, '"Completed Routine"', sets, 10, 0, vol].join(','));
      }
    }

    const csvStr = rows.join('\r\n');
    const today = new Date().toISOString().slice(0, 10);
    if (downloadFile(csvStr, `fitfuel-workouts-${today}.csv`, 'text/csv;charset=utf-8;')) {
      if (typeof window.toast === 'function') window.toast('Workouts history exported to CSV!');
    }
  }

  // 2. Export Nutrition CSV
  function exportNutritionCSV() {
    const logs = normalizeFoodEntries();
    const headers = ['Date', 'Meal_Type', 'Food_Item', 'Calories_kcal', 'Protein_g', 'Carbs_g', 'Fats_g'];
    const rows = [headers.join(',')];

    for (const item of logs) {
      const d = item.date || new Date().toISOString().slice(0, 10);
      const meal = `"${String(item.meal || 'Meal').replace(/"/g, '""')}"`;
      const name = `"${String(item.name || 'Food').replace(/"/g, '""')}"`;
      const cal = Math.round(Number(item.k ?? item.calories ?? 0) || 0);
      const p = Math.round(Number(item.p ?? item.protein ?? 0) || 0);
      const c = Math.round(Number(item.c ?? item.carbs ?? 0) || 0);
      const f = Math.round(Number(item.f ?? item.fat ?? item.fats ?? 0) || 0);
      rows.push([d, meal, name, cal, p, c, f].join(','));
    }

    const csvStr = rows.join('\r\n');
    const today = new Date().toISOString().slice(0, 10);
    if (downloadFile(csvStr, `fitfuel-nutrition-${today}.csv`, 'text/csv;charset=utf-8;')) {
      if (typeof window.toast === 'function') window.toast('Nutrition history exported to CSV!');
    }
  }

  // 3. Export Full JSON Backup
  function exportFullBackupJSON() {
    const backup = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      user: {
        name: (readStoreJson('ff_profile', null, {}) || {}).name || localStorage.getItem('fitfuel_username') || 'FitFuel Athlete',
        theme: localStorage.getItem('fitfuel_theme') || 'dark'
      },
      data: {
        profile: readStoreJson('ff_profile', 'fitfuel_profile', {}),
        workouts: normalizeWorkoutsList(),
        foodLog: readStoreJson('ff_log', 'fitfuel_food_log', {}),
        customFoods: readStoreJson('ff_custom', 'fitfuel_custom_foods', []),
        waterHistory: readStoreJson('ff_water', 'fitfuel_water_history', {}),
        weightHistory: readStoreJson('ff_weights', 'fitfuel_weights', []),
        streak: readStoreJson('ff_streakTracker', null, {})
      }
    };

    const jsonStr = JSON.stringify(backup, null, 2);
    const today = new Date().toISOString().slice(0, 10);
    if (downloadFile(jsonStr, `fitfuel-full-backup-${today}.json`, 'application/json;charset=utf-8;')) {
      if (typeof window.toast === 'function') window.toast('Full data backup exported to JSON!');
    }
  }

  function fitTextToWidth(ctx, text, maxWidth, fontWeight, initialPx, fontFamily) {
    let size = initialPx;
    while (size > 20) {
      ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
      if (ctx.measureText(text).width <= maxWidth) return size;
      size -= 2;
    }
    return size;
  }

  function drawTrophyVector(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Cup bowl
    ctx.beginPath();
    ctx.moveTo(-16, -14);
    ctx.lineTo(16, -14);
    ctx.bezierCurveTo(16, 4, 9, 12, 0, 14);
    ctx.bezierCurveTo(-9, 12, -16, 4, -16, -14);
    ctx.closePath();
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();

    // Handles
    ctx.beginPath();
    ctx.moveTo(-16, -10);
    ctx.bezierCurveTo(-24, -10, -24, 2, -13, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(16, -10);
    ctx.bezierCurveTo(24, -10, 24, 2, 13, 3);
    ctx.stroke();

    // Stem & Base
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, 22);
    ctx.moveTo(-10, 22);
    ctx.lineTo(10, 22);
    ctx.stroke();

    ctx.restore();
  }

  function drawBoltVector(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.lineTo(-10, 2);
    ctx.lineTo(-1, 2);
    ctx.lineTo(-3, 12);
    ctx.lineTo(10, -2);
    ctx.lineTo(1, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawGpsRouteWatermark(ctx, x, y, w, h, coords, accentColor, secondaryColor) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 34);
    ctx.clip();

    const pad = 46;
    const rx = x + pad;
    const ry = y + 26;
    const rw = w - pad * 2;
    const rh = h - 52;

    let points = [];
    if (Array.isArray(coords) && coords.length >= 2) {
      let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
      coords.forEach(c => {
        const lat = Number(c.lat);
        const lng = Number(c.lng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
          if (lng < minLng) minLng = lng;
          if (lng > maxLng) maxLng = lng;
        }
      });
      const latSpan = Math.max(0.0005, maxLat - minLat);
      const lngSpan = Math.max(0.0005, maxLng - minLng);
      points = coords.map(c => ({
        px: rx + ((Number(c.lng) - minLng) / lngSpan) * rw,
        py: ry + rh - ((Number(c.lat) - minLat) / latSpan) * rh
      }));
    } else {
      // Sleek stylized outdoor run loop trail when synthetic/static session has <2 coords
      points = [
        { px: rx + rw * 0.08, py: ry + rh * 0.72 },
        { px: rx + rw * 0.24, py: ry + rh * 0.34 },
        { px: rx + rw * 0.44, py: ry + rh * 0.56 },
        { px: rx + rw * 0.65, py: ry + rh * 0.20 },
        { px: rx + rw * 0.84, py: ry + rh * 0.45 },
        { px: rx + rw * 0.92, py: ry + rh * 0.26 }
      ];
    }

    // Outer glow stroke
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = secondaryColor || '#38bdf8';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.px, p.py) : ctx.lineTo(p.px, p.py)));
    ctx.stroke();

    // Inner crisp route trace
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = accentColor || '#fbbf24';
    ctx.lineWidth = 5;
    ctx.beginPath();
    points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.px, p.py) : ctx.lineTo(p.px, p.py)));
    ctx.stroke();

    // Start & Finish markers
    const first = points[0];
    const last = points[points.length - 1];
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(first.px, first.py, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = accentColor || '#fbbf24';
    ctx.beginPath(); ctx.arc(last.px, last.py, 10, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  // 4. Generate High-Craft 1080x1920 Athlete PR Story Card
  async function generatePRStoryCard(stats = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');

    const themeKey = PR_THEMES[stats.theme] ? stats.theme : 'midnight-gold';
    const T = PR_THEMES[themeKey];
    const FF_FONT = '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif';

    const category = ['workout', 'gps', 'nutrition', 'progress'].includes(stats.category) ? stats.category : 'workout';
    const profile = readStoreJson('ff_profile', null, {}) || {};
    const workouts = normalizeWorkoutsList();
    const streakObj = readStoreJson('ff_streakTracker', null, {});

    const athleteName = String(stats.name || profile.name || localStorage.getItem('fitfuel_username') || 'FitFuel Athlete').trim();
    const initials = athleteName.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'FF';
    const workoutTitle = String(stats.workoutTitle || (workouts[0] && (workouts[0].focus || workouts[0].name)) || 'STRENGTH & HYPERTROPHY').toUpperCase();
    const volume = String(stats.volume || '8,420 KG').toUpperCase();
    const sets = String(stats.sets || '18 SETS').toUpperCase();
    const calories = String(stats.calories || '540 KCAL').toUpperCase();
    const streakDays = Number(stats.streak ?? streakObj.currentStreak ?? 7) || 7;
    const prText = String(stats.pr || 'BENCH PRESS · 105 KG').toUpperCase();
    const highlights = Array.isArray(stats.highlights) && stats.highlights.length
      ? stats.highlights.slice(0, 3)
      : (category === 'gps'
          ? ['Outdoor GPS Verified', 'Route Split Pace', 'Cardio Endurance']
          : category === 'nutrition'
            ? ['Macro Target Hit', 'Clean Fuel Ratio', 'Hydration Logged']
            : category === 'progress'
              ? ['Streak Consistency', 'Body Recomp', 'Verified Check-In']
              : ['Progressive Overload', 'Peak Power Output', 'Form Verified']);
    const dateStr = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();

    // 1. Studio Deep Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 1080, 1920);
    bgGrad.addColorStop(0, T.bgTop);
    bgGrad.addColorStop(1, T.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1080, 1920);

    // Subtle Precision Grid Overlay
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= 1080; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 1920);
      ctx.stroke();
    }
    for (let y = 0; y <= 1920; y += 72) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1080, y);
      ctx.stroke();
    }
    ctx.restore();

    // Ambient Kinetic Glows
    const radA = ctx.createRadialGradient(220, 380, 30, 220, 380, 620);
    radA.addColorStop(0, T.glowA);
    radA.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radA;
    ctx.fillRect(0, 0, 1080, 1200);

    const radB = ctx.createRadialGradient(880, 1480, 40, 880, 1480, 680);
    radB.addColorStop(0, T.glowB);
    radB.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radB;
    ctx.fillRect(0, 720, 1080, 1200);

    // 2. Main Glass Athlete Container
    const cardX = 76;
    const cardY = 148;
    const cardW = 928;
    const cardH = 1624;
    const cardR = 46;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 70;
    ctx.shadowOffsetY = 26;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.fillStyle = T.cardBg;
    ctx.fill();
    ctx.restore();

    // Gradient Border Stroke + Specular Sheen
    ctx.save();
    const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    borderGrad.addColorStop(0, T.accentBorder);
    borderGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.16)');
    borderGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 3;
    ctx.stroke();

    const topSheen = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
    topSheen.addColorStop(0, 'rgba(255, 255, 255, 0)');
    topSheen.addColorStop(0.5, 'rgba(255, 255, 255, 0.8)');
    topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = topSheen;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cardX + cardR, cardY + 1);
    ctx.lineTo(cardX + cardW - cardR, cardY + 1);
    ctx.stroke();
    ctx.restore();

    // 3. Header Bar inside Card (Brand Crest + Verified Badge)
    const padX = cardX + 56;
    const hdrY = cardY + 86;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, hdrY - 26, 48, 48, 14);
    ctx.fillStyle = T.accentSoft;
    ctx.fill();
    ctx.strokeStyle = T.accentBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawBoltVector(ctx, padX + 24, hdrY - 2, 24, T.accent);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = `800 26px ${FF_FONT}`;
    ctx.fillText('FITFUEL CLUB', padX + 66, hdrY - 2);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 20px ${FF_FONT}`;
    ctx.fillText(dateStr, padX + 66, hdrY + 24);

    // Verified PR Pill on Right
    const pillW = 248;
    const pillH = 48;
    const pillX = cardX + cardW - 56 - pillW;
    const pillY = hdrY - 26;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 24);
    ctx.fillStyle = T.accentSoft;
    ctx.fill();
    ctx.strokeStyle = T.accentBorder;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = T.accent;
    ctx.font = `800 20px ${FF_FONT}`;
    ctx.fillText('VERIFIED PR LOG', pillX + pillW / 2, pillY + 31);
    ctx.restore();

    // Hairline divider
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, cardY + 158);
    ctx.lineTo(cardX + cardW - 56, cardY + 158);
    ctx.stroke();
    ctx.restore();

    // 4. Athlete Identity Strip
    const idY = cardY + 248;
    ctx.save();
    ctx.beginPath();
    ctx.arc(padX + 46, idY - 12, 46, 0, Math.PI * 2);
    ctx.fillStyle = T.accentSoft;
    ctx.fill();
    ctx.strokeStyle = T.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 32px ${FF_FONT}`;
    ctx.fillText(initials, padX + 46, idY - 1);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 20px ${FF_FONT}`;
    ctx.fillText('ATHLETE PERFORMANCE REPORT', padX + 112, idY - 26);

    const nameSize = fitTextToWidth(ctx, athleteName, 470, '800', 46, FF_FONT);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${nameSize}px ${FF_FONT}`;
    ctx.fillText(athleteName, padX + 112, idY + 22);

    // Streak chip right aligned
    const sChipW = 190;
    const sChipX = cardX + cardW - 56 - sChipW;
    ctx.beginPath();
    ctx.roundRect(sChipX, idY - 40, sChipW, 56, 16);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = T.secondary;
    ctx.font = `800 24px ${FF_FONT}`;
    ctx.fillText(`${streakDays}D STREAK`, sChipX + sChipW / 2, idY - 3);
    ctx.restore();

    // 5. HERO PR SHOWCASE BANNER
    const heroX = padX;
    const heroY = cardY + 338;
    const heroW = cardW - 112;
    const heroH = 420;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(heroX, heroY, heroW, heroH, 34);
    const heroGrad = ctx.createLinearGradient(heroX, heroY, heroX + heroW, heroY + heroH);
    heroGrad.addColorStop(0, T.accentSoft);
    heroGrad.addColorStop(1, 'rgba(15, 23, 42, 0.90)');
    ctx.fillStyle = heroGrad;
    ctx.fill();
    ctx.strokeStyle = T.accentBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    if (category === 'gps') {
      drawGpsRouteWatermark(ctx, heroX, heroY, heroW, heroH, stats.routeCoords, T.accent, T.secondary);
    }

    // Trophy crest + Eyebrow
    drawTrophyVector(ctx, 540, heroY + 86, 1.9, T.accent);

    const eyebrowMap = {
      workout: 'NEW PERSONAL RECORD UNLOCKED',
      gps: 'LIVE GPS ACTIVITY PR UNLOCKED',
      nutrition: 'DAILY NUTRITION & MACRO PR',
      progress: 'BODY & CONSISTENCY MILESTONE'
    };
    ctx.textAlign = 'center';
    ctx.fillStyle = T.accent;
    ctx.font = `800 24px ${FF_FONT}`;
    ctx.fillText(eyebrowMap[category] || eyebrowMap.workout, 540, heroY + 178);

    // Huge dynamic PR Headline (cleanly scaled to fit card width)
    const prDisplay = prText.replace(/^NEW\s+1RM\s+PR:\s*/i, '');
    const prSize = fitTextToWidth(ctx, prDisplay, heroW - 80, '900', 62, FF_FONT);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${prSize}px ${FF_FONT}`;
    ctx.fillText(prDisplay, 540, heroY + 266);

    // Session focus sub-badge inside Hero Banner
    const focusChipW = Math.min(heroW - 120, Math.max(360, workoutTitle.length * 18 + 90));
    const focusChipX = (1080 - focusChipW) / 2;
    ctx.beginPath();
    ctx.roundRect(focusChipX, heroY + 314, focusChipW, 56, 28);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 22px ${FF_FONT}`;
    ctx.fillText(workoutTitle, 540, heroY + 350);
    ctx.restore();

    // 6. 2x2 TELEMETRY BENTO GRID
    const gridY = heroY + heroH + 46;
    const tileW = (heroW - 28) / 2;
    const tileH = 230;

    const tiles = Array.isArray(stats.tiles) && stats.tiles.length === 4
      ? stats.tiles
      : [
          { label: 'SESSION VOLUME', value: volume, color: T.secondary },
          { label: 'SETS COMPLETED', value: sets, color: T.accent },
          { label: 'ACTIVE BURN', value: calories, color: '#fb923c' },
          { label: 'READINESS INDEX', value: 'PEAK FORM', color: '#34d399' }
        ];

    drawMetricTile(ctx, heroX, gridY, tileW, tileH, tiles[0].label, tiles[0].value, tiles[0].color || T.secondary, T.tileBg, FF_FONT);
    drawMetricTile(ctx, heroX + tileW + 28, gridY, tileW, tileH, tiles[1].label, tiles[1].value, tiles[1].color || T.accent, T.tileBg, FF_FONT);
    drawMetricTile(ctx, heroX, gridY + tileH + 28, tileW, tileH, tiles[2].label, tiles[2].value, tiles[2].color || '#fb923c', T.tileBg, FF_FONT);
    drawMetricTile(ctx, heroX + tileW + 28, gridY + tileH + 28, tileW, tileH, tiles[3].label, tiles[3].value, tiles[3].color || '#34d399', T.tileBg, FF_FONT);

    // 7. Highlight Exercise Pills Strip
    const pillRowY = gridY + (tileH * 2) + 84;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 20px ${FF_FONT}`;
    ctx.fillText('SESSION HIGHLIGHTS', 540, pillRowY);

    const chipCount = highlights.length;
    const gap = 16;
    const totalChipW = heroW;
    const eachChipW = (totalChipW - gap * (chipCount - 1)) / chipCount;
    highlights.forEach((hLabel, idx) => {
      const cx = heroX + idx * (eachChipW + gap);
      const cy = pillRowY + 26;
      ctx.beginPath();
      ctx.roundRect(cx, cy, eachChipW, 64, 18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const lbl = String(hLabel).toUpperCase();
      const fSize = fitTextToWidth(ctx, lbl, eachChipW - 24, '700', 21, FF_FONT);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${fSize}px ${FF_FONT}`;
      ctx.fillText(lbl, cx + eachChipW / 2, cy + 40);
    });
    ctx.restore();

    // 8. Footer Seal & Motto
    const footY = cardY + cardH - 110;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX, footY - 36);
    ctx.lineTo(cardX + cardW - 56, footY - 36);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `italic 600 25px ${FF_FONT}`;
    ctx.fillText('"DISCIPLINE COMPOUNDS DAILY."', 540, footY + 10);

    ctx.fillStyle = T.accent;
    ctx.font = `800 22px ${FF_FONT}`;
    ctx.fillText('FITFUEL ATHLETIC OS  ·  SHARED PR MILESTONE', 540, footY + 56);
    ctx.restore();

    return canvas;
  }

  function drawMetricTile(ctx, x, y, w, h, label, value, accentColor, bgColor, fontFamily) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 26);
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Left vertical accent pill
    ctx.beginPath();
    ctx.roundRect(x + 24, y + 36, 7, 46, 4);
    ctx.fillStyle = accentColor;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 21px ${fontFamily}`;
    ctx.fillText(label, x + 46, y + 66);

    const valText = String(value);
    const valSize = fitTextToWidth(ctx, valText, w - 56, '900', 48, fontFamily);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${valSize}px ${fontFamily}`;
    ctx.fillText(valText, x + 30, y + 158);
    ctx.restore();
  }

  async function renderPreviewToCanvas(targetCanvas, stats = {}) {
    if (!targetCanvas) return null;
    const fullCanvas = await generatePRStoryCard(stats);
    const ctx = targetCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx.drawImage(fullCanvas, 0, 0, targetCanvas.width, targetCanvas.height);
    }
    return fullCanvas;
  }

  async function buildOpaqueCanvas(sourceCanvas, bgColor) {
    const out = document.createElement('canvas');
    out.width = sourceCanvas.width;
    out.height = sourceCanvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = bgColor || '#060913';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(sourceCanvas, 0, 0);
    return out;
  }

  async function downloadPRCardAs(format = 'png', stats = {}) {
    const fmt = String(format || 'png').toLowerCase().replace(/^\./, '');
    if (_activePRDownload) return false;
    _activePRDownload = true;
    try {
      const label = fmt.toUpperCase();
      if (typeof window.toast === 'function') window.toast(`Preparing PR Story Card (.${label})...`);
      const canvas = await generatePRStoryCard(stats);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const fileName = `fitfuel-pr-story-${dateStamp}.${fmt}`;

      if (fmt === 'pdf') {
        const jsPDFLib = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : (window.jsPDF || null);
        if (!jsPDFLib) {
          throw new Error('PDF library is still loading. Please try again in a moment.');
        }
        const doc = new jsPDFLib({
          orientation: 'portrait',
          unit: 'pt',
          format: [540, 960]
        });
        const opaqueCanvas = await buildOpaqueCanvas(canvas, '#060913');
        const imgData = opaqueCanvas.toDataURL('image/jpeg', 0.95);
        doc.addImage(imgData, 'JPEG', 0, 0, 540, 960, undefined, 'FAST');
        const pdfBlob = doc.output('blob');
        const triggered = triggerSingleBlobDownload(pdfBlob, fileName);
        if (triggered && typeof window.toast === 'function') {
          window.toast('PR Story Card downloaded as .PDF!');
        }
        return triggered;
      }

      if (fmt === 'jpg' || fmt === 'jpeg') {
        const opaqueCanvas = await buildOpaqueCanvas(canvas, '#060913');
        const blob = await new Promise(resolve => opaqueCanvas.toBlob(resolve, 'image/jpeg', 0.94));
        const triggered = triggerSingleBlobDownload(blob, fileName);
        if (triggered && typeof window.toast === 'function') {
          window.toast(`PR Story Card downloaded as .${label}!`);
        }
        return triggered;
      }

      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const triggered = triggerSingleBlobDownload(blob, `fitfuel-pr-story-${dateStamp}.png`);
      if (triggered && typeof window.toast === 'function') {
        window.toast('PR Story Card downloaded as .PNG!');
      }
      return triggered;
    } catch (err) {
      if (typeof window.toast === 'function') window.toast(err.message || 'Export failed.');
      return false;
    } finally {
      setTimeout(() => { _activePRDownload = false; }, 1000);
    }
  }

  async function openAndDownloadPRCard(stats = {}) {
    return downloadPRCardAs('png', stats);
  }

  async function shareOrCopyPRCard(stats = {}) {
    const canvas = await generatePRStoryCard(stats);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    const file = new File([blob], `fitfuel-pr-story-${new Date().toISOString().slice(0, 10)}.png`, { type: 'image/png' });

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'My FitFuel Personal Record',
          text: stats.pr || 'New FitFuel PR Unlocked!',
          files: [file]
        });
        return true;
      } catch (e) {}
    }

    if (navigator.clipboard && window.ClipboardItem) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        if (typeof window.toast === 'function') window.toast('PR Story Card copied to clipboard!');
        return true;
      } catch (e) {}
    }

    return openAndDownloadPRCard(stats);
  }

  if (typeof window !== 'undefined') {
    window.FitFuelSocial = {
      PR_THEMES,
      exportWorkoutsCSV,
      exportNutritionCSV,
      exportFullBackupJSON,
      generatePRStoryCard,
      renderPreviewToCanvas,
      downloadPRCardAs,
      openAndDownloadPRCard,
      shareOrCopyPRCard
    };
  }
})();
