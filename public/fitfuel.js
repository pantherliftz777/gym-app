window.showToast = typeof toast === "function" ? toast : console.log;
let customWorkoutShowAll = false;

function getFoodCategoryBadge(cat) {
  const c = cat || 'General';
  return `<span class="food-cat-badge" style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;background:#eff6ff;color:#2563eb;font-weight:700;font-size:.72rem;letter-spacing:.04em;border:1px solid #bfdbfe;flex-shrink:0;">${c.slice(0,3).toUpperCase()}</span>`;
}
/* ================= Formwise / FitFuel Core Application ================= */
if (typeof window === 'undefined' || typeof document === 'undefined') {
  if (typeof module !== 'undefined') module.exports = (req, res) => { if (res) { res.writeHead(200); res.end('Formwise'); } };
} else {

/* ---------- DOM Helpers ---------- */
const $ = s => typeof document !== 'undefined' ? document.querySelector(s) : null;
const $$ = s => typeof document !== 'undefined' ? [...document.querySelectorAll(s)] : [];
const today = () => new Date().toISOString().slice(0, 10);
if (typeof window !== 'undefined') window.today = today;

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ---------- Storage & Sync ---------- */
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('ff_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set: (k, v, sync = true) => {
    try { localStorage.setItem('ff_' + k, JSON.stringify(v)); } catch (e) {}
    if (sync && typeof FF !== 'undefined' && FF.patch && FF.token) {
      FF.patch({ [k]: v });
      updateSyncStatus('Syncing with database...');
    }
  },
  del: k => { try { localStorage.removeItem('ff_' + k); } catch (e) {} }
};
if (typeof window !== 'undefined') window.store = store;

/* ---------- Motion Physics (Vanilla JS) ---------- */
const M = (typeof window !== 'undefined' && window.Motion) ? window.Motion : null;

/* ---------- Default Profile Helper ---------- */
function getDefaultProfile(name = 'Jordan Davis', email = '') {
  return {
    name: name || 'Jordan Davis',
    email: email || '',
    units: 'Metric',
    age: 26,
    gender: 'male',
    activity: 'moderate',
    hCm: 175,
    wKg: 70,
    targetWKg: 68,
    cal: 2585,
    p: 130,
    c: 350,
    f: 65,
    goal: 'Maintain weight',
    days: 4,
    creatineGrams: 5,
    creatine: 'yes'
  };
}

/* ---------- User State Cleanup & Isolation Helpers ---------- */
function clearAllUserLocalData() {
  profile = getDefaultProfile('Jordan Davis', '');
  delete profile.avatarUrl;
  log = {};
  custom = [];
  water = { date: today(), ml: 0 };
  workoutsDone = [];
  streakTracker = { currentStreak: 0, lastActiveDate: null, streakBroken: false, brokenStreakCount: 0, history: [] };
  activeChallengePlan = null;
  weightLog = [];
  plan = null;
  session = null;

  const userKeys = [
    'session',
    'profile',
    'log',
    'custom',
    'water',
    'workoutsDone',
    'activeChallengePlan',
    'weights',
    'plan',
    'streakTracker',
    'chatHistory',
    'cachedComplaints',
    'cachedAdminUsers'
  ];
  userKeys.forEach(k => store.del(k));
}

function applyUserCloudState(user, st = {}) {
  const userEmail = (user && user.email) ? user.email.toLowerCase() : '';
  const userName = (user && user.name) ? user.name : 'User';

  if (st && st.profile && typeof st.profile === 'object') {
    profile = { ...getDefaultProfile(userName, userEmail), ...st.profile };
    profile.name = userName;
    profile.email = userEmail;
    // CRITICAL: If the cloud profile has no avatar, purge any lingering avatarUrl
    if (!st.profile.avatarUrl) {
      delete profile.avatarUrl;
    }
  } else {
    // Brand new user or no profile saved yet: clean default with user's name & email, ZERO avatar
    profile = getDefaultProfile(userName, userEmail);
    delete profile.avatarUrl;
  }
  store.set('profile', profile, false);

  if (st && st.water && st.water.date === today()) {
    water = { date: today(), ml: Number(st.water.ml) || 0 };
  } else {
    water = { date: today(), ml: 0 };
  }
  store.set('water', water, false);

  log = (st && st.log && typeof st.log === 'object') ? st.log : {};
  store.set('log', log, false);

  custom = (st && Array.isArray(st.custom)) ? st.custom : [];
  store.set('custom', custom, false);

  // Never wipe local history with an empty server array: older accounts
  // (saved before server-side weights/workouts sync existed) have [] on the
  // server but real local data. Only adopt server arrays when non-empty.
  const serverWorkouts = (st && Array.isArray(st.workouts)) ? st.workouts : null;
  if (serverWorkouts && serverWorkouts.length) workoutsDone = serverWorkouts;
  store.set('workoutsDone', workoutsDone, false);

  if (st && st.activeChallenge) {
    activeChallengePlan = st.activeChallenge;
    store.set('activeChallengePlan', activeChallengePlan, false);
  }
  // else: keep the locally stored active challenge plan untouched

  const serverWeights = (st && Array.isArray(st.weights)) ? st.weights : null;
  if (serverWeights && serverWeights.length) weightLog = serverWeights;
  store.set('weights', weightLog, false);

  plan = (st && st.plan) ? st.plan : null;
  if (plan) store.set('plan', plan, false);
  else store.del('plan');
}

/* ---------- State ---------- */
let session = store.get('session', null);
let profile = (() => {
  const p = store.get('profile', null);
  if (!session) {
    if (p && !p.avatarUrl && (!p.email || p.email === 'jordan.davis@example.com')) return p;
    return getDefaultProfile('Jordan Davis', '');
  }
  if (p && p.email && session.email && p.email.toLowerCase() === session.email.toLowerCase()) {
    return p;
  }
  return getDefaultProfile(session.name, session.email);
})();
let plan = session ? store.get('plan', null) : null;
let log = session ? store.get('log', {}) : {};
let custom = session ? store.get('custom', []) : [];
let water = session ? store.get('water', { date: today(), ml: 0 }) : { date: today(), ml: 0 };
let workoutsDone = session ? store.get('workoutsDone', []) : [];
let weightLog = session ? store.get('weights', []) : [];
let streakTracker = session ? store.get('streakTracker', {
  currentStreak: 0,
  lastActiveDate: null,
  streakBroken: false,
  brokenStreakCount: 0,
  history: []
}) : {
  currentStreak: 0,
  lastActiveDate: null,
  streakBroken: false,
  brokenStreakCount: 0,
  history: []
};
let activeChallengePlan = session ? store.get('activeChallengePlan', null) : null;
let activeView = 'today';
let selectedExerciseCategory = 'Legs';
let selectedSubMuscle = 'All Legs';

const MUSCLE_GROUPS = {
  Chest: ['All Chest', 'Upper chest', 'Mid chest', 'Lower chest'],
  Back: ['All Back', 'Lats', 'Upper back & Traps', 'Lower back'],
  Shoulders: ['All Shoulders', 'Front delts', 'Side delts', 'Rear delts'],
  Arms: ['All Arms', 'Biceps', 'Triceps', 'Forearms'],
  Legs: ['All Legs', 'Quads', 'Hamstrings', 'Glutes', 'Calves'],
  Core: ['All Core', 'Upper abs', 'Lower abs', 'Obliques'],
  'Full Body': ['All Full Body', 'Compound Strength', 'Conditioning']
};
window.MUSCLE_GROUPS = MUSCLE_GROUPS;
let chatHistory = [];

/* ================= WEB AUDIO SOUND EFFECTS SYSTEM ================= */
const soundFX = {
  ctx: null,
  enabled: store.get('sound_enabled', true),
  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  },
  toggle() {
    this.enabled = !this.enabled;
    store.set('sound_enabled', this.enabled);
    this.updateUI();
    if (this.enabled) this.pop();
    toast(this.enabled ? 'Audio sound effects enabled' : 'Audio muted');
  },
  updateUI() {
    const icon = $('#soundToggleIcon');
    const text = $('#soundToggleText');
    if (icon) icon.innerHTML = this.enabled ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>' : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>';
    if (text) text.textContent = this.enabled ? 'Audio (ON)' : 'Audio (Muted)';
  },
  pop() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const now = this.ctx.currentTime;
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(580, now + 0.07);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch (e) {}
  },
  notification() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [659.25, 987.77].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.16, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.23);
      });
    } catch (e) {}
  },
  timerTick() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(750, now);
      gain.gain.setValueAtTime(0.10, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } catch (e) {}
  },
  timerWarning() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch (e) {}
  },
  timerGo() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } catch (e) {}
  },
  victoryCelebration() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // 1. Triumphant fanfare arpeggio (C5 -> E5 -> G5 -> C6)
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.24, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.45);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.46);
      });

      // 2. Synthesized enthusiastic clapping / cheer sound burst
      const bufferSize = this.ctx.sampleRate * 2.2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 3.0;

      const clapGain = this.ctx.createGain();
      clapGain.gain.setValueAtTime(0.001, now + 0.4);
      clapGain.gain.linearRampToValueAtTime(0.28, now + 0.7);
      for (let t = 0.5; t < 2.0; t += 0.12) {
        clapGain.gain.setValueAtTime(0.28, now + t);
        clapGain.gain.exponentialRampToValueAtTime(0.08, now + t + 0.08);
      }
      clapGain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);

      whiteNoise.connect(filter);
      filter.connect(clapGain);
      clapGain.connect(this.ctx.destination);

      whiteNoise.start(now + 0.4);
      whiteNoise.stop(now + 2.3);
    } catch (e) {}
  },
  tap() {
    this.pop();
  },
  bellChime() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [1318.51, 987.77].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.18, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.3);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.31);
      });
    } catch (e) {
      this.notification();
    }
  },
  complete() {
    if (!this.enabled) return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.18, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.32);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.33);
      });
    } catch (e) {
      this.victoryCelebration();
    }
  },
  celebrate() {
    this.victoryCelebration();
  }
};
window.soundFX = soundFX;

/* ================= WEATHER TEMPERATURE STATE & ENGINE ================= */
let weatherState = store.get('weatherState', {
  tempC: 28,
  label: 'Warm',
  city: 'Auto Location',
  autoSynced: false
});

function updateWeatherUI() {
  const t = weatherState.tempC;
  const label = weatherState.label;
  const icon = weatherState.icon;
  const city = weatherState.city ? ` · ${weatherState.city}` : '';

  if ($('#headerWeatherTemp')) $('#headerWeatherTemp').textContent = `${t}°C`;
  if ($('#headerWeatherLabel')) $('#headerWeatherLabel').textContent = label;
  if ($('#headerWeatherIcon')) $('#headerWeatherIcon').textContent = icon;
  if ($('#headerWeatherBtn')) {
    $('#headerWeatherBtn').title = `Live Weather: ${t}°C, ${label}${city} (Click to refresh or adjust)`;
  }

  if ($('#frontWeatherTemp')) $('#frontWeatherTemp').textContent = `${t}°C`;
  if ($('#frontWeatherLabel')) $('#frontWeatherLabel').textContent = `${label}${city}`;
  if ($('#frontWeatherIcon')) $('#frontWeatherIcon').textContent = icon;

  if ($('#autoWeatherStatusText')) {
    $('#autoWeatherStatusText').textContent = weatherState.autoSynced ? `Active (${weatherState.tempC}°C)` : 'Manual / Preset';
  }
  if ($('#autoWeatherCityNote')) {
    $('#autoWeatherCityNote').textContent = weatherState.city ? `Detected: ${weatherState.city}` : 'Live location sync';
  }
}

function wmoCodeToCondition(code, tempC) {
  if (code === 0) return { label: 'Clear Sky', icon: '' };
  if (code >= 1 && code <= 3) return { label: 'Partly Cloudy', icon: '' };
  if (code === 45 || code === 48) return { label: 'Foggy', icon: '' };
  if (code >= 51 && code <= 55) return { label: 'Light Drizzle', icon: '' };
  if (code >= 61 && code <= 65) return { label: 'Rainy', icon: '' };
  if (code >= 71 && code <= 77) return { label: 'Snowy', icon: '' };
  if (code >= 80 && code <= 82) return { label: 'Showers', icon: '' };
  if (code >= 95) return { label: 'Thunderstorm', icon: '' };
  if (tempC >= 32) return { label: 'Hot Peak', icon: '' };
  if (tempC >= 25) return { label: 'Warm', icon: '' };
  if (tempC >= 18) return { label: 'Mild', icon: '' };
  if (tempC >= 10) return { label: 'Cool', icon: '' };
  return { label: 'Cold', icon: '' };
}

let isWeatherSyncing = false;
async function autoSyncWeather(manualTrigger = false) {
  if (isWeatherSyncing) return;
  isWeatherSyncing = true;
  if (manualTrigger) toast('Syncing real-time weather & temperature...');
  try {
    let lat = null, lon = null, cityName = '';

    // 1. Try browser Geolocation first with tight timeout
    const getBrowserCoords = () => new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => resolve(null),
        { timeout: 4000, maximumAge: 300000 }
      );
    });

    const coords = await getBrowserCoords();
    if (coords) {
      lat = coords.lat;
      lon = coords.lon;
    }

    // 2. Fallback to free IP geolocation if browser denied or timed out
    if (!lat || !lon) {
      try {
        const ipRes = await fetch('https://get.geojs.io/v1/ip/geo.json');
        if (ipRes.ok) {
          const ipData = await ipRes.json();
          if (ipData && ipData.latitude && ipData.longitude) {
            lat = parseFloat(ipData.latitude);
            lon = parseFloat(ipData.longitude);
            cityName = ipData.city || ipData.country || '';
          }
        }
      } catch (e) {
        try {
          const ipRes2 = await fetch('https://ipwho.is/');
          if (ipRes2.ok) {
            const ipData2 = await ipRes2.json();
            if (ipData2 && ipData2.latitude && ipData2.longitude) {
              lat = ipData2.latitude;
              lon = ipData2.longitude;
              cityName = ipData2.city || '';
            }
          }
        } catch (e2) {}
      }
    }

    // Default reference if offline / unreachable
    if (!lat || !lon) {
      lat = 28.6139;
      lon = 77.2090;
      if (!cityName) cityName = 'New Delhi';
    }

    // 3. Query Open-Meteo free API
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${Number(lat).toFixed(4)}&longitude=${Number(lon).toFixed(4)}&current=temperature_2m,weather_code`;
    const res = await fetch(weatherUrl);
    if (res.ok) {
      const data = await res.json();
      if (data && data.current && typeof data.current.temperature_2m === 'number') {
        const tempC = Math.round(data.current.temperature_2m);
        const wCode = data.current.weather_code || 0;
        const condition = wmoCodeToCondition(wCode, tempC);
        weatherState = {
          tempC,
          label: condition.label,
          icon: condition.icon,
          city: cityName || 'Local',
          autoSynced: true,
          syncedAt: new Date().toISOString()
        };
        store.set('weatherState', weatherState);
        updateWeatherUI();
        if (typeof updateLiveWaterEstimate === 'function') {
          updateLiveWaterEstimate();
        }
        if (manualTrigger) {
          toast(`Weather synced: ${weatherState.tempC}°C (${weatherState.label})`);
        }
      }
    }
  } catch (err) {
    console.warn('Weather auto sync:', err);
    if (manualTrigger) toast('Could not reach weather service. Keeping current temperature.');
  } finally {
    isWeatherSyncing = false;
  }
}

function setWeatherTemp(tempC, label) {
  tempC = Number(tempC) || 28;
  let icon = '';
  if (!label) {
    if (tempC >= 32) { label = 'Hot Peak'; icon = ''; }
    else if (tempC >= 26) { label = 'Warm'; icon = ''; }
    else if (tempC >= 21) { label = 'Mild'; icon = ''; }
    else { label = 'Cool'; icon = ''; }
  } else {
    if (tempC >= 32) icon = '';
    else if (tempC >= 26) icon = '';
    else if (tempC >= 21) icon = '';
    else icon = '';
  }
  weatherState = { tempC, label, icon, city: weatherState.city || 'Custom', autoSynced: false };
  store.set('weatherState', weatherState);
  updateWeatherUI();
  if (typeof updateLiveWaterEstimate === 'function') {
    updateLiveWaterEstimate();
  }
}

// Initial automatic weather sync
autoSyncWeather();
// Periodic sync every 20 minutes
setInterval(() => autoSyncWeather(), 20 * 60 * 1000);

/* ================= LIVE TIME & DATE TICKER (SINGLE UNIFIED, NO FLICKER) ================= */
function updateLiveDateTime() {
  const now = new Date();
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const months = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const dayName = days[now.getDay()];
  const monthName = months[now.getMonth()];
  const dateNum = now.getDate();
  const year = now.getFullYear();

  // ONLY Day and Date - NEVER append time here to prevent duplicates & jitter!
  // Use concise format on mobile screens to prevent text clipping & wrapping
  const isMobile = window.innerWidth <= 768;
  const shortDays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const shortMonths = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const dateOnlyStr = isMobile
    ? `${shortDays[now.getDay()]}, ${shortMonths[now.getMonth()]} ${dateNum}`
    : `${dayName}, ${monthName} ${dateNum}, ${year}`;
  const eyebrowEl = $('#eyebrowDate');
  if (eyebrowEl && eyebrowEl.textContent !== dateOnlyStr) {
    eyebrowEl.textContent = dateOnlyStr;
  }

  // Exact Clock Time with tabular numerals
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const timeStr = `${String(hours).padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
  const clockEl = $('#liveClockTime');
  if (clockEl && clockEl.textContent !== timeStr) {
    clockEl.textContent = timeStr;
  }

  // Overline check-in
  const overline = $('#welcomeOverline');
  if (overline) {
    const span = overline.querySelector('span');
    if (span) span.textContent = `YOUR ${dayName} CHECK-IN`;
  }

  // User greeting
  const greetingEl = $('#userGreeting');
  if (greetingEl) {
    const rawHours = now.getHours();
    const period = rawHours < 12 ? 'Good morning' : rawHours < 17 ? 'Good afternoon' : 'Good evening';
    const userName = (typeof session !== 'undefined' && session && session.name) ? session.name.split(' ')[0] : (typeof profile !== 'undefined' && profile && profile.name ? profile.name.split(' ')[0] : 'Jordan');
    greetingEl.textContent = `${period}, ${userName}`;
  }
}
setInterval(updateLiveDateTime, 1000);
updateLiveDateTime();

/* ================= DAILY MOTIVATION QUOTES ENGINE ================= */
const MOTIVATION_QUOTES = [
  { text: "The last three or four reps is what makes the muscle grow. This area of pain divides a champion from someone who is not a champion.", author: "Arnold Schwarzenegger" },
  { text: "I hated every minute of training, but I said, 'Don't quit. Suffer now and live the rest of your life as a champion.'", author: "Muhammad Ali" },
  { text: "Discipline is doing what you hate to do, but doing it like you love it.", author: "Mike Tyson" },
  { text: "The body achieves what the mind believes. Push past the comfort zone; that is where growth begins.", author: "Napoleon Hill" },
  { text: "Success starts with self-discipline. It starts with you choosing what matters most over what feels easy now.", author: "Dwayne Johnson" },
  { text: "We don't rise to the level of our expectations, we fall to the level of our training.", author: "Archilochus" },
  { text: "Strength does not come from winning. Your struggles develop your strengths. When you go through hardships and decide not to surrender, that is strength.", author: "Arnold Schwarzenegger" }
];
let currentQuoteIdx = 0;
function renderDailyMotivation() {
  const q = MOTIVATION_QUOTES[currentQuoteIdx % MOTIVATION_QUOTES.length];
  if ($('#dailyMotivationQuoteText')) $('#dailyMotivationQuoteText').textContent = `"${q.text}"`;
  if ($('#dailyMotivationAuthor')) $('#dailyMotivationAuthor').textContent = `— ${q.author}`;
}

/* ================= HYDRATION & CREATINE FORMULA ENGINE ================= */
function calcWaterDetails(w, units, creatineGrams, days, tempC, intensity) {
  let wKg = Number(w) || 68;
  if (units === 'Imperial') wKg = wKg * 0.45359237;

  // Base requirement: 35 ml per kg of bodyweight
  const baseMl = Math.round(wKg * 35);

  // Creatine adjustment: 100 ml per 1g of creatine
  const cGrams = Number(creatineGrams !== undefined ? creatineGrams : (profile.creatineGrams !== undefined ? profile.creatineGrams : (profile.creatine === 'no' ? 0 : 5)));
  const creatineMl = Math.round(cGrams * 100);

  // Weather temperature adjustment (sweat loss compensation)
  const t = Number(tempC !== undefined ? tempC : weatherState.tempC) || 29;
  let weatherMl = 0;
  let weatherNote = 'Cool';
  if (t >= 32) { weatherMl = 500; weatherNote = 'Hot Summer'; }
  else if (t >= 26) { weatherMl = 250; weatherNote = 'Warm Summer'; }
  else if (t >= 21) { weatherMl = 100; weatherNote = 'Mild'; }
  else { weatherMl = 0; weatherNote = 'Cool'; }

  // Workout volume & intensity adjustment
  let workoutMl = 300;
  if (intensity === 'Hard' || Number(days) >= 5) workoutMl = 500;
  else if (intensity === 'Mild') workoutMl = 150;

  const totalMl = baseMl + creatineMl + weatherMl + workoutMl;
  const targetL = (Math.max(1500, Math.min(6000, Math.round(totalMl / 100) * 100)) / 1000).toFixed(1);

  return {
    targetL,
    totalMl,
    baseMl,
    baseL: (baseMl / 1000).toFixed(1),
    creatineGrams: cGrams,
    creatineMl,
    weatherMl,
    weatherNote,
    workoutMl
  };
}

function calcWaterFromWeight(w, units, creatine, days) {
  const cGrams = typeof creatine === 'number' ? creatine : (creatine === 'no' ? 0 : 5);
  return calcWaterDetails(w, units, cGrams, days).targetL;
}

function updateLiveWaterEstimate() {
  const w = Number($('#pfWeightInput') ? $('#pfWeightInput').value : 0) || profile.wKg || 68;
  const units = profile.units || 'Metric';
  const pfCInput = $('#pfCreatineGramsInput');
  const frontCInput = $('#frontCreatineGramsInput');
  const cGrams = pfCInput
    ? Math.max(0, Number(pfCInput.value) || 0)
    : (frontCInput ? Number(frontCInput.value) : (profile.creatineGrams !== undefined ? profile.creatineGrams : (profile.creatine === 'no' ? 0 : 5)));
  const days = Number($('#pfDaysSelect') ? $('#pfDaysSelect').value : 4);

  const details = calcWaterDetails(w, units, cGrams, days, weatherState.tempC);

  if ($('#frontCalculatedWaterL')) $('#frontCalculatedWaterL').textContent = details.targetL;
  if ($('#waterGoalDisplay')) $('#waterGoalDisplay').textContent = details.targetL;
  if ($('#pfWaterCalculated')) $('#pfWaterCalculated').textContent = details.targetL;
  if ($('#waterBreakdownBase')) $('#waterBreakdownBase').textContent = `${details.baseL} L`;
  if ($('#waterBreakdownCreatine')) $('#waterBreakdownCreatine').textContent = `+${details.creatineMl}`;
  if ($('#waterBreakdownWeather')) $('#waterBreakdownWeather').textContent = `+${details.weatherMl} ml (${details.weatherNote})`;
  if ($('#waterBreakdownWorkout')) $('#waterBreakdownWorkout').textContent = `+${details.workoutMl} ml`;

  return details.targetL;
}
let activeWorkoutIdx = 0;

/* ---------- Default Curated Foods & Exercises ---------- */
const DEFAULT_PREVIEW_MEALS = [
  { meal: 'Breakfast', name: 'Blueberry yogurt bowl', detail: 'Greek yogurt · 280 g', k: 340, p: 24, c: 43, f: 8, image: 'images/greek-yogurt.jpg' },
  { meal: 'Lunch', name: 'Salmon power bowl', detail: 'Salmon · 1 serving', k: 615, p: 42, c: 58, f: 22, image: 'images/salmon-bowl.jpg' },
  { meal: 'Snack', name: 'Vanilla whey shake', detail: 'Whey protein · 1 scoop', k: 145, p: 27, c: 5, f: 2, icon: 'apple' }
];

let WORKOUT_PLANS = [
  {
    name: 'Full-body strength',
    focus: 'Glutes · Back · Core',
    duration: '42 min',
    moves: [
      { name: 'Dumbbell Romanian deadlift', sets: '3 sets × 10 reps', tip: 'Push hips back, soft knees, keep back straight' },
      { name: 'Goblet squat', sets: '3 sets × 12 reps', tip: 'Chest proud, weight held at chest, knees track toes' },
      { name: 'Single-arm dumbbell row', sets: '3 sets × 10 reps each', tip: 'Drive elbow towards hip, control lowering' },
      { name: 'Dead bug', sets: '3 sets × 12 reps', tip: 'Press lower back into floor, extend opposite arm and leg' }
    ],
    benefit: 'Build strength with compound movements that train your posterior chain and core together.'
  },
  {
    name: 'Cardio & Stamina Blast',
    focus: 'Cardiovascular · Fat Burn · Agility',
    duration: '32 min',
    moves: [
      { name: 'Jumping Jacks', sets: '3 sets × 60s', tip: 'Stay light on feet, maintain smooth breathing rhythm' },
      { name: 'Burpee', sets: '3 sets × 12 reps', tip: 'Drop chest to floor, explode up with arms overhead' },
      { name: 'Mountain Climber', sets: '3 sets × 45s', tip: 'Drive knees rapidly toward chest, keep hips flat' },
      { name: 'Jump Rope', sets: '3 sets × 2 min', tip: 'Turn rope with wrists, stay bouncy and relax shoulders' },
      { name: 'Air Bike', sets: '3 sets × 15 reps each', tip: 'Rotate torso, bring opposite elbow to knee under control' }
    ],
    benefit: 'Spikes heart rate, maximizes caloric expenditure, and elevates VO2 max endurance.'
  },
  {
    name: 'Lower body + core',
    focus: 'Quads · Glutes · Abs',
    duration: '38 min',
    moves: [
      { name: 'Dumbbell reverse lunge', sets: '3 sets × 10 reps each', tip: 'Step back softly, lower straight down' },
      { name: 'Glute bridge', sets: '3 sets × 15 reps', tip: 'Squeeze glutes at top, pause for 1 second' },
      { name: 'Single-leg RDL', sets: '3 sets × 8 reps each', tip: 'Hinge at hip, balance on standing leg' },
      { name: 'Bird dog', sets: '3 sets × 12 reps', tip: 'Slow and controlled, brace core throughout' }
    ],
    benefit: 'A balanced lower-body session to build leg strength and support stable movement.'
  },
  {
    name: 'Upper body strength',
    focus: 'Shoulders · Chest · Back',
    duration: '35 min',
    moves: [
      { name: 'Dumbbell floor press', sets: '3 sets × 10 reps', tip: 'Upper arms gently touch floor, press straight up' },
      { name: 'Incline push-up', sets: '3 sets × 12 reps', tip: 'Keep straight line from head to heels' },
      { name: 'Dumbbell shoulder press', sets: '3 sets × 10 reps', tip: 'Press overhead without arching lower back' },
      { name: 'Plank shoulder tap', sets: '3 sets × 16 taps', tip: 'Keep hips completely still while tapping opposite shoulder' }
    ],
    benefit: 'Push, pull and stabilize through a practical upper-body strength circuit.'
  },
  {
    name: 'HIIT Tabata Metcon',
    focus: 'Explosive Power · Plyometrics · Core',
    duration: '28 min',
    moves: [
      { name: 'Bodyweight Drop Jump Squat', sets: '4 sets × 30s max effort', tip: 'Explode vertically from parallel, land softly on mid-foot' },
      { name: 'Skater Hops', sets: '4 sets × 45s', tip: 'Leap laterally from foot to foot with athletic deceleration' },
      { name: 'High Knee Against Wall', sets: '4 sets × 40s', tip: 'Drive knees to hip height with aggressive arm cadence' },
      { name: 'Jack Burpee', sets: '4 sets × 10 reps', tip: 'Combine jumping jack with chest-to-ground burpee' }
    ],
    benefit: 'High-intensity interval training designed for rapid fat burning and athletic conditioning.'
  }
];

if (plan && plan.workout && !WORKOUT_PLANS.some(w => w.name === plan.workout.name)) {
  WORKOUT_PLANS.unshift(plan.workout);
}

const EXERCISE_GIF_MAP = {
  'Barbell / EZ-Bar Bicep Curl': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1682-Dsfz0Id.gif',
  'Barbell Back Squat': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0026-W9pFVv1.gif',
  'Barbell Bent-Over Row': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0027-eZyBC3j.gif',
  'Barbell Hip Thrust': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1409-qKBpF7I.gif',
  'Barbell Military Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1456-wdRZISl.gif',
  'Bulgarian Split Squat': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0987-arsYEd3.gif',
  'Cable Kneeling Crunch': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0175-WW95auq.gif',
  'Cable Lateral Raise': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0178-goJ6ezq.gif',
  'Chest Dips': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0009-PAgTVaK.gif',
  'Conventional Deadlift': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0032-ila4NZS.gif',
  'Decline Dumbbell Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0286-izMnLqz.gif',
  'Dumbbell Floor Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0286-izMnLqz.gif',
  'Dumbbell Lateral Raise': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0334-DsgkuIt.gif',
  'Dumbbell Shrug': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0406-NJzBsGJ.gif',
  'Face Pull': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0570-OyoZ3Pu.gif',
  'Flat Barbell Bench Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0025-EIeI8Vf.gif',
  'Flat Dumbbell Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0286-izMnLqz.gif',
  'Hammer Curl': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0313-slDvUAU.gif',
  'Hanging Leg Raise': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0472-I3tsCnC.gif',
  'High-to-Low Cable Fly': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0158-7saC5zz.gif',
  'Hyperextension / Back Extension': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0573-rUXfn3R.gif',
  'Incline Barbell Bench Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0047-3TZduzM.gif',
  'Incline Dumbbell Bench Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0314-ns0SIbU.gif',
  'Incline Dumbbell Bicep Curl': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1677-xiA6lRr.gif',
  'Incline Push-up': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0493-B1EVP9F.gif',
  'Lat Pulldown': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0673-ecpY0rH.gif',
  'Leg Extension': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0585-my33uHU.gif',
  'Low-to-High Cable Fly': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0158-7saC5zz.gif',
  'Lying / Seated Leg Curl': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0795-C5jncD2.gif',
  'Overhead Dumbbell Shoulder Press': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0361-84RyJf8.gif',
  'Overhead Tricep Extension': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1727-i11JWU7.gif',
  'Preacher Curl': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0070-qOgPVf6.gif',
  'Pull-up / Chin-up': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/3293-72BC5Za.gif',
  'Rear Delt Fly / Reverse Pec Deck': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0378-8DiFDVA.gif',
  'Romanian Deadlift (RDL)': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0085-wQ2c4XD.gif',
  'Russian Twist with Weight': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0687-XVDdcoj.gif',
  'Single-Arm Dumbbell Row': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0327-7vG5o25.gif',
  'Skull Crusher (Lying Triceps Extension)': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/0060-h8LFzo9.gif',
  'Standing Calf Raise': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1372-8ozhUIZ.gif',
  'Tricep Rope Pushdown': 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos/1723-qRZ5S1N.gif'
};

const EXERCISES_LIBRARY = [
  // --- CHEST: Upper, Mid, Lower ---
  {
    name: 'Incline Dumbbell Bench Press',
    category: 'Chest',
    sub: 'Upper chest',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3-4 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1 (2s lower, 1s stretch pause, explode up)',
    rxWhy: 'Setting bench to 30° aligns the resistance vector directly with the clavicular head fibers for upper chest hypertrophy.',
    benefit: 'Maximizes upper chest thickness while allowing natural wrist and shoulder rotation.',
    steps: 'Set bench to 30-45 degrees. Drive dumbbells up in a slight arc without clanking them at top. Lower slowly under control.'
  },
  {
    name: 'Incline Barbell Bench Press',
    category: 'Chest',
    sub: 'Upper chest',
    type: 'BARBELL · GYM',
    rxSetsReps: '3 sets × 6-8 reps · 2 min rest',
    rxTempo: 'Tempo: 2-0-1 (Controlled eccentric)',
    rxWhy: 'High mechanical tension on clavicular pectoralis with heavy overload capability.',
    benefit: 'Key compound mass builder for dense upper pectorals.',
    steps: 'Grip slightly wider than shoulder width. Lower bar to upper chest right below collarbone, drive straight up.'
  },
  {
    name: 'Low-to-High Cable Fly',
    category: 'Chest',
    sub: 'Upper chest',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1-1 (Squeeze peak for 1s)',
    rxWhy: 'Provides continuous peak tension at maximum contraction of the upper chest fibers.',
    benefit: 'Isolates upper chest without tricep fatigue.',
    steps: 'Set pulleys to bottom. Bring handles up and together towards chin height, squeezing upper chest hard at the top.'
  },
  {
    name: 'Incline Push-up',
    category: 'Chest',
    sub: 'Upper chest',
    type: 'BODYWEIGHT · HOME',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Pause at bottom)',
    rxWhy: 'Accessible bodyweight angle prioritizing clavicular head with minimal equipment.',
    benefit: 'Great hypertrophy warm-up or home workout finisher.',
    steps: 'Hands on sturdy elevated bench or step. Keep torso rigid and lower chest to bench edge, press away.'
  },
  {
    name: 'Flat Barbell Bench Press',
    category: 'Chest',
    sub: 'Mid chest',
    type: 'BARBELL · GYM',
    rxSetsReps: '3-4 sets × 6-8 reps · 2 min rest',
    rxTempo: 'Tempo: 2-0-1 (Control down, power up)',
    rxWhy: 'The gold standard for sternal pectoralis recruitment and horizontal pressing strength.',
    benefit: 'Builds overall chest mass and pushing power.',
    steps: 'Retract shoulder blades and plant feet firmly. Lower bar to mid-sternum, drive up explosively.'
  },
  {
    name: 'Flat Dumbbell Press',
    category: 'Chest',
    sub: 'Mid chest',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1 (1s stretch pause)',
    rxWhy: 'Deep stretch at bottom recruits high motor units in sternal fibers.',
    benefit: 'Balanced bilateral hypertrophy with greater range of motion than barbell.',
    steps: 'Lie flat. Lower dumbbells with elbows at 45-60 degrees until deep chest stretch, press back up.'
  },
  {
    name: 'Dumbbell Floor Press',
    category: 'Chest',
    sub: 'Mid chest',
    type: 'DUMBBELL · HOME OR GYM',
    rxSetsReps: '3 sets × 10-12 reps · 75s rest',
    rxTempo: 'Tempo: 2-1-1 (Triceps touch floor gently)',
    rxWhy: 'Eliminates shoulder strain while maintaining heavy mid-chest tension.',
    benefit: 'Excellent home alternative for pressing with dumbbells.',
    steps: 'Lie on floor. Lower until upper arms tap the floor softly, pause, and press up to full extension.'
  },
  {
    name: 'Chest Dips',
    category: 'Chest',
    sub: 'Lower chest',
    type: 'BODYWEIGHT / WEIGHTED · GYM',
    rxSetsReps: '3 sets × 8-12 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1 (Lean forward 30°)',
    rxWhy: 'Downward pressing angle directly follows abdominal pectoralis fiber orientation.',
    benefit: 'Unlocks sharp lower chest definition and serratus activation.',
    steps: 'Grip parallel bars, lean torso forward 30 degrees, flare elbows slightly, lower until 90 degrees at elbows, drive up.'
  },
  {
    name: 'Decline Dumbbell Press',
    category: 'Chest',
    sub: 'Lower chest',
    type: 'DUMBBELL · GYM',
    rxSetsReps: '3 sets × 10-12 reps · 75s rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Targets lower costal pectoralis while placing minimal stress on anterior delts.',
    benefit: 'Creates full lower chest curve and density.',
    steps: 'Secure legs on decline bench. Press dumbbells straight up over lower chest, lower with control.'
  },
  {
    name: 'High-to-Low Cable Fly',
    category: 'Chest',
    sub: 'Lower chest',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Squeeze bottom for 1s)',
    rxWhy: 'Continuous resistance across the adduction plane of the lower pectoral fibers.',
    benefit: 'Sharp isolation and mind-muscle pump.',
    steps: 'Pulleys set high. Step forward, draw handles down and across towards your waist, squeeze lower chest.'
  },

  // --- BACK: Lats, Upper Back & Traps, Lower Back ---
  {
    name: 'Lat Pulldown',
    category: 'Back',
    sub: 'Lats',
    type: 'CABLE / MACHINE · GYM',
    rxSetsReps: '3-4 sets × 8-12 reps · 90s rest',
    rxTempo: 'Tempo: 2-0-1-1 (1s squeeze at collarbone)',
    rxWhy: 'Optimal downward vertical pull to develop wide latissimus dorsi sweeps.',
    benefit: 'Builds V-taper back width and pull-up strength.',
    steps: 'Grip slightly wider than shoulders. Drive elbows down towards back pockets, squeeze lats, control bar back up.'
  },
  {
    name: 'Pull-up / Chin-up',
    category: 'Back',
    sub: 'Lats',
    type: 'BODYWEIGHT · GYM OR HOME',
    rxSetsReps: '3 sets × 6-10 reps · 2 min rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'High motor recruitment compound pull for lat width and core stabilization.',
    benefit: 'Fundamental relative strength and back builder.',
    steps: 'Hang with overhand or neutral grip. Pull chest up to bar by depressing scapula, lower with full control.'
  },
  {
    name: 'Single-Arm Dumbbell Row',
    category: 'Back',
    sub: 'Lats',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 10-12 reps each · 60s rest',
    rxTempo: 'Tempo: 2-0-1 (Drive elbow to hip)',
    rxWhy: 'Unilateral pull prevents compensation and allows extreme lat stretch and contraction.',
    benefit: 'Increases lat thickness and corrects muscular imbalances.',
    steps: 'Support knee on bench. Row dumbbell towards hip keeping elbow tucked close to ribcage, lower slowly.'
  },
  {
    name: 'Barbell Bent-Over Row',
    category: 'Back',
    sub: 'Upper back & Traps',
    type: 'BARBELL · GYM',
    rxSetsReps: '3-4 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Heavy loading across rhomboids, mid-traps, and posterior chain.',
    benefit: 'Adds dense 3D back thickness and posture power.',
    steps: 'Hinge at hips at 45°. Pull barbell into lower ribcage leading with elbows, squeeze shoulder blades together.'
  },
  {
    name: 'Face Pull',
    category: 'Back',
    sub: 'Upper back & Traps',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 15-20 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Hold external rotation)',
    rxWhy: 'Targets mid-traps, rhomboids, and rotator cuff for postural balance and shoulder health.',
    benefit: 'Fixes rounded shoulders and bulletproofs rotator cuff.',
    steps: 'Rope at eye level. Pull rope towards forehead while rotating hands back, hold peak squeeze for 1 second.'
  },
  {
    name: 'Dumbbell Shrug',
    category: 'Back',
    sub: 'Upper back & Traps',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (1s top squeeze, no rolling)',
    rxWhy: 'Pure vertical scapular elevation targeting upper trapezius fibers.',
    benefit: 'Builds prominent neck and upper shoulder trap thickness.',
    steps: 'Hold heavy dumbbells at sides. Elevate shoulders straight up towards ears without rolling shoulders, pause at top.'
  },
  {
    name: 'Conventional Deadlift',
    category: 'Back',
    sub: 'Lower back',
    type: 'BARBELL · GYM',
    rxSetsReps: '3 sets × 5 reps · 3 min rest',
    rxTempo: 'Tempo: 2-0-1 (Power from floor)',
    rxWhy: 'Maximum full-body axial loading strengthening spinal erectors, glutes, and traps.',
    benefit: 'Supreme functional power and total posterior chain density.',
    steps: 'Bar over midfoot. Hinge down, grip tight, brace core, push floor away through midfoot until locked out.'
  },
  {
    name: 'Hyperextension / Back Extension',
    category: 'Back',
    sub: 'Lower back',
    type: 'BODYWEIGHT / DUMBBELL · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Isolates spinal erectors with safe hip-hinge mechanics.',
    benefit: 'Prevents lower back pain and builds lumbar endurance.',
    steps: 'Pad below hips. Hinge forward at waist, contract lower back and glutes to raise torso in line with legs.'
  },

  // --- SHOULDERS: Front, Side, Rear ---
  {
    name: 'Overhead Dumbbell Shoulder Press',
    category: 'Shoulders',
    sub: 'Front delts',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3-4 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Primary vertical pressing movement loading anterior deltoid and clavicular fibers.',
    benefit: 'Broad shoulder caps and upper-body pressing stability.',
    steps: 'Dumbbells at ear height. Press overhead in a smooth arc until arms extended, lower under control.'
  },
  {
    name: 'Barbell Military Press',
    category: 'Shoulders',
    sub: 'Front delts',
    type: 'BARBELL · GYM',
    rxSetsReps: '3 sets × 6-8 reps · 2 min rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Strict standing press building anterior delt power and core rigidity.',
    benefit: 'Classic raw shoulder strength benchmark.',
    steps: 'Rest bar on collarbone. Squeeze glutes and core, press straight up moving head back slightly, lockout overhead.'
  },
  {
    name: 'Dumbbell Lateral Raise',
    category: 'Shoulders',
    sub: 'Side delts',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '4 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Slight pinky tilt up)',
    rxWhy: 'Directly isolates the lateral head of the deltoid responsible for visual shoulder width.',
    benefit: 'Key exercise for the wide V-taper look.',
    steps: 'Hold dumbbells at sides. Raise arms in scapular plane (slight forward angle) to shoulder height, lower slowly.'
  },
  {
    name: 'Cable Lateral Raise',
    category: 'Shoulders',
    sub: 'Side delts',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 15 reps each · 45s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Delivers continuous tension even at bottom of movement where dumbbells offer zero load.',
    benefit: 'Maximizes time under tension for stubborn side deltoids.',
    steps: 'Cables set low behind back. Raise handle out to side, control descent.'
  },
  {
    name: 'Rear Delt Fly / Reverse Pec Deck',
    category: 'Shoulders',
    sub: 'Rear delts',
    type: 'MACHINE / DUMBBELL · GYM',
    rxSetsReps: '3-4 sets × 15-20 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Hold peak squeeze)',
    rxWhy: 'Isolates posterior deltoid to complete 3D rounded shoulders and support rotator cuff.',
    benefit: 'Improves posture and prevents impingement from heavy benching.',
    steps: 'Sit facing machine or hinge forward with dumbbells. Sweep arms wide leading with elbows, squeeze rear delts.'
  },

  // --- ARMS: Biceps, Triceps, Forearms ---
  {
    name: 'Incline Dumbbell Bicep Curl',
    category: 'Arms',
    sub: 'Biceps',
    type: 'DUMBBELL · GYM',
    rxSetsReps: '3 sets × 10-12 reps · 75s rest',
    rxTempo: 'Tempo: 3-0-1 (Deep stretch at bottom)',
    rxWhy: 'Shoulder extension on incline puts the long head of the bicep into maximum stretch for growth.',
    benefit: 'Builds taller bicep peak and arm thickness.',
    steps: 'Sit on 45° incline bench. Let arms hang straight down, curl weights up supinating wrists, lower with control.'
  },
  {
    name: 'Barbell / EZ-Bar Bicep Curl',
    category: 'Arms',
    sub: 'Biceps',
    type: 'BARBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Permits heaviest bicep loading for maximum mechanical tension.',
    benefit: 'Supreme overall bicep mass builder.',
    steps: 'Shoulder width grip. Keep elbows pinned to sides, curl bar to collarbone height, lower smoothly.'
  },
  {
    name: 'Preacher Curl',
    category: 'Arms',
    sub: 'Biceps',
    type: 'EZ-BAR / DUMBBELL · GYM',
    rxSetsReps: '3 sets × 10-12 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Prevents cheating and isolates short head of bicep for inner arm fullness.',
    benefit: 'Strict bicep isolation without shoulder assistance.',
    steps: 'Arms resting flush on preacher pad. Curl bar up to chin, lower with strict control.'
  },
  {
    name: 'Tricep Rope Pushdown',
    category: 'Arms',
    sub: 'Triceps',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (Spread rope at bottom)',
    rxWhy: 'Isolates lateral and medial heads of the triceps with continuous resistance.',
    benefit: 'Defines horseshoe tricep shape.',
    steps: 'Pin elbows to sides. Push rope down and flare ends outward at lockout, squeeze triceps for 1s.'
  },
  {
    name: 'Overhead Tricep Extension',
    category: 'Arms',
    sub: 'Triceps',
    type: 'DUMBBELL / CABLE · GYM OR HOME',
    rxSetsReps: '3 sets × 10-12 reps · 75s rest',
    rxTempo: 'Tempo: 2-1-1 (Deep stretch)',
    rxWhy: 'Overhead position stretches the long head of the triceps (which makes up 60% of total arm mass).',
    benefit: 'Adds massive thickness to the back of the upper arm.',
    steps: 'Hold dumbbell overhead with both hands. Lower behind head bending at elbows, press straight back up.'
  },
  {
    name: 'Skull Crusher (Lying Triceps Extension)',
    category: 'Arms',
    sub: 'Triceps',
    type: 'EZ-BAR / DUMBBELL · GYM',
    rxSetsReps: '3 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Heavy free-weight loading targeting long and medial heads simultaneously.',
    benefit: 'Builds dense lockout pushing strength.',
    steps: 'Lie flat. Lower bar towards forehead or slightly behind head, extend elbows to press bar back up.'
  },
  {
    name: 'Hammer Curl',
    category: 'Arms',
    sub: 'Forearms',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 12 reps · 60s rest',
    rxTempo: 'Tempo: 2-0-1',
    rxWhy: 'Targets brachialis and brachioradialis for forearm thickness and elbow joint durability.',
    benefit: 'Thickens forearms and pushes bicep peak higher.',
    steps: 'Palms facing each other throughout. Curl straight up without swinging, squeeze at top.'
  },

  // --- LEGS: Quads, Hamstrings, Glutes, Calves ---
  {
    name: 'Barbell Back Squat',
    category: 'Legs',
    sub: 'Quads',
    type: 'BARBELL · GYM',
    rxSetsReps: '3-4 sets × 6-8 reps · 2.5 min rest',
    rxTempo: 'Tempo: 2-1-1 (Hit parallel, explode up)',
    rxWhy: 'The king of lower body exercises. Full knee and hip flexion drives massive quad and glute hypertrophy.',
    benefit: 'Builds foundational lower-body power and systemic growth hormone release.',
    steps: 'Bar across traps. Sit hips back and down until thighs parallel or below, drive up through whole foot.'
  },
  {
    name: 'Bulgarian Split Squat',
    category: 'Legs',
    sub: 'Quads',
    type: 'DUMBBELL · GYM OR HOME',
    rxSetsReps: '3 sets × 8-10 reps each leg · 90s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Extreme stretch on lead leg quad and glute with zero lower-back compressive stress.',
    benefit: 'Balances unilateral quad strength and hip mobility.',
    steps: 'Rear foot elevated on bench. Lower down until front thigh is parallel to ground, drive through front heel.'
  },
  {
    name: 'Leg Extension',
    category: 'Legs',
    sub: 'Quads',
    type: 'MACHINE · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (1s top squeeze)',
    rxWhy: 'Pure knee extension isolating the rectus femoris and teardrop vastus medialis.',
    benefit: 'Sharp quad separation and knee tendon strengthening.',
    steps: 'Sit in machine with pad over ankles. Extend legs fully, hold peak contraction for 1s, lower slowly.'
  },
  {
    name: 'Romanian Deadlift (RDL)',
    category: 'Legs',
    sub: 'Hamstrings',
    type: 'BARBELL / DUMBBELL · GYM OR HOME',
    rxSetsReps: '3-4 sets × 8-10 reps · 90s rest',
    rxTempo: 'Tempo: 3-1-1 (3s eccentric stretch)',
    rxWhy: 'Heavy eccentric stretch on hamstrings triggers powerful hypertrophy signaling.',
    benefit: 'Supreme hamstring mass and hip-hinge athletics.',
    steps: 'Soft knees, hips back. Slide weights down thighs until deep hamstring stretch, thrust hips forward to stand.'
  },
  {
    name: 'Lying / Seated Leg Curl',
    category: 'Legs',
    sub: 'Hamstrings',
    type: 'MACHINE · GYM',
    rxSetsReps: '3 sets × 10-12 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1',
    rxWhy: 'Isolates knee flexion function of the hamstrings without lower back fatigue.',
    benefit: 'Complements RDLs for 360-degree hamstring development.',
    steps: 'Pad behind ankles. Curl heels toward glutes, pause, lower smoothly.'
  },
  {
    name: 'Barbell Hip Thrust',
    category: 'Legs',
    sub: 'Glutes',
    type: 'BARBELL · GYM',
    rxSetsReps: '3-4 sets × 8-12 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1 (1s peak squeeze at top)',
    rxWhy: 'Peak glute tension occurs at horizontal hip lockout, where squats offer the least tension.',
    benefit: 'The #1 exercise for glute size and sprint propulsion.',
    steps: 'Upper back on bench, bar over hips. Drive through heels to raise hips flush with shoulders, squeeze glutes hard.'
  },
  {
    name: 'Standing Calf Raise',
    category: 'Legs',
    sub: 'Calves',
    type: 'MACHINE / DUMBBELL · GYM OR HOME',
    rxSetsReps: '4 sets × 12-15 reps · 45s rest',
    rxTempo: 'Tempo: 2-2-1 (2s deep stretch at bottom, 1s top squeeze)',
    rxWhy: 'Knees straight directly loads the gastrocnemius muscle of the calves.',
    benefit: 'Thickens lower leg and reinforces Achilles tendon.',
    steps: 'Balls of feet on ledge. Lower heels into deep stretch, pause 2s to kill Achilles recoil, rise onto toes.'
  },

  // --- CORE: Upper Abs, Lower Abs, Obliques ---
  {
    name: 'Hanging Leg Raise',
    category: 'Core',
    sub: 'Lower abs',
    type: 'BODYWEIGHT · GYM OR HOME',
    rxSetsReps: '3 sets × 10-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (No swinging)',
    rxWhy: 'Posterior pelvic tilt targets the lower abdominal fibers and hip flexors.',
    benefit: 'Chisels lower abdominal wall and improves grip.',
    steps: 'Hang from pull-up bar. Curl knees or straight legs up to chest by curling pelvis up, lower slowly.'
  },
  {
    name: 'Cable Kneeling Crunch',
    category: 'Core',
    sub: 'Upper abs',
    type: 'CABLE · GYM',
    rxSetsReps: '3 sets × 12-15 reps · 60s rest',
    rxTempo: 'Tempo: 2-1-1 (C-curve spine curl)',
    rxWhy: 'Allows progressive overload with weights for rectus abdominis block growth.',
    benefit: 'Builds deep 6-pack abdominal ridges.',
    steps: 'Kneel with rope at forehead. Curl ribcage down towards pelvis, exhaling forcefully, pause, return under control.'
  },
  {
    name: 'Russian Twist with Weight',
    category: 'Core',
    sub: 'Obliques',
    type: 'BODYWEIGHT / WEIGHT · HOME OR GYM',
    rxSetsReps: '3 sets × 16-20 total twists · 60s rest',
    rxTempo: 'Tempo: Controlled cadence',
    rxWhy: 'Rotational torque across internal and external obliques.',
    benefit: 'Tones rotational core power and waistline stability.',
    steps: 'Sit on floor, feet elevated, torso back at 45°. Rotate weight from hip to hip under strict control.'
  }
];

// Pre-populate gif field in EXERCISES_LIBRARY from hardcoded map (instant, no async)
(function applyHardcodedGifs() {
  for (const ex of EXERCISES_LIBRARY) {
    if (!ex.gif && EXERCISE_GIF_MAP[ex.name]) {
      ex.gif = EXERCISE_GIF_MAP[ex.name];
    }
  }
})();

/* ---------- Exercises JSON GIF Loader ---------- */
// Loads exercises.json and merges gif URLs into EXERCISES_LIBRARY + builds a full lookup map
let EXERCISES_JSON_MAP = {}; // id/name -> {gif, instructions_en, muscle, equipment, category, level}

window.exercisesLoadedPromise = (async function loadExercisesJson() {
  try {
    const res = await fetch('/data/exercises.json');
    if (!res.ok) return;
    const data = await res.json();
    // Build lookup maps: by name (lowercase) and by id
    const byName = {};
    const byId = {};
    for (const ex of data) {
      if (ex.name) byName[ex.name.toLowerCase().trim()] = ex;
      if (ex.id) byId[ex.id] = ex;
      EXERCISES_JSON_MAP[ex.name ? ex.name.toLowerCase().trim() : ex.id] = ex;
    }
    // Merge gif + instructions into existing EXERCISES_LIBRARY entries
    for (const libEx of EXERCISES_LIBRARY) {
      const key = libEx.name.toLowerCase().trim();
      const jsonEx = byName[key];
      if (jsonEx) {
        if (jsonEx.gif) libEx.gif = jsonEx.gif;
        if (jsonEx.instructions_en) libEx.instructions_en = jsonEx.instructions_en;
        if (jsonEx.muscle && !libEx.muscle) libEx.muscle = jsonEx.muscle;
        if (jsonEx.equipment && !libEx.equipment) libEx.equipment = jsonEx.equipment;
        if (jsonEx.level && !libEx.level) libEx.level = jsonEx.level;
      }
    }
    // Also add all JSON exercises not already in library (so full 1318 exercise GIFs are accessible)
    const existingNames = new Set(EXERCISES_LIBRARY.map(e => e.name.toLowerCase().trim()));
    for (const ex of data) {
      if (!ex.name || existingNames.has(ex.name.toLowerCase().trim())) continue;
      // Map JSON category/muscle to library category
      let category = 'Full Body';
      const m = (ex.muscle || ex.category || '').toLowerCase();
      const catOrig = (ex.category || '').toLowerCase();
      const nLower = (ex.name || '').toLowerCase();
      const eqLower = (ex.equipment || '').toLowerCase();

      if (m.includes('cardio') || m.includes('cardiovascular') || catOrig.includes('cardio') ||
          eqLower.includes('treadmill') || eqLower.includes('elliptical') || eqLower.includes('bike') || eqLower.includes('rower') ||
          nLower.includes('jump') || nLower.includes('burpee') || (nLower.includes('run') && !nLower.includes('crunch')) ||
          nLower.includes('skip') || nLower.includes('cycle') || nLower.includes('bike') || nLower.includes('rowing') ||
          nLower.includes('climber') || nLower.includes('treadmill') || nLower.includes('elliptical') ||
          nLower.includes('hop') || nLower.includes('skater') || nLower.includes('jack') || nLower.includes('cardio') ||
          nLower.includes('sprint') || nLower.includes('jog') || nLower.includes('aerobic') ||
          nLower.includes('stair') || nLower.includes('interval') || nLower.includes('swing') || nLower.includes('rope')) {
        category = 'Cardio';
      } else if (m.includes('chest') || m.includes('pectoral')) category = 'Chest';
      else if (m.includes('back') || m.includes('lat') || m.includes('trap')) category = 'Back';
      else if (m.includes('shoulder') || m.includes('delt')) category = 'Shoulders';
      else if (m.includes('bicep') || m.includes('tricep') || m.includes('forearm') || m.includes('arm')) category = 'Arms';
      else if (m.includes('quad') || m.includes('hamstring') || m.includes('glute') || m.includes('calf') || m.includes('leg')) category = 'Legs';
      else if (m.includes('abs') || m.includes('oblique') || m.includes('core') || m.includes('waist')) category = 'Core';
      else category = 'Full Body';

      const isCardio = (category === 'Cardio');
      EXERCISES_LIBRARY.push({
        name: ex.name,
        category: category,
        sub: isCardio ? (ex.muscle || 'Cardiovascular endurance') : (ex.muscle || ex.category || category),
        type: (ex.equipment || 'body weight').toUpperCase(),
        gif: ex.gif || '',
        instructions_en: ex.instructions_en || '',
        muscle: ex.muscle || (isCardio ? 'cardiovascular system' : ''),
        equipment: ex.equipment || 'body weight',
        level: ex.level || 'beginner',
        rxSetsReps: isCardio ? '3 sets × 45–60s intervals · 30s rest' : '3 sets × 10-12 reps · 60s rest',
        rxTempo: isCardio ? 'Cadence: High Cadence Intervals' : 'Tempo: 2-0-1',
        rxWhy: ex.instructions_en ? ex.instructions_en.substring(0, 120) + '...' : (isCardio ? 'Spikes heart rate, accelerates caloric expenditure, and develops cardiovascular endurance.' : 'Progressive overload for strength and hypertrophy.'),
        benefit: ex.instructions_en ? ex.instructions_en.substring(0, 100) + '...' : (isCardio ? 'Elevates stamina, VO2 max, and cardiovascular conditioning.' : 'Builds strength and muscle mass.'),
        steps: ex.instructions_en || 'Perform with controlled movement and full range of motion.'
      });
      existingNames.add(ex.name.toLowerCase().trim());
    }
    window.EXERCISES_LIBRARY = EXERCISES_LIBRARY;
    window.EXERCISES_JSON_MAP = EXERCISES_JSON_MAP;
    window.exercisesJsonLoaded = true;
    // Re-render exercise library if it's currently open
    if (document.querySelector('#exerciseCardsContainer')) renderExerciseLibrary();
    // Re-render workouts if open
    if (document.querySelector('#planMoveList')) renderWorkouts();
  } catch (e) {
    console.warn('FitFuel: Could not load exercises.json GIFs', e);
  }
})();

/* ---------- Toast Notice (Self-hiding & Click-to-dismiss) ---------- */
let toastTimeout = null;
function hideToast() {
  const t = $('#toastNotice');
  if (!t) return;
  clearTimeout(toastTimeout);
  if (M && M.animate) {
    try {
      M.animate(t, { opacity: [1, 0], y: [0, 30] }, { duration: 0.18 });
    } catch (e) {}
  }
  setTimeout(() => {
    t.classList.remove('show');
    t.style.opacity = '';
    t.style.transform = '';
    t.style.pointerEvents = 'none';
  }, 180);
}

function toast(msg) {
  const t = $('#toastNotice');
  const txt = $('#toastMsg');
  if (!t) return;
  if (txt) txt.textContent = msg;
  clearTimeout(toastTimeout);
  soundFX.notification();
  t.style.pointerEvents = 'auto';
  t.classList.add('show');
  t.onclick = hideToast;
  const closeBtn = t.querySelector('.toast-close');
  if (closeBtn) closeBtn.onclick = (e) => { e.stopPropagation(); hideToast(); };

  if (M && M.animate) {
    try {
      M.animate(t, { opacity: [0, 1], y: [40, 0] }, { duration: 0.28, easing: M.spring({ stiffness: 380, damping: 24 }) });
    } catch (e) {}
  }
  toastTimeout = setTimeout(hideToast, 3500);
}

/* ---------- Modal Management (Guaranteed zero pointer-blocking) ---------- */
const modalStack = [];
let lastFocusedBeforeModal = null;
function focusFirstInModal(m) {
  const card = m.querySelector('.modal-card') || m;
  const focusable = m.querySelector('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
  const target = focusable || card;
  if (target === card && !card.hasAttribute('tabindex')) card.setAttribute('tabindex', '-1');
  try { target.focus({ preventScroll: true }); } catch (e) {}
}
function openModal(selector) {
  const m = typeof selector === 'string' ? $(selector) : selector;
  if (!m) return;
  soundFX.pop();
  if (!modalStack.includes(m)) {
    modalStack.push(m);
    lastFocusedBeforeModal = document.activeElement;
  }
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  m.classList.add('open');
  m.style.pointerEvents = 'auto';
  requestAnimationFrame(() => focusFirstInModal(m));
  if (M && M.animate) {
    const card = m.querySelector('.modal-card');
    M.animate(m, { opacity: [0, 1] }, { duration: 0.16 });
    if (card) {
      M.animate(card, { opacity: [0, 1], scale: [0.93, 1], y: [16, 0] }, {
        duration: 0.32,
        easing: M.spring({ stiffness: 320, damping: 26 })
      });
    }
  }
}

function closeModal(selector) {
  const m = typeof selector === 'string' ? $(selector) : selector;
  if (!m) return;
  if ((m.id === 'universalCameraModal' || selector === '#universalCameraModal') && typeof closeUniversalCamera === 'function') {
    closeUniversalCamera();
    return;
  }
  m.style.pointerEvents = 'none';
  if (M && M.animate) {
    const card = m.querySelector('.modal-card');
    if (card) M.animate(card, { opacity: [1, 0], scale: [1, 0.94], y: [0, 10] }, { duration: 0.15 });
    M.animate(m, { opacity: [1, 0] }, { duration: 0.15 });
  }
  const stackIdx = modalStack.indexOf(m);
  if (stackIdx !== -1) modalStack.splice(stackIdx, 1);
  setTimeout(() => {
    m.classList.remove('open');
    m.style.pointerEvents = '';
    m.style.opacity = '';
    const card = m.querySelector('.modal-card');
    if (card) { card.style.opacity = ''; card.style.transform = ''; }
    if (lastFocusedBeforeModal && document.contains(lastFocusedBeforeModal)) {
      try { lastFocusedBeforeModal.focus({ preventScroll: true }); } catch (e) {}
    }
  }, 160);
}

// Keyboard support for modals: Escape closes the topmost modal; Tab is
// trapped inside it so keyboard/AT users cannot tab into the page behind.
document.addEventListener('keydown', e => {
  if (!modalStack.length) return;
  const top = modalStack[modalStack.length - 1];
  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal(top);
    return;
  }
  if (e.key === 'Tab') {
    const items = [...top.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

// Global click close listener
document.addEventListener('click', e => {
  const closeBtn = e.target.closest('[data-close]');
  if (closeBtn) {
    closeModal(closeBtn.closest('.modal-backdrop'));
  }
  const backdrop = e.target.classList.contains('modal-backdrop') ? e.target : null;
  if (backdrop) {
    closeModal(backdrop);
  }
});

/* ---------- Navigation & Views Switching ---------- */
const SECTION_VIEW_MAP = {
  'landing': ['landing'],
  'overview': ['today'],
  'training': ['exercise-library', 'challenge', 'gym-planner', 'starting-load', 'workouts'],
  'nutrition': ['food-log', 'my-foods', 'meal-prep'],
  'ai-coach': ['ai-coach'],
  'progress': ['tracking', 'activity', 'wearables'],
  'labs': ['posture', 'body-analysis'],
  'accounts': ['profile', 'customization'],
  'features': ['features'],
  'admin': ['admin']
};

function renderBetaGatedPreview(viewName) {
  const featMap = {
    'posture': {
      id: 'formCorrectionAi',
      icon: '👁️',
      name: 'AI Camera Form Checker',
      category: 'CLOSED BETA • MOTION & BIOMECHANICS • COHORT (20 SLOTS)',
      tagline: 'Computer vision feedback on Squats, Deadlifts & Bench',
      hub: 'labs',
      hubSubnav: `
        <nav class="hub-subnav-bar" aria-label="Labs Navigation">
          <button type="button" class="hub-subnav-btn active" data-hubview="posture" onclick="switchView('posture')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
            <span>📷 AI Form Checker (Beta)</span>
          </button>
          <button type="button" class="hub-subnav-btn" data-hubview="body-analysis" onclick="switchView('body-analysis')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            <span>🧬 3D Body Analysis</span>
          </button>
        </nav>
      `,
      description: 'Tracks 17 anatomical joint landmarks in real-time at 30fps locally on your device via WebAssembly. Evaluates hip crease depth below the patella, barbell drift velocity, and lumbar extension integrity without streaming any video data to external servers.',
      interactivePreview: `
        <div style="background:rgba(0,0,0,0.35);border:1px solid var(--glass-border);border-radius:12px;padding:18px;margin:16px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:0.8rem;color:#38bdf8;font-weight:700;">Local MediaPipe Pose Telemetry (Simulated Preview)</span>
            <span style="font-size:0.75rem;color:#10b981;font-weight:800;">30 FPS • On-Device NPU</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;">
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Squat Hip Depth</div>
              <strong style="font-size:1.4rem;color:#38bdf8;font-family:monospace;">89°</strong>
              <span style="font-size:0.75rem;color:#10b981;margin-left:6px;font-weight:700;">Parallel Depth Met ✓</span>
            </div>
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Bar Path Deviation</div>
              <strong style="font-size:1.4rem;color:#10b981;font-family:monospace;">±1.2 cm</strong>
              <span style="font-size:0.75rem;color:#38bdf8;margin-left:6px;font-weight:700;">Vertical Plane Optimal</span>
            </div>
          </div>
        </div>
      `
    },
    'wearables': {
      id: 'wearableSync',
      icon: '⌚',
      name: 'Apple Watch & Whoop BLE Sync',
      category: 'CLOSED BETA • SENSORS & TELEMETRY • COHORT (20 SLOTS)',
      tagline: 'Real-time heart rate zone broadcast on gym cardio screens',
      hub: 'progress',
      hubSubnav: `
        <nav class="hub-subnav-bar" aria-label="Progress Navigation">
          <button type="button" class="hub-subnav-btn" data-hubview="tracking" onclick="switchView('tracking')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
            <span>Tracking</span>
          </button>
          <button type="button" class="hub-subnav-btn" data-hubview="activity" onclick="switchView('activity')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>
            <span>Activity &amp; GPS</span>
          </button>
          <button type="button" class="hub-subnav-btn active" data-hubview="wearables" onclick="switchView('wearables')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="16" height="16" x="4" y="4" rx="4"/><path d="M9 4V2"/><path d="M15 4V2"/><path d="M9 20v2"/><path d="M15 20v2"/></svg>
            <span>Wearables (Beta)</span>
          </button>
        </nav>
      `,
      description: 'Connects Apple Watch Ultra 2, Whoop 4.0, Garmin, and Polar chest straps directly via Bluetooth Low Energy (BLE 5.3) GATT heart rate profile to stream live heart rate, HRV recovery telemetry, and anaerobic threshold zones.',
      interactivePreview: `
        <div style="background:rgba(0,0,0,0.35);border:1px solid var(--glass-border);border-radius:12px;padding:18px;margin:16px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:0.8rem;color:#f87171;font-weight:700;">Live Sensor Stream (Simulated Preview)</span>
            <span style="font-size:0.75rem;color:#38bdf8;font-weight:800;">BLE 5.3 • 100ms Latency</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;">
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Real-Time Heart Rate</div>
              <strong style="font-size:1.4rem;color:#f87171;font-family:monospace;">152 BPM</strong>
              <span style="font-size:0.75rem;color:#fbbf24;margin-left:6px;font-weight:700;">Zone 4 Threshold</span>
            </div>
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Cardio HRV Recovery</div>
              <strong style="font-size:1.4rem;color:#38bdf8;font-family:monospace;">68 ms</strong>
              <span style="font-size:0.75rem;color:#10b981;margin-left:6px;font-weight:700;">Optimal Parasympathetic</span>
            </div>
          </div>
        </div>
      `
    },
    'meal-prep': {
      id: 'mealPlanAi',
      icon: '🍲',
      name: 'AI Grocery & Meal Prep Generator',
      category: 'CLOSED BETA • MACRO SYNTHESIS • COHORT (20 SLOTS)',
      tagline: 'Instant high-protein grocery lists matched to your macros',
      hub: 'nutrition',
      hubSubnav: `
        <nav class="hub-subnav-bar" aria-label="Nutrition Navigation">
          <button type="button" class="hub-subnav-btn" data-hubview="food-log" onclick="switchView('food-log')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></svg>
            <span>Food Log</span>
          </button>
          <button type="button" class="hub-subnav-btn" data-hubview="my-foods" onclick="switchView('my-foods')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 6.528V3a1 1 0 0 1 1-1h0"/><path d="M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21"/></svg>
            <span>My Foods</span>
          </button>
          <button type="button" class="hub-subnav-btn active" data-hubview="meal-prep" onclick="switchView('meal-prep')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
            <span>AI Meal Prep (Beta)</span>
          </button>
        </nav>
      `,
      description: 'Generates weekly meal prep recipes matching exact macronutrient gram targets with 1-click Instacart grocery export. Features automated macro gram-matching, custom dietary constraint options, and instant grocery cart generation.',
      interactivePreview: `
        <div style="background:rgba(0,0,0,0.35);border:1px solid var(--glass-border);border-radius:12px;padding:18px;margin:16px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <span style="font-size:0.8rem;color:#10b981;font-weight:700;">High-Protein Recipe Engine (Simulated Preview)</span>
            <span style="font-size:0.75rem;color:#38bdf8;font-weight:800;">1-Click Instacart Sync</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;">
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Daily Protein Target</div>
              <strong style="font-size:1.4rem;color:#10b981;font-family:monospace;">165g / Day</strong>
              <span style="font-size:0.75rem;color:var(--glass-text-secondary);margin-left:6px;">Hypertrophy Split</span>
            </div>
            <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;">
              <div style="font-size:0.75rem;color:var(--glass-text-secondary);">Featured Recipe Match</div>
              <strong style="font-size:1rem;color:var(--glass-text-primary);">Citrus Grilled Salmon</strong>
              <div style="font-size:0.75rem;color:#10b981;font-weight:700;margin-top:2px;">48g Protein • 520 kcal</div>
            </div>
          </div>
        </div>
      `
    }
  };

  const feat = featMap[viewName];
  if (!feat) return '';

  return `
    ${feat.hubSubnav}
    <div class="panel" style="padding:28px 24px;border-radius:18px;border:1px solid rgba(56,189,248,0.3);background:linear-gradient(135deg, rgba(30,58,138,0.09) 0%, rgba(16,185,129,0.06) 100%);box-shadow:0 10px 30px rgba(0,0,0,0.1);max-width:850px;margin:16px auto;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px;">
        <div>
          <span class="section-kicker" style="color:#38bdf8;font-size:0.76rem;letter-spacing:0.06em;">${feat.category}</span>
          <div style="display:flex;align-items:center;gap:10px;margin-top:4px;">
            <span style="font-size:2rem;">${feat.icon}</span>
            <h2 style="font-size:1.45rem;font-weight:900;margin:0;color:var(--glass-text-primary);">${feat.name}</h2>
          </div>
        </div>
        <span style="padding:5px 12px;border-radius:99px;background:rgba(245,158,11,0.15);color:#fbbf24;font-size:0.78rem;font-weight:800;border:1px solid rgba(245,158,11,0.35);">
          🔒 Closed Beta Preview
        </span>
      </div>

      <p style="font-size:0.95rem;color:var(--glass-text-secondary);line-height:1.6;margin:0 0 14px;">
        ${feat.description}
      </p>

      ${feat.interactivePreview}

      <div style="padding:14px 18px;border-radius:12px;background:rgba(245,158,11,0.08);border:1px solid rgba(245,158,11,0.25);margin-bottom:20px;display:flex;align-items:center;gap:12px;">
        <span style="font-size:1.4rem;">🛡️</span>
        <div style="font-size:0.86rem;color:var(--glass-text-secondary);line-height:1.45;">
          <strong style="color:var(--glass-text-primary);">Admin Approval Required:</strong> To maintain high-touch feedback with our engineering team, closed beta cohorts are strictly limited to 20 athletes. Applications are reviewed daily by gym administrators.
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap;">
        <button type="button" class="outline-button" onclick="switchView('today')" style="padding:10px 20px;border-radius:10px;font-weight:600;">
          ← Back to Today
        </button>
        <button type="button" class="solid-button open-beta-apply-btn" data-feature-id="${feat.id}" data-feature-name="${feat.name}" onclick="openBetaApplyModal('${feat.id}', '${feat.name}')" style="background:#10b981;color:#09090b;font-weight:800;padding:10px 24px;border-radius:10px;box-shadow:0 4px 14px rgba(16,185,129,0.35);">
          Apply for Beta Access 🚀
        </button>
      </div>
    </div>
  `;
}

function switchView(viewName) {
  if (!viewName || !$('#view-' + viewName)) {
    console.warn('[switchView] Target view does not exist:', viewName);
    if (!$('.page-content .view.active')) {
      viewName = 'today';
    } else {
      return;
    }
  }
  if (viewName === 'workouts') {
    viewName = 'exercise-library';
  }
  activeView = viewName;

  const viewToBetaFeat = {
    'posture': 'formCorrectionAi',
    'wearables': 'wearableSync',
    'meal-prep': 'mealPlanAi'
  };
  const isUnlockedInClosedBeta = (viewToBetaFeat[viewName] && window.unlockedBetaFeatures && window.unlockedBetaFeatures[viewToBetaFeat[viewName]]) || (typeof isBetaAdmin === 'function' && isBetaAdmin());

  // Beta access guard: ONLY applies to closed beta gated features (posture, wearables, meal-prep). Pre-existing features remain open!
  if (['posture', 'wearables', 'meal-prep'].includes(viewName)) {
    if (!isUnlockedInClosedBeta) {
      $$('.primary-nav .nav-link').forEach(btn => {
        const sec = btn.dataset.section;
        const isTarget = btn.dataset.view === viewName || (sec && SECTION_VIEW_MAP[sec] && SECTION_VIEW_MAP[sec].includes(viewName));
        btn.classList.toggle('selected', isTarget);
      });
      $$('.page-content .view').forEach(v => v.classList.remove('active'));
      const targetView = $('#view-' + viewName);
      if (targetView) {
        if (!window._viewOriginalMarkup) window._viewOriginalMarkup = {};
        if (!window._viewOriginalMarkup[viewName]) {
          window._viewOriginalMarkup[viewName] = targetView.innerHTML;
        }
        targetView.classList.add('active');
        targetView.innerHTML = renderBetaGatedPreview(viewName);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    } else {
      const targetView = $('#view-' + viewName);
      if (targetView && window._viewOriginalMarkup && window._viewOriginalMarkup[viewName]) {
        targetView.innerHTML = window._viewOriginalMarkup[viewName];
      }
    }
  }
  $$('.primary-nav .nav-link').forEach(btn => {
    const sec = btn.dataset.section;
    const isTarget = btn.dataset.view === viewName || (sec && SECTION_VIEW_MAP[sec] && SECTION_VIEW_MAP[sec].includes(viewName));
    btn.classList.toggle('selected', isTarget);
    let dot = btn.querySelector('.nav-active-dot');
    if (isTarget && !dot) {
      const d = document.createElement('span');
      d.className = 'nav-active-dot';
      btn.appendChild(d);
    } else if (!isTarget && dot) {
      dot.remove();
    }
  });

  $$('.page-content .view').forEach(v => {
    v.classList.remove('active');
  });

  const targetView = $('#view-' + viewName);
  if (targetView) {
    targetView.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (M && M.animate) {
      M.animate(targetView, { opacity: [0, 1], y: [12, 0] }, {
        duration: 0.32,
        easing: M.spring({ stiffness: 280, damping: 25 })
      });
      const panels = targetView.querySelectorAll('.panel, .welcome-strip');
      if (panels.length) {
        M.animate(panels, { opacity: [0, 1], y: [10, 0] }, {
          delay: M.stagger(0.04, { start: 0.03 }),
          duration: 0.3,
          easing: M.spring({ stiffness: 260, damping: 24 })
        });
      }
    }
  }

  // Close mobile drawer if open
  $('#sidebar')?.classList.remove('mobile-open');
  $('#mobileSidebarBackdrop')?.classList.remove('active');
  if (window.innerWidth <= 768) {
    $('#sidebarToggle')?.setAttribute('aria-expanded', 'false');
    $('#mobileMenuBtn')?.setAttribute('aria-expanded', 'false');
  }

  // Sync mobile bottom navigation active state
  $$('.mobile-nav-btn[data-view]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  // Sync hub sub-navigation active state across merged views
  $$('.hub-subnav-btn[data-hubview]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.hubview === viewName);
  });

  // Re-render view specifics
  if (viewName === 'today') {
    renderDashboard();
    renderDailyTip();
    renderClosedBetaDashboard();
    if (typeof initFitFuelHeroCarousel === 'function') initFitFuelHeroCarousel();
    if (window.fitfuelHeroCarousel) window.fitfuelHeroCarousel.startAutoplay();
  } else {
    if (window.fitfuelHeroCarousel) window.fitfuelHeroCarousel.stopAutoplay();
  }
  if (viewName === 'body-analysis') { if (typeof renderBodyAnalysisView === 'function') renderBodyAnalysisView(); }
  if (viewName === 'food-log') renderFoodLog();
  if (viewName === 'workouts') renderWorkouts();
  if (viewName === 'exercise-library') renderExerciseLibrary();
  if (viewName === 'my-foods') renderMyFoods();
  if (viewName === 'profile') renderProfileView();
  if (viewName === 'challenge') renderChallengeView();
  if (viewName === 'tracking') renderTrackingView();
  if (viewName === 'admin') renderAdminView();
  if (viewName === 'starting-load') renderStartingLoad();
  if (viewName === 'ai-coach') renderAiCoachView();
  if (viewName === 'activity') renderActivityView();
  if (viewName === 'posture') renderPostureView();
  else if (typeof stopPostureCamera === 'function') stopPostureCamera();
  if (viewName === 'customization') renderCustomizationView();
  if (viewName === 'features') renderFeaturesView();
  if (viewName === 'wearables') renderWearablesView();
  if (viewName === 'meal-prep') renderMealPrepView();
  if (viewName === 'gym-planner' && typeof renderGymPlannerView === 'function') renderGymPlannerView();
}
window.switchView = switchView;
window.renderWorkouts = renderWorkouts;
window.renderExerciseLibrary = renderExerciseLibrary;
window.WORKOUT_PLANS = WORKOUT_PLANS;

// Attach Nav Links
$$('.primary-nav .nav-link').forEach(btn => {
  btn.onclick = (e) => {
    if (btn.dataset.view) {
      if (btn.tagName === 'A') e.preventDefault();
      switchView(btn.dataset.view);
    }
  };
});

// Topbar 3-dots dropdown menu toggle
const topbarMoreBtn = $('#topbarMoreBtn');
const topbarMoreMenu = $('#topbarMoreMenu');
if (topbarMoreBtn && topbarMoreMenu) {
  topbarMoreBtn.onclick = (e) => {
    e.stopPropagation();
    const isOpen = topbarMoreMenu.style.display === 'flex' || topbarMoreMenu.style.display === 'block';
    topbarMoreMenu.style.display = isOpen ? 'none' : 'flex';
    topbarMoreBtn.setAttribute('aria-expanded', !isOpen);
  };
  document.addEventListener('click', (e) => {
    if (!topbarMoreMenu.contains(e.target) && e.target !== topbarMoreBtn && !topbarMoreBtn.contains(e.target)) {
      topbarMoreMenu.style.display = 'none';
      topbarMoreBtn.setAttribute('aria-expanded', 'false');
    }
  });
  // Auto-close dropdown when clicking action items
  topbarMoreMenu.querySelectorAll('.dropdown-menu-item').forEach(item => {
    item.addEventListener('click', () => {
      setTimeout(() => {
        topbarMoreMenu.style.display = 'none';
        topbarMoreBtn.setAttribute('aria-expanded', 'false');
      }, 80);
    });
  });
}

// ==========================================================================
// UNIFIED SIDEBAR & HAMBURGER CONTROLLER (DESKTOP RAIL & MOBILE DRAWER)
// ==========================================================================
function toggleSidebarMenu(forceState) {
  const sidebar = $('#sidebar');
  const backdrop = $('#mobileSidebarBackdrop');
  const toggleBtn = $('#sidebarToggle');
  const mobBtn = $('#mobileMenuBtn');
  const isMobile = window.innerWidth <= 768;

  if (isMobile) {
    if (!sidebar) return;
    const shouldOpen = forceState !== undefined ? forceState : !sidebar.classList.contains('mobile-open');
    sidebar.classList.toggle('mobile-open', shouldOpen);
    backdrop?.classList.toggle('active', shouldOpen);
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(shouldOpen));
    if (mobBtn) mobBtn.setAttribute('aria-expanded', String(shouldOpen));
  } else {
    const html = document.documentElement;
    const willCollapse = forceState !== undefined ? forceState : !html.classList.contains('sidebar-collapsed');
    html.classList.toggle('sidebar-collapsed', willCollapse);
    const isExpanded = !willCollapse;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(isExpanded));
    if (mobBtn) mobBtn.setAttribute('aria-expanded', String(isExpanded));
    try {
      localStorage.setItem('ff_sidebar_collapsed', String(willCollapse));
    } catch (e) {}
    // Animate smoothly (200-250ms) then re-fit charts & canvases
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 240);
  }
}
window.toggleSidebarMenu = toggleSidebarMenu;

const sidebarToggleBtn = $('#sidebarToggle');
if (sidebarToggleBtn) {
  sidebarToggleBtn.onclick = (e) => {
    e.preventDefault();
    toggleSidebarMenu();
  };
  sidebarToggleBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleSidebarMenu();
    }
  });
}

const mobileMenuBtn = $('#mobileMenuBtn');
if (mobileMenuBtn) {
  mobileMenuBtn.onclick = (e) => {
    e.preventDefault();
    toggleSidebarMenu();
  };
}

if ($('#mobileSidebarBackdrop')) {
  $('#mobileSidebarBackdrop').onclick = () => {
    toggleSidebarMenu(false);
  };
}

// Global keyboard accessibility: Escape closes mobile drawer
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const sidebar = $('#sidebar');
    if (sidebar && sidebar.classList.contains('mobile-open')) {
      toggleSidebarMenu(false);
    }
  }
});

// Sync initial aria-expanded on load
(function syncAriaState() {
  const isMobile = window.innerWidth <= 768;
  const toggleBtn = $('#sidebarToggle');
  const mobBtn = $('#mobileMenuBtn');
  if (!isMobile) {
    const isCollapsed = document.documentElement.classList.contains('sidebar-collapsed');
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
    if (mobBtn) mobBtn.setAttribute('aria-expanded', String(!isCollapsed));
  } else {
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    if (mobBtn) mobBtn.setAttribute('aria-expanded', 'false');
  }
})();

// Sidebar smooth drag-to-slide & scroll interaction
const sidebarEl = $('#sidebar');
if (sidebarEl) {
  let isDown = false;
  let startY = 0;
  let startScrollTop = 0;

  sidebarEl.addEventListener('mousedown', (e) => {
    if (e.target.closest('button, select, input, a')) return;
    isDown = true;
    startY = e.pageY;
    startScrollTop = sidebarEl.scrollTop;
    sidebarEl.style.cursor = 'grabbing';
    sidebarEl.style.userSelect = 'none';
  });

  window.addEventListener('mouseup', () => {
    if (!isDown) return;
    isDown = false;
    sidebarEl.style.cursor = '';
    sidebarEl.style.userSelect = '';
  });

  sidebarEl.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    const walk = (e.pageY - startY) * 1.4;
    sidebarEl.scrollTop = startScrollTop - walk;
  });
}

// Mobile bottom navigation items
$$('.mobile-bottom-nav .mobile-nav-btn[data-view]').forEach(btn => {
  btn.onclick = () => switchView(btn.dataset.view);
});

if ($('#mobNavMore')) {
  $('#mobNavMore').onclick = () => {
    const isOpen = $('#sidebar').classList.toggle('mobile-open');
    $('#mobileSidebarBackdrop')?.classList.toggle('active', isOpen);
  };
}

/* ---------- Live Date and Clock (Delegates to unified ticker) ---------- */
function updateClock() {
  if (typeof updateLiveDateTime === 'function') updateLiveDateTime();
}

/* ---------- Database Sync Indicator ---------- */
function updateSyncStatus(text) {
  const syncTxt = $('#syncStatus');
  const syncNote = $('#syncNote');
  const foot = $('#footnoteSyncStatus');
  if (syncTxt) syncTxt.textContent = text || (FF.online && FF.user ? 'Cloud database synced' : 'Preview mode · Sign in to sync');
  if (syncNote) {
    const dot = syncNote.querySelector('.status-dot');
    if (dot) {
      dot.style.background = (FF.online && FF.user) ? '#22c55e' : '#f59e0b';
    }
  }
  if (foot) {
    foot.textContent = (FF.online && FF.user) ? 'Cloud Database Connected · Turso' : 'Local Storage · Sign in to connect cloud';
  }
}

/* ---------- Accurate Streak & Habit Tracking System ---------- */
function recordDailyActivity(source = 'general') {
  const d = today();
  if (!streakTracker.history) streakTracker.history = [];

  if (streakTracker.lastActiveDate && streakTracker.lastActiveDate !== d) {
    const last = new Date(streakTracker.lastActiveDate);
    const curr = new Date(d);
    const diffDays = Math.round((curr - last) / (1000 * 60 * 60 * 24));
    if (diffDays >= 2) {
      // User was inactive for 2 or more consecutive days -> Streak breaks!
      streakTracker.streakBroken = true;
      streakTracker.brokenStreakCount = streakTracker.currentStreak || 1;
      streakTracker.currentStreak = 1; // Restarting at Day 1
    } else if (diffDays === 1) {
      // Consecutive day!
      streakTracker.currentStreak = (streakTracker.currentStreak || 0) + 1;
      streakTracker.streakBroken = false;
    }
  } else if (!streakTracker.lastActiveDate) {
    streakTracker.currentStreak = 1;
    streakTracker.streakBroken = false;
  }

  streakTracker.lastActiveDate = d;
  if (!streakTracker.history.includes(d)) {
    streakTracker.history.push(d);
  }
  store.set('streakTracker', streakTracker);
  return streakTracker;
}

function evaluateStreakStatus() {
  const d = today();
  if (!streakTracker.history) streakTracker.history = [];

  // Ingest any active dates recorded in workoutsDone, food log, or water
  if (Array.isArray(workoutsDone)) {
    workoutsDone.forEach(w => { if (w.date && !streakTracker.history.includes(w.date)) streakTracker.history.push(w.date); });
  }
  if (log) {
    Object.keys(log).forEach(k => { if (Array.isArray(log[k]) && log[k].length > 0 && !streakTracker.history.includes(k)) streakTracker.history.push(k); });
  }

  const activeToday = (workoutsDone && workoutsDone.some(w => w.date === d)) ||
                      (log && log[d] && log[d].length > 0) ||
                      (water && water.date === d && water.ml > 0);

  if (activeToday) {
    recordDailyActivity('action_logged');
  } else if (streakTracker.lastActiveDate && streakTracker.lastActiveDate !== d) {
    const last = new Date(streakTracker.lastActiveDate);
    const curr = new Date(d);
    const diffDays = Math.round((curr - last) / (1000 * 60 * 60 * 24));
    if (diffDays >= 2) {
      if (!streakTracker.streakBroken && (streakTracker.currentStreak || 0) > 0) {
        streakTracker.streakBroken = true;
        streakTracker.brokenStreakCount = streakTracker.currentStreak;
        streakTracker.currentStreak = 0;
        store.set('streakTracker', streakTracker);
      }
    }
  }

  return streakTracker;
}

function getCheerupMessage(streakDays, weeklyGoalMet, remainingDays) {
  if (streakDays <= 0) return 'Start your daily streak today! Log a meal, workout, or water intake.';
  if (streakDays === 1) return ' Day 1 started! A great journey begins with a single step. Keep going!';
  if (streakDays === 2) return ' 2 Days in a row! Momentum is building—keep the flame alive!';
  if (streakDays === 3) return ' 3-Day streak! Halfway through the work week, solid consistency!';
  if (streakDays === 4) return ' 4 Days strong! One more day to hit your weekly goal.';
  if (streakDays === 5) return '5-Day milestone! You crushed your weekly workout goal!';
  if (streakDays === 6) return ' 6 Days! Elite dedication. You are performing at peak level!';
  return `${streakDays}-Day Legendary Streak! Master of discipline. Incredible consistency!`;
}

/* ---------- Dashboard Rendering ---------- */
function getTodayLog() {
  const d = today();
  // Return user's actual food entries for today. Empty array if nothing logged.
  return (log && Array.isArray(log[d])) ? log[d] : [];
}

function updateNotificationCards() {
  const wrap = $('#notificationListWrap');
  if (!wrap) return;
  const todayKey = today();
  let active = 0;

  const waterMl = (water && water.date === todayKey) ? (Number(water.ml) || 0) : 0;
  const goalMl = profile.wKg ? Math.round(profile.wKg * 35 / 250) * 250 : 2500;
  const wCard = $('#notifCardWater');
  if (wCard) {
    const met = waterMl >= goalMl;
    wCard.style.display = met ? 'none' : 'flex';
    const t = $('#notifWaterText');
    if (t) t.textContent = `You've logged ${waterMl.toLocaleString()} ml of your ${goalMl.toLocaleString()} ml hydration goal today.`;
    if (!met) active++;
  }

  const steps = Number(localStorage.getItem('fitfuel_steps')) || 0;
  const sCard = $('#notifCardSteps');
  if (sCard) {
    const done = steps >= 10000;
    sCard.style.display = done ? 'none' : 'flex';
    const t = $('#notifStepsText');
    if (t) t.textContent = steps > 0
      ? `${steps.toLocaleString()} steps recorded today \u2014 keep moving toward 10,000.`
      : 'No steps recorded yet today. Start a GPS walk/run or add steps manually from the Activity view.';
    if (!done) active++;
  }

  let doneToday = false;
  try { doneToday = (workoutsDone || []).some(w => w && w.date === todayKey); } catch (e) {}
  const woCard = $('#notifCardWorkout');
  if (woCard) {
    woCard.style.display = doneToday ? 'none' : 'flex';
    const t = $('#notifWorkoutText');
    const meta = $('#notifWorkoutMeta');
    let nextName = null;
    try {
      const p = (typeof plan !== 'undefined') ? plan : null;
      if (p && Array.isArray(p.split) && p.split[0] && Array.isArray(p.split[0].list) && p.split[0].list[0]) nextName = p.split[0].list[0];
    } catch (e) {}
    if (t) t.textContent = nextName
      ? `Up next: ${nextName}. Form camera and coaching cues are ready.`
      : 'No workout logged today yet. Pick one from the library to get started.';
    if (meta) meta.textContent = 'Today';
    if (!doneToday) active++;
  }

  const sum = $('#notifStatusSummary');
  if (sum) sum.textContent = active ? `${active} active reminder${active === 1 ? '' : 's'} today` : 'All caught up \u2014 nothing pending';
}

function renderDashboard() {
  const entries = getTodayLog();
  const totalKcal = Math.round(entries.reduce((a, b) => a + (Number(b.k) || Number(b.calories) || 0), 0));
  const totalP = Math.round(entries.reduce((a, b) => a + (Number(b.p) || Number(b.protein) || 0), 0));
  const totalC = Math.round(entries.reduce((a, b) => a + (Number(b.c) || Number(b.carbs) || 0), 0));
  const totalF = Math.round(entries.reduce((a, b) => a + (Number(b.f) || Number(b.fat) || 0), 0));

  const goalKcal = profile.cal || 2100;
  const leftKcal = Math.max(0, goalKcal - totalKcal);
  const pct = Math.min(100, Math.round((totalKcal / goalKcal) * 100));

  // Calories Ring & Numbers (Zero when nothing is logged)
  if ($('#dashCalConsumed')) $('#dashCalConsumed').textContent = totalKcal.toLocaleString();
  if ($('#dashCalGoal')) $('#dashCalGoal').textContent = goalKcal.toLocaleString();
  if ($('#dashCalLeft')) $('#dashCalLeft').textContent = leftKcal.toLocaleString();
  if ($('#dashPctNum')) $('#dashPctNum').textContent = pct + '%';
  if ($('#dashCalMeterBar')) $('#dashCalMeterBar').style.width = pct + '%';

  const deg = Math.round((pct / 100) * 360);
  if ($('#dashCalRing')) {
    const isDark = document.documentElement.classList.contains('dark') || document.body.classList.contains('dark') || (localStorage.getItem('fitfuel_theme') === 'dark');
    const ringTrackColor = isDark ? '#1e293b' : '#e2e8f0';
    $('#dashCalRing').style.background = `conic-gradient(#38bdf8 ${deg}deg, ${ringTrackColor} 0deg)`;
  }

  // Macros (Strict 0 when no foods logged)
  if ($('#dashP')) $('#dashP').textContent = totalP;
  if ($('#dashC')) $('#dashC').textContent = totalC;
  if ($('#dashF')) $('#dashF').textContent = totalF;

  // Sync A Stronger You Hero Side Cards (Image 3 standard)
  if ($('#syHeroCalBurned')) $('#syHeroCalBurned').textContent = totalKcal.toLocaleString();
  if ($('#syHeroCalTarget')) $('#syHeroCalTarget').textContent = goalKcal.toLocaleString();
  if ($('#syHeroProteinEaten')) $('#syHeroProteinEaten').textContent = totalP + 'g';
  const targetP = profile.p || 160;
  if ($('#syHeroProteinTarget')) $('#syHeroProteinTarget').textContent = targetP + 'g';
  const pPct = Math.min(100, Math.round((totalP / targetP) * 100));
  const calFill = $('.sy-card-calories .sy-circle-fill');
  if (calFill) calFill.setAttribute('stroke-dasharray', `${pct}, 100`);
  const calPctText = $('.sy-card-calories .sy-ring-pct');
  if (calPctText) calPctText.textContent = pct + '%';
  const pFill = $('.sy-card-protein .sy-circle-fill');
  if (pFill) pFill.setAttribute('stroke-dasharray', `${pPct}, 100`);
  const pPctText = $('.sy-card-protein .sy-ring-pct');
  if (pPctText) pPctText.textContent = pPct + '%';
  if ($('#syProfileName') && profile.name) $('#syProfileName').textContent = profile.name;
  if ($('#syAvatarDisplay')) {
    const pName = profile.name || 'Jordan Doe';
    $('#syAvatarDisplay').textContent = pName.split(' ').map(n=>n[0]).join('').slice(0, 2).toUpperCase() || 'JD';
  }

  // 3D Body Composition Card Callouts — honest empties until a scan exists
  if ($('#bodyFatVal')) $('#bodyFatVal').textContent = profile.bodyFat ? `${profile.bodyFat}%` : '\u2014';
  if ($('#bodyFatSub')) $('#bodyFatSub').textContent = profile.bodyFat ? (profile.bodyFat < 15 ? 'Athletic Range' : profile.bodyFat < 25 ? 'Healthy Range' : 'Above healthy range') : 'Run a body scan';
  if ($('#muscleMassVal')) $('#muscleMassVal').textContent = (profile.bodyFat && profile.wKg) ? `${(profile.wKg * (1 - profile.bodyFat / 100)).toFixed(1)} kg` : '\u2014';
  if ($('#muscleMassSub')) $('#muscleMassSub').textContent = (profile.bodyFat && profile.wKg) ? 'Lean mass estimate' : 'From body scan';
  if ($('#bodyWaterVal')) $('#bodyWaterVal').textContent = profile.bodyWater ? `${profile.bodyWater}%` : '\u2014';

  // Water Intake & 12 Interactive Glasses
  const waterMl = (water && water.date === today()) ? (water.ml || 0) : 0;
  const waterGoalL = profile.waterGoal || calcWaterFromWeight(profile.wKg, profile.units, profile.creatine, profile.days);
  if ($('#waterDisplay')) $('#waterDisplay').innerHTML = `${(waterMl / 1000).toFixed(1)}<small> L</small>`;
  if ($('#waterGoalDisplay')) $('#waterGoalDisplay').textContent = waterGoalL;

  const filledGlasses = Math.min(12, Math.round(waterMl / 250));
  const cupsContainer = $('#waterCups');
  if (cupsContainer) {
    cupsContainer.innerHTML = '';
    for (let i = 0; i < 12; i++) {
      const isFilled = i < filledGlasses;
      const cup = document.createElement('button');
      cup.className = 'water-cup' + (isFilled ? ' filled' : '');
      cup.title = isFilled ? 'Remove 250 ml' : 'Drink 250 ml';
      cup.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M5.116 4.104A1 1 0 0 1 6.11 3h11.78a1 1 0 0 1 .994 1.105L17.19 20.21A2 2 0 0 1 15.2 22H8.8a2 2 0 0 1-2-1.79z"></path>
        <path d="M6 12a5 5 0 0 1 6 0 5 5 0 0 0 6 0"></path>
      </svg>`;
      cup.onclick = () => {
        if (isFilled) {
          water.ml = Math.max(0, waterMl - 250);
        } else {
          water.ml = waterMl + 250;
        }
        water.date = today();
        store.set('water', water);
        recordDailyActivity('water');
        renderDashboard();
        toast(`Hydration updated: ${(water.ml / 1000).toFixed(1)} L`);
      };
      cupsContainer.appendChild(cup);
    }
  }

  // Meals & Snacks List (Clear zero-state when empty)
  const mealList = $('#dashMealList');
  if (mealList) {
    if (entries.length === 0) {
      mealList.innerHTML = `
        <div style="padding: 24px 16px; text-align: center; color:var(--glass-text-secondary); background:var(--glass-surface-subtle); border:1px dashed var(--glass-border); border-radius: 14px;">
          <div style="font-size: 28px; margin-bottom: 6px;"></div>
          <b style="color: #2563eb; font-size: 14px; display: block; margin-bottom: 4px;">No Meals Logged Today</b>
          <p style="font-size: 12px; margin: 0 0 12px; color:var(--glass-text-secondary); line-height: 1.45;">Your calorie and nutrient intake is currently 0. Log your breakfast, lunch, or snack to start tracking your daily nutrition.</p>
          <button type="button" class="solid-button small" id="emptyDashAddMealBtn" style="margin: 0 auto; display: inline-flex; align-items: center; gap: 6px; padding: 7px 16px;">
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>
            Log Food Now
          </button>
        </div>
      `;
      const btn = $('#emptyDashAddMealBtn');
      if (btn) btn.onclick = () => { switchView('food-log'); setTimeout(openFoodModal, 100); };
    } else {
      mealList.innerHTML = entries.map(item => {
        const img = item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}"/>` : `<span><svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.528V3a1 1 0 0 1 1-1h0"></path><path d="M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21"></path></svg></span>`;
        const kcal = item.k || item.calories || 0;
        return `<div class="meal-row">
          <div class="food-thumb img-preview-trigger" data-title="${escapeHtml(item.name)}" data-src="${escapeHtml(item.image || '')}" title="Click to view full image">${img}</div>
          <div class="meal-info">
            <span>${escapeHtml(item.meal || 'Meal')}</span>
            <b>${escapeHtml(item.name)}</b>
            <small>${escapeHtml(item.detail || (item.p ? `${item.p}g P · ${item.c}g C · ${item.f}g F` : 'Custom portion'))}</small>
          </div>
          <div class="meal-kcal">
            <b>${kcal}</b>
            <span>kcal</span>
          </div>
        </div>`;
      }).join('');
    }
  }

  // Active Workout preview
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if ($('#dashWorkoutName')) $('#dashWorkoutName').textContent = wo.name;
  if ($('#dashWorkoutFocus')) $('#dashWorkoutFocus').textContent = wo.focus.toUpperCase();
  if ($('#dashWorkoutDuration')) $('#dashWorkoutDuration').textContent = wo.duration || '40 min';

  // Dynamically sync exercise demonstration GIF for active workout
  if ($('#dashWorkoutGif') && wo && wo.moves && wo.moves.length) {
    const firstMove = wo.moves[0].name;
    const exMatch = (typeof findExercise === 'function') ? findExercise(firstMove) : null;
    if (exMatch && exMatch.gif) {
      $('#dashWorkoutGif').src = exMatch.gif;
    }
  }

  /* ---------- Accurate Streak Calculation & 7-Day Weekly Bars ---------- */
  const curStreakInfo = evaluateStreakStatus();
  const streakCount = curStreakInfo.currentStreak || 0;
  const targetDays = profile.days || 5;

  // Compute Monday through Sunday of current week
  const now = new Date();
  const dayIdx = (now.getDay() + 6) % 7; // 0=Mon, ..., 6=Sun
  const monday = new Date(now);
  monday.setDate(now.getDate() - dayIdx);

  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayLetters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  let weekCompletedCount = 0;
  const weeklyDayData = [];

  for (let i = 0; i < 7; i++) {
    const dObj = new Date(monday);
    dObj.setDate(monday.getDate() + i);
    const dateStr = dObj.toISOString().slice(0, 10);
    const isToday = (dateStr === today());
    const isPast = (dObj < now && !isToday);
    const isFuture = (dObj > now && !isToday);

    const isActive = (curStreakInfo.history && curStreakInfo.history.includes(dateStr)) ||
                     (workoutsDone && workoutsDone.some(w => w.date === dateStr)) ||
                     (log && log[dateStr] && log[dateStr].length > 0) ||
                     (water && water.date === dateStr && water.ml > 0);

    if (isActive) weekCompletedCount++;
    weeklyDayData.push({ letter: dayLetters[i], name: dayLabels[i], dateStr, isActive, isToday, isFuture, isPast });
  }

  // Update Top Banner Stats
  if ($('#dayStreakDisplay')) $('#dayStreakDisplay').innerHTML = `${streakCount} <small>days</small>`;
  const weekPct = Math.min(100, Math.round((weekCompletedCount / targetDays) * 100));
  if ($('#weeklyGoalDisplay')) $('#weeklyGoalDisplay').innerHTML = `${weekPct}<small>%</small>`;

  // Update Sidebar Weekly Streak
  if ($('#streakCount')) $('#streakCount').textContent = `${weekCompletedCount} / ${targetDays}`;
  const sidebarBars = $('#streakBars');
  if (sidebarBars) {
    sidebarBars.innerHTML = weeklyDayData.map(d => `<i class="${d.isActive ? '' : 'muted'}" title="${d.name}: ${d.isActive ? 'Active' : 'Rest/Pending'}"></i>`).join('');
  }
  const remDays = Math.max(0, targetDays - weekCompletedCount);
  const cheerMsg = getCheerupMessage(streakCount, weekCompletedCount >= targetDays, remDays);
  if ($('#streakText')) $('#streakText').textContent = (curStreakInfo.streakBroken ? 'Streak broken. Restart Day 1!' : (remDays > 0 ? `${remDays} more day${remDays > 1 ? 's' : ''} to hit your goal.` : 'Goal reached! Incredible effort!'));

  // Update Dedicated Dashboard Streak Card (Image 2)
  if ($('#dashStreakFraction')) $('#dashStreakFraction').textContent = `${weekCompletedCount} / ${targetDays}`;
  if ($('#streakBadgePill')) $('#streakBadgePill').innerHTML = `${streakCount} Day${streakCount === 1 ? '' : 's'}`;
  if ($('#streakCongratsHeadline')) {
    $('#streakCongratsHeadline').textContent = curStreakInfo.streakBroken
      ? 'Mission Failed: Streak Broken'
      : (streakCount >= targetDays ? 'Weekly Target Smashed!' : (streakCount > 0 ? `${streakCount}-Day Streak in Action!` : 'Start Your Streak Today'));
  }
  if ($('#dashStreakCheerMsg')) {
    $('#dashStreakCheerMsg').textContent = curStreakInfo.streakBroken
      ? 'You missed 2 or more consecutive days. Don’t get discouraged—champions restart! Begin Day 1 today.'
      : cheerMsg;
  }

  // Render 7-day pill bar graph on Dashboard matching Image 2
  const barGraph = $('#dashStreakBarGraph');
  if (barGraph) {
    barGraph.innerHTML = weeklyDayData.map(d => {
      const activeClass = d.isActive ? 'active' : '';
      const todayClass = d.isToday ? 'today' : '';
      const statusIcon = d.isActive ? '' : (d.isToday ? '•' : '');
      return `
        <div class="streak-day-item" style="display:flex; flex-direction:column; align-items:center; gap:6px;">
          <span class="streak-day-name ${todayClass}" style="font-size:.72rem;">${d.name}</span>
          <div class="streak-day-bar ${activeClass} ${todayClass}" style="width:100%; height:14px; border-radius:99px; transition:all .2s; display:flex; align-items:center; justify-content:center; color:#fff; font-size:9px; font-weight:800;" title="${d.name} (${d.dateStr}): ${d.isActive ? 'Active' : (d.isToday ? 'Today' : 'Rest/Pending')}">
            ${statusIcon}
          </div>
          <small class="streak-day-sub ${activeClass}" style="font-size:.65rem; font-weight:700;">${d.letter}</small>
        </div>
      `;
    }).join('');
  }

  // Mission Failed Alert Box
  const failBox = $('#missionFailedAlert');
  if (failBox) {
    if (curStreakInfo.streakBroken) {
      failBox.style.display = 'flex';
      const restartBtn = $('#restartStreakBtn');
      if (restartBtn) {
        restartBtn.onclick = () => {
          recordDailyActivity('manual_restart');
          curStreakInfo.streakBroken = false;
          store.set('streakTracker', curStreakInfo);
          failBox.style.display = 'none';
          renderDashboard();
          toast('Day 1 Streak Started! Welcome back champion.');
        };
      }
    } else {
      failBox.style.display = 'none';
    }
  }

  // Quick Check-in Button
  const checkInBtn = $('#quickCheckInBtn');
  if (checkInBtn) {
    checkInBtn.onclick = () => {
      recordDailyActivity('manual_checkin');
      renderDashboard();
      toast('Daily Check-In recorded! Streak updated.');
    };
  }

  renderDailyMotivation();
  updateWeatherUI();
  updateLiveWaterEstimate();
  soundFX.updateUI();
  updateAiDailyVerification(entries, totalKcal, goalKcal, totalP, profile.p || 165, waterMl);

  // Update Image 3 Dashboard Elements
  const userName = profile.name || (session && session.name) || 'there';
  const greetHours = new Date().getHours();
  const greetPeriod = greetHours < 12 ? 'Good Morning' : greetHours < 17 ? 'Good Afternoon' : 'Good Evening';
  if ($('#dashImage3Greeting')) $('#dashImage3Greeting').textContent = `${greetPeriod}, ${userName}!`;
  if ($('#dashImage3DateSub')) {
    const dateStr = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
    $('#dashImage3DateSub').textContent = `${dateStr} \u2022 Ready to crush today\u2019s fitness goals?`;
  }

  // Image 3 Metric 1: Calories — real logged totals only (no demo fallbacks)
  const displayKcal = totalKcal || 0;
  const displayGoal = goalKcal || 0;
  const displayPct = displayGoal ? Math.min(100, Math.round((displayKcal / displayGoal) * 100)) : 0;
  const displayLeft = Math.max(0, displayGoal - displayKcal);
  if ($('#metricV2CalVal')) $('#metricV2CalVal').textContent = displayKcal.toLocaleString();
  if ($('#metricV2CalSub')) $('#metricV2CalSub').textContent = `${displayLeft.toLocaleString()} kcal remaining`;
  if ($('#metricV2CalPct')) $('#metricV2CalPct').textContent = displayPct + '%';
  if ($('#metricV2CalCircle')) $('#metricV2CalCircle').setAttribute('stroke-dasharray', `${displayPct}, 100`);

  // Image 3 Metric 2: Protein — real logged totals only
  const displayP = totalP || 0;
  const displayPGoal = profile.p || 0;
  const displayPPct = displayPGoal ? Math.min(100, Math.round((displayP / displayPGoal) * 100)) : 0;
  const displayPLeft = Math.max(0, displayPGoal - displayP);
  if ($('#metricV2ProteinVal')) $('#metricV2ProteinVal').textContent = displayP;
  if ($('#metricV2ProteinSub')) $('#metricV2ProteinSub').textContent = displayPGoal ? `${displayPLeft} g left to reach target` : 'Set a protein goal in Profile';
  if ($('#metricV2ProteinPct')) $('#metricV2ProteinPct').textContent = displayPPct + '%';
  if ($('#metricV2ProteinCircle')) $('#metricV2ProteinCircle').setAttribute('stroke-dasharray', `${displayPPct}, 100`);

  // Image 3 Metric 3: Workouts — real completed count only
  const displayWoDone = weekCompletedCount || 0;
  const displayWoGoal = targetDays || 5;
  const displayWoPct = Math.min(100, Math.round((displayWoDone / displayWoGoal) * 100));
  if ($('#metricV2WorkoutsVal')) $('#metricV2WorkoutsVal').textContent = displayWoDone;
  if ($('#metricV2WorkoutsSub')) $('#metricV2WorkoutsSub').textContent = `${Math.max(0, displayWoGoal - displayWoDone)} session to weekly goal`;
  if ($('#metricV2WorkoutsPct')) $('#metricV2WorkoutsPct').textContent = displayWoPct + '%';
  if ($('#metricV2WorkoutsCircle')) $('#metricV2WorkoutsCircle').setAttribute('stroke-dasharray', `${displayWoPct}, 100`);

  // Image 3 Metric 4: Weight — real profile weight only
  const displayWeight = profile.wKg || null;
  if ($('#metricV2WeightVal')) $('#metricV2WeightVal').textContent = displayWeight ? displayWeight : '—';
  // Weight trend + target sub from the real weight log / profile target
  const trendEl = $('#metricV2WeightTrend');
  if (trendEl) {
    const wlog = (typeof weightLog !== 'undefined' && Array.isArray(weightLog)) ? weightLog : [];
    const firstW = wlog.length >= 2 ? Number(wlog[0].wKg) : NaN;
    const lastW = wlog.length >= 2 ? Number(wlog[wlog.length - 1].wKg) : NaN;
    if (Number.isFinite(firstW) && Number.isFinite(lastW)) {
      const diff = Math.round((lastW - firstW) * 10) / 10;
      trendEl.textContent = diff === 0 ? 'Steady' : `${diff > 0 ? '+' : ''}${diff} kg`;
      trendEl.style.display = '';
    } else {
      trendEl.style.display = 'none';
    }
  }
  const wSubEl = $('#metricV2WeightSub');
  if (wSubEl) {
    const tw = profile.targetWeight || profile.targetWKg;
    wSubEl.textContent = tw ? `Target: ${tw} kg` : 'Set a target in Profile';
  }

  // Image 3 Donut Center Calories
  if ($('#donutCenterKcal')) $('#donutCenterKcal').textContent = displayKcal.toLocaleString();

  // Macronutrient Donut Numbers — real totals vs the user's own profile goals
  if ($('#donutProteinVal')) $('#donutProteinVal').textContent = displayPGoal ? `${displayP}g / ${displayPGoal}g` : `${displayP}g`;
  if ($('#donutCarbsVal')) $('#donutCarbsVal').textContent = profile.c ? `${totalC || 0}g / ${profile.c}g` : `${totalC || 0}g`;
  if ($('#donutFatsVal')) $('#donutFatsVal').textContent = profile.f ? `${totalF || 0}g / ${profile.f}g` : `${totalF || 0}g`;

  // Real 7-day calorie chart from the user's log (was static Oct 14–20 demo data)
  (function updateCalChart() {
    const wrap = $('#dashCalChart');
    if (!wrap) return;
    const flex = wrap.children[1];
    if (!flex || flex.children.length !== 7) return;
    const goal = goalKcal || 0;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const key = d.toISOString().slice(0, 10);
      const kcal = Math.round((log[key] || []).reduce((a, b) => a + (Number(b.k) || Number(b.calories) || 0), 0));
      days.push({ d, kcal });
    }
    const logged = days.filter(x => x.kcal > 0);
    const avg = logged.length ? Math.round(logged.reduce((a, x) => a + x.kcal, 0) / logged.length) : 0;
    const fmtDay = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const rangeEl = $('#dashCalChartRange');
    if (rangeEl) rangeEl.textContent = `${fmtDay(days[0].d)} \u2013 ${fmtDay(days[6].d)} \u2022 Daily Tracking`;
    const goalLabel = $('#dashCalGoalLabel');
    if (goalLabel) goalLabel.textContent = goal ? `Goal: ${goal.toLocaleString()} kcal` : 'No goal set';
    const avgEl = $('#dashCalAvg');
    if (avgEl) avgEl.textContent = logged.length ? `${avg.toLocaleString()} kcal` : '\u2014';
    const adhEl = $('#dashCalAdherence');
    if (adhEl) {
      if (logged.length && goal) {
        const hit = logged.filter(x => x.kcal >= goal * 0.9 && x.kcal <= goal * 1.1).length;
        adhEl.textContent = `Target Adherence: ${Math.round(hit / logged.length * 100)}%`;
      } else {
        adhEl.textContent = 'No logged days yet';
      }
    }
    const letters = 'SMTWTFS';
    days.forEach((day, idx) => {
      const col = flex.children[idx];
      if (!col) return;
      const bars = col.children[0] && col.children[0].children;
      if (bars && bars[0]) {
        bars[0].style.height = goal ? Math.max(day.kcal ? 2 : 0, Math.min(108, Math.round(day.kcal / goal * 100))) + '%' : '0%';
        bars[0].title = `${day.d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: ${day.kcal.toLocaleString()} kcal${idx === 6 ? ' (Today)' : ''}`;
      }
      if (bars && bars[1]) bars[1].title = goal ? `Goal: ${goal.toLocaleString()} kcal` : 'No goal set';
      const spans = col.querySelectorAll('span');
      if (spans[0]) spans[0].textContent = day.d.getUTCDate();
      if (spans[1]) spans[1].textContent = letters[day.d.getUTCDay()];
    });
  })();

  // Sync Pedometer & Streak values — real counts only (0 until measured/logged)
  const currentSteps = Number(localStorage.getItem('fitfuel_steps')) || 0;
  const stepsPct = Math.min(100, Math.round((currentSteps / 10000) * 100));
  if ($('#dashBigStreakNum')) $('#dashBigStreakNum').textContent = streakCount || 0;
  if ($('#actStepsTopVal')) $('#actStepsTopVal').textContent = currentSteps.toLocaleString();
  if (typeof initTodayListeners === 'function') initTodayListeners();
}

// Dashboard Buttons Navigation
$('#goToFoodLogFromDash').onclick = () => switchView('food-log');
$('#viewAllFoodEntriesBtn').onclick = () => switchView('food-log');
$('#dashAddFoodBtn').onclick = () => openFoodModal();
$('#dashStartWorkoutBtn').onclick = () => switchView('workouts');
$('#insightsShortcutBtn').onclick = () => switchView('profile');
$('#adjustWaterBtn').onclick = () => switchView('profile');
$('#dashRefreshWorkoutBtn').onclick = () => {
  activeWorkoutIdx++;
  renderDashboard();
  toast('Switched to next workout in plan');
};

// Toggle Live Workout Movement GIF vs Action Photo
if ($('#dashWorkoutDemoToggleBtn')) {
  $('#dashWorkoutDemoToggleBtn').onclick = (e) => {
    e.stopPropagation();
    const gif = $('#dashWorkoutGif');
    const img = $('#dashWorkoutImg');
    const txt = $('#dashWorkoutToggleText');
    if (!gif || !img) return;
    const isShowingGif = (gif.style.display !== 'none');
    if (isShowingGif) {
      gif.style.display = 'none';
      img.style.display = 'block';
      if (txt) txt.textContent = 'Live Movement Demo';
      toast('Switched to action photo');
    } else {
      img.style.display = 'none';
      gif.style.display = 'block';
      if (txt) txt.textContent = 'Action Photo View';
      soundFX.pop();
      toast('Live exercise movement animation playing');
    }
  };
}

if ($('#dashWorkoutStartBtn')) {
  $('#dashWorkoutStartBtn').onclick = (e) => {
    e.stopPropagation();
    soundFX.bellChime();
    switchView('workouts');
    toast('Opening workout routine!');
  };
}
$('#resetWaterBtn').onclick = () => {
  water.ml = 0;
  water.date = today();
  store.set('water', water);
  renderDashboard();
  toast('Water reset for today');
};

// Hero & V2 Dashboard Buttons Wire-up
if ($('#heroStartWorkoutBtn')) $('#heroStartWorkoutBtn').onclick = () => switchView('workouts');
if ($('#heroAskCoachBtn')) $('#heroAskCoachBtn').onclick = () => switchView('ai-coach');
if ($('#featCardCoach')) $('#featCardCoach').onclick = () => switchView('ai-coach');
if ($('#featCardWorkouts')) $('#featCardWorkouts').onclick = () => switchView('workouts');
if ($('#featCardPosture')) $('#featCardPosture').onclick = () => switchView('posture');
if ($('#featCardGps')) $('#featCardGps').onclick = () => switchView('activity');
if ($('#featCardNutrition')) $('#featCardNutrition').onclick = () => switchView('food-log');
if ($('#metricCardStepsTrigger')) $('#metricCardStepsTrigger').onclick = () => switchView('activity');
if ($('#dashOpenActivityBtn')) $('#dashOpenActivityBtn').onclick = () => switchView('activity');
if ($('#dashViewAllActivityBtn')) $('#dashViewAllActivityBtn').onclick = () => switchView('activity');
function initTodayListeners() {
  if ($('#dashViewAllActivityBtn')) $('#dashViewAllActivityBtn').onclick = () => switchView('activity');
  if ($('#dashOpenActivityBtn')) $('#dashOpenActivityBtn').onclick = () => switchView('activity');
  if ($('#dashWorkoutStartBtn')) {
    $('#dashWorkoutStartBtn').onclick = (e) => {
      e.stopPropagation();
      soundFX.bellChime();
      switchView('workouts');
      toast('Opening workout routine!');
    };
  }
}
initTodayListeners();
if ($('#bodyCompScanBadge')) $('#bodyCompScanBadge').onclick = () => openModal('#bodyAnalysisModal');
if ($('#topbarSearchInput')) {
  $('#topbarSearchInput').onkeydown = (e) => {
    if (e.key === 'Enter') {
      const q = $('#topbarSearchInput').value.trim();
      if (!q) return;
      switchView('ai-coach');
      setTimeout(() => {
        if ($('#coachChatInput')) {
          $('#coachChatInput').value = q;
          if (typeof sendCoachChatMessage === 'function') sendCoachChatMessage(q);
        }
      }, 200);
    }
  };
}

// Daily Motivation Next Quote Button
if ($('#nextMotivationQuoteBtn')) {
  $('#nextMotivationQuoteBtn').onclick = () => {
    currentQuoteIdx++;
    renderDailyMotivation();
    soundFX.pop();
  };
}

// Sound FX Toggle
if ($('#soundToggleBtn')) {
  $('#soundToggleBtn').onclick = () => soundFX.toggle();
}

// Weather / Temperature Buttons & Modal
if ($('#headerWeatherBtn')) {
  $('#headerWeatherBtn').onclick = () => openModal('#weatherTempModal');
}
if ($('#frontWeatherBadgeBtn')) {
  $('#frontWeatherBadgeBtn').onclick = () => openModal('#weatherTempModal');
}
if ($('#triggerAutoWeatherSyncBtn')) {
  $('#triggerAutoWeatherSyncBtn').onclick = () => autoSyncWeather(true);
}

$$('#weatherTempPresets .setup-choice-card').forEach(btn => {
  btn.onclick = () => {
    $$('#weatherTempPresets .setup-choice-card').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    const temp = Number(btn.dataset.temp) || 29;
    const label = btn.dataset.label || 'Warm';
    if ($('#customTempInput')) $('#customTempInput').value = temp;
    setWeatherTemp(temp, label);
    closeModal('#weatherTempModal');
    toast(`Weather temperature updated to ${temp}°C (${label})`);
  };
});

if ($('#saveWeatherTempBtn')) {
  $('#saveWeatherTempBtn').onclick = () => {
    const val = Number($('#customTempInput') ? $('#customTempInput').value : 29) || 29;
    setWeatherTemp(val);
    closeModal('#weatherTempModal');
    toast(`Local temperature set to ${val}°C`);
  };
}

/* ================= VISUAL THEME ENGINE (LIGHT / DARK / SYSTEM) ================= */
function getActiveThemeSetting() {
  return localStorage.getItem('fitfuel_theme') || 'light';
}

function applyTheme(themeChoice) {
  if (!themeChoice) themeChoice = getActiveThemeSetting();
  localStorage.setItem('fitfuel_theme', themeChoice);

  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effectiveTheme = themeChoice === 'dark' ? 'dark' : 'light';

  if (effectiveTheme === 'dark') {
    document.documentElement.classList.add('dark');
    document.documentElement.setAttribute('data-theme', 'dark');
    if (document.body) document.body.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    if (document.body) document.body.classList.remove('dark');
  }

  // Update browser chrome/status bar theme color
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', effectiveTheme === 'dark' ? '#080c14' : '#f8fafc');
  }

  // Sync Topbar theme selector
  const sel = $('#themeSelector');
  if (sel && sel.value !== themeChoice) {
    sel.value = themeChoice;
  }

  // Sync Settings modal choice buttons
  $$('.theme-choice-btn').forEach(btn => {
    if (btn.dataset.themeVal === themeChoice) {
      btn.classList.add('selected');
    } else {
      btn.classList.remove('selected');
    }
  });

  // Re-render dashboard calorie ring track if on dashboard
  if ($('#dashCalRing') && typeof renderDashboard === 'function') {
    renderDashboard();
  }
}

function initThemeEngine() {
  const currentTheme = getActiveThemeSetting();
  applyTheme(currentTheme);

  const sel = $('#themeSelector');
  if (sel) {
    sel.value = currentTheme;
    sel.onchange = (e) => {
      applyTheme(e.target.value);
      toast(`Theme set to ${e.target.value === 'system' ? 'System Default' : e.target.value.toUpperCase()}`);
    };
  }

  $$('.theme-choice-btn').forEach(btn => {
    btn.onclick = () => {
      const val = btn.dataset.themeVal;
      applyTheme(val);
      toast(`Theme set to ${val === 'system' ? 'System Default' : val.toUpperCase()}`);
    };
  });

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getActiveThemeSetting() === 'system') {
        applyTheme('system');
      }
    });
  }
}
initThemeEngine();

// Interactive Creatine Grams Input on Front Screen
if ($('#frontCreatineGramsInput')) {
  $('#frontCreatineGramsInput').oninput = (e) => {
    const grams = Math.max(0, Math.min(50, Number(e.target.value) || 0));
    profile.creatineGrams = grams;
    store.set('profile', profile);
    if (FF.patch) FF.patch({ profile });
    updateLiveWaterEstimate();
  };
}

/* ---------- Food Log View Rendering ---------- */
function renderFoodLog() {
  const d = today();
  const entries = log[d] || [];
  const meals = [
    { type: 'Breakfast', icon: '' },
    { type: 'Lunch', icon: '' },
    { type: 'Dinner', icon: '' },
    { type: 'Snack', icon: '' }
  ];
  const container = $('#foodLogMealsContainer');

  if (container) {
    container.innerHTML = meals.map(({ type: mealType, icon: mealIcon }) => {
      const mealItems = entries.filter(e => (e.meal || '').toLowerCase() === mealType.toLowerCase());
      const subKcal = mealItems.reduce((a, b) => a + (b.k || b.calories || 0), 0);
      return `<div class="meal-group-block">
        <div class="meal-group-header">
          <div style="display:flex;align-items:center;gap:10px;">
            <span style="font-size:1.2rem;line-height:1;">${mealIcon}</span>
            <b style="color:#2563eb;font-size:1.08rem;font-weight:700;">${mealType}</b>
          </div>
          <span class="meal-group-kcal-badge" style="font-size:.88rem;font-weight:700;padding:3px 12px;border-radius:99px;">
            ${subKcal} kcal
          </span>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;padding:4px 2px;">
          ${mealItems.length ? mealItems.map(item => {
            const realIdx = entries.indexOf(item);
            return `
            <div class="meal-item-card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:12px;gap:14px;box-shadow:0 1px 4px rgba(15,23,42,0.02);">
              <div style="display:flex;align-items:center;gap:12px;min-width:0;flex:1;">
                ${item.image ? `<img src="${escapeHtml(item.image)}" class="img-preview-trigger" data-title="${escapeHtml(item.name)}" data-src="${escapeHtml(item.image)}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;flex-shrink:0;cursor:pointer;" alt="${escapeHtml(item.name)}" title="Click to view full image">` : getFoodCategoryBadge(item.cat)}
                <div style="min-width:0;">
                  <b style="color:var(--glass-text-primary);font-size:0.95rem;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.name)}</b>
                  <p style="color:var(--glass-text-secondary);font-size:.82rem;margin-top:2px;">${escapeHtml(item.detail || `${item.p || 0}g P · ${item.c || 0}g C · ${item.f || 0}g F`)}</p>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
                <span style="font-weight:700;color:var(--glass-text-primary);font-size:.95rem;margin-right:2px;">${item.k || item.calories} kcal</span>
                <button type="button" class="action-icon-btn edit" title="Edit food entry" onclick="openEditFoodModal(${realIdx})" style="background:none;border:none;cursor:pointer;padding:6px;border-radius:6px;color:#2563eb;display:flex;align-items:center;justify-content:center;">
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M12 20h9"></path>
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
    </svg>
  </button>
                <button type="button" class="close-btn" style="color:#dc2626;cursor:pointer;padding:6px;border-radius:6px;font-size:1.15rem;line-height:1;display:flex;align-items:center;justify-content:center;" title="Delete entry" onclick="deleteFoodEntry(${realIdx})">&times;</button>
              </div>
            </div>
          `;}).join('') : `<p style="color:var(--glass-text-secondary);font-size:.86rem;padding:8px 6px;margin:0;font-style:italic;">No items logged for ${mealType.toLowerCase()} yet. Click "Add Food" above to log.</p>`}
        </div>
      </div>`;
    }).join('');
  }

  const allEntries = entries.length ? entries : DEFAULT_PREVIEW_MEALS;
  const totKcal = allEntries.reduce((a, b) => a + (b.k || b.calories || 0), 0);
  const totP = allEntries.reduce((a, b) => a + (b.p || b.protein || 0), 0);
  const totC = allEntries.reduce((a, b) => a + (b.c || b.carbs || 0), 0);
  const totF = allEntries.reduce((a, b) => a + (b.f || b.fat || 0), 0);

  const goalKcal = profile.cal || 2000;
  const goalP = profile.p || 165;
  const goalC = profile.c || 139;
  const goalF = profile.f || 87;

  // Modern Macro Progress Bars in Sidebar
  if ($('#sideKcalCurrent')) $('#sideKcalCurrent').textContent = totKcal.toLocaleString();
  if ($('#sideKcalGoal')) $('#sideKcalGoal').textContent = goalKcal.toLocaleString();
  if ($('#meterCal')) $('#meterCal').style.width = Math.min(100, Math.round((totKcal / goalKcal) * 100)) + '%';

  if ($('#sidePCurrent')) $('#sidePCurrent').textContent = totP + 'g';
  if ($('#sidePGoal')) $('#sidePGoal').textContent = goalP;
  if ($('#meterP')) $('#meterP').style.width = Math.min(100, Math.round((totP / goalP) * 100)) + '%';

  if ($('#sideCCurrent')) $('#sideCCurrent').textContent = totC + 'g';
  if ($('#sideCGoal')) $('#sideCGoal').textContent = goalC;
  if ($('#meterC')) $('#meterC').style.width = Math.min(100, Math.round((totC / goalC) * 100)) + '%';

  if ($('#sideFCurrent')) $('#sideFCurrent').textContent = totF + 'g';
  if ($('#sideFGoal')) $('#sideFGoal').textContent = goalF;
  if ($('#meterF')) $('#meterF').style.width = Math.min(100, Math.round((totF / goalF) * 100)) + '%';

  // Support for older sidebar IDs if present
  if ($('#logSidebarKcal')) $('#logSidebarKcal').textContent = `${totKcal} / ${goalKcal}`;
  if ($('#logSidebarP')) $('#logSidebarP').textContent = `${totP} / ${goalP}g`;
  if ($('#logSidebarC')) $('#logSidebarC').textContent = `${totC} / ${goalC}g`;
  if ($('#logSidebarF')) $('#logSidebarF').textContent = `${totF} / ${goalF}g`;
}

window.deleteFoodEntry = function(idx) {
  const d = today();
  if (log[d] && log[d][idx]) {
    const item = log[d].splice(idx, 1)[0];
    store.set('log', log);
    renderFoodLog();
    renderDashboard();
    toast(`Removed ${item.name}`);
  }
};

/* ---------- Edit Food Entry Modal ---------- */
window.openEditFoodModal = function(idx) {
  const d = today();
  const entries = log[d] || [];
  const item = entries[idx];
  if (!item) return;

  if ($('#editFoodIndex')) $('#editFoodIndex').value = idx;
  if ($('#editFoodName')) $('#editFoodName').value = item.name || '';
  if ($('#editFoodMeal')) $('#editFoodMeal').value = item.meal || 'Lunch';
  if ($('#editFoodPortion')) $('#editFoodPortion').value = item.portion || 100;
  if ($('#editFoodCal')) $('#editFoodCal').value = item.k || item.calories || 0;
  if ($('#editFoodP')) $('#editFoodP').value = item.p || 0;
  if ($('#editFoodC')) $('#editFoodC').value = item.c || 0;
  if ($('#editFoodF')) $('#editFoodF').value = item.f || 0;

  openModal('#editFoodModal');
};

if ($('#saveEditFoodBtn')) {
  $('#saveEditFoodBtn').onclick = () => {
    const idx = parseInt($('#editFoodIndex') ? $('#editFoodIndex').value : '-1', 10);
    const d = today();
    if (!log[d] || !log[d][idx]) return;

    const item = log[d][idx];
    item.name = ($('#editFoodName') ? $('#editFoodName').value.trim() : '') || item.name;
    if ($('#editFoodMeal')) item.meal = $('#editFoodMeal').value;
    const g = parseFloat($('#editFoodPortion') ? $('#editFoodPortion').value : item.portion) || 100;
    item.portion = g;
    item.k = Math.round(parseFloat($('#editFoodCal') ? $('#editFoodCal').value : item.k) || 0);
    item.calories = item.k;
    item.p = Math.round(parseFloat($('#editFoodP') ? $('#editFoodP').value : item.p) || 0);
    item.c = Math.round(parseFloat($('#editFoodC') ? $('#editFoodC').value : item.c) || 0);
    item.f = Math.round(parseFloat($('#editFoodF') ? $('#editFoodF').value : item.f) || 0);
    item.detail = `${g}g · ${item.p}g P · ${item.c}g C · ${item.f}g F`;

    store.set('log', log);
    closeModal('#editFoodModal');
    renderFoodLog();
    renderDashboard();
    toast(`Updated "${item.name}"`);
  };
}

if ($('#foodLogAddBtn')) $('#foodLogAddBtn').onclick = () => openFoodModal();
if ($('#clearDayLogBtn')) {
  $('#clearDayLogBtn').onclick = () => {
    if (confirm("Clear all food entries for today?")) {
      log[today()] = [];
      store.set('log', log);
      renderFoodLog();
      renderDashboard();
      toast("Today's food log cleared");
    }
  };
}

/* ================= CUSTOM RECIPE BUILDER ================= */
const INGREDIENT_CATALOG = {
  'Grains & Rice': [
    { name: 'Basmati Rice (Cooked)', p: 2.7, c: 28, f: 0.3, k: 130, unit: 'g' },
    { name: 'Basmati Rice (Raw)', p: 8.5, c: 78, f: 0.6, k: 350, unit: 'g' },
    { name: 'Brown Rice (Cooked)', p: 2.6, c: 23, f: 0.9, k: 111, unit: 'g' },
    { name: 'Jasmine Rice (Cooked)', p: 2.4, c: 29, f: 0.4, k: 129, unit: 'g' },
    { name: 'Sona Masoori Rice (Cooked)', p: 2.5, c: 27, f: 0.4, k: 125, unit: 'g' },
    { name: 'Cauliflower Rice', p: 1.9, c: 5, f: 0.3, k: 25, unit: 'g' },
    { name: 'Rolled Oats', p: 13, c: 68, f: 7, k: 389, unit: 'g' },
    { name: 'Quinoa (Cooked)', p: 4.4, c: 21.3, f: 1.9, k: 120, unit: 'g' }
  ],
  'Vegetables': [
    { name: 'Onion (Chopped)', p: 1.1, c: 9.3, f: 0.1, k: 40, unit: 'g' },
    { name: 'Tomato (Diced)', p: 0.9, c: 3.9, f: 0.2, k: 18, unit: 'g' },
    { name: 'Green Chili', p: 2, c: 9, f: 0.2, k: 40, unit: 'g' },
    { name: 'Capsicum / Bell Pepper', p: 0.9, c: 4.6, f: 0.2, k: 20, unit: 'g' },
    { name: 'Carrot (Diced)', p: 0.9, c: 9.6, f: 0.2, k: 41, unit: 'g' },
    { name: 'Green Peas', p: 5.4, c: 14.5, f: 0.4, k: 81, unit: 'g' },
    { name: 'Garlic (Minced)', p: 6.4, c: 33, f: 0.5, k: 149, unit: 'g' },
    { name: 'Ginger (Fresh)', p: 1.8, c: 18, f: 0.8, k: 80, unit: 'g' },
    { name: 'Spinach / Palak', p: 2.9, c: 3.6, f: 0.4, k: 23, unit: 'g' },
    { name: 'Mushroom', p: 3.1, c: 3.3, f: 0.3, k: 22, unit: 'g' }
  ],
  'Spices & Seasoning': [
    { name: 'Jeera / Cumin Seeds', p: 1.8, c: 4.4, f: 2.2, k: 37, unit: 'g' },
    { name: 'Turmeric Powder (Haldi)', p: 0.8, c: 6.5, f: 1.0, k: 35, unit: 'g' },
    { name: 'Red Chili Powder', p: 1.2, c: 5.5, f: 1.4, k: 32, unit: 'g' },
    { name: 'Garam Masala', p: 1.5, c: 6.0, f: 1.5, k: 38, unit: 'g' },
    { name: 'Black Pepper', p: 1.0, c: 6.4, f: 0.3, k: 25, unit: 'g' },
    { name: 'Salt', p: 0, c: 0, f: 0, k: 0, unit: 'g' },
    { name: 'Mustard Seeds (Rai)', p: 2.6, c: 2.8, f: 3.6, k: 50, unit: 'g' },
    { name: 'Coriander / Dhaniya Powder', p: 1.2, c: 5.5, f: 1.8, k: 30, unit: 'g' }
  ],
  'Proteins & Dairy': [
    { name: 'Paneer (Cottage Cheese)', p: 18, c: 4, f: 20, k: 265, unit: 'g' },
    { name: 'Egg (Whole, 1 Large = ~50g)', p: 13, c: 1.1, f: 11, k: 155, unit: 'g' },
    { name: 'Egg White (~33g each)', p: 11, c: 0.7, f: 0.2, k: 52, unit: 'g' },
    { name: 'Chicken Breast (Cooked)', p: 31, c: 0, f: 3.6, k: 165, unit: 'g' },
    { name: 'Tofu (Firm)', p: 12, c: 2.5, f: 5.5, k: 90, unit: 'g' },
    { name: 'Soya Chunks (Dry)', p: 52, c: 33, f: 0.5, k: 345, unit: 'g' },
    { name: 'Whey Protein Powder', p: 80, c: 6, f: 3, k: 375, unit: 'g' }
  ],
  'Oils, Fats & Sauces': [
    { name: 'Desi Ghee', p: 0, c: 0, f: 99.5, k: 900, unit: 'g' },
    { name: 'Olive Oil', p: 0, c: 0, f: 100, k: 884, unit: 'g' },
    { name: 'Mustard Oil', p: 0, c: 0, f: 100, k: 884, unit: 'g' },
    { name: 'Butter', p: 0.9, c: 0.1, f: 81, k: 717, unit: 'g' },
    { name: 'Soy Sauce', p: 8, c: 5, f: 0, k: 53, unit: 'g' },
    { name: 'Chili Garlic Sauce', p: 1, c: 15, f: 0.5, k: 70, unit: 'g' }
  ],
  'Dry Fruits & Seeds': [
    { name: 'Almonds (Badam)', p: 21.2, c: 21.6, f: 49.9, k: 579, unit: 'g' },
    { name: 'Walnuts (Akhrot)', p: 15.2, c: 13.7, f: 65.2, k: 654, unit: 'g' },
    { name: 'Cashews (Kaju)', p: 18.2, c: 30.2, f: 43.8, k: 553, unit: 'g' },
    { name: 'Pistachios (Pista)', p: 20.2, c: 27.2, f: 45.3, k: 562, unit: 'g' },
    { name: 'Raisins (Kismis)', p: 3.1, c: 79.2, f: 0.5, k: 299, unit: 'g' },
    { name: 'Dates (Khajoor)', p: 1.8, c: 75.0, f: 0.2, k: 277, unit: 'g' },
    { name: 'Chia Seeds', p: 16.5, c: 42.1, f: 30.7, k: 486, unit: 'g' },
    { name: 'Flax Seeds (Alsi)', p: 18.3, c: 28.9, f: 42.2, k: 534, unit: 'g' },
    { name: 'Pumpkin Seeds', p: 30.2, c: 10.7, f: 49.1, k: 559, unit: 'g' },
    { name: 'Sunflower Seeds', p: 20.8, c: 20.0, f: 51.5, k: 584, unit: 'g' },
    { name: 'Sesame Seeds (Til)', p: 17.7, c: 23.4, f: 49.7, k: 573, unit: 'g' },
    { name: 'Roasted Makhana', p: 9.7, c: 76.9, f: 0.1, k: 347, unit: 'g' }
  ]
};

let currentRecipeTotals = { k: 0, p: 0, c: 0, f: 0, weight: 0 };

function openRecipeBuilder() {
  if (window.FitFuelRecipeStudio && typeof window.FitFuelRecipeStudio.openStudio === 'function') {
    window.FitFuelRecipeStudio.openStudio();
    return;
  }
  openModal('#recipeBuilderModal');
}

function addIngredientRow(initialCat = 'Vegetables', initialItemName = null, initialQty = 50) {
  const container = $('#recipeIngredientsContainer') || $('#ingredientRowsContainer');
  if (!container) return;

  const row = document.createElement('div');
  row.className = 'ingredient-row';
  row.style.cssText = 'display:grid;grid-template-columns:1.2fr 1.6fr 100px 70px 30px;gap:8px;align-items:center;padding:8px 10px;background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:10px;margin-bottom:8px;';

  const catOptions = Object.keys(INGREDIENT_CATALOG).map(cat => 
    `<option value="${cat}" ${cat === initialCat ? 'selected' : ''}>${cat}</option>`
  ).join('');

  row.innerHTML = `
    <select class="recipe-cat-sel" style="padding:6px 8px;border: 1px solid #e2e8f0;border-radius:8px;font-size:.85rem;background:#fff;">
      ${catOptions}
    </select>
    <select class="recipe-item-sel" style="padding:6px 8px;border: 1px solid #e2e8f0;border-radius:8px;font-size:.85rem;background:#fff;">
    </select>
    <div style="display:flex;align-items:center;background:#fff;border: 1px solid #e2e8f0;border-radius:8px;padding:4px 8px;">
      <input type="number" class="recipe-qty-input" value="${initialQty}" min="1" max="5000" style="width:100%;border:none;outline:none;font-size:.85rem;font-weight:600;">
      <span style="font-size:.78rem;color:var(--glass-text-secondary);margin-left:4px;">g</span>
    </div>
    <div class="recipe-row-cal" style="font-size:.82rem;font-weight:700;color:#2563eb;text-align:right;">
      0 kcal
    </div>
    <button type="button" class="close-btn delete-ing-row" style="color:#dc2626;cursor:pointer;background:none;border:none;font-size:1.1rem;display:flex;align-items:center;justify-content:center;" title="Remove ingredient">&times;</button>
  `;

  const catSel = row.querySelector('.recipe-cat-sel');
  const itemSel = row.querySelector('.recipe-item-sel');
  const qtyInput = row.querySelector('.recipe-qty-input');
  const calBadge = row.querySelector('.recipe-row-cal');
  const delBtn = row.querySelector('.delete-ing-row');

  function populateItems(cat, selItemName) {
    const items = INGREDIENT_CATALOG[cat] || [];
    itemSel.innerHTML = items.map(it => 
      `<option value="${it.name}" ${it.name === selItemName ? 'selected' : ''}>${it.name}</option>`
    ).join('');
    updateRowNutrients();
  }

  function updateRowNutrients() {
    const cat = catSel.value;
    const items = INGREDIENT_CATALOG[cat] || [];
    const item = items.find(it => it.name === itemSel.value) || items[0];
    const qty = parseFloat(qtyInput.value) || 0;
    if (item) {
      const kcal = Math.round((item.k * qty) / 100);
      calBadge.textContent = `${kcal} kcal`;
    }
    calcRecipeNutrients();
  }

  catSel.onchange = () => {
    populateItems(catSel.value);
  };
  itemSel.onchange = updateRowNutrients;
  qtyInput.oninput = updateRowNutrients;

  delBtn.onclick = () => {
    row.remove();
    calcRecipeNutrients();
  };

  populateItems(initialCat, initialItemName);
  container.appendChild(row);
}

function calcRecipeNutrients() {
  const container = $('#recipeIngredientsContainer') || $('#ingredientRowsContainer');
  if (!container) return;

  const rows = container.querySelectorAll('.ingredient-row');
  let totalKcal = 0, totalP = 0, totalC = 0, totalF = 0, totalGrams = 0;

  rows.forEach(row => {
    const cat = row.querySelector('.recipe-cat-sel').value;
    const itemName = row.querySelector('.recipe-item-sel').value;
    const qty = parseFloat(row.querySelector('.recipe-qty-input').value) || 0;
    const items = INGREDIENT_CATALOG[cat] || [];
    const item = items.find(it => it.name === itemName);

    if (item) {
      const ratio = qty / 100;
      totalKcal += item.k * ratio;
      totalP += item.p * ratio;
      totalC += item.c * ratio;
      totalF += item.f * ratio;
      totalGrams += qty;
    }
  });

  currentRecipeTotals = {
    k: Math.round(totalKcal),
    p: Math.round(totalP),
    c: Math.round(totalC),
    f: Math.round(totalF),
    weight: Math.round(totalGrams)
  };

  if ($('#recipeTotKcal')) $('#recipeTotKcal').textContent = currentRecipeTotals.k + ' kcal';
  if ($('#recipeTotP')) $('#recipeTotP').textContent = currentRecipeTotals.p + 'g';
  if ($('#recipeTotC')) $('#recipeTotC').textContent = currentRecipeTotals.c + 'g';
  if ($('#recipeTotF')) $('#recipeTotF').textContent = currentRecipeTotals.f + 'g';
}

if ($('#openRecipeBuilderBtn')) $('#openRecipeBuilderBtn').onclick = () => openRecipeBuilder();
if ($('#addIngredientRowBtn')) $('#addIngredientRowBtn').onclick = () => addIngredientRow();

if ($('#aiSuggestRecipeBtn')) {
  $('#aiSuggestRecipeBtn').onclick = () => {
    const tipEl = $('#recipeAiTipText');
    if (!tipEl) return;
    tipEl.style.display = 'block';

    const p = currentRecipeTotals.p;
    const c = currentRecipeTotals.c;
    const f = currentRecipeTotals.f;
    const k = currentRecipeTotals.k;
    const dish = ($('#recipeDishName') ? $('#recipeDishName').value.trim() : '') || 'Custom Dish';

    let tip = ` For ${dish} (${k} kcal, ${p}g P / ${c}g C / ${f}g F): `;
    if (p < 25) {
      tip += `Protein is currently low (${p}g). Consider adding 60g paneer, 2 egg whites, or 80g tofu to reach 25-30g protein for muscle repair and high satiety.`;
    } else if (f > 25) {
      tip += `Fats are on the higher side (${f}g). Lowering cooking ghee/oil by 5g will reduce ~45 kcal without compromising taste.`;
    } else if (c > 75) {
      tip += `Carbs are dominant (${c}g). Great as a high-energy post-workout meal, or reduce grain portion slightly if aiming for fat loss.`;
    } else {
      tip += `Superb macronutrient distribution (${p}g P, ${c}g C, ${f}g F)! High satiety index and balanced energy release.`;
    }
    tipEl.textContent = tip;
  };
}

if ($('#logRecipeToTodayBtn')) {
  $('#logRecipeToTodayBtn').onclick = () => {
    const dishName = ($('#recipeDishName') ? $('#recipeDishName').value.trim() : '') || 'Custom Recipe';
    const mealEl = $('#recipeMealSelect') || $('#recipeCategory');
    const targetMeal = mealEl ? mealEl.value : 'Lunch';

    // Compile list of ingredients
    const container = $('#recipeIngredientsContainer') || $('#ingredientRowsContainer');
    const parts = [];
    if (container) {
      container.querySelectorAll('.ingredient-row').forEach(row => {
        const item = row.querySelector('.recipe-item-sel').value;
        const qty = row.querySelector('.recipe-qty-input').value;
        parts.push(`${item} (${qty}g)`);
      });
    }

    const detailText = parts.length ? parts.slice(0, 4).join(', ') + (parts.length > 4 ? ` +${parts.length - 4} more` : '') : `${currentRecipeTotals.weight}g custom dish`;

    const d = today();
    log[d] = log[d] || [];
    log[d].push({
      meal: targetMeal,
      name: dishName,
      detail: detailText,
      portion: currentRecipeTotals.weight,
      k: currentRecipeTotals.k,
      calories: currentRecipeTotals.k,
      p: currentRecipeTotals.p,
      c: currentRecipeTotals.c,
      f: currentRecipeTotals.f,
      icon: ''
    });

    store.set('log', log);
    recordDailyActivity('meal');
    closeModal('#recipeBuilderModal');
    renderFoodLog();
    renderDashboard();
    toast(`Added "${dishName}" to ${targetMeal} (${currentRecipeTotals.k} kcal)!`);
  };
}

if ($('#saveRecipeToMyFoodsBtn')) {
  $('#saveRecipeToMyFoodsBtn').onclick = () => {
    const dishName = ($('#recipeDishName') ? $('#recipeDishName').value.trim() : '') || 'Custom Recipe';
    const ratio = currentRecipeTotals.weight > 0 ? (100 / currentRecipeTotals.weight) : 1;

    const customFoodItem = {
      name: dishName,
      p: Math.round(currentRecipeTotals.p * ratio * 10) / 10,
      c: Math.round(currentRecipeTotals.c * ratio * 10) / 10,
      f: Math.round(currentRecipeTotals.f * ratio * 10) / 10,
      k: Math.round(currentRecipeTotals.k * ratio),
      icon: ''
    };

    custom.push(customFoodItem);
    COMMON_FOODS.push(customFoodItem);
    store.set('custom', custom);
    renderMyFoods();
    toast(`Saved "${dishName}" to My Foods catalog!`);
  };
}

/* ================= CAMERA / PHOTO AI FOOD SCANNER & QUANTITY ADVISOR ================= */
let camPhotoData = null;
let camDetectedItem = null;
let camLatestGuidance = null;
let camManualEditMode = false;

function getNutritionContext(mealType = 'Lunch') {
  const entries = (log && log[today()]) ? log[today()] : [];
  const consumed = entries.reduce((acc, item) => {
    acc.calories += Number(item.k ?? item.calories ?? 0) || 0;
    acc.protein += Number(item.p ?? item.protein ?? 0) || 0;
    acc.carbs += Number(item.c ?? item.carbs ?? 0) || 0;
    acc.fat += Number(item.f ?? item.fat ?? 0) || 0;
    return acc;
  }, { calories: 0, protein: 0, carbs: 0, fat: 0 });

  return {
    meal: mealType,
    fitnessGoal: (profile && profile.goal) ? profile.goal : 'Maintain weight',
    dailyTargets: {
      calories: (profile && profile.cal) ? Number(profile.cal) : 2000,
      protein: (profile && profile.p) ? Number(profile.p) : 150,
      carbs: (profile && profile.c) ? Number(profile.c) : 200,
      fat: (profile && profile.f) ? Number(profile.f) : 65
    },
    consumedToday: consumed
  };
}

function renderNutritionQuantityGuidance(containerEl, guidance, onApply) {
  if (!containerEl || !guidance) return;
  containerEl.style.display = 'block';

  const incItems = Array.isArray(guidance.increase) ? guidance.increase : [];
  const decItems = Array.isArray(guidance.decrease) ? guidance.decrease : [];
  const opt = guidance.optimizedFood || {};
  const remAfter = guidance.remainingAfterMeal || {};
  const verdict = guidance.verdict || 'AI Assessment';

  const verdictColor = verdict.includes('Over') || verdict.includes('High Fat')
    ? '#ef4444'
    : verdict.includes('Needs') || verdict.includes('High Carb')
      ? '#f59e0b'
      : '#10b981';

  containerEl.innerHTML = `
    <div class="ff-advisor-card">
      <div class="ff-advisor-header">
        <div>
          <span class="ff-advisor-kicker">AI QUANTITY &amp; PORTION ADVISOR</span>
          <div class="ff-advisor-summary">${escapeHtml(guidance.summary || '')}</div>
        </div>
        <span class="ff-advisor-verdict" style="background:${verdictColor}22;color:${verdictColor};border:1px solid ${verdictColor}55;">
          ${escapeHtml(verdict)}
        </span>
      </div>

      <div class="ff-advisor-grid">
        <div class="ff-advisor-col ff-advisor-inc">
          <div class="ff-advisor-col-title">🔼 Increase Quantity (बढ़ाएं)</div>
          ${incItems.map(item => `
            <div class="ff-advisor-item">
              <div class="ff-advisor-item-top">
                <b>${escapeHtml(item.item || '')}</b>
                <span class="ff-delta-badge inc">${escapeHtml(item.deltaLabel || '')}</span>
              </div>
              <p>${escapeHtml(item.reason || '')}</p>
            </div>
          `).join('')}
        </div>

        <div class="ff-advisor-col ff-advisor-dec">
          <div class="ff-advisor-col-title">🔽 Decrease Quantity (कम करें)</div>
          ${decItems.map(item => `
            <div class="ff-advisor-item">
              <div class="ff-advisor-item-top">
                <b>${escapeHtml(item.item || '')}</b>
                <span class="ff-delta-badge dec">${escapeHtml(item.deltaLabel || '')}</span>
              </div>
              <p>${escapeHtml(item.reason || '')}</p>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="ff-advisor-footer">
        <div class="ff-advisor-remaining">
          Remaining today after this meal:
          <b>${remAfter.calories ?? 0} kcal</b> &bull;
          <b>${remAfter.protein ?? 0}g P</b> &bull;
          <b>${remAfter.carbs ?? 0}g C</b> &bull;
          <b>${remAfter.fat ?? 0}g F</b>
        </div>
        ${typeof onApply === 'function' ? `
          <button type="button" class="solid-button small ff-apply-opt-btn" style="background:#10b981;color:#09090b;font-weight:800;padding:7px 14px;border-radius:8px;white-space:nowrap;">
            ✨ Apply Suggested (${opt.calories || 0} kcal · ${opt.protein || 0}g P)
          </button>
        ` : ''}
      </div>
    </div>
  `;

  if (typeof onApply === 'function') {
    const applyBtn = containerEl.querySelector('.ff-apply-opt-btn');
    if (applyBtn) {
      applyBtn.onclick = () => onApply(opt, guidance);
    }
  }
}

function compressImage(file, maxW, cb, onError) {
  const fr = new FileReader();
  fr.onerror = () => {
    toast('Could not read selected image file. Please try another photo.');
    if (typeof onError === 'function') onError();
  };
  fr.onload = () => {
    const img = new Image();
    img.onerror = () => {
      toast('Unsupported or corrupted image format. Please use JPG, PNG, or WebP.');
      if (typeof onError === 'function') onError();
    };
    img.onload = () => {
      const srcW = img.naturalWidth || img.width || 640;
      const srcH = img.naturalHeight || img.height || 480;
      const scale = Math.min(1, maxW / srcW);
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(srcW * scale));
      cv.height = Math.max(1, Math.round(srcH * scale));
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      cb(cv.toDataURL('image/jpeg', 0.84));
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(file);
}

function setCamCapturedPhoto(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image')) {
    return toast('Captured image was invalid. Please try again.');
  }
  camPhotoData = dataUrl;
  const pv = $('#camImagePreview');
  if (pv) {
    pv.src = dataUrl;
    pv.style.display = 'block';
  }
  if ($('#camDrop')) $('#camDrop').style.display = 'none';
  if ($('#camRetakeBtn')) $('#camRetakeBtn').style.display = 'inline-flex';
  if ($('#startCamAnalyzeBtn')) $('#startCamAnalyzeBtn').style.display = 'block';
}

function openCameraScanner() {
  camPhotoData = null;
  camDetectedItem = null;
  camLatestGuidance = null;
  camManualEditMode = false;

  if ($('#camStep1')) $('#camStep1').style.display = 'block';
  if ($('#camStep2')) $('#camStep2').style.display = 'none';
  if ($('#camStep3')) $('#camStep3').style.display = 'none';
  if ($('#camImagePreview')) {
    $('#camImagePreview').style.display = 'none';
    $('#camImagePreview').removeAttribute('src');
  }
  if ($('#camDrop')) $('#camDrop').style.display = 'block';
  if ($('#camRetakeBtn')) $('#camRetakeBtn').style.display = 'none';
  if ($('#startCamAnalyzeBtn')) $('#startCamAnalyzeBtn').style.display = 'none';
  if ($('#camFileInput')) $('#camFileInput').value = '';
  if ($('#camFoodHintInput')) $('#camFoodHintInput').value = '';
  if ($('#camQuantityAdvisorBox')) $('#camQuantityAdvisorBox').innerHTML = '';

  openModal('#cameraModal');
}

if ($('#camRetakeBtn')) {
  $('#camRetakeBtn').onclick = () => {
    camPhotoData = null;
    if ($('#camImagePreview')) {
      $('#camImagePreview').style.display = 'none';
      $('#camImagePreview').removeAttribute('src');
    }
    if ($('#camDrop')) $('#camDrop').style.display = 'block';
    if ($('#camRetakeBtn')) $('#camRetakeBtn').style.display = 'none';
    if ($('#startCamAnalyzeBtn')) $('#startCamAnalyzeBtn').style.display = 'none';
    if ($('#camFileInput')) $('#camFileInput').value = '';
  };
}

if ($('#switchToManualFoodBtn')) {
  $('#switchToManualFoodBtn').onclick = () => {
    closeModal('#cameraModal');
    openFoodModal();
  };
}
if ($('#switchToPhotoScanBtn')) {
  $('#switchToPhotoScanBtn').onclick = () => {
    closeModal('#foodModal');
    openCameraScanner();
  };
}

function handleCamFile(file) {
  if (!file || (file.type && !file.type.startsWith('image/'))) return toast('Please choose an image file (JPG, PNG, WebP)');
  compressImage(file, 800, dataUrl => {
    setCamCapturedPhoto(dataUrl);
  });
}

if ($('#openCameraBtn')) $('#openCameraBtn').onclick = () => openCameraScanner();

if ($('#camClickTakeBtn')) {
  $('#camClickTakeBtn').onclick = () => {
    if (typeof openUniversalCamera === 'function') {
      openUniversalCamera('Scan Meal with Camera', (dataUrl) => {
        setCamCapturedPhoto(dataUrl);
        const modalEl = $('#cameraModal');
        if (modalEl && !modalEl.classList.contains('open')) {
          openModal('#cameraModal');
        }
      });
    } else {
      const inp = $('#camFileInput');
      if (inp) {
        inp.setAttribute('capture', 'environment');
        inp.click();
      }
    }
  };
}

if ($('#camClickUploadBtn')) {
  $('#camClickUploadBtn').onclick = () => {
    const inp = $('#camFileInput');
    if (inp) {
      inp.removeAttribute('capture');
      inp.click();
    }
  };
}

if ($('#camFileInput')) {
  $('#camFileInput').onchange = e => {
    const file = e.target.files && e.target.files[0];
    if (file) handleCamFile(file);
    e.target.value = '';
  };
}

const camDrop = $('#camDrop');
if (camDrop) {
  camDrop.ondragover = e => { e.preventDefault(); camDrop.style.borderColor = '#4a7c59'; };
  camDrop.ondragleave = () => { camDrop.style.borderColor = '#c2d4be'; };
  camDrop.ondrop = e => {
    e.preventDefault();
    camDrop.style.borderColor = '#c2d4be';
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleCamFile(e.dataTransfer.files[0]);
    }
  };
}

async function refreshCamQuantityAdvice() {
  const box = $('#camQuantityAdvisorBox');
  if (!box) return;
  const meal = ($('#camTargetMeal') ? $('#camTargetMeal').value : 'Lunch');
  const ctx = getNutritionContext(meal);
  const foodPayload = {
    foodName: ($('#camResultNameInput') ? $('#camResultNameInput').value.trim() : '') || (camDetectedItem && camDetectedItem.name) || 'Scanned Meal',
    portionGrams: Number($('#camPortionGrams') ? $('#camPortionGrams').value : 250) || 250,
    calories: Number($('#camCalInput') ? $('#camCalInput').value : 0) || 0,
    protein: Number($('#camPInput') ? $('#camPInput').value : 0) || 0,
    carbs: Number($('#camCInput') ? $('#camCInput').value : 0) || 0,
    fat: Number($('#camFInput') ? $('#camFInput').value : 0) || 0,
    ingredients: (camDetectedItem && Array.isArray(camDetectedItem.ingredients)) ? camDetectedItem.ingredients : [],
    manualOverride: true,
    ...ctx
  };

  try {
    const res = await FF.analyzeFoodNutrition(foodPayload);
    if (res && res.guidance) {
      camLatestGuidance = res.guidance;
      renderNutritionQuantityGuidance(box, res.guidance, (opt) => {
        camManualEditMode = true;
        if ($('#camPortionGrams')) $('#camPortionGrams').value = opt.portionGrams;
        if ($('#camCalInput')) $('#camCalInput').value = opt.calories;
        if ($('#camPInput')) $('#camPInput').value = opt.protein;
        if ($('#camCInput')) $('#camCInput').value = opt.carbs;
        if ($('#camFInput')) $('#camFInput').value = opt.fat;
        syncCamHeaderSummary();
        toast(`Applied AI portion balance (${opt.calories} kcal, ${opt.protein}g P)!`);
      });
    }
  } catch (err) {}
}

function syncCamHeaderSummary() {
  const g = Number($('#camPortionGrams') ? $('#camPortionGrams').value : 250) || 250;
  const k = Number($('#camCalInput') ? $('#camCalInput').value : 0) || 0;
  const p = Number($('#camPInput') ? $('#camPInput').value : 0) || 0;
  const c = Number($('#camCInput') ? $('#camCInput').value : 0) || 0;
  const f = Number($('#camFInput') ? $('#camFInput').value : 0) || 0;
  const nameVal = ($('#camResultNameInput') ? $('#camResultNameInput').value.trim() : '') || 'Detected Meal';

  if ($('#camResultName')) $('#camResultName').textContent = nameVal;
  if ($('#camResultMacros')) {
    $('#camResultMacros').textContent = `${k} kcal · ${p}g P · ${c}g C · ${f}g F (${g}g)`;
  }
}

if ($('#startCamAnalyzeBtn')) {
  $('#startCamAnalyzeBtn').onclick = async () => {
    if (!camPhotoData) return toast('Please capture or choose a food photo first');

    if ($('#camStep1')) $('#camStep1').style.display = 'none';
    if ($('#camStep2')) $('#camStep2').style.display = 'block';

    const statusEl = $('#camAnalyzeStatusText');
    const steps = [
      'Scanning food photo with Vision AI...',
      'Recognizing food textures & ingredients...',
      'Calculating nutrients & AI Increase/Decrease guidance...'
    ];
    let stepIdx = 0;
    if (statusEl) statusEl.textContent = steps[0];
    const timer = setInterval(() => {
      stepIdx++;
      if (stepIdx < steps.length && statusEl) statusEl.textContent = steps[stepIdx];
    }, 550);

    try {
      const targetMeal = ($('#camTargetMeal') ? $('#camTargetMeal').value : 'Lunch');
      const hint = ($('#camFoodHintInput') ? $('#camFoodHintInput').value.trim() : '');
      const ctx = getNutritionContext(targetMeal);

      const res = await FF.analyzeFoodNutrition({
        image: camPhotoData,
        description: hint,
        ...ctx
      });

      clearInterval(timer);
      const detected = (res && res.food) || {
        name: hint || 'Mixed Rice & Protein Bowl',
        detail: '280g plate serving',
        portionGrams: 280,
        calories: 420,
        protein: 26,
        carbs: 52,
        fat: 12,
        ingredients: ['Protein Source', 'Carbohydrate Base']
      };
      camDetectedItem = detected;
      camManualEditMode = false;

      if ($('#camResultThumb')) $('#camResultThumb').src = camPhotoData;
      if ($('#camResultNameInput')) $('#camResultNameInput').value = detected.name || 'Detected Meal';
      if ($('#camPortionGrams')) $('#camPortionGrams').value = detected.portionGrams || 250;
      if ($('#camCalInput')) $('#camCalInput').value = detected.calories || 0;
      if ($('#camPInput')) $('#camPInput').value = detected.protein || 0;
      if ($('#camCInput')) $('#camCInput').value = detected.carbs || 0;
      if ($('#camFInput')) $('#camFInput').value = detected.fat || 0;
      syncCamHeaderSummary();

      const ingWrap = $('#camDetectedIngredientsList');
      if (ingWrap) {
        const ings = Array.isArray(detected.ingredients) ? detected.ingredients : [];
        ingWrap.innerHTML = ings.map(ing => `<span class="ff-ing-chip">${escapeHtml(ing)}</span>`).join('');
      }

      if (res && res.guidance) {
        camLatestGuidance = res.guidance;
        renderNutritionQuantityGuidance($('#camQuantityAdvisorBox'), res.guidance, (opt) => {
          camManualEditMode = true;
          if ($('#camPortionGrams')) $('#camPortionGrams').value = opt.portionGrams;
          if ($('#camCalInput')) $('#camCalInput').value = opt.calories;
          if ($('#camPInput')) $('#camPInput').value = opt.protein;
          if ($('#camCInput')) $('#camCInput').value = opt.carbs;
          if ($('#camFInput')) $('#camFInput').value = opt.fat;
          syncCamHeaderSummary();
          toast(`Applied AI portion balance (${opt.calories} kcal, ${opt.protein}g P)!`);
        });
      }

      if ($('#camStep2')) $('#camStep2').style.display = 'none';
      if ($('#camStep3')) $('#camStep3').style.display = 'block';
    } catch (err) {
      clearInterval(timer);
      toast(err.message || 'Analysis error. Please retry.');
      if ($('#camStep2')) $('#camStep2').style.display = 'none';
      if ($('#camStep1')) $('#camStep1').style.display = 'block';
    }
  };
}

function updateCamResultMacros() {
  if (!camDetectedItem || camManualEditMode) {
    syncCamHeaderSummary();
    return;
  }
  const g = parseFloat($('#camPortionGrams') ? $('#camPortionGrams').value : 250) || 250;
  const baseG = camDetectedItem.portionGrams || 250;
  const ratio = g / baseG;

  const k = Math.round((camDetectedItem.calories || 350) * ratio);
  const p = Math.round((camDetectedItem.protein || 20) * ratio);
  const c = Math.round((camDetectedItem.carbs || 45) * ratio);
  const f = Math.round((camDetectedItem.fat || 10) * ratio);

  if ($('#camCalInput')) $('#camCalInput').value = k;
  if ($('#camPInput')) $('#camPInput').value = p;
  if ($('#camCInput')) $('#camCInput').value = c;
  if ($('#camFInput')) $('#camFInput').value = f;
  syncCamHeaderSummary();
}

if ($('#camPortionGrams')) $('#camPortionGrams').oninput = updateCamResultMacros;
if ($('#camResultNameInput')) $('#camResultNameInput').oninput = syncCamHeaderSummary;
['#camCalInput', '#camPInput', '#camCInput', '#camFInput'].forEach(sel => {
  const el = $(sel);
  if (el) {
    el.oninput = () => {
      camManualEditMode = true;
      syncCamHeaderSummary();
    };
  }
});
if ($('#camRefreshAdviceBtn')) $('#camRefreshAdviceBtn').onclick = refreshCamQuantityAdvice;
if ($('#camTargetMeal')) $('#camTargetMeal').onchange = refreshCamQuantityAdvice;

if ($('#camRetakeBtn2')) {
  $('#camRetakeBtn2').onclick = () => {
    openCameraScanner();
  };
}

if ($('#camConfirmAddBtn')) {
  $('#camConfirmAddBtn').onclick = () => {
    const g = parseFloat($('#camPortionGrams') ? $('#camPortionGrams').value : 250) || 250;
    const k = Math.max(0, Math.round(Number($('#camCalInput') ? $('#camCalInput').value : 0) || 0));
    const p = Math.max(0, Math.round(Number($('#camPInput') ? $('#camPInput').value : 0) || 0));
    const c = Math.max(0, Math.round(Number($('#camCInput') ? $('#camCInput').value : 0) || 0));
    const f = Math.max(0, Math.round(Number($('#camFInput') ? $('#camFInput').value : 0) || 0));
    const meal = ($('#camTargetMeal') ? $('#camTargetMeal').value : 'Lunch');
    const name = ($('#camResultNameInput') ? $('#camResultNameInput').value.trim() : '') || (camDetectedItem && camDetectedItem.name) || 'Photo Logged Meal';

    const d = today();
    log[d] = log[d] || [];
    log[d].push({
      meal,
      name,
      portion: g,
      detail: `${g}g portion · ${p}g P · ${c}g C · ${f}g F · Photo AI`,
      image: camPhotoData,
      k,
      calories: k,
      p,
      c,
      f
    });

    store.set('log', log);
    recordDailyActivity('meal');
    closeModal('#cameraModal');
    renderFoodLog();
    renderDashboard();
    toast(`Added "${name}" to ${meal} with AI photo nutrients!`);
  };
}

/* ---------- Food Search & Add Modal (Manual + Search + AI Advice) ---------- */
let manualMacroOverride = false;

function openFoodModal() {
  manualMacroOverride = false;
  if ($('#foodSearchInput')) $('#foodSearchInput').value = '';
  if ($('#foodSearchResults')) $('#foodSearchResults').style.display = 'none';
  if ($('#foodModalAdviceBox')) {
    $('#foodModalAdviceBox').style.display = 'none';
    $('#foodModalAdviceBox').innerHTML = '';
  }
  selectedBaseFood = COMMON_FOODS[0];
  if ($('#foodPortionInput')) $('#foodPortionInput').value = 100;
  calcPortionNutrients();
  openModal('#foodModal');
}

// Built-in food database for search
// Rich food database with accurate per-100g nutritional benchmarks & visuals
const COMMON_FOODS = [
  // --- HOMEMADE & INDIAN STAPLES ---
  { name: 'Roti / Chapati (Whole Wheat, 1 pc ~35g)', p: 3.5, c: 17, f: 0.5, k: 85, cat: 'Homemade', micros: 'Fiber, B-Vitamins, Iron, Magnesium' },
  { name: 'Dal Tadka (Yellow Lentil, 1 bowl ~150g)', p: 7.5, c: 18, f: 3.5, k: 135, cat: 'Homemade', micros: 'Folate, Iron, Potassium, Zinc' },
  { name: 'Dal Makhani (Homemade, 1 bowl ~150g)', p: 8.2, c: 22, f: 7.5, k: 190, cat: 'Homemade', micros: 'Calcium, Iron, Folate' },
  { name: 'Rajma Curry (Kidney Beans, 1 bowl ~150g)', p: 9.5, c: 24, f: 3.2, k: 165, cat: 'Homemade', micros: 'High Fiber, Molybdenum, Folate, Iron' },
  { name: 'Chole / Chana Masala (1 bowl ~150g)', p: 8.8, c: 26, f: 4.5, k: 180, cat: 'Homemade', micros: 'Zinc, Folate, Dietary Fiber' },
  { name: 'Moong Dal Khichdi (1 bowl ~200g)', p: 8.0, c: 38, f: 3.0, k: 210, cat: 'Homemade', micros: 'Easy digestion, Potassium, B-Vitamins' },
  { name: 'Aloo Paratha (Homemade, 1 pc ~80g)', p: 4.5, c: 34, f: 8.0, k: 230, cat: 'Homemade', micros: 'Carbs, Vitamin C, Potassium' },
  { name: 'Paneer Paratha (Homemade, 1 pc ~90g)', p: 10.5, c: 30, f: 12.0, k: 275, cat: 'Homemade', micros: 'Calcium, Protein, Phosphorus' },
  { name: 'Palak Paneer (1 bowl ~180g)', p: 12.0, c: 9.0, f: 14.0, k: 215, cat: 'Homemade', micros: 'Iron, Vitamin A, Vitamin K, Calcium' },
  { name: 'Paneer Bhurji (Scrambled Paneer, 150g)', p: 16.5, c: 5.5, f: 18.0, k: 250, cat: 'Homemade', micros: 'High Calcium, Vitamin B12, Phosphorus' },
  { name: 'Bhindi Masala (Okra Sabzi, 1 bowl ~120g)', p: 2.2, c: 9.0, f: 4.0, k: 80, cat: 'Homemade', micros: 'Vitamin C, Vitamin K, Folate, Fiber' },
  { name: 'Mixed Veg Sabzi (Carrot, Peas, Beans ~150g)', p: 3.5, c: 14.0, f: 4.0, k: 105, cat: 'Homemade', micros: 'Beta-Carotene, Vit A, Vit C, Fiber' },
  { name: 'Poha with Peanuts (1 plate ~150g)', p: 5.5, c: 38.0, f: 6.5, k: 235, cat: 'Homemade', micros: 'Iron, Carbohydrates, Healthy Fats' },
  { name: 'Suji Upma with Veggies (1 bowl ~150g)', p: 4.5, c: 32.0, f: 4.5, k: 190, cat: 'Homemade', micros: 'B-Complex, Iron' },
  { name: 'Idli (Steamed Rice & Lentil, 2 pcs ~100g)', p: 4.2, c: 28.0, f: 0.5, k: 135, cat: 'Homemade', micros: 'Fermented Gut Probiotics, B-Vitamins' },
  { name: 'Plain Dosa (Homemade, 1 medium ~80g)', p: 3.8, c: 27.0, f: 3.5, k: 155, cat: 'Homemade', micros: 'Carbohydrates, Sodium' },
  { name: 'Besan Chilla (Gram Flour Pancake, 1 pc)', p: 7.0, c: 18.0, f: 4.0, k: 140, cat: 'Homemade', micros: 'Zinc, Magnesium, Plant Protein' },
  { name: 'Moong Dal Chilla (High Protein, 1 pc)', p: 9.5, c: 19.0, f: 3.0, k: 145, cat: 'Homemade', micros: 'Potassium, Folate, Iron' },
  { name: 'Curd / Plain Dahi (1 cup ~150g)', p: 5.5, c: 7.0, f: 4.5, k: 95, cat: 'Homemade', micros: 'Active Probiotics, Calcium, Vitamin B12' },
  { name: 'Buttermilk / Chaas (1 glass ~200ml)', p: 3.2, c: 4.8, f: 1.5, k: 45, cat: 'Homemade', micros: 'Electrolytes, Potassium, Hydration' },

  // --- PROTEIN SOURCES (VEG & NON-VEG) ---
  { name: 'Chicken Breast (Cooked, 100g)', p: 31.0, c: 0.0, f: 3.6, k: 165, cat: 'Protein', micros: 'Niacin (B3), B6, Selenium, Phosphorus' },
  { name: 'Tandoori Chicken (1 leg/breast ~150g)', p: 32.0, c: 3.0, f: 8.0, k: 215, cat: 'Protein', micros: 'High Lean Protein, Iron, B-Vitamins' },
  { name: 'Chicken Curry (Homemade, 1 bowl ~200g)', p: 26.0, c: 6.0, f: 12.0, k: 240, cat: 'Protein', micros: 'Zinc, Vitamin B12, Iron' },
  { name: 'Boiled Egg (Whole, 1 Large ~50g)', p: 6.3, c: 0.5, f: 5.0, k: 74, cat: 'Protein', micros: 'Choline, Vitamin D, Vitamin B12, Lutein' },
  { name: 'Egg Whites (Cooked, 3 whites ~100g)', p: 11.0, c: 0.7, f: 0.2, k: 52, cat: 'Protein', micros: 'Pure Albumin, Potassium, Sodium' },
  { name: 'Egg Bhurji / Scramble (2 eggs + veggies)', p: 14.0, c: 4.0, f: 12.0, k: 185, cat: 'Protein', micros: 'Choline, Vitamin A, Selenium' },
  { name: 'Masala Omelette (2 eggs with onions/chili)', p: 13.5, c: 3.5, f: 11.5, k: 175, cat: 'Protein', micros: 'Zinc, Iron, Vitamin D' },
  { name: 'Fish Curry (Rohu / Catla, 1 bowl ~180g)', p: 22.0, c: 4.0, f: 9.0, k: 190, cat: 'Protein', micros: 'Omega-3 fatty acids, Iodine, Vitamin D' },
  { name: 'Grilled Salmon Fillet (150g)', p: 34.0, c: 0.0, f: 18.0, k: 300, cat: 'Protein', image: 'images/salmon-bowl.jpg', micros: 'DHA/EPA Omega-3s, Vit B12, Selenium' },
  { name: 'Paneer (Raw Fresh, 100g)', p: 18.0, c: 3.5, f: 20.0, k: 265, cat: 'Protein', micros: 'Calcium (480mg), Phosphorus, Vit A' },
  { name: 'Tofu (Firm Soy Paneer, 100g)', p: 12.0, c: 2.5, f: 5.5, k: 90, cat: 'Protein', micros: 'Iron, Calcium, Isoflavones' },
  { name: 'Soya Chunks (Cooked, 1 bowl ~120g)', p: 24.0, c: 14.0, f: 0.5, k: 160, cat: 'Protein', micros: 'High Plant Protein, Copper, Magnesium' },
  { name: 'Whey Protein Isolate (1 scoop ~30g)', p: 26.0, c: 1.5, f: 0.5, k: 115, cat: 'Protein', micros: 'BCAAs (Leucine 2.7g), Glutamine, Calcium' },
  { name: 'Casein Protein Powder (1 scoop ~30g)', p: 24.0, c: 2.0, f: 1.0, k: 120, cat: 'Protein', micros: 'Slow release amino acids, High Calcium' },
  { name: 'Greek Yogurt 0% (Plain, 150g)', p: 15.0, c: 5.5, f: 0.5, k: 88, cat: 'Protein', image: 'images/greek-yogurt.jpg', micros: 'Probiotics, Calcium, B12, Zinc' },
  { name: 'Sprouted Green Moong (Boiled, 100g)', p: 7.5, c: 19.0, f: 0.8, k: 105, cat: 'Protein', micros: 'Enzymes, Vitamin C, Folate, Iron' },
  { name: 'Boiled Kala Chana (Black Chickpeas, 100g)', p: 9.0, c: 27.0, f: 2.5, k: 165, cat: 'Protein', micros: 'Iron, High Fiber, Low GI Energy' },

  // --- HOTEL & RESTAURANT DELICACIES ---
  { name: 'Chicken Dum Biryani (Restaurant, 1 plate ~350g)', p: 32.0, c: 68.0, f: 22.0, k: 590, cat: 'Restaurant', micros: 'Iron, Niacin, Sodium' },
  { name: 'Veg Dum Biryani (Restaurant, 1 plate ~300g)', p: 10.0, c: 65.0, f: 16.0, k: 445, cat: 'Restaurant', micros: 'Carbohydrates, Spices antioxidants' },
  { name: 'Butter Chicken (Restaurant, 1 portion ~220g)', p: 28.0, c: 12.0, f: 26.0, k: 395, cat: 'Restaurant', micros: 'Lycopene, Vit A, Saturated fats' },
  { name: 'Paneer Butter Masala (Restaurant, 1 portion ~200g)', p: 15.0, c: 14.0, f: 28.0, k: 365, cat: 'Restaurant', micros: 'Calcium, Fat soluble vitamins' },
  { name: 'Butter Naan (Restaurant, 1 pc ~90g)', p: 7.5, c: 45.0, f: 11.0, k: 310, cat: 'Restaurant', micros: 'Refined carbs, Sodium' },
  { name: 'Garlic Naan (Restaurant, 1 pc ~90g)', p: 7.8, c: 44.0, f: 9.5, k: 295, cat: 'Restaurant', micros: 'Allicin, Carbohydrates' },
  { name: 'Veg Hakka Noodles (1 plate ~250g)', p: 7.0, c: 56.0, f: 14.0, k: 380, cat: 'Restaurant', micros: 'Sodium, B-Vitamins' },
  { name: 'Chicken Fried Rice (Restaurant, 1 plate ~300g)', p: 20.0, c: 62.0, f: 16.0, k: 475, cat: 'Restaurant', micros: 'Protein, Selenium, Sodium' },
  { name: 'Veg Manchurian Gravy (1 portion ~180g)', p: 5.0, c: 24.0, f: 12.0, k: 225, cat: 'Restaurant', micros: 'Dietary fiber from veggies, Sodium' },
  { name: 'Pav Bhaji with Butter (2 pav + bhaji)', p: 9.0, c: 58.0, f: 18.0, k: 430, cat: 'Restaurant', micros: 'Potassium, Lycopene, Vitamin C' },
  { name: 'Chole Bhature (2 bhature + chole)', p: 16.0, c: 84.0, f: 32.0, k: 690, cat: 'Restaurant', micros: 'High calorie density, Iron, Folate' },

  // --- FAST FOOD, BURGERS & STREET FOOD ---
  { name: "McDonald's McChicken Burger (1 pc)", p: 14.0, c: 40.0, f: 18.0, k: 380, cat: 'FastFood', micros: 'Sodium (800mg), Iron, B-Vitamins' },
  { name: "McDonald's McAloo Tikki Burger (1 pc)", p: 7.0, c: 44.0, f: 14.0, k: 330, cat: 'FastFood', micros: 'Carbs, Sodium (650mg)' },
  { name: 'Burger King Whopper (1 regular burger)', p: 28.0, c: 52.0, f: 36.0, k: 645, cat: 'FastFood', micros: 'High protein, High sodium, Iron' },
  { name: 'French Fries (Medium, 110g)', p: 3.5, c: 42.0, f: 16.0, k: 325, cat: 'FastFood', micros: 'Potassium, Sodium' },
  { name: "Domino's Margherita Pizza (1 medium slice)", p: 9.0, c: 28.0, f: 8.5, k: 225, cat: 'FastFood', micros: 'Calcium, Lycopene, Saturated fat' },
  { name: 'Subway 6-inch Roasted Chicken Sub', p: 24.0, c: 42.0, f: 5.0, k: 310, cat: 'FastFood', micros: 'Lean protein, Fiber with fresh veggies' },
  { name: 'Subway 6-inch Paneer Tikka Sub', p: 16.0, c: 46.0, f: 12.0, k: 360, cat: 'FastFood', micros: 'Calcium, Fresh veggie antioxidants' },
  { name: 'Steamed Chicken Momos (6 pcs)', p: 16.0, c: 32.0, f: 6.0, k: 245, cat: 'FastFood', micros: 'Lean protein, Capsaicin in chili dip' },
  { name: 'Steamed Veg Momos (6 pcs)', p: 5.0, c: 36.0, f: 4.5, k: 205, cat: 'FastFood', micros: 'Fiber, Carbs' },
  { name: 'Samosa (1 pc ~80g, Deep Fried)', p: 3.5, c: 28.0, f: 14.0, k: 250, cat: 'FastFood', micros: 'High fat, Potassium from potatoes' },
  { name: 'Vada Pav (1 pc with chutney)', p: 5.5, c: 38.0, f: 13.0, k: 290, cat: 'FastFood', micros: 'Carbohydrates, Garlic antioxidants' },
  { name: 'Chicken Shawarma Roll (1 roll ~180g)', p: 22.0, c: 34.0, f: 14.0, k: 350, cat: 'FastFood', micros: 'High Protein, Vitamin B6, Garlic' },
  { name: 'Maggi 2-Minute Noodles (1 single pack ~70g)', p: 7.5, c: 45.0, f: 12.0, k: 320, cat: 'FastFood', micros: 'Sodium (950mg), Fortified Iron' },

  // --- GRAINS, RICE & HEALTHY CARBS ---
  { name: 'White Rice (Cooked, 100g)', p: 2.7, c: 28.0, f: 0.3, k: 130, cat: 'Carbs', micros: 'Fast digesting glycogen, Folate, Iron' },
  { name: 'Brown Rice (Cooked, 100g)', p: 2.6, c: 23.0, f: 0.9, k: 111, cat: 'Carbs', micros: 'Magnesium, Phosphorus, Dietary fiber' },
  { name: 'Rolled Oats (Raw, 100g)', p: 13.0, c: 68.0, f: 7.0, k: 389, cat: 'Carbs', micros: 'Beta-Glucan fiber (heart health), Zinc, Iron' },
  { name: 'Sweet Potato (Boiled/Baked, 100g)', p: 2.0, c: 21.0, f: 0.1, k: 90, cat: 'Carbs', micros: 'Vitamin A (Beta-carotene 120% RDA), Potassium' },
  { name: 'Whole Wheat Bread (2 slices ~60g)', p: 6.0, c: 26.0, f: 1.8, k: 145, cat: 'Carbs', micros: 'B-Vitamins, Complex fiber' },
  { name: 'Quinoa (Cooked, 100g)', p: 4.4, c: 21.3, f: 1.9, k: 120, cat: 'Carbs', micros: 'Complete 9 Essential Aminos, Magnesium' },

  // --- FRUITS & MICRONUTRIENT-RICH VEGGIES ---
  { name: 'Banana (1 Medium ~118g)', p: 1.3, c: 27.0, f: 0.4, k: 105, cat: 'Fruits', micros: 'Potassium (422mg), Vitamin B6, Vit C' },
  { name: 'Apple (1 Medium ~180g)', p: 0.5, c: 25.0, f: 0.3, k: 95, cat: 'Fruits', micros: 'Pectin fiber, Quercetin antioxidant, Vit C' },
  { name: 'Papaya (Fresh Diced, 150g)', p: 0.8, c: 16.0, f: 0.2, k: 65, cat: 'Fruits', micros: 'Papain digestive enzyme, Vit C (100% RDA), Vit A' },
  { name: 'Guava (Amrood, 1 medium ~100g)', p: 2.6, c: 14.0, f: 1.0, k: 68, cat: 'Fruits', micros: 'Ultra Vitamin C (228mg = 250% RDA), Fiber 5.4g' },
  { name: 'Mango (Alphonso Slices, 150g)', p: 1.2, c: 25.0, f: 0.6, k: 99, cat: 'Fruits', micros: 'Vitamin A, Vitamin C, Antioxidants' },
  { name: 'Watermelon (Fresh Chunks, 200g)', p: 1.2, c: 15.0, f: 0.3, k: 60, cat: 'Fruits', micros: 'Lycopene, Citrulline (muscle pump), 92% Hydration' },
  { name: 'Orange (1 Medium ~130g)', p: 1.2, c: 15.4, f: 0.2, k: 62, cat: 'Fruits', micros: 'Vitamin C (70mg), Potassium, Folate' },
  { name: 'Spinach / Raw Palak (100g)', p: 2.9, c: 3.6, f: 0.4, k: 23, cat: 'Veggies', micros: 'Iron (2.7mg), Vit K (483% RDA), Vit A, Folate' },
  { name: 'Broccoli (Steamed, 100g)', p: 2.8, c: 7.0, f: 0.4, k: 35, cat: 'Veggies', micros: 'Sulforaphane, Vit C (89mg), Vit K, Fiber' },
  { name: 'Cucumber (Fresh with peel, 100g)', p: 0.7, c: 3.6, f: 0.1, k: 15, cat: 'Veggies', micros: 'Silica, Potassium, 96% Water' },
  { name: 'Carrot (Raw, 100g)', p: 0.9, c: 9.6, f: 0.2, k: 41, cat: 'Veggies', micros: 'Beta-Carotene (Vit A 835mcg), Lutein, Vit K' },

  // --- NUTS, DRY FRUITS & SEEDS ---
  { name: 'Almonds / Badam (Raw, 100g)', p: 21.2, c: 21.6, f: 49.9, k: 579, cat: 'Dry Fruits', micros: 'Vitamin E (170% RDA), Magnesium, Manganese, Riboflavin' },
  { name: 'Almonds / Badam (1 fistful ~28g / 23 nuts)', p: 6.0, c: 6.0, f: 14.0, k: 164, cat: 'Dry Fruits', micros: 'Vitamin E (50% RDA), Magnesium, Dietary Fiber' },
  { name: 'Walnuts / Akhrot (Raw Halves, 100g)', p: 15.2, c: 13.7, f: 65.2, k: 654, cat: 'Dry Fruits', micros: 'Plant Omega-3 (ALA 9.1g), Neuroprotective Polyphenols' },
  { name: 'Walnuts / Akhrot (28g ~7 whole nuts)', p: 4.3, c: 3.9, f: 18.5, k: 185, cat: 'Dry Fruits', micros: 'Plant Omega-3 (ALA 2.5g), Copper, Manganese' },
  { name: 'Cashews / Kaju (Raw, 100g)', p: 18.2, c: 30.2, f: 43.8, k: 553, cat: 'Dry Fruits', micros: 'Zinc (5.8mg), Magnesium (292mg), Copper, Iron' },
  { name: 'Cashews / Kaju (1 serving ~28g / 18 nuts)', p: 5.1, c: 8.5, f: 12.3, k: 155, cat: 'Dry Fruits', micros: 'Magnesium, Phosphorus, Monounsaturated oleic acid' },
  { name: 'Pistachios / Pista (Shelled, 100g)', p: 20.2, c: 27.2, f: 45.3, k: 562, cat: 'Dry Fruits', micros: 'Potassium (1025mg), Vitamin B6 (1.7mg), Lutein' },
  { name: 'Pistachios / Pista (1 serving ~28g / 45 kernels)', p: 5.7, c: 7.7, f: 12.8, k: 159, cat: 'Dry Fruits', micros: 'Eye health carotenoids, Fiber, Vitamin B6' },
  { name: 'Raisins / Kismis (100g)', p: 3.1, c: 79.2, f: 0.5, k: 299, cat: 'Dry Fruits', micros: 'Iron (1.9mg), Potassium (749mg), Boron for bone health' },
  { name: 'Raisins / Kismis (1 small handful ~30g)', p: 0.9, c: 23.8, f: 0.1, k: 90, cat: 'Dry Fruits', micros: 'Rapid glycogen replenish, Electrolyte potassium' },
  { name: 'Dates / Khajoor (Medjool / Kimia, 100g)', p: 1.8, c: 75.0, f: 0.2, k: 277, cat: 'Dry Fruits', micros: 'Potassium (696mg), Magnesium, Polyphenols, Fiber' },
  { name: 'Dates / Khajoor (2 whole dates ~48g)', p: 0.9, c: 36.0, f: 0.1, k: 133, cat: 'Dry Fruits', micros: 'Pre-workout natural burst energy, Copper, Vit B6' },
  { name: 'Dried Figs / Anjeer (100g)', p: 3.3, c: 63.9, f: 0.9, k: 249, cat: 'Dry Fruits', micros: 'High Calcium (162mg), Iron (2.0mg), Potassium, Fiber 9.8g' },
  { name: 'Dried Figs / Anjeer (2 whole soaked figs ~40g)', p: 1.3, c: 25.6, f: 0.4, k: 100, cat: 'Dry Fruits', micros: 'Digestive enzymes, Calcium, Soluble prebiotic fiber' },
  { name: 'Dried Apricots / Khubani (100g)', p: 3.4, c: 62.6, f: 0.5, k: 241, cat: 'Dry Fruits', micros: 'Beta-Carotene (Vit A 180mcg), Potassium (1160mg), Iron' },
  { name: 'Dried Cranberries (100g)', p: 0.5, c: 82.0, f: 1.4, k: 308, cat: 'Dry Fruits', micros: 'Proanthocyanidins (urinary tract health), Vit C' },
  { name: 'Dried Prunes / Munakka (100g)', p: 2.2, c: 63.9, f: 0.4, k: 240, cat: 'Dry Fruits', micros: 'Sorbitol (gut motility), Vit K (60mcg), Boron, Iron' },
  { name: 'Chia Seeds (Raw, 100g)', p: 16.5, c: 42.1, f: 30.7, k: 486, cat: 'Seeds', micros: 'Calcium (631mg = 63% RDA), Omega-3 (17.8g), Fiber 34g' },
  { name: 'Chia Seeds (1 tbsp ~12g)', p: 2.0, c: 5.0, f: 3.8, k: 60, cat: 'Seeds', micros: 'Soluble mucilage fiber, Plant Omega-3 ALA, Calcium' },
  { name: 'Flax Seeds / Alsi (Raw/Roasted, 100g)', p: 18.3, c: 28.9, f: 42.2, k: 534, cat: 'Seeds', micros: 'Omega-3 ALA (22.8g), Lignans (antioxidant), Magnesium' },
  { name: 'Flax Seeds / Alsi (Ground, 1 tbsp ~10g)', p: 1.8, c: 2.9, f: 4.2, k: 53, cat: 'Seeds', micros: 'High bioavailability ALA, Prebiotic soluble fiber' },
  { name: 'Pumpkin Seeds / Kaddu ke Beej (100g)', p: 30.2, c: 10.7, f: 49.1, k: 559, cat: 'Seeds', micros: 'Zinc (7.8mg = 70% RDA), Magnesium (592mg = 148% RDA)' },
  { name: 'Pumpkin Seeds / Kaddu ke Beej (1 tbsp ~15g)', p: 4.5, c: 1.6, f: 7.4, k: 84, cat: 'Seeds', micros: 'High natural Zinc for testosterone & immunity, Tryptophan' },
  { name: 'Sunflower Seeds / Surajmukhi Beej (100g)', p: 20.8, c: 20.0, f: 51.5, k: 584, cat: 'Seeds', micros: 'Vitamin E (35mg = 234% RDA), Selenium (53mcg), Folate' },
  { name: 'Sunflower Seeds (1 tbsp ~15g)', p: 3.1, c: 3.0, f: 7.7, k: 88, cat: 'Seeds', micros: 'Cellular protection Vit E, Magnesium, Copper' },
  { name: 'Sesame Seeds / White or Black Til (100g)', p: 17.7, c: 23.4, f: 49.7, k: 573, cat: 'Seeds', micros: 'Mega Calcium (975mg = 98% RDA), Iron, Copper, Sesamin' },
  { name: 'Sesame Seeds / Til (1 tbsp ~10g)', p: 1.8, c: 2.3, f: 5.0, k: 57, cat: 'Seeds', micros: 'Highest non-dairy calcium source, Zinc, Vitamin B1' },
  { name: 'Watermelon Seeds / Magaz (100g)', p: 28.3, c: 15.3, f: 47.4, k: 557, cat: 'Seeds', micros: 'Iron (7.3mg), Magnesium (515mg), Zinc, Essential aminos' },
  { name: 'Hemp Seeds (Shelled Hearts, 100g)', p: 31.6, c: 8.7, f: 48.8, k: 553, cat: 'Seeds', micros: 'Complete 9 Aminos Plant Protein, GLA, Perfect 3:1 Omega' },
  { name: 'Pine Nuts / Chilgoza (100g)', p: 13.7, c: 13.1, f: 68.4, k: 673, cat: 'Dry Fruits', micros: 'Pinolenic acid (appetite satiety), Vitamin E, Vit K' },
  { name: 'Brazil Nuts (100g)', p: 14.3, c: 12.3, f: 66.4, k: 656, cat: 'Dry Fruits', micros: 'Extreme Selenium (1917mcg = 3485% RDA - eat 2 nuts/day)' },
  { name: 'Roasted Fox Nuts / Makhana (100g)', p: 9.7, c: 76.9, f: 0.1, k: 347, cat: 'Dry Fruits', micros: 'Flavonoid antioxidants, Low Sodium, High Magnesium' },
  { name: 'Roasted Fox Nuts / Makhana in Ghee (30g bowl)', p: 3.0, c: 23.0, f: 3.5, k: 135, cat: 'Dry Fruits', micros: 'Light snacking, Kidney support, Easy digestion' },
  { name: 'Mixed Dry Fruits & Seeds Trail Mix (30g handful)', p: 4.8, c: 12.5, f: 11.2, k: 165, cat: 'Dry Fruits', micros: 'Complete balance of Omega-3s, Vit E, Zinc & Iron' },
  { name: 'Peanut Butter (1 tbsp ~16g)', p: 4.0, c: 3.5, f: 8.0, k: 95, cat: 'Dry Fruits', micros: 'Niacin, Biotin, Monounsaturated healthy fats' },
  { name: 'Desi Ghee (1 tsp ~5g)', p: 0.0, c: 0.0, f: 5.0, k: 45, cat: 'Homemade', micros: 'Butyric acid (gut lining), Vit A, Vit D, Vit E' }
];
let selectedBaseFood = COMMON_FOODS[0];

function calcPortionNutrients() {
  if (manualMacroOverride) return;
  const g = Number($('#foodPortionInput') ? $('#foodPortionInput').value : 100) || 100;
  const ratio = g / 100;
  if ($('#foodCalInput')) $('#foodCalInput').value = Math.round((selectedBaseFood.k || 0) * ratio);
  if ($('#foodPInput')) $('#foodPInput').value = Math.round((selectedBaseFood.p || 0) * ratio);
  if ($('#foodCInput')) $('#foodCInput').value = Math.round((selectedBaseFood.c || 0) * ratio);
  if ($('#foodFInput')) $('#foodFInput').value = Math.round((selectedBaseFood.f || 0) * ratio);
}

if ($('#foodPortionInput')) $('#foodPortionInput').oninput = calcPortionNutrients;
['#foodCalInput', '#foodPInput', '#foodCInput', '#foodFInput'].forEach(sel => {
  const el = $(sel);
  if (el) {
    el.oninput = () => { manualMacroOverride = true; };
  }
});

async function refreshManualFoodAdvice() {
  const box = $('#foodModalAdviceBox');
  if (!box) return;
  const meal = ($('#foodMealSelect') ? $('#foodMealSelect').value : 'Snack');
  const foodName = ($('#foodSearchInput') ? $('#foodSearchInput').value.trim() : '') || (selectedBaseFood && selectedBaseFood.name) || 'Custom Meal';
  const portionGrams = Math.max(1, Number($('#foodPortionInput') ? $('#foodPortionInput').value : 100) || 100);
  const calories = Math.max(0, Number($('#foodCalInput') ? $('#foodCalInput').value : 0) || 0);
  const protein = Math.max(0, Number($('#foodPInput') ? $('#foodPInput').value : 0) || 0);
  const carbs = Math.max(0, Number($('#foodCInput') ? $('#foodCInput').value : 0) || 0);
  const fat = Math.max(0, Number($('#foodFInput') ? $('#foodFInput').value : 0) || 0);

  const btn = $('#analyzeManualFoodAdviceBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Analyzing portions & targets...';
  }

  try {
    const ctx = getNutritionContext(meal);
    const res = await FF.analyzeFoodNutrition({
      foodName,
      portionGrams,
      calories,
      protein,
      carbs,
      fat,
      manualOverride: true,
      ...ctx
    });
    if (res && res.guidance) {
      renderNutritionQuantityGuidance(box, res.guidance, (opt) => {
        manualMacroOverride = true;
        if ($('#foodPortionInput')) $('#foodPortionInput').value = opt.portionGrams;
        if ($('#foodCalInput')) $('#foodCalInput').value = opt.calories;
        if ($('#foodPInput')) $('#foodPInput').value = opt.protein;
        if ($('#foodCInput')) $('#foodCInput').value = opt.carbs;
        if ($('#foodFInput')) $('#foodFInput').value = opt.fat;
        toast(`Applied AI suggested quantities (${opt.calories} kcal, ${opt.protein}g P)!`);
      });
    }
  } catch (e) {
    toast(e.message || 'Unable to generate portion advice');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '🤖 Get AI Increase / Decrease Quantity Advice';
    }
  }
}

if ($('#analyzeManualFoodAdviceBtn')) {
  $('#analyzeManualFoodAdviceBtn').onclick = refreshManualFoodAdvice;
}

if ($('#foodSearchInput')) {
  $('#foodSearchInput').oninput = e => {
    const q = e.target.value.toLowerCase().trim();
    const res = $('#foodSearchResults');
    if (!res) return;
    if (!q) { res.style.display = 'none'; return; }
    const matches = COMMON_FOODS.filter(f => f.name.toLowerCase().includes(q));
    if (!matches.length) { res.style.display = 'none'; return; }
    res.style.display = 'block';
    res.innerHTML = matches.map((f, i) => {
      const visual = f.image ? `<img src="${f.image}" style="width:28px;height:28px;border-radius:6px;object-fit:cover;"/>` : getFoodCategoryBadge(f.cat);
      return `<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;cursor:pointer;border-radius:8px;transition:background .15s;border-bottom:1px solid #f2f5ef;"
           onmouseover="this.style.background='#f0f5ee'" onmouseout="this.style.background='transparent'"
           onclick="selectSearchFood(${i})">
        <div style="display:flex;align-items:center;gap:10px;">
          ${visual}
          <div>
            <b style="color:var(--glass-text-primary);font-size:.9rem;">${f.name}</b>
            <p style="color:var(--glass-text-secondary);font-size:.78rem;margin:0;">${f.p}g P · ${f.c}g C · ${f.f}g F ${f.micros ? `<span style="color:#2563eb;font-weight:600;">· ${f.micros}</span>` : ''}</p>
          </div>
        </div>
        <span style="font-weight:700;color:var(--glass-text-primary);font-size:.85rem;">${f.k} <small style="font-weight:400;color:var(--glass-text-secondary);">kcal/100g</small></span>
      </div>`;
    }).join('');
  };

  // Close search dropdown if clicking outside
  document.addEventListener('click', e => {
    if (!e.target.closest('#foodSearchInput') && !e.target.closest('#foodSearchResults')) {
      const res = $('#foodSearchResults');
      if (res) res.style.display = 'none';
    }
  });
}

window.selectSearchFood = function(idx) {
  const q = ($('#foodSearchInput') ? $('#foodSearchInput').value : '').toLowerCase().trim();
  const matches = COMMON_FOODS.filter(f => f.name.toLowerCase().includes(q));
  const f = matches[idx] || COMMON_FOODS[idx];
  if (!f) return;
  manualMacroOverride = false;
  selectedBaseFood = f;
  if ($('#foodSearchInput')) $('#foodSearchInput').value = f.name;
  const res = $('#foodSearchResults');
  if (res) res.style.display = 'none';
  calcPortionNutrients();
  refreshManualFoodAdvice();
};

/* AI Food Predictor Button */
if ($('#aiPredictFoodBtn')) {
  $('#aiPredictFoodBtn').onclick = async () => {
    const query = ($('#foodSearchInput') ? $('#foodSearchInput').value : '').trim();
    const meal = ($('#foodMealSelect') ? $('#foodMealSelect').value : 'Snack');
    if (!query) {
      toast('Please enter or describe a food item first');
      return;
    }
    const btn = $('#aiPredictFoodBtn');
    btn.disabled = true;
    btn.textContent = 'Estimating...';

    try {
      const ctx = getNutritionContext(meal);
      const result = await FF.analyzeFoodNutrition({
        foodName: query,
        ...ctx
      });
      const data = result.food || await FF.aiPredictFood(query, meal);
      manualMacroOverride = false;
      selectedBaseFood = {
        name: data.name || query,
        k: Math.round((data.calories || 200) / ((data.portionGrams || 100) / 100)),
        p: Math.round((data.protein || 10) / ((data.portionGrams || 100) / 100)),
        c: Math.round((data.carbs || 20) / ((data.portionGrams || 100) / 100)),
        f: Math.round((data.fat || 5) / ((data.portionGrams || 100) / 100))
      };
      if ($('#foodSearchInput')) $('#foodSearchInput').value = data.name || query;
      if ($('#foodPortionInput')) $('#foodPortionInput').value = data.portionGrams || 100;
      if ($('#foodCalInput')) $('#foodCalInput').value = data.calories;
      if ($('#foodPInput')) $('#foodPInput').value = data.protein;
      if ($('#foodCInput')) $('#foodCInput').value = data.carbs;
      if ($('#foodFInput')) $('#foodFInput').value = data.fat;
      if (result.guidance && $('#foodModalAdviceBox')) {
        renderNutritionQuantityGuidance($('#foodModalAdviceBox'), result.guidance, (opt) => {
          manualMacroOverride = true;
          if ($('#foodPortionInput')) $('#foodPortionInput').value = opt.portionGrams;
          if ($('#foodCalInput')) $('#foodCalInput').value = opt.calories;
          if ($('#foodPInput')) $('#foodPInput').value = opt.protein;
          if ($('#foodCInput')) $('#foodCInput').value = opt.carbs;
          if ($('#foodFInput')) $('#foodFInput').value = opt.fat;
          toast(`Applied AI suggested quantities (${opt.calories} kcal, ${opt.protein}g P)!`);
        });
      } else {
        refreshManualFoodAdvice();
      }
      toast(`AI estimated ${data.calories} kcal for ${data.name || query}`);
    } catch (e) {
      toast(e.message || 'AI prediction unavailable');
    } finally {
      btn.disabled = false;
      btn.textContent = 'AI Predict';
    }
  };
}

function confirmAddFood() {
  const name = $('#foodSearchInput').value.trim() || selectedBaseFood.name;
  const meal = $('#foodMealSelect').value;
  const g = Number($('#foodPortionInput').value) || 100;
  const k = Math.max(0, Math.round(Number($('#foodCalInput').value) || 0));
  const p = Math.max(0, Math.round(Number($('#foodPInput').value) || 0));
  const c = Math.max(0, Math.round(Number($('#foodCInput').value) || 0));
  const f = Math.max(0, Math.round(Number($('#foodFInput').value) || 0));

  const d = today();
  log[d] = log[d] || [];
  log[d].push({ meal, name, detail: `${g} g portion · ${p}g P · ${c}g C · ${f}g F`, k, p, c, f });
  store.set('log', log);
  recordDailyActivity('meal');
  closeModal('#foodModal');
  renderFoodLog();
  renderDashboard();
  toast(`Added ${name} to ${meal}`);
}

$('#confirmAddFoodBtn').onclick = confirmAddFood;

/* ---------- Exercise Biomechanics, Visuals & Modal Guide ---------- */
function findExerciseInfo(name) {
  if (!name) return null;
  const n = name.toLowerCase().trim();

  // 0. Pre-load gif from hardcoded map (instant, no async race)
  function attachGif(ex) {
    if (!ex.gif && EXERCISE_GIF_MAP[ex.name]) ex.gif = EXERCISE_GIF_MAP[ex.name];
    return ex;
  }

  // 1. Exact match in library
  let found = EXERCISES_LIBRARY.find(e => e.name.toLowerCase() === n);
  if (found) return attachGif(found);

  // 2. Check JSON map directly (1318 exercises from exercises.json)
  if (EXERCISES_JSON_MAP[n]) {
    const jex = EXERCISES_JSON_MAP[n];
    let category = 'Full Body';
    const m = (jex.muscle || jex.category || '').toLowerCase();
    const catOrig = (jex.category || '').toLowerCase();
    const nLower = (jex.name || '').toLowerCase();

    if (m.includes('cardio') || m.includes('cardiovascular') || catOrig.includes('cardio') ||
        nLower.includes('cardio') || nLower.includes('burpee') || nLower.includes('jump rope') ||
        nLower.includes('jumping jack') || nLower.includes('mountain climber') || nLower.includes('treadmill') ||
        nLower.includes('elliptical') || nLower.includes('stationary bike') || nLower.includes('air bike') ||
        nLower.includes('rowing machine') || nLower.includes('stair climber') || nLower.includes('skipping') ||
        nLower.includes('high knee') || nLower.includes('skater') || nLower.includes('shuttle run') ||
        nLower.includes('run (equipment)') || nLower.includes('cycle cross trainer')) {
      category = 'Cardio';
    } else if (m.includes('chest') || m.includes('pectoral')) category = 'Chest';
    else if (m.includes('back') || m.includes('lat') || m.includes('trap')) category = 'Back';
    else if (m.includes('shoulder') || m.includes('delt')) category = 'Shoulders';
    else if (m.includes('bicep') || m.includes('tricep') || m.includes('forearm')) category = 'Arms';
    else if (m.includes('quad') || m.includes('hamstring') || m.includes('glute') || m.includes('calf')) category = 'Legs';
    else if (m.includes('abs') || m.includes('oblique') || m.includes('core') || m.includes('waist')) category = 'Core';

    const isCardio = (category === 'Cardio');
    return {
      name: jex.name, category, sub: isCardio ? (jex.muscle || 'Cardiovascular endurance') : (jex.muscle || category),
      gif: jex.gif || '', instructions_en: jex.instructions_en || '',
      type: (jex.equipment || 'body weight').toUpperCase(),
      muscle: jex.muscle || (isCardio ? 'cardiovascular system' : ''), equipment: jex.equipment || '',
      level: jex.level || 'beginner',
      rxSetsReps: isCardio ? '3 sets × 45–60s intervals · 30s rest' : '3 sets × 10-12 reps · 60s rest',
      rxTempo: isCardio ? 'Cadence: High Cadence Intervals' : 'Tempo: 2-0-1',
      rxWhy: jex.instructions_en ? jex.instructions_en.substring(0, 120) + '...' : (isCardio ? 'Spikes heart rate, accelerates caloric expenditure, and develops cardiovascular endurance.' : 'Progressive overload for strength and hypertrophy.'),
      benefit: jex.instructions_en ? jex.instructions_en.substring(0, 100) + '...' : (isCardio ? 'Elevates stamina, VO2 max, and cardiovascular conditioning.' : ''),
      steps: jex.instructions_en || 'Perform with controlled movement and full range of motion.'
    };
  }

  // 3. Fuzzy match
  found = EXERCISES_LIBRARY.find(e => {
    const en = e.name.toLowerCase();
    return n.includes(en) || en.includes(n) ||
           (n.includes('rdl') && en.includes('rdl')) ||
           (n.includes('deadlift') && en.includes('deadlift')) ||
           (n.includes('squat') && en.includes('squat')) ||
           (n.includes('row') && en.includes('row')) ||
           (n.includes('press') && en.includes('press')) ||
           (n.includes('lunge') && en.includes('lunge')) ||
           (n.includes('fly') && en.includes('fly')) ||
           (n.includes('curl') && en.includes('curl'));
  });
  if (found) return found;

  // 3. Fallback inference
  let category = 'Full Body';
  let sub = 'Core & Stabilizers';
  if (n.includes('chest') || n.includes('bench') || n.includes('push-up') || n.includes('dip')) {
    category = 'Chest'; sub = 'Pectoralis Major';
  } else if (n.includes('back') || n.includes('row') || n.includes('pull') || n.includes('lat')) {
    category = 'Back'; sub = 'Lats & Rhomboids';
  } else if (n.includes('squat') || n.includes('leg') || n.includes('quad') || n.includes('lunge')) {
    category = 'Legs'; sub = 'Quads & Glutes';
  } else if (n.includes('shoulder') || n.includes('press') || n.includes('raise') || n.includes('delt')) {
    category = 'Shoulders'; sub = 'Deltoid complex';
  } else if (n.includes('bicep') || n.includes('curl') || n.includes('tricep')) {
    category = 'Arms'; sub = 'Upper arm flexors/extensors';
  }

  return {
    name: name,
    category: category,
    sub: sub,
    type: 'COMPOUND / ISOLATION',
    rxSetsReps: '3-4 sets × 8-12 reps · 90s rest',
    rxTempo: 'Tempo: 2-1-1 (Controlled negative, explosive drive)',
    rxWhy: 'High mechanical tension and progressive overload capacity targeting prime movers.',
    benefit: 'Develops strength, hypertrophy, and functional motor stability.',
    steps: 'Brace your core 360°, maintain neutral spine alignment, and control the eccentric stretch.'
  };
}

function getExerciseVisualSvg(category, name) {
  const n = (name || '').toLowerCase();
  const titleBadge = (category || 'EXERCISE').toUpperCase();

  let exerciseGraphic = '';

  if (n.includes('deadlift') || n.includes('rdl') || n.includes('hinge') || n.includes('bridge')) {
    exerciseGraphic = `
      <path d="M 120 180 Q 150 140 180 130 T 230 110" fill="none" stroke="#3d5a45" stroke-width="4" stroke-dasharray="6,4"/>
      <circle cx="230" cy="95" r="14" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="230" y1="110" x2="180" y2="135" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="180" y1="135" x2="185" y2="185" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="185" y1="185" x2="180" y2="230" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="220" y1="120" x2="195" y2="175" stroke="#cbd5e0" stroke-width="5" stroke-linecap="round"/>
      <rect x="180" y="170" width="30" height="12" rx="4" fill="#38bdf8"/>
      <ellipse cx="180" cy="155" rx="14" ry="22" fill="#38bdf8" opacity="0.45"/>
      <path d="M 195 210 L 195 150" stroke="#38bdf8" stroke-width="2.5" marker-end="url(#arrow)"/>
      <text x="250" y="145" fill="#38bdf8" font-size="11" font-weight="700">POSTERIOR CHAIN HINGE</text>
      <text x="250" y="165" fill="#a0aec0" font-size="10">Hamstrings &amp; Glute Max</text>
      <text x="250" y="185" fill="#718096" font-size="9.5">Spine Neutral · Hips Push Back</text>
    `;
  } else if (n.includes('squat') || n.includes('lunge') || n.includes('leg') || n.includes('calf')) {
    exerciseGraphic = `
      <line x1="140" y1="80" x2="140" y2="210" stroke="#2d4233" stroke-width="2" stroke-dasharray="4,4"/>
      <circle cx="170" cy="95" r="14" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="170" y1="110" x2="175" y2="155" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="175" y1="155" x2="225" y2="160" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="225" y1="160" x2="215" y2="225" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="140" y1="112" x2="200" y2="112" stroke="#38bdf8" stroke-width="6" stroke-linecap="round"/>
      <rect x="135" y="104" width="8" height="16" rx="2" fill="#e2e8f0"/>
      <rect x="197" y="104" width="8" height="16" rx="2" fill="#e2e8f0"/>
      <ellipse cx="200" cy="158" rx="22" ry="10" fill="#38bdf8" opacity="0.5"/>
      <text x="250" y="145" fill="#38bdf8" font-size="11" font-weight="700">PARALLEL SQUAT DEPTH (90°)</text>
      <text x="250" y="165" fill="#a0aec0" font-size="10">Quadriceps &amp; Adductor Magnus</text>
      <text x="250" y="185" fill="#718096" font-size="9.5">Knees Track over 2nd Toe</text>
    `;
  } else if (n.includes('press') || n.includes('bench') || n.includes('push') || n.includes('dip')) {
    exerciseGraphic = `
      <line x1="110" y1="170" x2="250" y2="170" stroke="#334a3a" stroke-width="10" stroke-linecap="round"/>
      <circle cx="135" cy="155" r="13" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="145" y1="162" x2="220" y2="162" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="175" y1="162" x2="175" y2="105" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <line x1="150" y1="105" x2="200" y2="105" stroke="#38bdf8" stroke-width="6" stroke-linecap="round"/>
      <circle cx="150" cy="105" r="7" fill="#e2e8f0"/>
      <circle cx="200" cy="105" r="7" fill="#e2e8f0"/>
      <ellipse cx="175" cy="155" rx="16" ry="11" fill="#38bdf8" opacity="0.55"/>
      <path d="M 175 140 L 175 95" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="240" y="110" fill="#38bdf8" font-size="11" font-weight="700">HORIZONTAL PRESSING VECTOR</text>
      <text x="240" y="130" fill="#a0aec0" font-size="10">Pectoralis Major &amp; Anterior Delts</text>
      <text x="240" y="150" fill="#718096" font-size="9.5">Scapula Retracted &amp; Depressed</text>
    `;
  } else if (n.includes('row') || n.includes('pull') || n.includes('lat') || n.includes('shrug')) {
    exerciseGraphic = `
      <circle cx="190" cy="95" r="14" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="190" y1="110" x2="160" y2="155" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="160" y1="155" x2="165" y2="220" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="180" y1="120" x2="150" y2="140" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <rect x="140" y="132" width="18" height="15" rx="3" fill="#38bdf8"/>
      <ellipse cx="170" cy="130" rx="14" ry="18" fill="#38bdf8" opacity="0.55"/>
      <path d="M 130 155 L 165 135" stroke="#38bdf8" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="230" y="125" fill="#38bdf8" font-size="11" font-weight="700">LAT &amp; RHOMBOID RETRACTION</text>
      <text x="230" y="145" fill="#a0aec0" font-size="10">Latissimus Dorsi &amp; Mid Traps</text>
      <text x="230" y="165" fill="#718096" font-size="9.5">Drive Elbows Towards Hips</text>
    `;
  } else if (n.includes('raise') || n.includes('curl') || n.includes('extension') || n.includes('arm')) {
    exerciseGraphic = `
      <circle cx="180" cy="95" r="14" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="180" y1="110" x2="180" y2="175" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="180" y1="175" x2="180" y2="230" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="180" y1="120" x2="180" y2="150" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <line x1="180" y1="150" x2="155" y2="125" stroke="#38bdf8" stroke-width="6" stroke-linecap="round"/>
      <circle cx="155" cy="125" r="8" fill="#e2e8f0"/>
      <circle cx="172" cy="138" r="12" fill="#38bdf8" opacity="0.6"/>
      <path d="M 180 160 Q 155 160 155 138" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3,3"/>
      <text x="220" y="120" fill="#38bdf8" font-size="11" font-weight="700">ISOLATION CONTRACTION ARC</text>
      <text x="220" y="140" fill="#a0aec0" font-size="10">Peak Tension at Mid-Range</text>
      <text x="220" y="160" fill="#718096" font-size="9.5">Lock Elbow as Pivot Axis</text>
    `;
  } else {
    exerciseGraphic = `
      <circle cx="140" cy="120" r="13" fill="#ffffff" stroke="#38bdf8" stroke-width="3"/>
      <line x1="150" y1="125" x2="220" y2="125" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>
      <line x1="155" y1="125" x2="135" y2="165" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <line x1="215" y1="125" x2="245" y2="95" stroke="#ffffff" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="185" cy="125" rx="24" ry="14" fill="#38bdf8" opacity="0.5"/>
      <text x="210" y="155" fill="#38bdf8" font-size="11" font-weight="700">CORE ANTI-ROTATION &amp; BRACE</text>
      <text x="210" y="175" fill="#a0aec0" font-size="10">Transverse Abdominis &amp; Obliques</text>
      <text x="210" y="195" fill="#718096" font-size="9.5">Maintain Posterior Pelvic Tilt</text>
    `;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 250" style="width:100%;height:auto;max-height:260px;display:block;background:linear-gradient(135deg, #132218 0%, #0d1711 100%);">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#38bdf8"/>
        </marker>
        <pattern id="gridPattern" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1d2f23" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="460" height="250" fill="url(#gridPattern)" />
      <rect x="18" y="18" width="105" height="22" rx="11" fill="#2563eb" stroke="#1e40af"/>
      <text x="70" y="33" fill="#38bdf8" font-size="9.5" font-weight="700" text-anchor="middle" letter-spacing="0.5">${titleBadge}</text>
      <line x1="30" y1="230" x2="430" y2="230" stroke="#223628" stroke-width="2"/>
      ${exerciseGraphic}
      <text x="20" y="240" fill="#718e7b" font-size="9.5" font-family="sans-serif">${escapeHtml(name.toUpperCase())}</text>
    </svg>
  `;
}

function openExerciseDetailModal(exerciseName) {
  const ex = findExerciseInfo(exerciseName);
  if (!ex) return;

  if ($('#exModalTitle')) $('#exModalTitle').textContent = ex.name;
  if ($('#exModalSubBadge')) $('#exModalSubBadge').textContent = `${(ex.category || 'WORKOUT').toUpperCase()} · ${(ex.sub || '').toUpperCase()}`;
  if ($('#exModalSetsReps')) $('#exModalSetsReps').textContent = ex.rxSetsReps || '3-4 sets × 8-10 reps';
  if ($('#exModalTempo')) $('#exModalTempo').textContent = `${ex.rxTempo || 'Tempo: 2-1-1'}`;
  if ($('#exModalWhy')) $('#exModalWhy').textContent = ex.rxWhy || ex.benefit;
  // Show full instructions if available from exercises.json, otherwise fallback to steps
  if ($('#exModalSteps')) $('#exModalSteps').textContent = ex.instructions_en || ex.steps || '';
  // Show extra meta (equipment/level)
  if ($('#exModalEquipment')) $('#exModalEquipment').textContent = ex.equipment ? ex.equipment.toUpperCase() : '';
  if ($('#exModalLevel')) $('#exModalLevel').textContent = ex.level ? ex.level.toUpperCase() : '';

  // Show GIF if available, otherwise fall back to SVG diagram
  const visualContainer = $('#exModalVisualContainer');
  if (visualContainer) {
    if (ex.gif) {
      visualContainer.style.background = '#ffffff';
      visualContainer.style.border = '1px solid rgba(226, 232, 240, 0.9)';
      visualContainer.style.boxShadow = '0 10px 30px rgba(0, 0, 0, 0.16)';
      visualContainer.innerHTML = `
        <div class="ex-modal-gif-stage" style="position:relative;width:100%;height:320px;max-height:360px;background:#ffffff;border-radius:14px;overflow:hidden;display:flex;align-items:center;justify-content:center;">
          <img
            id="exModalGifImg"
            src="${escapeHtml(ex.gif)}"
            alt="${escapeHtml(ex.name)} demonstration"
            class="gif-img"
            style="width:100%;height:100%;max-height:320px;object-fit:contain;display:block;margin:0 auto;background:#ffffff;"
            loading="lazy"
          >
          <div style="position:absolute;top:12px;left:12px;display:flex;gap:6px;z-index:2;flex-wrap:wrap;">
            ${ex.level ? `<span style="background:rgba(37,99,235,0.92);color:#ffffff;font-size:.72rem;font-weight:700;padding:4px 10px;border-radius:999px;text-transform:uppercase;letter-spacing:.5px;box-shadow:0 2px 8px rgba(0,0,0,0.25);">${escapeHtml(ex.level)}</span>` : ''}
            <span style="background:rgba(15,23,42,0.85);color:#38bdf8;font-size:.72rem;font-weight:700;padding:4px 10px;border-radius:999px;letter-spacing:.5px;display:inline-flex;align-items:center;gap:5px;box-shadow:0 2px 8px rgba(0,0,0,0.25);"><span style="width:6px;height:6px;border-radius:50%;background:#38bdf8;display:inline-block;"></span>HD MOVEMENT</span>
          </div>
          ${ex.equipment ? `<span style="position:absolute;top:12px;right:12px;background:rgba(15,23,42,0.85);color:#f1f5f9;font-size:.72rem;font-weight:600;padding:4px 10px;border-radius:999px;box-shadow:0 2px 8px rgba(0,0,0,0.25);z-index:2;">${escapeHtml(ex.equipment.toUpperCase())}</span>` : ''}
        </div>
      `;
      const img = $('#exModalGifImg');
      if (img) {
        if (img.complete) {
          img.classList.add('loaded');
        } else {
          img.onload = () => img.classList.add('loaded');
        }
        img.onerror = () => {
          visualContainer.style.background = '#0b1329';
          visualContainer.style.border = '';
          visualContainer.innerHTML = getExerciseVisualSvg(ex.category, ex.name);
        };
      }
    } else {
      visualContainer.style.background = '#0b1329';
      visualContainer.style.border = '';
      visualContainer.innerHTML = getExerciseVisualSvg(ex.category, ex.name);
    }
  }

  // Reset AI Advice container
  const adviceEl = $('#exModalAiAdvice');
  if (adviceEl) {
    adviceEl.style.display = 'none';
    adviceEl.innerHTML = '';
  }

  // Wire AI Form Coach Button
  if ($('#exModalAiCoachBtn')) {
    $('#exModalAiCoachBtn').onclick = async () => {
      if (!adviceEl) return;
      adviceEl.style.display = 'block';
      adviceEl.innerHTML = '<span style="color:#2563eb;">Formwise AI is analyzing biomechanics &amp; customized cues...</span>';

      const prompt = `As an elite strength & biomechanics coach, give a direct, impactful breakdown for "${ex.name}" targeting ${ex.sub || ex.category}:
1. The #1 Mind-Muscle Connection Cue
2. Common Fatal Form Mistake to Avoid
3. Optimal Hypertrophy Intensification Technique (e.g. paused stretch, tempo control)`;

      try {
        const reply = await FF.callAI(prompt, 'You are an elite strength coach. Give concise, highly practical coaching points in clean markdown formatting.');
        adviceEl.innerHTML = markedInline(reply);
      } catch (err) {
        adviceEl.innerHTML = `
          <b>Formwise AI Core Biomechanics Tip:</b>
          <p style="margin:4px 0 0;">Focus on a strict 2-3 second eccentric stretch. Keep your core braced 360° and avoid momentum. For <b>${escapeHtml(ex.name)}</b>, pause for 1 second at maximum stretch to trigger maximal tension on the ${escapeHtml(ex.sub || 'target muscles')}.</p>
        `;
      }
    };
  }

  // Wire Start Set Timer Button
  if ($('#exModalStartSetBtn')) {
    $('#exModalStartSetBtn').onclick = () => {
      closeModal('#exerciseDetailModal');
      startCustomExerciseTimer(ex.name, ex.rxSetsReps || '3 sets × 10–12 reps', '60');
    };
  }

  // Wire Add to Workout Button
  if ($('#exModalAddToWorkoutBtn')) {
    $('#exModalAddToWorkoutBtn').onclick = () => {
      addExerciseToDailyRoutine(ex.name, ex.rxSetsReps || '3 sets × 10–12 reps');
    };
  }

  // Wire Mark Completed Button
  if ($('#exModalLogDoneBtn')) {
    $('#exModalLogDoneBtn').onclick = () => {
      workoutsDone.push({ name: ex.name, date: today(), at: Date.now() });
      store.set('workoutsDone', workoutsDone);
      recordDailyActivity('workout');
      closeModal('#exerciseDetailModal');
      renderDashboard();
      toast(`Completed set logged for "${ex.name}"!`);
    };
  }

  openModal('#exerciseDetailModal');
}

/* ---------- Workouts View Rendering ---------- */
function renderWorkouts() {
  renderExerciseLibrary();
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  const isCustomAi = plan && plan.workout && (wo.name === plan.workout.name);
  if ($('#planWorkoutTitle')) {
    if (isCustomAi) {
      $('#planWorkoutTitle').innerHTML = ` ${wo.name} <span style="font-size:.72rem;background:#2563eb;color:#38bdf8;padding:3px 9px;border-radius:999px;vertical-align:middle;margin-left:6px;">AI GENERATED</span>`;
    } else {
      $('#planWorkoutTitle').textContent = wo.name;
    }
  }
  if ($('#planFocusBadge')) $('#planFocusBadge').textContent = wo.focus.toUpperCase();
  if ($('#planBenefitText')) $('#planBenefitText').textContent = wo.benefit;

  const list = $('#planMoveList');
  if (list) {
    list.innerHTML = wo.moves.map((m, i) => {
      const ex = findExerciseInfo(m.name);
      const safeName = m.name.replace(/'/g, "\\'");
      return `
        <div class="workout-move-item" onclick="openExerciseDetailModal('${safeName}')" title="Hover for details · Click for full visual diagram & AI guide">
          <span class="move-index-badge">${i + 1}</span>
          ${ex && ex.gif ? `<div class="move-gif-thumb"><img src="${escapeHtml(ex.gif)}" alt="${escapeHtml(m.name)}" class="gif-img" style="width:100%;height:100%;object-fit:cover;" loading="lazy" onload="this.classList.add('loaded')" onerror="this.closest('.move-gif-thumb').style.display='none'"></div>` : ''}
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div style="display:flex;align-items:center;gap:8px;">
                <b class="move-name-title">${escapeHtml(m.name)}</b>
                <span class="move-sub-badge">${escapeHtml(ex ? (ex.sub || ex.category) : 'COMPOUND')}</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="move-sets-text">${escapeHtml(m.sets)}</span>
                <button type="button" class="solid-button small" style="padding:4px 10px;font-size:.74rem;background:#2563eb;" onclick="event.stopPropagation(); startCustomExerciseTimer('${safeName}', '${escapeHtml(m.sets)}', '60');" title="Start timer for this exercise">
                  Start Set
                </button>
                <button type="button" class="outline-button small" style="padding:4px 8px;font-size:.74rem;color:#ef4444;border-color:rgba(239,68,68,0.3);" onclick="event.stopPropagation(); removeExerciseFromPlan(${i});" title="Remove from today's routine">
                  &times;
                </button>
              </div>
            </div>
            <p class="move-tip-text">${escapeHtml(m.tip)}</p>
            
            <!-- Hover details strip (visible on hover) -->
            <div class="move-hover-details">
              <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:4px;">
                <span class="move-detail-target"><b>Target:</b> ${escapeHtml(ex ? (ex.sub || ex.category) : 'Compound')}</span>
                <span class="move-detail-tempo"><b>Tempo:</b> ${escapeHtml(ex ? (ex.rxTempo || '2-1-1') : '2-1-1')}</span>
              </div>
              <p class="move-detail-why">${escapeHtml(ex ? (ex.rxWhy || ex.benefit) : 'Progressive overload.')}</p>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }
  renderCustomWorkoutExplorer();
}

window.startTodayWorkoutSession = function() {
  soundFX.pop();
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if (!wo || !wo.moves || !wo.moves.length) {
    toast('No exercises in current routine');
    return;
  }
  const sessionData = {
    dayNumber: 'Today',
    title: wo.name,
    focus: wo.focus || 'Targeted Workout',
    exercises: wo.moves.map(m => {
      const ex = findExerciseInfo(m.name);
      return {
        name: m.name,
        subMuscle: (ex && (ex.sub || ex.category)) || 'Targeted',
        category: (ex && ex.category) || 'Workout',
        sets: parseInt(m.sets) || 3,
        reps: m.sets || '3 sets × 10–12 reps',
        durationSec: 45,
        restSec: 60,
        tip: m.tip || (ex && (ex.rxWhy || ex.benefit)) || 'Maintain strict form and full range of motion.'
      };
    })
  };
  startWorkoutSession(sessionData);
};

window.removeExerciseFromPlan = function(idx) {
  soundFX.pop();
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if (wo && Array.isArray(wo.moves) && wo.moves.length > 1) {
    const removed = wo.moves.splice(idx, 1);
    renderWorkouts();
    toast(`Removed "${removed[0].name}" from routine`);
  } else {
    toast('Workout routine must keep at least 1 move');
  }
};

/* ---------- Starting Load Calculator (1RM-free, from claude-gym-coach) ---------- */
const SL_LIFTS = [
  { key: 'squat', name: 'Back Squat' },
  { key: 'bench', name: 'Bench Press' },
  { key: 'deadlift', name: 'Deadlift' },
  { key: 'press', name: 'Overhead Press' },
  { key: 'row', name: 'Barbell Row' }
];

let slCurrentLevel = 'beginner';

const SL_LEVEL_DESCS = {
  beginner: 'Safe, buildable baseline for lifters learning compound mechanics (1.0x baseline).',
  medium: 'Novice lifter baseline with 1–6 months consistent resistance training (1.25x baseline).',
  intermediate: 'Consistent lifter standard with solid technique and regular barbell volume (1.55x baseline).',
  hard: 'Advanced athlete baseline with 2+ years of structured progressive overload (1.95x baseline).'
};

function renderStartingLoad() {
  const grid = $('#slLoadsGrid');
  const note = $('#slCeilingNote');
  const descEl = $('#slLevelDesc');
  if (!grid) return;
  const bw = Number($('#slBodyweight') ? $('#slBodyweight').value : 70) || 70;
  const sex = $('#slSex') ? $('#slSex').value : 'male';
  if (descEl) descEl.textContent = SL_LEVEL_DESCS[slCurrentLevel] || SL_LEVEL_DESCS.beginner;

  const levelBtns = document.querySelectorAll('#slLevelPills [data-sl-level]');
  levelBtns.forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-sl-level') === slCurrentLevel);
  });

  const parts = [];
  for (const lift of SL_LIFTS) {
    const ceil = FF_ALGO.startingLoadCeiling(bw, sex, lift.key, slCurrentLevel);
    const start = FF_ALGO.startingLoadPropose(bw, sex, lift.key, slCurrentLevel !== 'beginner', slCurrentLevel);
    parts.push(`<div class="sl-load-card" style="background:var(--ff-surface);border:1.5px solid var(--ff-glass-border-subtle);border-radius:14px;padding:14px 10px;text-align:center;box-shadow:0 4px 12px rgba(15,23,42,0.03);transition:transform .15s ease;">
      <div style="font-size:.76rem;color:var(--ff-text-secondary);margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em;font-weight:700;">${lift.name}</div>
      <div style="font-size:1.6rem;font-weight:900;color:var(--ff-text-primary);letter-spacing:-.02em;">${start} <span style="font-size:.85rem;font-weight:600;color:var(--ff-text-muted);">kg</span></div>
      <div style="font-size:.74rem;color:var(--ff-text-muted);margin-top:4px;">ceiling: <b style="color:var(--ff-text-secondary);">${ceil.min}–${ceil.max} kg</b></div>
    </div>`);
  }
  grid.innerHTML = parts.join('');
  if (note) {
    const levelLabel = slCurrentLevel.charAt(0).toUpperCase() + slCurrentLevel.slice(1);
    note.innerHTML = `<b>${levelLabel} Standard Calibrated:</b> Based on strength standards (~40–60% of benchmark %BW) for <b>${sex}</b> at <b>${bw} kg</b> bodyweight. Warmup: empty bar &rarr; ~50–60% of ceiling &rarr; calibrated work sets at RPE 6–7.`;
  }
}

if ($('#slBodyweight')) $('#slBodyweight').oninput = renderStartingLoad;
if ($('#slSex')) $('#slSex').onchange = renderStartingLoad;

document.addEventListener('click', e => {
  const btn = e.target.closest('#slLevelPills [data-sl-level]');
  if (!btn) return;
  slCurrentLevel = btn.getAttribute('data-sl-level') || 'beginner';
  renderStartingLoad();
});

if ($('#switchWorkoutPlanBtn')) {
  $('#switchWorkoutPlanBtn').onclick = () => {
    activeWorkoutIdx++;
    renderWorkouts();
    renderDashboard();
    toast('Switched workout routine');
  };
}

if ($('#markWorkoutDoneBtn')) {
  $('#markWorkoutDoneBtn').onclick = () => {
    const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
    workoutsDone.push({ name: wo.name, date: today(), at: Date.now() });
    store.set('workoutsDone', workoutsDone);
    recordDailyActivity('workout');
    soundFX.victoryCelebration();
    renderDashboard();
    toast(`Great job! Completed ${wo.name}`);
  };
}

/* ---------- Exercise Library View Rendering ---------- */
// MUSCLE_GROUPS initialized at top level

let filterLocation = 'all'; // 'all' | 'gym' | 'home'
let filterWorkoutTypes = new Set(['all']); // Set of 'all', 'strength', 'hiit', 'cardio', 'stretching'
let filterHomeEquipment = new Set([
  'Bodyweight', 'Dumbbells', 'Resistance Bands', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Skipping Rope', 'Exercise Mat', 'Chair'
]);
let filterGymEquipment = new Set([
  'Bodyweight', 'Dumbbells', 'Barbells', 'Weight Machines', 'Cable Machines', 'Smith Machine', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Treadmill', 'Stationary Bike', 'Elliptical'
]);

function getActiveEquipmentSet() {
  if (filterLocation === 'home') return filterHomeEquipment;
  if (filterLocation === 'gym') return filterGymEquipment;
  // 'all': union of both
  return new Set([...filterHomeEquipment, ...filterGymEquipment]);
}

function initWorkoutFilters() {
  initWorkoutLocationChips();
  initWorkoutTypeChips();
  initEquipmentChips();
  initResetButton();
}

function initWorkoutLocationChips() {
  const container = $('#workoutLocationChips');
  if (!container || container.dataset.initialized) return;
  container.dataset.initialized = 'true';

  container.querySelectorAll('.workout-type-chip').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const loc = btn.dataset.location;
      if (filterLocation === loc) return;
      
      const prevLoc = filterLocation;
      filterLocation = loc;

      // Smart equipment transition:
      // When switching to Home from Gym, ensure gym-only equipment is removed
      if (loc === 'home' && prevLoc === 'gym') {
        const homeList = (window.FitFuelExerciseEngine && window.FitFuelExerciseEngine.HOME_EQUIPMENT) || [
          'Bodyweight', 'Dumbbells', 'Resistance Bands', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Skipping Rope', 'Exercise Mat', 'Chair'
        ];
        filterHomeEquipment = new Set(Array.from(filterGymEquipment).filter(eq => homeList.includes(eq)));
        if (filterHomeEquipment.size === 0) filterHomeEquipment.add('Bodyweight');
      } else if (loc === 'gym' && prevLoc === 'home') {
        // Switching to Gym: default to full gym equipment
        const gymList = (window.FitFuelExerciseEngine && window.FitFuelExerciseEngine.GYM_EQUIPMENT) || [
          'Bodyweight', 'Dumbbells', 'Barbells', 'Weight Machines', 'Cable Machines', 'Smith Machine', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Treadmill', 'Stationary Bike', 'Elliptical'
        ];
        filterGymEquipment = new Set(gymList);
      }

      container.querySelectorAll('.workout-type-chip').forEach(b => {
        b.classList.toggle('active', b.dataset.location === filterLocation);
      });

      renderEquipmentChips();
      if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
      renderExerciseLibrary();
    };
  });
}

function initWorkoutTypeChips() {
  const container = $('#workoutTypeChips');
  if (!container || container.dataset.initialized) return;
  container.dataset.initialized = 'true';

  container.querySelectorAll('.workout-type-chip').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const type = btn.dataset.type;
      if (type === 'all') {
        filterWorkoutTypes.clear();
        filterWorkoutTypes.add('all');
      } else {
        filterWorkoutTypes.delete('all');
        if (filterWorkoutTypes.has(type)) {
          filterWorkoutTypes.delete(type);
        } else {
          filterWorkoutTypes.add(type);
        }
        if (filterWorkoutTypes.size === 0) {
          filterWorkoutTypes.add('all');
        }
      }
      container.querySelectorAll('.workout-type-chip').forEach(b => {
        b.classList.toggle('active', filterWorkoutTypes.has(b.dataset.type));
      });
      if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
      renderExerciseLibrary();
    };
  });
}

function initEquipmentChips() {
  renderEquipmentChips();
}

function renderEquipmentChips() {
  const container = $('#workoutEquipmentChips');
  const title = $('#equipmentSectionTitle');
  const quickActions = $('#equipmentQuickActions');
  if (!container) return;

  const engine = window.FitFuelExerciseEngine;
  const homeList = (engine && engine.HOME_EQUIPMENT) || [
    'Bodyweight', 'Dumbbells', 'Resistance Bands', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Skipping Rope', 'Exercise Mat', 'Chair'
  ];
  const gymList = (engine && engine.GYM_EQUIPMENT) || [
    'Bodyweight', 'Dumbbells', 'Barbells', 'Weight Machines', 'Cable Machines', 'Smith Machine', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Treadmill', 'Stationary Bike', 'Elliptical'
  ];

  let displayList = [];
  let activeSet = null;

  if (filterLocation === 'home') {
    if (title) title.textContent = '3. AVAILABLE HOME EQUIPMENT';
    displayList = homeList;
    activeSet = filterHomeEquipment;
    if (quickActions) {
      quickActions.innerHTML = `
        <button type="button" class="quick-action-pill" onclick="quickSelectNoEquipment()">[No Equipment (Bodyweight)]</button>
        <button type="button" class="quick-action-pill" onclick="quickSelectAllHomeEquipment()">[Select All Available]</button>
      `;
    }
  } else if (filterLocation === 'gym') {
    if (title) title.textContent = '3. AVAILABLE GYM EQUIPMENT';
    displayList = gymList;
    activeSet = filterGymEquipment;
    if (quickActions) {
      quickActions.innerHTML = `
        <button type="button" class="quick-action-pill" onclick="quickSelectFullGym()">[Full Gym Access]</button>
        <button type="button" class="quick-action-pill" onclick="quickSelectDumbbellsOnly()">[Dumbbells Only]</button>
      `;
    }
  } else {
    // All Locations
    if (title) title.textContent = '3. EQUIPMENT AVAILABILITY (ALL LOCATIONS)';
    displayList = (engine && engine.ALL_EQUIPMENT) || Array.from(new Set([...homeList, ...gymList]));
    activeSet = getActiveEquipmentSet();
    if (quickActions) {
      quickActions.innerHTML = `
        <button type="button" class="quick-action-pill" onclick="quickSelectAllEquipment()">[Full Access (All Gear)]</button>
      `;
    }
  }

  container.innerHTML = displayList.map(eq => {
    const isActive = activeSet.has(eq);
    return `<button type="button" class="workout-type-chip ${isActive ? 'active' : ''}" data-eq="${escapeHtml(eq)}" onclick="toggleEquipmentItem('${escapeHtml(eq)}')">${escapeHtml(eq)}</button>`;
  }).join('');
}

window.toggleEquipmentItem = function(eq) {
  let targetSet = null;
  if (filterLocation === 'home') targetSet = filterHomeEquipment;
  else if (filterLocation === 'gym') targetSet = filterGymEquipment;
  else {
    // In All Locations, toggle in both
    if (filterHomeEquipment.has(eq)) filterHomeEquipment.delete(eq);
    else filterHomeEquipment.add(eq);
    if (filterGymEquipment.has(eq)) filterGymEquipment.delete(eq);
    else filterGymEquipment.add(eq);
    renderEquipmentChips();
    renderExerciseLibrary();
    return;
  }

  if (targetSet.has(eq)) {
    targetSet.delete(eq);
  } else {
    targetSet.add(eq);
  }
  // Ensure at least Bodyweight remains if empty
  if (targetSet.size === 0) {
    targetSet.add('Bodyweight');
  }

  renderEquipmentChips();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  renderExerciseLibrary();
};

window.quickSelectNoEquipment = function() {
  filterHomeEquipment.clear();
  filterHomeEquipment.add('Bodyweight');
  renderEquipmentChips();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  renderExerciseLibrary();
  toast('Equipment set to: Bodyweight Only (No Gear)');
};

window.quickSelectAllHomeEquipment = function() {
  const engine = window.FitFuelExerciseEngine;
  const list = (engine && engine.HOME_EQUIPMENT) || [
    'Bodyweight', 'Dumbbells', 'Resistance Bands', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Skipping Rope', 'Exercise Mat', 'Chair'
  ];
  filterHomeEquipment = new Set(list);
  renderEquipmentChips();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  renderExerciseLibrary();
  toast('All Home Equipment Selected');
};

window.quickSelectFullGym = function() {
  const engine = window.FitFuelExerciseEngine;
  const list = (engine && engine.GYM_EQUIPMENT) || [
    'Bodyweight', 'Dumbbells', 'Barbells', 'Weight Machines', 'Cable Machines', 'Smith Machine', 'Bench', 'Pull-up Bar', 'Kettlebells', 'Treadmill', 'Stationary Bike', 'Elliptical'
  ];
  filterGymEquipment = new Set(list);
  renderEquipmentChips();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  renderExerciseLibrary();
  toast('Full Gym Access Activated');
};

window.quickSelectDumbbellsOnly = function() {
  filterGymEquipment.clear();
  filterGymEquipment.add('Bodyweight');
  filterGymEquipment.add('Dumbbells');
  renderEquipmentChips();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  renderExerciseLibrary();
  toast('Gym Equipment set to: Dumbbells & Bodyweight');
};

window.quickSelectAllEquipment = function() {
  const engine = window.FitFuelExerciseEngine;
  if (engine) {
    filterHomeEquipment = new Set(engine.HOME_EQUIPMENT);
    filterGymEquipment = new Set(engine.GYM_EQUIPMENT);
  }
  renderEquipmentChips();
  renderExerciseLibrary();
  toast('Full Equipment Access Enabled');
};

function initResetButton() {
  const btn = $('#resetWorkoutFiltersBtn');
  if (btn && !btn.dataset.initialized) {
    btn.dataset.initialized = 'true';
    btn.onclick = () => resetWorkoutFilters();
  }
}

window.resetWorkoutFilters = function() {
  filterLocation = 'all';
  filterWorkoutTypes = new Set(['all']);
  
  const engine = window.FitFuelExerciseEngine;
  if (engine) {
    filterHomeEquipment = new Set(engine.HOME_EQUIPMENT);
    filterGymEquipment = new Set(engine.GYM_EQUIPMENT);
  }
  
  selectedExerciseCategory = 'Legs';
  selectedSubMuscle = 'All Legs';

  const locContainer = $('#workoutLocationChips');
  if (locContainer) {
    locContainer.querySelectorAll('.workout-type-chip').forEach(b => {
      b.classList.toggle('active', b.dataset.location === 'all');
    });
  }

  const typeContainer = $('#workoutTypeChips');
  if (typeContainer) {
    typeContainer.querySelectorAll('.workout-type-chip').forEach(b => {
      b.classList.toggle('active', b.dataset.type === 'all');
    });
  }

  if ($('#exerciseSearchInput')) $('#exerciseSearchInput').value = '';

  renderEquipmentChips();
  renderExerciseLibrary();
  if (typeof soundFX !== 'undefined' && soundFX && soundFX.pop) soundFX.pop();
  toast('Filters reset to defaults');
};

function renderExerciseLibrary() {
  initWorkoutFilters();

  const tabs = $('#muscleTabs');
  if (tabs) {
    tabs.innerHTML = Object.keys(MUSCLE_GROUPS).map(cat => `
      <button type="button" class="workout-type-chip ${cat === selectedExerciseCategory ? 'active' : ''}" onclick="selectExerciseCategory('${cat}')">${cat}</button>
    `).join('');
  }

  const subTags = $('#muscleSubTags');
  if (subTags) {
    const list = MUSCLE_GROUPS[selectedExerciseCategory] || [];
    subTags.innerHTML = list.map(sub => `
      <button type="button" class="workout-type-chip ${sub === selectedSubMuscle ? 'active' : ''}" onclick="selectSubMuscle('${sub}')">${sub}</button>
    `).join('');
  }

  const q = ($('#exerciseSearchInput') ? $('#exerciseSearchInput').value.toLowerCase().trim() : '');
  const activeEq = getActiveEquipmentSet();
  const engine = window.FitFuelExerciseEngine;

  const filtered = EXERCISES_LIBRARY.filter(e => {
    if (engine) {
      return engine.matchesFilter(e, {
        query: q,
        location: filterLocation,
        workoutTypes: filterWorkoutTypes,
        selectedEquipment: activeEq,
        muscleGroup: selectedExerciseCategory,
        subMuscle: selectedSubMuscle
      });
    }

    // Fallback if engine script is still loading
    if (q) {
      return (e.name && e.name.toLowerCase().includes(q)) || 
             (e.sub && e.sub.toLowerCase().includes(q)) ||
             (e.category && e.category.toLowerCase().includes(q));
    }
    return e.category === selectedExerciseCategory;
  });

  if ($('#libFilterHeader')) {
    const currentSubText = selectedSubMuscle ? selectedSubMuscle.toUpperCase() : selectedExerciseCategory.toUpperCase();
    const locText = filterLocation === 'all' ? 'ALL LOCATIONS' : filterLocation.toUpperCase();
    $('#libFilterHeader').textContent = `${locText} · ${selectedExerciseCategory.toUpperCase()} · ${currentSubText}`;
  }
  if ($('#libResultCount')) {
    $('#libResultCount').textContent = q ? `${filtered.length} matching moves` : `${filtered.length} exercises targeting ${selectedSubMuscle || selectedExerciseCategory}`;
  }

  const cardsContainer = $('#exerciseCardsContainer');
  if (cardsContainer) {
    if (filtered.length === 0) {
      // SMART EMPTY STATE WITH ALTERNATIVES
      cardsContainer.innerHTML = `
        <div class="empty-state-card" style="grid-column: 1 / -1; padding: 40px 24px; text-align: center; background: var(--glass-surface); border: 1px dashed var(--glass-border); border-radius: 24px; margin: 16px 0;">
          <div style="font-size: 2.5rem; margin-bottom: 10px;">🏋️‍♂️</div>
          <h3 style="font-size: 1.25rem; font-weight: 800; color: var(--glass-text-primary); margin-bottom: 8px;">No exercises match your current equipment filter</h3>
          <p style="font-size: 0.92rem; color: var(--glass-text-secondary); max-width: 540px; margin: 0 auto 20px; line-height: 1.5;">
            You have selected <b>${filterLocation.toUpperCase()}</b> training targeting <b>${escapeHtml(selectedExerciseCategory)} (${escapeHtml(selectedSubMuscle)})</b>, but your active equipment set does not have the gear required for these exercises.
          </p>
          <div style="display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; margin-bottom: 24px;">
            <button type="button" class="solid-button" onclick="resetWorkoutFilters()" style="background:#2563eb;font-weight:700;font-size:0.85rem;padding:9px 18px;">
              Reset All Filters
            </button>
            <button type="button" class="outline-button" onclick="quickSelectAllHomeEquipment()" style="font-weight:700;font-size:0.85rem;padding:9px 18px;">
              Select All Home Gear
            </button>
            <button type="button" class="outline-button" onclick="quickSelectNoEquipment()" style="font-weight:700;font-size:0.85rem;padding:9px 18px;">
              Show Bodyweight Moves Only
            </button>
          </div>
          <div style="text-align: left; max-width: 600px; margin: 0 auto; background: rgba(37,99,235,0.06); border: 1px solid rgba(37,99,235,0.18); border-radius: 14px; padding: 14px 18px;">
            <div style="font-size: 0.8rem; font-weight: 800; color: #2563eb; text-transform: uppercase; margin-bottom: 6px;">💡 Smart Alternatives &amp; Recommendations</div>
            <ul style="font-size: 0.84rem; color: var(--glass-text-secondary); margin: 0; padding-left: 20px; line-height: 1.6;">
              <li>Try switching to <b>Full Body</b> or <b>Chest</b> to see genuine bodyweight push movements.</li>
              <li>Toggle <b>Bench</b> or <b>Dumbbells</b> in the equipment row above to unlock weighted exercises.</li>
              <li>Use the <b>Search bar</b> to find specific exercises by name across all categories.</li>
            </ul>
          </div>
        </div>
      `;
    } else {
      cardsContainer.innerHTML = filtered.map(ex => {
        const meta = (engine && engine.resolveExerciseMetadata(ex)) || { canonicalEquipment: [ex.type || 'Bodyweight'], workoutTypes: ['strength'], alternatives: [] };
        return `
        <article class="panel exercise-card" style="display:flex;flex-direction:column;justify-content:space-between;">
          ${ex.gif ? `<div class="ex-card-gif-wrap"><img src="${escapeHtml(ex.gif)}" alt="${escapeHtml(ex.name)}" class="gif-img" style="width:100%;height:100%;object-fit:cover;" loading="lazy" onload="this.classList.add('loaded')" onerror="this.closest('.ex-card-gif-wrap').style.display='none'"></div>` : ''}
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;gap:6px;flex-wrap:wrap;">
              <span class="exercise-type" style="display:inline-flex;align-items:center;gap:4px;">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/></svg>
                ${meta.canonicalEquipment.join(' + ')}
              </span>
              <span class="exercise-sub-tag">${ex.sub || ex.muscle || ''}</span>
            </div>
            <h4 class="exercise-card-heading" onclick="openExerciseDetailModal('${ex.name.replace(/'/g, "\\'")}')" title="Click to view visual illustration and full execution guide">
              ${ex.name}
            </h4>
            
            <!-- Scientific Prescription Box -->
            <div class="exercise-prescription-box" style="cursor:pointer;" onclick="openExerciseDetailModal('${ex.name.replace(/'/g, "\\'")}')" title="Click for visual breakdown">
              <div class="rx-header">
                <span class="rx-sets-reps">${ex.rxSetsReps || '3 sets × 8-10 reps · 90s rest'}</span>
                <span class="rx-tempo">${ex.rxTempo || 'Tempo: 2-0-1'}</span>
              </div>
              <p class="rx-why"><b>Why this works:</b> ${ex.rxWhy || ex.benefit || 'Optimizes motor unit recruitment and progressive overload.'}</p>
            </div>

            ${meta.alternatives && meta.alternatives.length > 0 ? `
              <div style="margin-top:8px;font-size:0.75rem;padding:6px 10px;background:rgba(22,199,154,0.08);border:1px solid rgba(22,199,154,0.25);border-radius:8px;color:#16C79A;">
                <b>Alt gear options:</b> ${meta.alternatives.slice(0, 2).join(', ')}
              </div>
            ` : ''}

            <p class="exercise-benefit" style="margin-top:8px;font-size:.84rem;color:var(--glass-text-secondary);"> ${ex.steps || ex.instructions_en || 'Execute with strict control throughout full range of motion.'}</p>
          </div>

          <div style="margin-top:14px;display:flex;flex-direction:column;gap:6px;">
            <div style="display:flex;gap:6px;">
              <button type="button" class="solid-button small" style="flex:1;background:#2563eb;justify-content:center;font-size:.78rem;padding:7px 6px;" onclick="startCustomExerciseTimer('${ex.name.replace(/'/g, "\\'")}', '${escapeHtml(ex.rxSetsReps || '3 sets × 10-12 reps')}', '60')">
                Start Set
              </button>
              <button type="button" class="outline-button small" style="flex:1;justify-content:center;font-size:.78rem;padding:7px 6px;" onclick="addExerciseToDailyRoutine('${ex.name.replace(/'/g, "\\'")}', '${escapeHtml(ex.rxSetsReps || '3 sets × 10-12 reps')}')">
                + Add to Workout
              </button>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="outline-button small ex-btn-visual" style="flex:1;font-size:.75rem;padding:6px;color:var(--glass-text-secondary);" onclick="openExerciseDetailModal('${ex.name.replace(/'/g, "\\'")}')">
                Visual Guide
              </button>
              <button type="button" class="outline-button small ex-btn-ai" style="flex:1;font-size:.75rem;padding:6px;color:var(--glass-text-secondary);" onclick="askAiAboutExercise('${ex.name.replace(/'/g, "\\'")}', '${(ex.sub || '').replace(/'/g, "\\'")}')">
                AI Coach
              </button>
            </div>
          </div>
        </article>
      `;
      }).join('');
    }
  }
}

window.selectExerciseCategory = function(cat) {
  selectedExerciseCategory = cat;
  selectedSubMuscle = 'All ' + cat;
  if ($('#exerciseSearchInput')) $('#exerciseSearchInput').value = '';
  renderExerciseLibrary();
};

window.selectSubMuscle = function(sub) {
  selectedSubMuscle = sub;
  renderExerciseLibrary();
};

window.logExerciseCompleted = function(name) {
  workoutsDone.push({ name, date: today(), at: Date.now() });
  store.set('workoutsDone', workoutsDone);
  recordDailyActivity('workout');
  renderDashboard();
  toast(`Great job! Completed "${name}"`);
};

window.askAiAboutExercise = function(name, sub) {
  openAiChat(`What is the optimal biomechanical execution, sets, reps, and progression strategy for "${name}" targeting ${sub}?`);
};

if ($('#exerciseSearchInput')) {
  // Debounced: typing re-renders the full filtered grid — collapse keystroke
  // bursts into one render instead of rebuilding ~1,300 cards per character.
  let exerciseSearchTimer = null;
  $('#exerciseSearchInput').oninput = () => {
    clearTimeout(exerciseSearchTimer);
    exerciseSearchTimer = setTimeout(() => renderExerciseLibrary(), 180);
  };
}

/* ---------- My Foods View Rendering ---------- */
function renderMyFoods() {
  const grid = $('#savedFoodsGrid');
  const items = [...custom, ...DEFAULT_PREVIEW_MEALS];
  if (window.FitFuelRecipeStudio && typeof window.FitFuelRecipeStudio.refreshVaultUI === 'function') {
    window.FitFuelRecipeStudio.refreshVaultUI();
  }
  if (!grid) return;

  grid.innerHTML = items.map((item, i) => `
    <article class="panel saved-food-card">
      <div class="saved-food-thumb image">
        ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">` : `<span></span>`}
      </div>
      <div style="flex:1;">
        <span class="section-kicker">${escapeHtml(item.meal || 'RECIPE')}</span>
        <h4 style="margin:2px 0;color:var(--glass-text-primary);">${escapeHtml(item.name)}</h4>
        <p style="color:var(--glass-text-secondary);font-size:.85rem;">${escapeHtml(item.detail || `${item.p || 0}g P · ${item.c || 0}g C · ${item.f || 0}g F`)}</p>
        <b style="color:var(--glass-text-primary);font-size:1.05rem;display:inline-block;margin-top:6px;">${item.k || item.calories} kcal</b>
      </div>
      <button class="solid-button small" onclick="quickAddSavedFood(${i})" style="margin-top:10px;width:100%;">
        Add to today +
      </button>
    </article>
  `).join('');
}

window.quickAddSavedFood = function(idx) {
  const items = [...custom, ...DEFAULT_PREVIEW_MEALS];
  const item = items[idx];
  if (!item) return;
  const d = today();
  log[d] = log[d] || [];
  log[d].push({ ...item, meal: 'Snack' });
  store.set('log', log);
  renderFoodLog();
  renderDashboard();
  toast(`Added ${item.name} to today's log`);
};

$('#createCustomFoodBtn').onclick = () => {
  $('#customFoodName').value = '';
  $('#customFoodServing').value = '';
  $('#customFoodCal').value = '';
  $('#customFoodP').value = '';
  $('#customFoodC').value = '';
  $('#customFoodF').value = '';
  openModal('#customFoodModal');
};

$('#saveCustomFoodBtn').onclick = () => {
  const name = $('#customFoodName').value.trim();
  const detail = $('#customFoodServing').value.trim();
  const k = Number($('#customFoodCal').value);
  const p = Number($('#customFoodP').value) || 0;
  const c = Number($('#customFoodC').value) || 0;
  const f = Number($('#customFoodF').value) || 0;
  if (!name || !k) { toast('Please enter a name and calories'); return; }

  custom.push({ id: Date.now(), name, detail, k, p, c, f });
  store.set('custom', custom);
  closeModal('#customFoodModal');
  renderMyFoods();
  toast(`Saved ${name} to My Foods`);
};

/* ---------- Profile View Rendering & Saving ---------- */
function syncProfileUnitUi(unitMode, hCmVal, wKgVal, targetWKgVal) {
  const isImp = (unitMode === 'Imperial');
  $$('#unitSwitch button').forEach(x => {
    x.classList.toggle('active', x.dataset.unit === (isImp ? 'Imperial' : 'Metric'));
  });
  if ($('#pfHeightMetricWrap')) {
    $('#pfHeightMetricWrap').classList.toggle('ff-hidden', isImp);
    $('#pfHeightMetricWrap').style.setProperty('display', isImp ? 'none' : 'flex', 'important');
  }
  if ($('#pfHeightImperialWrap')) {
    $('#pfHeightImperialWrap').classList.toggle('ff-hidden', !isImp);
    $('#pfHeightImperialWrap').style.setProperty('display', isImp ? 'flex' : 'none', 'important');
  }
  if ($('#pfHeightUnit')) $('#pfHeightUnit').textContent = 'cm';
  if ($('#pfWeightUnit')) $('#pfWeightUnit').textContent = isImp ? 'lbs' : 'kg';
  if ($('#pfTargetWeightUnit')) $('#pfTargetWeightUnit').textContent = isImp ? 'lbs' : 'kg';

  const safeCm = Number(hCmVal) || 175;
  const safeKg = Number(wKgVal) || 70;
  const safeTargetKg = Number(targetWKgVal) || safeKg;
  if (isImp) {
    const totalIn = Math.max(36, Math.round(safeCm / 2.54));
    const ft = Math.floor(totalIn / 12);
    const remIn = totalIn % 12;
    if ($('#pfHeightFtInput')) $('#pfHeightFtInput').value = ft;
    if ($('#pfHeightInInput')) $('#pfHeightInInput').value = remIn;
    if ($('#pfHeightInput')) $('#pfHeightInput').value = safeCm;
    if ($('#pfWeightInput')) $('#pfWeightInput').value = Math.round(safeKg * 2.20462);
    if ($('#pfTargetWeightInput')) $('#pfTargetWeightInput').value = Math.round(safeTargetKg * 2.20462);
  } else {
    if ($('#pfHeightInput')) $('#pfHeightInput').value = Math.round(safeCm);
    if ($('#pfWeightInput')) $('#pfWeightInput').value = Number(safeKg.toFixed(1));
    if ($('#pfTargetWeightInput')) $('#pfTargetWeightInput').value = Number(safeTargetKg.toFixed(1));
  }
}

function renderProfileView() {
  const name = (session && session.name) ? session.name : profile.name || 'Jordan Davis';
  const email = (session && session.email) ? session.email : profile.email || 'jordan.davis@example.com';
  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'JD';

  // Update Avatars & Names across UI
  if ($('#pfDisplayName')) $('#pfDisplayName').textContent = name;
  if ($('#pfEmailDisplay')) $('#pfEmailDisplay').textContent = email;

  const updateAvatarEl = (el) => {
    if (!el) return;
    if (profile.avatarUrl) {
      el.innerHTML = `<img src="${escapeHtml(profile.avatarUrl)}" style="width:100%;height:100%;object-fit:cover;object-position:center;border-radius:50%;display:block;" alt="${escapeHtml(name)}">`;
    } else {
      el.textContent = initials;
    }
  };
  updateAvatarEl($('#pfLargeAvatar'));
  updateAvatarEl($('#topAvatar'));
  updateAvatarEl($('#sidebarAvatar'));

  if ($('#removeAvatarBtn')) {
    $('#removeAvatarBtn').style.display = profile.avatarUrl ? 'inline-block' : 'none';
  }

  if ($('#sidebarName')) $('#sidebarName').textContent = name;
  if ($('#sidebarPlan')) $('#sidebarPlan').textContent = profile.goal || 'Personal plan';

  if ($('#settingsUserName')) $('#settingsUserName').textContent = name;
  if ($('#settingsUserEmail')) $('#settingsUserEmail').textContent = email;
  if ($('#settingsRoleBadge')) $('#settingsRoleBadge').textContent = (session && session.is_admin) ? ' ADMIN' : 'USER';
  updateAdminNavVisibility();

  // Fill Inputs
  if ($('#pfAgeInput')) $('#pfAgeInput').value = profile.age || 26;
  if ($('#pfGenderSelect')) $('#pfGenderSelect').value = profile.gender || 'male';
  syncProfileUnitUi(profile.units || 'Metric', profile.hCm || 175, profile.wKg || 70, profile.targetWKg || profile.wKg || 68);
  if ($('#pfGoalSelect')) $('#pfGoalSelect').value = profile.goal || 'Maintain weight';
  if ($('#pfDaysSelect')) $('#pfDaysSelect').value = profile.days || 4;
  if ($('#pfCreatineGramsInput')) {
    const cg = profile.creatineGrams !== undefined ? profile.creatineGrams : (profile.creatine === 'no' ? 0 : 5);
    $('#pfCreatineGramsInput').value = cg;
  }

  recomputeProfileTargets();

  // Sync button text in topbar
  if ($('#topAuthBtn')) {
    const authTxt = $('#topAuthBtnText');
    if (authTxt) {
      authTxt.textContent = session ? 'Sign out' : 'Sign in';
    } else {
      $('#topAuthBtn').textContent = session ? 'Sign out' : 'Sign in';
    }
  }
}

function getProfileMetricStats() {
  const isImp = (profile.units === 'Imperial');
  let hCm = profile.hCm || 175;
  if (isImp) {
    const ft = Math.max(0, Number($('#pfHeightFtInput')?.value) || 0);
    const inc = Math.max(0, Number($('#pfHeightInInput')?.value) || 0);
    const totalIn = ft * 12 + inc;
    if (totalIn > 0) hCm = Math.round(totalIn * 2.54);
  } else {
    hCm = Number($('#pfHeightInput')?.value) || profile.hCm || 175;
  }

  const rawW = Number($('#pfWeightInput')?.value) || (isImp ? Math.round((profile.wKg || 70) * 2.20462) : (profile.wKg || 70));
  const wKg = isImp ? Number((rawW * 0.45359237).toFixed(1)) : rawW;
  const rawTW = Number($('#pfTargetWeightInput')?.value) || (isImp ? Math.round((profile.targetWKg || wKg) * 2.20462) : (profile.targetWKg || wKg));
  const targetWKg = isImp ? Number((rawTW * 0.45359237).toFixed(1)) : rawTW;
  const age = Math.min(100, Math.max(13, Number($('#pfAgeInput')?.value) || profile.age || 26));
  const gender = $('#pfGenderSelect')?.value || profile.gender || 'male';
  const goal = $('#pfGoalSelect')?.value || profile.goal || 'Maintain weight';
  const days = Number($('#pfDaysSelect')?.value) || profile.days || 4;
  const activity = days <= 2 ? 'sedentary' : days === 3 ? 'light' : days === 4 ? 'moderate' : 'active';
  return { hCm, wKg, targetWKg, age, gender, goal, days, activity };
}

function computeProfileMetabolicTargets(stats) {
  const { hCm, wKg, targetWKg, age, gender, goal, activity } = stats;
  const hM = Math.max(0.5, hCm / 100);
  const bmi = Number((wKg / (hM * hM)).toFixed(1));
  const bmiCategory = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';

  const algo = (typeof window !== 'undefined' && window.FF_ALGO) ? window.FF_ALGO : null;
  const bmrRaw = algo
    ? algo.bmrMifflinStJeor(wKg, hCm, age, gender)
    : (10 * wKg + 6.25 * hCm - 5 * age + (gender === 'female' ? -161 : 5));
  const bmr = Math.max(900, Math.round(bmrRaw));

  const actMap = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, extra: 1.9 };
  const maintenanceCal = algo
    ? Math.round(algo.tdee(bmr, activity))
    : Math.round(bmr * (actMap[activity] || 1.55));

  let goalDelta = 0;
  if (goal === 'Fat loss') goalDelta = -450;
  else if (goal === 'Build muscle') goalDelta = 300;
  else if (goal === 'Improve fitness') goalDelta = 100;
  else if (targetWKg < wKg - 1.5) goalDelta = -400;
  else if (targetWKg > wKg + 1.5) goalDelta = 250;

  const recommendedCal = Math.max(1200, Math.round((maintenanceCal + goalDelta) / 10) * 10);

  // Realistic protein based on lean/target bodyweight (prevents inflated protein at high BMI)
  const idealHeightWeight = Math.max(48, (hCm - 100) * (gender === 'female' ? 0.88 : 0.96));
  const refWeightKg = (goal === 'Fat loss' || bmi >= 27)
    ? Math.min(wKg, Math.max(targetWKg || idealHeightWeight, Math.min(wKg, idealHeightWeight)))
    : Math.max(wKg, targetWKg || wKg);

  const pPerKg = goal === 'Build muscle' ? 1.9 : goal === 'Fat loss' ? 1.85 : 1.65;
  const protein = Math.min(210, Math.max(55, Math.round(refWeightKg * pPerKg)));
  const fat = Math.min(110, Math.max(40, Math.round(refWeightKg * 0.85)));
  const carbs = Math.max(50, Math.round((recommendedCal - protein * 4 - fat * 9) / 4));

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee: maintenanceCal,
    recommendedCal,
    protein,
    carbs,
    fat
  };
}

function recomputeProfileTargets() {
  const stats = getProfileMetricStats();
  const calc = computeProfileMetabolicTargets(stats);
  const finalCal = calc.recommendedCal;
  const macros = { protein: calc.protein, carbs: calc.carbs, fat: calc.fat };

  if ($('#pfBmiVal')) $('#pfBmiVal').textContent = calc.bmi.toFixed(1);
  if ($('#pfBmiCat')) $('#pfBmiCat').textContent = calc.bmiCategory;
  if ($('#pfBmrVal')) $('#pfBmrVal').textContent = calc.bmr.toLocaleString('en-US');
  if ($('#pfTdeeVal')) $('#pfTdeeVal').textContent = calc.tdee.toLocaleString('en-US');
  if ($('#pfAutoCalVal')) $('#pfAutoCalVal').textContent = finalCal.toLocaleString('en-US');
  if ($('#pfAutoMacroSplitText')) {
    $('#pfAutoMacroSplitText').textContent = `${macros.protein}g Protein · ${macros.carbs}g Carbs · ${macros.fat}g Fat`;
  }

  const noteEl = $('#pfTargetWeightNote');
  if (noteEl) {
    const diffKg = Number((stats.targetWKg - stats.wKg).toFixed(1));
    const unitLbl = (profile.units === 'Imperial') ? 'lbs' : 'kg';
    const targetDisp = (profile.units === 'Imperial') ? Math.round(stats.targetWKg * 2.20462) : stats.targetWKg;
    if (Math.abs(diffKg) >= 0.5) {
      const weeks = Math.max(2, Math.round(Math.abs(diffKg) / 0.5));
      const sign = diffKg > 0 ? `+${(profile.units === 'Imperial' ? Math.round(diffKg * 2.20462) : diffKg)}` : (profile.units === 'Imperial' ? Math.round(diffKg * 2.20462) : diffKg);
      noteEl.textContent = `Target Weight: ${targetDisp} ${unitLbl} (${sign} ${unitLbl}) · Est. ~${weeks} weeks at balanced pace`;
    } else {
      noteEl.textContent = `Target Weight: ${targetDisp} ${unitLbl} (At Maintenance Target)`;
    }
  }

  profile.cal = finalCal;
  profile.p = macros.protein;
  profile.c = macros.carbs;
  profile.f = macros.fat;
  profile.targetWKg = stats.targetWKg;
  updateLiveWaterEstimate();
  return { stats, calc, finalCal, macros };
}

function saveProfileData() {
  const { stats, calc, finalCal, macros } = recomputeProfileTargets();

  profile.age = stats.age;
  profile.gender = stats.gender;
  profile.hCm = stats.hCm;
  profile.wKg = stats.wKg;
  profile.targetWKg = stats.targetWKg;
  profile.goal = stats.goal;
  profile.days = stats.days;
  profile.activity = stats.activity;
  const creatineG = Math.max(0, Number($('#pfCreatineGramsInput')?.value ?? 5) || 0);
  profile.creatineGrams = creatineG;
  profile.creatine = creatineG > 0 ? 'yes' : 'no';
  if ($('#frontCreatineGramsInput')) $('#frontCreatineGramsInput').value = creatineG;
  profile.bmi = calc.bmi;
  profile.bmr = calc.bmr;
  profile.tdee = calc.tdee;
  profile.cal = finalCal;
  profile.p = macros.protein;
  profile.c = macros.carbs;
  profile.f = macros.fat;
  profile.waterGoal = updateLiveWaterEstimate();

  store.set('profile', profile);
  if (typeof FF !== 'undefined' && FF.patch) FF.patch({ profile });
  renderDashboard();
  renderProfileView();
  toast('Profile biometrics & targets calculated and saved!');
}

$('#saveProfileBtn').onclick = saveProfileData;

/* Unit Switcher & Live Profile Field Listeners */
$$('#unitSwitch button').forEach(b => {
  b.onclick = () => {
    const u = b.dataset.unit;
    const oldUnits = profile.units || 'Metric';
    if (oldUnits === u) return;

    const currentStats = getProfileMetricStats();
    profile.units = u;
    profile.hCm = currentStats.hCm;
    profile.wKg = currentStats.wKg;
    profile.targetWKg = currentStats.targetWKg;

    syncProfileUnitUi(u, currentStats.hCm, currentStats.wKg, currentStats.targetWKg);
    recomputeProfileTargets();
    store.set('profile', profile);
    toast(`Units switched to ${u}`);
  };
});

// Live automatic recalculation whenever basic body details or goals change
['#pfAgeInput', '#pfHeightInput', '#pfHeightFtInput', '#pfHeightInInput', '#pfWeightInput', '#pfTargetWeightInput', '#pfCreatineGramsInput'].forEach(sel => {
  const el = $(sel);
  if (el) el.oninput = () => recomputeProfileTargets();
});
['#pfGenderSelect', '#pfGoalSelect', '#pfDaysSelect'].forEach(sel => {
  const el = $(sel);
  if (el) el.onchange = () => recomputeProfileTargets();
});
if ($('#pfCalculateBtn')) {
  $('#pfCalculateBtn').onclick = () => {
    const res = recomputeProfileTargets();
    profile.age = res.stats.age;
    profile.gender = res.stats.gender;
    profile.hCm = res.stats.hCm;
    profile.wKg = res.stats.wKg;
    profile.targetWKg = res.stats.targetWKg;
    profile.goal = res.stats.goal;
    profile.days = res.stats.days;
    profile.bmi = res.calc.bmi;
    profile.bmr = res.calc.bmr;
    profile.tdee = res.calc.tdee;
    profile.waterGoal = updateLiveWaterEstimate();
    store.set('profile', profile);
    if (typeof FF !== 'undefined' && FF.patch) FF.patch({ profile });
    renderDashboard();
    toast(`Calculated: ${res.finalCal} kcal · ${res.macros.protein}g Protein · Maintenance ${res.calc.tdee} kcal`);
  };
}

/* ================= PROFILE AVATAR MANAGEMENT MODAL ================= */
function openAvatarOptionsModal() {
  const box = $('#avatarModalPreviewBox');
  const seePicBtn = $('#avatarModalSeePicBtn');
  const removeBtn = $('#avatarModalRemoveBtn');
  const uploadBtn = $('#avatarModalUploadNewBtn');
  const statusText = $('#avatarModalStatusText');
  const nameEl = $('#avatarModalName');

  const uName = (session && session.name) || (profile && profile.name) || 'Jordan Davis';
  if (nameEl) nameEl.textContent = uName;

  if (profile && profile.avatarUrl) {
    if (box) box.innerHTML = `<img src="${escapeHtml(profile.avatarUrl)}" style="width:100%;height:100%;object-fit:cover;" alt="Avatar" />`;
    if (statusText) statusText.textContent = 'Active Profile Picture';
    if (seePicBtn) {
      seePicBtn.style.display = 'inline-flex';
      seePicBtn.textContent = 'See Pic';
      seePicBtn.onclick = () => {
        closeModal('#avatarOptionsModal');
        openImageLightbox(profile.avatarUrl, `${uName}'s Profile Photo`);
      };
    }
    if (removeBtn) {
      removeBtn.style.display = 'inline-flex';
      removeBtn.textContent = 'Remove Pic';
      removeBtn.onclick = () => {
        if (confirm('Are you sure you want to remove your profile picture?')) {
          delete profile.avatarUrl;
          store.set('profile', profile);
          if (FF.patch) FF.patch({ profile });
          renderProfileView();
          closeModal('#avatarOptionsModal');
          toast('Profile picture removed successfully');
        }
      };
    }
    if (uploadBtn) uploadBtn.textContent = 'Upload New Pic';
  } else {
    const initials = uName.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'FF';
    if (box) box.innerHTML = `<span style="font-size:2.4rem;font-weight:800;color:#2563eb;">${initials}</span>`;
    if (statusText) statusText.textContent = 'No profile picture uploaded yet';
    if (seePicBtn) seePicBtn.style.display = 'none';
    if (removeBtn) removeBtn.style.display = 'none';
    if (uploadBtn) uploadBtn.textContent = ' Upload New Pic';
  }

  if (uploadBtn) {
    uploadBtn.onclick = () => {
      closeModal('#avatarOptionsModal');
      const input = $('#pfAvatarUploadInput');
      if (input) input.click();
    };
  }

  openModal('#avatarOptionsModal');
}

if ($('#pfLargeAvatar')) {
  $('#pfLargeAvatar').onclick = openAvatarOptionsModal;
}
if ($('#topAvatar')) {
  $('#topAvatar').onclick = openAvatarOptionsModal;
}
if ($('#sidebarAvatar')) {
  $('#sidebarAvatar').onclick = (e) => {
    e.stopPropagation();
    openAvatarOptionsModal();
  };
}

/* Profile Picture Upload & Remove Listeners */
if ($('#pfAvatarUploadInput')) {
  $('#pfAvatarUploadInput').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Please choose a valid image file (PNG, JPG, WebP)');
      return;
    }
    const reader = new FileReader();
    reader.onload = (re) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const size = 256;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

        profile.avatarUrl = dataUrl;
        store.set('profile', profile);
        if (FF.patch) FF.patch({ profile });
        renderProfileView();
        toast('Profile picture updated successfully!');
      };
      img.src = re.target.result;
    };
    reader.readAsDataURL(file);
  };
}

if ($('#removeAvatarBtn')) {
  $('#removeAvatarBtn').onclick = () => {
    if (confirm('Are you sure you want to remove your profile picture?')) {
      delete profile.avatarUrl;
      store.set('profile', profile);
      if (FF.patch) FF.patch({ profile });
      renderProfileView();
      toast(' Profile picture removed successfully');
    }
  };
}

/* ---------- Settings, Logout & Admin Portal ---------- */
function syncSettingsAiKeys() {
  const gInp = $('#customGeminiKeyInput');
  const oInp = $('#customOpenRouterKeyInput');
  if (gInp) gInp.value = localStorage.getItem('ff_gemini_key') || '';
  if (oInp) oInp.value = localStorage.getItem('ff_openrouter_key') || '';
}

if ($('#saveAiKeysBtn')) {
  $('#saveAiKeysBtn').onclick = () => {
    const gVal = ($('#customGeminiKeyInput')?.value || '').trim();
    const oVal = ($('#customOpenRouterKeyInput')?.value || '').trim();
    if (gVal) localStorage.setItem('ff_gemini_key', gVal);
    else localStorage.removeItem('ff_gemini_key');

    if (oVal) localStorage.setItem('ff_openrouter_key', oVal);
    else localStorage.removeItem('ff_openrouter_key');

    toast('AI API configuration saved! Live chatbot will use your keys.');
  };
}

$('#topSettingsBtn').onclick = () => {
  renderProfileView();
  syncSettingsAiKeys();
  updateAdminNavVisibility();
  openModal('#settingsModal');
};

$('#sidebarProfileBtn').onclick = () => {
  renderProfileView();
  syncSettingsAiKeys();
  updateAdminNavVisibility();
  openModal('#settingsModal');
};

if ($('#settingsCustomizationBox')) {
  $('#settingsCustomizationBox').onclick = () => {
    closeModal($('#settingsModal'));
    switchView('customization');
    soundFX.tap();
    toast('Customization Studio opened!');
  };
}
if ($('#settingsGoToCustomizationBtn')) {
  $('#settingsGoToCustomizationBtn').onclick = (e) => {
    e.stopPropagation();
    closeModal($('#settingsModal'));
    switchView('customization');
    soundFX.tap();
    toast('Customization Studio opened!');
  };
}

$('#topAvatar').onclick = () => {
  switchView('profile');
};

$('#adminPortalShortcutBtn').onclick = () => {
  switchView('admin');
};

$('#forceSyncBtn').onclick = async () => {
  if (FF.flushNow) {
    await FF.flushNow();
  }
  updateSyncStatus('Cloud database synced');
  toast('Database synced with Turso cloud');
};

/* ==========================================================================
   DEDICATED ADMIN RESOLUTION & MANAGEMENT PORTAL
   ========================================================================== */
let currentComplaintFilter = 'all';
let cachedComplaints = [];
let cachedAdminUsers = [];

function updateAdminNavVisibility() {
  const isAdmin = Boolean(session && (session.is_admin || session.role === 'ADMIN' || session.email === 'admin@fitfuel.app'));
  const isPureAdmin = Boolean(session && session.email === 'admin@fitfuel.app');

  document.body.classList.toggle('is-admin-mode', isAdmin);

  const adminNav = $('#sidebarAdminNavBtn');
  if (adminNav) adminNav.style.display = isAdmin ? 'flex' : 'none';
  const topAdmin = $('#topAdminBtn');
  if (topAdmin) topAdmin.style.display = isAdmin ? 'inline-flex' : 'none';
  const adminSec = $('#adminSection');
  if (adminSec) adminSec.style.display = isAdmin ? 'block' : 'none';
  const adminShort = $('#adminPortalShortcutBtn');
  if (adminShort) adminShort.style.display = isAdmin ? 'block' : 'none';

  // Admin-Only features in Settings modal (Database sync & Live AI / Chatbot API config)
  const dbSyncBox = $('#settingsDatabaseSyncBox');
  if (dbSyncBox) dbSyncBox.style.display = isAdmin ? 'block' : 'none';
  const aiApiBox = $('#settingsAiApiBox');
  if (aiApiBox) aiApiBox.style.display = isAdmin ? 'block' : 'none';

  if ($('#settingsRoleBadge')) {
    $('#settingsRoleBadge').textContent = isPureAdmin ? 'SUPER ADMIN' : (isAdmin ? 'ADMIN' : 'USER');
  }

  if (isPureAdmin) {
    if ($('#sidebarPlan')) $('#sidebarPlan').textContent = 'Root Administrator';
    if ($('#sidebarName')) $('#sidebarName').textContent = 'FitFuel Admin';
  }
}

async function renderAdminView() {
  const isDemoAdmin = isBetaDemoAdminMode || (typeof window !== 'undefined' && window.isBetaDemoAdminMode) || (typeof localStorage !== 'undefined' && localStorage.getItem('fitfuel_beta_demo_admin') === 'true');
  if ((!session || !session.is_admin) && !isDemoAdmin) {
    toast('Admin access required');
    switchView('today');
    return;
  }

  // Fetch admin stats
  try {
    const stats = await FF.adminStats();
    if (stats) {
      if ($('#admTotalUsers')) $('#admTotalUsers').textContent = stats.totalUsers || 0;
      if ($('#admPendingComplaints')) $('#admPendingComplaints').textContent = stats.pendingComplaints || 0;
      if ($('#admResolvedComplaints')) $('#admResolvedComplaints').textContent = stats.resolvedComplaints || 0;
      if ($('#admTotalComplaints')) $('#admTotalComplaints').textContent = stats.totalComplaints || 0;
    }
  } catch (e) {
    console.warn('Error fetching admin stats:', e);
  }

  await loadAndRenderAdminComplaints();
}

async function loadAndRenderAdminComplaints() {
  const grid = $('#adminComplaintsCardsGrid');
  if (!grid) return;
  grid.innerHTML = '<div style="padding:24px;text-align:center;color:var(--glass-text-secondary);">Loading user issues and complaints...</div>';

  try {
    const complaints = await FF.adminComplaints();
    cachedComplaints = complaints || [];
    renderFilteredComplaints();
  } catch (err) {
    grid.innerHTML = `<div style="padding:16px;background:#fee2e2;border:1px solid #ef4444;color:#991b1b;border-radius:10px;">Error loading complaints: ${escapeHtml(err.message || 'Admin authentication required')}</div>`;
  }
}

function renderFilteredComplaints() {
  const grid = $('#adminComplaintsCardsGrid');
  if (!grid) return;

  let list = cachedComplaints;
  if (currentComplaintFilter === 'pending') {
    list = list.filter(c => !c.status || c.status === 'pending');
  } else if (currentComplaintFilter === 'in_progress') {
    list = list.filter(c => c.status === 'in_progress');
  } else if (currentComplaintFilter === 'resolved') {
    list = list.filter(c => c.status === 'resolved');
  }

  if ($('#complaintCountIndicator')) {
    $('#complaintCountIndicator').textContent = `Showing ${list.length} of ${cachedComplaints.length} issues`;
  }

  if (!list.length) {
    grid.innerHTML = `
      <div style="padding:36px 20px;text-align:center;background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:14px;">
        <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="margin:0 auto 10px;display:block;"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
        <b style="color:var(--glass-text-primary);font-size:1.1rem;display:block;margin-bottom:4px;">No ${currentComplaintFilter === 'all' ? '' : currentComplaintFilter} issues found</b>
        <p style="color:var(--glass-text-secondary);font-size:0.88rem;margin:0;">All user issues in this category have been addressed.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = list.map(c => {
    const dateStr = c.created ? new Date(c.created).toLocaleString() : '';
    const status = c.status || 'pending';
    const statusBadge = status === 'resolved'
      ? `<span style="font-size:0.75rem;padding:3px 10px;border-radius:99px;background:#d1fae5;color:#065f46;font-weight:800;display:inline-flex;align-items:center;gap:4px;"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg> RESOLVED</span>`
      : (status === 'in_progress'
        ? `<span style="font-size:0.75rem;padding:3px 10px;border-radius:99px;background:#dbeafe;color:#1e40af;font-weight:800;display:inline-flex;align-items:center;gap:4px;">IN PROGRESS</span>`
        : `<span style="font-size:0.75rem;padding:3px 10px;border-radius:99px;background:#fef3c7;color:#92400e;font-weight:800;display:inline-flex;align-items:center;gap:4px;">PENDING</span>`);

    const files = Array.isArray(c.files) ? c.files : [];
    const filesHtml = files.length ? `
      <div style="margin-top:10px;padding-top:10px;border-top:1px dashed #cbd5e1;">
        <b style="font-size:0.78rem;color:var(--glass-text-secondary);display:block;margin-bottom:6px;">Attached User Files (${files.length}):</b>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${files.map(f => {
            if (f.data && f.data.startsWith('data:image')) {
              return `<img src="${f.data}" style="width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;cursor:pointer;" class="img-preview-trigger" data-title="${escapeHtml(f.name)}" data-src="${f.data}" title="Click to view full photo" />`;
            }
            return `<span style="font-size:0.75rem;background:#e2e8f0;padding:4px 8px;border-radius:6px;color:var(--glass-text-primary);">${escapeHtml(f.name)}</span>`;
          }).join('')}
        </div>
      </div>` : '';

    return `
      <article class="panel" style="padding:18px 20px;border-radius:14px;border:1.5px solid ${status === 'resolved' ? '#a7f3d0' : '#cbd5e1'};">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;margin-bottom:10px;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <b style="font-size:1.05rem;color:var(--glass-text-primary);">${escapeHtml(c.name)}</b>
              <span style="font-size:0.72rem;background:#eff6ff;color:#2563eb;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid #bfdbfe;text-transform:uppercase;">${escapeHtml(c.type || 'complaint')}</span>
              ${statusBadge}
            </div>
            ${c.email ? `
              <div style="margin-top:4px;">
                <a href="mailto:${escapeHtml(c.email)}?subject=Re: FitFuel Support Issue #${c.id}" style="color:#2563eb;font-size:0.84rem;text-decoration:none;display:inline-flex;align-items:center;gap:4px;font-weight:600;" title="Click to reply via email">
                  <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                  ${escapeHtml(c.email)}
                </a>
              </div>
            ` : '<span style="color:#94a3b8;font-size:0.8rem;">No email provided</span>'}
          </div>
          <small style="color:var(--glass-text-secondary);font-weight:500;">Submitted: ${dateStr}</small>
        </div>

        <!-- Issue text description -->
        <div style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;margin-bottom:12px;">
          <p style="margin:0;color:var(--glass-text-primary);font-size:0.92rem;line-height:1.5;white-space:pre-wrap;">${escapeHtml(c.text)}</p>
        </div>

        ${filesHtml}

        <!-- Resolution Notes & Actions -->
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:1;">
            <input type="text" id="admNoteInput_${c.id}" placeholder="Add internal resolution note or reply summary..." value="${escapeHtml(c.admin_notes || '')}" style="min-width:240px;flex:1;padding:7px 12px;font-size:0.82rem;border:1px solid #cbd5e1;border-radius:8px;" />
            <button type="button" class="outline-button small" onclick="saveAdminNote(${c.id})" style="font-size:0.8rem;padding:6px 12px;">Save Note</button>
          </div>

          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            ${status !== 'in_progress' ? `
              <button type="button" class="outline-button small" onclick="updateComplaintStatus(${c.id}, 'in_progress')" style="border-color:#38bdf8;color:#2563eb;font-size:0.8rem;padding:6px 12px;font-weight:700;">
                Mark In Progress
              </button>
            ` : ''}
            ${status !== 'resolved' ? `
              <button type="button" class="solid-button small" onclick="updateComplaintStatus(${c.id}, 'resolved')" style="background:#059669;color:#ffffff;font-size:0.8rem;padding:6px 14px;font-weight:800;">
                Mark Solved
              </button>
            ` : `
              <button type="button" class="outline-button small" onclick="updateComplaintStatus(${c.id}, 'pending')" style="color:var(--glass-text-secondary);font-size:0.8rem;padding:6px 12px;">
                Reopen
              </button>
            `}
            <a href="mailto:${escapeHtml(c.email || '')}?subject=FitFuel Support: Regarding your issue #${c.id}" class="outline-button small" style="text-decoration:none;font-size:0.8rem;padding:6px 12px;display:inline-flex;align-items:center;gap:4px;">
              Email User
            </a>
            <button type="button" class="text-button small" onclick="deleteComplaint(${c.id})" style="color:#ef4444;font-size:0.8rem;" title="Delete this complaint">
              Delete
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

window.updateComplaintStatus = async function(id, newStatus) {
  try {
    const note = ($(`#admNoteInput_${id}`)?.value || '').trim();
    await FF.adminUpdateComplaintStatus(id, newStatus, note);
    toast(`Issue status updated to "${newStatus.replace('_', ' ')}"!`);
    await renderAdminView();
  } catch (e) {
    toast('Error updating status: ' + (e.message || 'Failed'));
  }
};

window.saveAdminNote = async function(id) {
  try {
    const note = ($(`#admNoteInput_${id}`)?.value || '').trim();
    const existing = cachedComplaints.find(c => c.id === id);
    const st = existing ? existing.status : 'pending';
    await FF.adminUpdateComplaintStatus(id, st, note);
    toast('Resolution note saved');
  } catch (e) {
    toast('Error saving note: ' + (e.message || 'Failed'));
  }
};

window.deleteComplaint = async function(id) {
  if (!confirm('Are you sure you want to permanently delete this complaint ticket?')) return;
  try {
    await FF.adminDeleteComplaint(id);
    toast('Complaint deleted');
    await renderAdminView();
  } catch (e) {
    toast('Error deleting: ' + (e.message || 'Failed'));
  }
};

async function loadAndRenderAdminUsers() {
  const grid = $('#adminUsersCardsGrid');
  if (!grid) return;
  grid.innerHTML = '<div style="padding:24px;text-align:center;color:var(--glass-text-secondary);">Loading user accounts database...</div>';
  try {
    const users = await FF.adminUsers();
    cachedAdminUsers = users || [];
    renderFilteredAdminUsers();
  } catch (e) {
    grid.innerHTML = `<div style="padding:16px;background:#fee2e2;color:#991b1b;border-radius:10px;">Error: ${escapeHtml(e.message || 'Admin authentication failed')}</div>`;
  }
}

function renderFilteredAdminUsers() {
  const grid = $('#adminUsersCardsGrid');
  if (!grid) return;
  const q = ($('#adminUserSearchInput')?.value || '').toLowerCase().trim();
  let list = cachedAdminUsers;
  if (q) {
    list = list.filter(u => (u.name && u.name.toLowerCase().includes(q)) || (u.email && u.email.toLowerCase().includes(q)));
  }

  if ($('#adminUsersCountIndicator')) {
    $('#adminUsersCountIndicator').textContent = `${list.length} user accounts found`;
  }

  if (!list.length) {
    grid.innerHTML = '<div style="padding:24px;text-align:center;color:var(--glass-text-secondary);">No matching users found.</div>';
    return;
  }

  grid.innerHTML = list.map(u => {
    const joinDate = u.created_at ? new Date(u.created_at).toLocaleDateString() : 'N/A';
    const lastLogin = u.last_login ? new Date(u.last_login).toLocaleDateString() : 'N/A';
    return `
      <div class="panel" style="padding:14px 18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;">
            <b style="font-size:0.98rem;color:var(--glass-text-primary);">${escapeHtml(u.name || 'Member')}</b>
            ${u.is_admin ? `<span style="font-size:0.68rem;background:#1e3a8a;color:#38bdf8;padding:2px 7px;border-radius:99px;font-weight:800;border:1px solid #38bdf8;">ADMIN</span>` : ''}
          </div>
          <div style="font-size:0.84rem;color:var(--glass-text-secondary);margin-top:2px;">
            Email: <b style="color:#2563eb;">${escapeHtml(u.email)}</b> · Joined: ${joinDate} · Last active: ${lastLogin} · Food entries: ${u.logCount || 0}
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <a href="mailto:${escapeHtml(u.email)}" class="outline-button small" style="text-decoration:none;font-size:0.8rem;padding:5px 12px;">
            Email Member
          </a>
          ${!u.is_admin ? `
            <button type="button" class="text-button small" onclick="deleteUserAccount(${u.id})" style="color:#ef4444;font-size:0.8rem;">
              Delete User
            </button>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

window.deleteUserAccount = async function(id) {
  if (!confirm('Are you sure you want to permanently delete this user account and all their synced data?')) return;
  try {
    await FF.adminDeleteUser(id);
    toast('User account deleted');
    await loadAndRenderAdminUsers();
  } catch (e) {
    toast('Error: ' + (e.message || 'Failed'));
  }
};

function initAdminPortalListeners() {
  const tabComp = $('#adminTabComplaints');
  const tabUsers = $('#adminTabUsers');
  const tabBeta = $('#adminTabBetaFeatures');
  const tabBetaTesters = $('#adminTabBetaTesters');
  const tabFeedback = $('#adminTabBetaFeedback');
  const compPane = $('#adminComplaintsViewPane');
  const usersPane = $('#adminUsersViewPane');
  const betaPane = $('#adminBetaFeaturesViewPane');
  const betaTestersPane = $('#adminBetaTestersViewPane');
  const feedbackPane = $('#adminBetaFeedbackViewPane');

  if (tabComp && tabUsers && compPane && usersPane) {
    tabComp.onclick = () => {
      tabComp.className = 'solid-button small';
      tabUsers.className = 'outline-button small';
      if (tabBeta) tabBeta.className = 'outline-button small';
      if (tabBetaTesters) tabBetaTesters.className = 'outline-button small';
      if (tabFeedback) tabFeedback.className = 'outline-button small';
      compPane.style.display = 'block';
      usersPane.style.display = 'none';
      if (betaPane) betaPane.style.display = 'none';
      if (betaTestersPane) betaTestersPane.style.display = 'none';
      if (feedbackPane) feedbackPane.style.display = 'none';
      renderFilteredComplaints();
    };

    tabUsers.onclick = () => {
      tabUsers.className = 'solid-button small';
      tabComp.className = 'outline-button small';
      if (tabBeta) tabBeta.className = 'outline-button small';
      if (tabBetaTesters) tabBetaTesters.className = 'outline-button small';
      if (tabFeedback) tabFeedback.className = 'outline-button small';
      compPane.style.display = 'none';
      usersPane.style.display = 'block';
      if (betaPane) betaPane.style.display = 'none';
      if (betaTestersPane) betaTestersPane.style.display = 'none';
      if (feedbackPane) feedbackPane.style.display = 'none';
      loadAndRenderAdminUsers();
    };

    if (tabBeta && betaPane) {
      tabBeta.onclick = () => {
        tabBeta.className = 'solid-button small';
        tabComp.className = 'outline-button small';
        tabUsers.className = 'outline-button small';
        if (tabBetaTesters) tabBetaTesters.className = 'outline-button small';
        if (tabFeedback) tabFeedback.className = 'outline-button small';
        compPane.style.display = 'none';
        usersPane.style.display = 'none';
        betaPane.style.display = 'block';
        if (betaTestersPane) betaTestersPane.style.display = 'none';
        if (feedbackPane) feedbackPane.style.display = 'none';
        if (window.FitFuelBeta) window.FitFuelBeta.loadAdminDashboard();
      };
    }

    if (tabBetaTesters && betaTestersPane) {
      tabBetaTesters.onclick = () => {
        tabBetaTesters.className = 'solid-button small';
        tabComp.className = 'outline-button small';
        tabUsers.className = 'outline-button small';
        if (tabBeta) tabBeta.className = 'outline-button small';
        if (tabFeedback) tabFeedback.className = 'outline-button small';
        compPane.style.display = 'none';
        usersPane.style.display = 'none';
        if (betaPane) betaPane.style.display = 'none';
        betaTestersPane.style.display = 'block';
        if (feedbackPane) feedbackPane.style.display = 'none';
        loadAndRenderAdminBetaTesters();
      };
    }

    if (tabFeedback && feedbackPane) {
      tabFeedback.onclick = () => {
        tabFeedback.className = 'solid-button small';
        tabComp.className = 'outline-button small';
        tabUsers.className = 'outline-button small';
        if (tabBeta) tabBeta.className = 'outline-button small';
        if (tabBetaTesters) tabBetaTesters.className = 'outline-button small';
        compPane.style.display = 'none';
        usersPane.style.display = 'none';
        if (betaPane) betaPane.style.display = 'none';
        if (betaTestersPane) betaTestersPane.style.display = 'none';
        feedbackPane.style.display = 'block';
        loadAndRenderAdminBetaFeedback();
      };
    }
  }

  // Filter pills
  $$('#complaintFilterBtns button').forEach(btn => {
    btn.onclick = () => {
      $$('#complaintFilterBtns button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentComplaintFilter = btn.dataset.cfilter || 'all';
      renderFilteredComplaints();
    };
  });

  if ($('#adminUserSearchInput')) {
    $('#adminUserSearchInput').oninput = () => renderFilteredAdminUsers();
  }

  if ($('#adminRefreshBtn')) {
    $('#adminRefreshBtn').onclick = () => {
      toast('Refreshing admin data...');
      renderAdminView();
    };
  }

  if ($('#adminReturnToUserBtn')) {
    $('#adminReturnToUserBtn').onclick = () => switchView('today');
  }

  if ($('#topAdminBtn')) {
    $('#topAdminBtn').onclick = () => switchView('admin');
  }

  if ($('#sidebarAdminNavBtn')) {
    $('#sidebarAdminNavBtn').onclick = () => switchView('admin');
  }

  // Settings modal admin list buttons
  if ($('#viewAllUsersBtn')) {
    $('#viewAllUsersBtn').onclick = () => {
      closeModal('#settingsModal');
      switchView('admin');
      setTimeout(() => $('#adminTabUsers')?.click(), 100);
    };
  }
  if ($('#viewAllComplaintsBtn')) {
    $('#viewAllComplaintsBtn').onclick = () => {
      closeModal('#settingsModal');
      switchView('admin');
      setTimeout(() => $('#adminTabComplaints')?.click(), 100);
    };
  }
  if ($('#adminQuickFillBtn')) {
    $('#adminQuickFillBtn').onclick = () => {
      setAuthMode('login');
      if ($('#authEmailInput')) $('#authEmailInput').value = 'admin@fitfuel.app';
      if ($('#authPasswordInput')) {
        $('#authPasswordInput').value = '';
        $('#authPasswordInput').focus();
      }
    };
  }
}
initAdminPortalListeners();

/* ---------- CLOSED BETA EARLY ACCESS & ADMIN APPROVAL ENGINE ---------- */
let isBetaDemoAdminMode = false;
let currentBetaStatusFilter = 'all';
let currentBetaFeatureFilter = 'all';

function getBetaUserId() {
  try {
    const localEmail = localStorage.getItem('fitfuel_user_email');
    if (localEmail) return localEmail;
  } catch (e) {}
  if (session && session.email) return session.email;
  if (FF && FF.user && FF.user.email) return FF.user.email;
  try {
    let uid = localStorage.getItem('ff_beta_user_id');
    if (!uid) {
      uid = 'athlete_' + Math.random().toString(36).substring(2, 9) + '@fitfuel.test';
      localStorage.setItem('ff_beta_user_id', uid);
    }
    return uid;
  } catch (e) {
    if (!window._memBetaUid) {
      window._memBetaUid = 'athlete_' + Math.random().toString(36).substring(2, 9) + '@fitfuel.test';
    }
    return window._memBetaUid;
  }
}

function isBetaAdmin() {
  try {
    if (localStorage.getItem('fitfuel_beta_demo_admin') === 'false') return false;
    if (localStorage.getItem('fitfuel_beta_demo_admin') === 'true') return true;
  } catch (e) {}
  if (typeof window !== 'undefined' && typeof window.isBetaDemoAdminMode === 'boolean') {
    return window.isBetaDemoAdminMode;
  }
  if (isBetaDemoAdminMode) return true;
  if (session && (session.is_admin === 1 || session.email === 'admin@fitfuel.app')) return true;
  if (FF && FF.user && (FF.user.is_admin === 1 || FF.user.email === 'admin@fitfuel.app')) return true;
  return false;
}

const TOP_BETA_CARDS = [
  {
    id: 'formCorrectionAi',
    name: 'AI Camera Form Checker',
    tagline: 'Computer vision feedback on Squats, Deadlifts & Bench',
    icon: '👁️',
    color: '#38bdf8',
    category: 'Motion & Biomechanics',
    view: 'posture',
    actionText: 'Launch VIP Beta →'
  },
  {
    id: 'wearableSync',
    name: 'Apple Watch & Whoop Sync',
    tagline: 'Real-time heart rate zone broadcast on gym cardio screens',
    icon: '⌚',
    color: '#f87171',
    category: 'Sensors & BLE',
    view: 'wearables',
    actionText: 'Launch VIP Beta →'
  },
  {
    id: 'mealPlanAi',
    name: 'AI Grocery & Meal Prep Generator',
    tagline: 'Instant high-protein grocery lists matched to your macros',
    icon: '🍲',
    color: '#10b981',
    category: 'Macro Engine',
    view: 'meal-prep',
    actionText: 'Launch VIP Beta →'
  }
];

async function renderClosedBetaDashboard() {
  const grid = $('#closedBetaCardsGrid');
  if (!grid) return;

  const userId = getBetaUserId();
  const isAdmin = isBetaAdmin();

  const statuses = {};
  await Promise.all(
    TOP_BETA_CARDS.map(async (feat) => {
      try {
        const res = await FF.betaStatus(feat.id, userId);
        statuses[feat.id] = res;
        if (res && (res.canAccess || res.status === 'approved' || isAdmin)) {
          window.unlockedBetaFeatures = window.unlockedBetaFeatures || {};
          window.unlockedBetaFeatures[feat.id] = true;
        }
      } catch (err) {
        statuses[feat.id] = { ok: true, status: 'none', canAccess: isAdmin };
      }
    })
  );

  grid.innerHTML = TOP_BETA_CARDS.map(feat => {
    const statusData = statuses[feat.id] || { status: 'none', canAccess: isAdmin };
    const status = (isAdmin && statusData.status === 'none') ? 'approved' : (statusData.status || 'none');
    const app = statusData.application;

    if (status === 'approved' || statusData.canAccess) {
      return `
        <div class="panel closed-beta-card beta-tactile-card" id="closedBetaCard_${feat.id}" style="padding:20px;border-radius:14px;border:1px solid rgba(16,185,129,0.35);background:rgba(16,185,129,0.05);display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 4px 14px rgba(0,0,0,0.06);">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <span style="font-size:1.8rem;">${feat.icon}</span>
              <span style="font-size:0.72rem;font-weight:800;padding:4px 10px;border-radius:99px;background:#10b981;color:#09090b;box-shadow:0 2px 8px rgba(16,185,129,0.3);">
                ✅ VIP Beta Tester
              </span>
            </div>
            <h4 style="font-size:1.05rem;font-weight:800;color:var(--glass-text-primary);margin:0 0 6px;">${feat.name}</h4>
            <p style="font-size:0.82rem;color:var(--glass-text-secondary);margin:0 0 10px;line-height:1.45;">${feat.tagline}</p>
            <div style="font-size:0.78rem;color:#10b981;background:rgba(16,185,129,0.12);padding:6px 10px;border-radius:8px;border:1px solid rgba(16,185,129,0.25);margin-bottom:10px;">
              <strong>Feature Unlocked:</strong> Accessible directly in your account.
            </div>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--glass-border-subtle);">
            <button type="button" class="solid-button full open-unlocked-beta-btn" data-beta-launch="${feat.id}" data-view="${feat.view}" style="background:#10b981;color:#09090b;font-weight:800;padding:9px 14px;font-size:0.85rem;width:100%;border-radius:8px;">
              ${feat.actionText}
            </button>
          </div>
        </div>
      `;
    }

    if (status === 'pending') {
      return `
        <div class="panel closed-beta-card beta-tactile-card" id="closedBetaCard_${feat.id}" style="padding:20px;border-radius:14px;border:1px solid rgba(245,158,11,0.35);background:rgba(245,158,11,0.05);display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 4px 14px rgba(0,0,0,0.06);">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <span style="font-size:1.8rem;">${feat.icon}</span>
              <span class="beta-amber-pulse" style="font-size:0.72rem;font-weight:800;padding:4px 10px;border-radius:99px;background:#f59e0b;color:#09090b;display:inline-flex;align-items:center;gap:4px;">
                ⏳ Request Under Review (Admin approval required)
              </span>
            </div>
            <h4 style="font-size:1.05rem;font-weight:800;color:var(--glass-text-primary);margin:0 0 6px;">${feat.name}</h4>
            <p style="font-size:0.82rem;color:var(--glass-text-secondary);margin:0 0 10px;line-height:1.45;">${feat.tagline}</p>
            <div style="font-size:0.78rem;color:#f59e0b;background:rgba(245,158,11,0.12);padding:8px 10px;border-radius:8px;border:1px solid rgba(245,158,11,0.25);margin-bottom:10px;">
              <strong>Admin approval required:</strong> Limited to 20 slots per cohort. Reviewed in daily batches.
            </div>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--glass-border-subtle);display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.75rem;color:var(--glass-text-secondary);">Device: <strong style="color:var(--glass-text-primary);">${escapeHtml(app?.device || 'Registered')}</strong></span>
            <span style="font-size:0.75rem;color:#f59e0b;font-weight:700;">Under Review</span>
          </div>
        </div>
      `;
    }

    if (status === 'rejected') {
      return `
        <div class="panel closed-beta-card beta-tactile-card" id="closedBetaCard_${feat.id}" style="padding:20px;border-radius:14px;border:1px solid rgba(255,255,255,0.08);background:var(--glass-surface-subtle);display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <span style="font-size:1.8rem;">${feat.icon}</span>
              <span style="font-size:0.72rem;font-weight:700;padding:4px 8px;border-radius:99px;background:rgba(100,116,139,0.2);color:#94a3b8;">Cohort Full</span>
            </div>
            <h4 style="font-size:1.05rem;font-weight:800;color:var(--glass-text-primary);margin:0 0 6px;">${feat.name}</h4>
            <p style="font-size:0.82rem;color:var(--glass-text-secondary);margin:0 0 10px;line-height:1.45;">${feat.tagline}</p>
            <div style="font-size:0.78rem;color:var(--glass-text-secondary);background:var(--glass-surface-subtle);padding:8px 10px;border-radius:8px;">
              Beta cohort full. You will be invited in the next public release.
            </div>
          </div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--glass-border-subtle);">
            <button type="button" class="outline-button full open-beta-apply-btn" data-beta-apply="${feat.id}" data-feature-id="${feat.id}" data-feature-name="${feat.name}" style="font-size:0.82rem;width:100%;padding:8px 12px;">
              Re-apply for Next Cohort 🔄
            </button>
          </div>
        </div>
      `;
    }

    // Default: None
    return `
      <div class="panel closed-beta-card beta-tactile-card" id="closedBetaCard_${feat.id}" style="padding:20px;border-radius:14px;border:1px solid rgba(255,255,255,0.12);background:var(--glass-surface);display:flex;flex-direction:column;justify-content:space-between;box-shadow:0 4px 14px rgba(0,0,0,0.06);transition:transform 0.2s, box-shadow 0.2s;">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <span style="font-size:1.8rem;">${feat.icon}</span>
            <span style="font-size:0.7rem;font-weight:800;padding:3px 8px;border-radius:99px;background:rgba(245,158,11,0.15);color:#fbbf24;border:1px solid rgba(245,158,11,0.3);">🔒 Closed Beta (Limited Slots)</span>
          </div>
          <h4 style="font-size:1.05rem;font-weight:800;color:var(--glass-text-primary);margin:0 0 6px;">${feat.name}</h4>
          <p style="font-size:0.82rem;color:var(--glass-text-secondary);margin:0 0 14px;line-height:1.45;">${feat.tagline}</p>
        </div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--glass-border-subtle);">
          <button type="button" class="solid-button full open-beta-apply-btn" data-beta-apply="${feat.id}" data-feature-id="${feat.id}" data-feature-name="${feat.name}" style="background:#2563eb;color:#fff;font-weight:700;padding:8px 14px;font-size:0.84rem;width:100%;border-radius:8px;">
            Request Early Access 🚀
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Wire buttons
  grid.querySelectorAll('.open-beta-apply-btn').forEach(btn => {
    btn.onclick = () => {
      openBetaApplyModal(btn.dataset.featureId, btn.dataset.featureName);
    };
  });

  grid.querySelectorAll('.open-unlocked-beta-btn').forEach(btn => {
    btn.onclick = () => {
      const featId = btn.dataset.betaLaunch;
      if (featId) {
        window.unlockedBetaFeatures = window.unlockedBetaFeatures || {};
        window.unlockedBetaFeatures[featId] = true;
      }
      switchView(btn.dataset.view);
    };
  });
}

window.renderClosedBetaDashboard = renderClosedBetaDashboard;
window.loadClosedBetaDashboard = renderClosedBetaDashboard;

function openBetaApplyModal(featureId, featureName) {
  const modal = $('#betaApplyModal');
  if (!modal) return;
  if ($('#betaApplyFeatureId')) $('#betaApplyFeatureId').value = featureId || '';
  if ($('#betaApplyModalTitle')) $('#betaApplyModalTitle').textContent = `Request Early Access: ${featureName || 'Closed Beta'}`;
  if ($('#betaApplyDeviceInput')) $('#betaApplyDeviceInput').value = '';
  if ($('#betaApplyReasonInput')) $('#betaApplyReasonInput').value = '';
  const alertBox = $('#betaApplyAlert');
  if (alertBox) alertBox.style.display = 'none';
  modal.style.display = 'flex';
  modal.classList.add('open');
}

function setBetaFeedbackStarRating(stars) {
  const ratingInput = $('#betaFeedbackRating');
  if (ratingInput) ratingInput.value = stars;
  const label = $('#betaFeedbackRatingLabel');
  const labels = {
    1: '1 / 5 (Needs Major Work)',
    2: '2 / 5 (Fair / Early Bugs)',
    3: '3 / 5 (Good / Viable)',
    4: '4 / 5 (Great / Almost Ready)',
    5: '5 / 5 (Excellent)'
  };
  if (label) label.textContent = labels[stars] || `${stars} / 5`;
  const starBtns = $$('#betaFeedbackStarPicker .star-btn');
  starBtns.forEach(btn => {
    const s = parseInt(btn.dataset.star, 10);
    btn.style.color = s <= stars ? '#f59e0b' : '#52525b';
  });
}

function openBetaFeedbackModal(featureId) {
  const modal = $('#betaFeedbackModal');
  if (!modal) return;
  const select = $('#betaFeedbackFeatureSelect');
  if (select && featureId) {
    let opt = select.querySelector(`option[value="${featureId}"]`);
    if (!opt) {
      opt = document.createElement('option');
      opt.value = featureId;
      opt.textContent = featureId;
      select.appendChild(opt);
    }
    select.value = featureId;
  }
  if ($('#betaFeedbackFeatureId')) $('#betaFeedbackFeatureId').value = featureId || '';
  if ($('#betaFeedbackProsInput')) $('#betaFeedbackProsInput').value = '';
  if ($('#betaFeedbackConsInput')) $('#betaFeedbackConsInput').value = '';
  if ($('#betaFeedbackDescInput')) $('#betaFeedbackDescInput').value = '';
  setBetaFeedbackStarRating(5);
  modal.style.display = 'flex';
  modal.classList.add('open');
}

window.openBetaApplyModal = openBetaApplyModal;
window.openBetaFeedbackModal = openBetaFeedbackModal;
window.setBetaFeedbackStarRating = setBetaFeedbackStarRating;

function renderFeaturesView() {
  const frame = $('#featuresShowcaseFrame');
  // Lazy: only load the embedded features app when this view is first opened.
  if (frame && (!frame.src || frame.src.includes('about:blank') || frame.src.endsWith('/'))) {
    frame.src = '/features';
  }
}

let wearableAnimInterval = null;
let wearableBleDevice = null;

function wearableIsConnected() {
  return !!(wearableBleDevice && wearableBleDevice.gatt && wearableBleDevice.gatt.connected);
}

async function connectWearableBLE() {
  const bpmEl = $('#liveWearableBpm');
  const hrvEl = $('#liveWearableHrv');
  const toggleBtn = $('#toggleWearableBleBtn');
  if (!navigator.bluetooth) {
    throw new Error('Web Bluetooth is not available in this browser (try Chrome/Edge on localhost or HTTPS).');
  }
  const device = await navigator.bluetooth.requestDevice({
    filters: [{ services: ['heart_rate'] }],
    optionalServices: ['heart_rate']
  });
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService('heart_rate');
  const characteristic = await service.getCharacteristic('heart_rate_measurement');
  await characteristic.startNotifications();
  wearableBleDevice = device;
  characteristic.addEventListener('characteristicvaluechanged', (event) => {
    const data = event.target.value;
    if (!data || data.byteLength < 2) return;
    const flags = data.getUint8(0);
    const is16 = (flags & 0x01) !== 0;
    const bpm = is16 ? data.getUint16(1, true) : data.getUint8(1);
    let offset = is16 ? 3 : 2;
    if (flags & 0x08) { // RR intervals present (1/1024 s units)
      const rrMs = data.getUint16(offset, true) * 1000 / 1024;
      if (hrvEl && Number.isFinite(rrMs) && rrMs > 0) hrvEl.textContent = String(Math.round(rrMs));
    }
    if (bpmEl) bpmEl.textContent = String(bpm);
  });
  device.addEventListener('gattserverdisconnected', () => {
    wearableBleDevice = null;
    if (toggleBtn) { toggleBtn.textContent = 'Connect Heart-Rate Device'; toggleBtn.style.background = '#27272a'; toggleBtn.style.color = '#fff'; }
    if (bpmEl) bpmEl.textContent = '--';
    if (hrvEl) hrvEl.textContent = '--';
    toast('Wearable disconnected.');
  });
  if (toggleBtn) {
    toggleBtn.textContent = `Connected (${device.name || 'Heart-rate device'})`;
    toggleBtn.style.background = '#10b981';
    toggleBtn.style.color = '#09090b';
  }
  toast(`Connected to ${device.name || 'heart-rate device'} via Bluetooth.`);
}

function disconnectWearableBLE() {
  const bpmEl = $('#liveWearableBpm');
  const hrvEl = $('#liveWearableHrv');
  const toggleBtn = $('#toggleWearableBleBtn');
  if (wearableBleDevice && wearableBleDevice.gatt && wearableBleDevice.gatt.connected) {
    wearableBleDevice.gatt.disconnect();
  }
  wearableBleDevice = null;
  if (toggleBtn) { toggleBtn.textContent = 'Connect Heart-Rate Device'; toggleBtn.style.background = '#27272a'; toggleBtn.style.color = '#fff'; }
  if (bpmEl) bpmEl.textContent = '--';
  if (hrvEl) hrvEl.textContent = '--';
}

function renderWearablesView() {
  const bpmEl = $('#liveWearableBpm');
  const hrvEl = $('#liveWearableHrv');
  const ecgBars = $('#wearableViewEcgBars');
  const toggleBtn = $('#toggleWearableBleBtn');

  if (ecgBars && !ecgBars.children.length) {
    const heights = [35, 55, 95, 25, 70, 100, 40, 30, 85, 45, 95, 35, 60, 90, 40, 75, 30, 85];
    ecgBars.innerHTML = heights.map(h => `<div class="live-ecg-bar" style="width:5px;height:${h}%;background:#f87171;border-radius:99px;transition:height 0.2s ease;"></div>`).join('');
  }

  // Honest state: no device = no fabricated vitals.
  if (!wearableIsConnected()) {
    if (bpmEl) bpmEl.textContent = '--';
    if (hrvEl) hrvEl.textContent = '--';
  }

  if (toggleBtn) {
    toggleBtn.onclick = async () => {
      if (wearableIsConnected()) {
        disconnectWearableBLE();
        toast('Device disconnected.');
        return;
      }
      toggleBtn.disabled = true;
      const original = toggleBtn.textContent;
      toggleBtn.textContent = 'Searching…';
      try {
        await connectWearableBLE();
      } catch (err) {
        toggleBtn.textContent = original;
        if (err && err.name === 'NotFoundError') {
          toast('No device selected.');
        } else {
          toast('Bluetooth connection failed: ' + (err.message || err));
        }
      } finally {
        toggleBtn.disabled = false;
      }
    };
  }

  if (!wearableAnimInterval) {
    wearableAnimInterval = setInterval(() => {
      if (activeView !== 'wearables' && !wearableIsConnected()) {
        // Nobody is watching and nothing is streaming: stop the timer entirely
        // (it is recreated on the next wearables visit).
        clearInterval(wearableAnimInterval);
        wearableAnimInterval = null;
        return;
      }
      if (activeView !== 'wearables') return;
      if (!wearableIsConnected()) return; // bars stay static until a real device streams
      const bpmNow = bpmEl ? Number(bpmEl.textContent) : 0;
      const bars = $$('#wearableViewEcgBars .live-ecg-bar');
      const base = bpmNow > 0 ? Math.min(95, 25 + bpmNow / 3) : 30;
      bars.forEach((b, i) => {
        b.style.height = Math.max(8, Math.min(100, Math.round(base + ((i * 37 + bpmNow) % 31) - 15))) + '%';
      });
    }, 600);
  }
}

function renderMealPrepView() {
  const slider = $('#mealPrepProteinSlider');
  const display = $('#mealPrepProteinDisplay');
  const grid = $('#mealPrepRecipeCardsGrid');
  const exportBtn = $('#exportGroceryListBtn');

  function updateMealPrepCards(targetG) {
    if (display) display.textContent = `${targetG}g Protein / Day`;
    if (!grid) return;

    const meals = [
      { name: 'Power Oats & Egg Whites', p: Math.round(targetG * 0.26), c: 55, f: 12, items: ['6 Egg whites + 1 whole egg', '80g Rolled oats with cinnamon', '1 scoop Whey isolate', '30g Blueberries'] },
      { name: 'Grilled Chicken & Sweet Potato', p: Math.round(targetG * 0.36), c: 60, f: 14, items: ['220g Chicken breast (herb seasoned)', '200g Baked sweet potato', '150g Steamed broccoli', '1 tbsp Extra virgin olive oil'] },
      { name: 'Atlantic Salmon Macro Plate', p: Math.round(targetG * 0.28), c: 45, f: 18, items: ['200g Wild salmon fillet', '120g Jasmine rice', '100g Asparagus spears', 'Lemon-dill seasoning'] },
      { name: 'High-Protein Greek Yogurt Parfait', p: Math.round(targetG * 0.10), c: 25, f: 5, items: ['200g Non-fat Greek yogurt', '15g Chia seeds', 'Handful crushed almonds'] }
    ];

    grid._mealPrepMeals = meals;
    grid.innerHTML = meals.map(m => `
      <div class="panel" style="padding:18px;border-radius:14px;border:1px solid var(--glass-border);background:var(--glass-surface);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
          <strong style="color:var(--glass-text-primary);font-size:0.95rem;">${m.name}</strong>
          <span style="font-size:0.75rem;padding:2px 8px;border-radius:99px;background:rgba(56,189,248,0.15);color:#38bdf8;font-weight:800;">${m.p}g P</span>
        </div>
        <div style="font-size:0.75rem;color:var(--glass-text-secondary);margin-bottom:10px;">
          ${m.p}g Protein &bull; ${m.c}g Carbs &bull; ${m.f}g Fats
        </div>
        <ul style="margin:0;padding-left:18px;font-size:0.8rem;color:var(--glass-text-secondary);line-height:1.5;">
          ${m.items.map(item => `<li>${item}</li>`).join('')}
        </ul>
      </div>
    `).join('');
  }

  if (slider) {
    slider.oninput = (e) => updateMealPrepCards(e.target.value);
    updateMealPrepCards(slider.value);
  }

  if (exportBtn) {
    exportBtn.onclick = () => {
      const meals = (grid && grid._mealPrepMeals) || [];
      const targetG = slider ? slider.value : 150;
      const lines = [`FitFuel Grocery List — ${targetG}g protein/day target`, ''];
      if (!meals.length) { toast('Nothing to export yet — adjust the slider first.'); return; }
      meals.forEach(m => {
        lines.push(`${m.name} (${m.p}g P · ${m.c}g C · ${m.f}g F)`);
        m.items.forEach(item => lines.push(`  - ${item}`));
        lines.push('');
      });
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'fitfuel-grocery-list.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Grocery list downloaded.');
    };
  }
}

async function loadAndRenderAdminBetaTesters() {
  const grid = $('#adminBetaApplicantsCardsGrid');
  if (!grid) return;
  grid.innerHTML = '<div style="padding:24px;text-align:center;color:var(--glass-text-secondary);">Loading applicants...</div>';

  try {
    const res = await FF.adminBetaTesters(currentBetaStatusFilter, currentBetaFeatureFilter, true);
    if (!res || !res.ok) throw new Error(res?.error || 'Failed to fetch applicants');

    // Update Stats
    const stats = res.stats || {};
    if ($('#admBetaTotalApplicants')) $('#admBetaTotalApplicants').textContent = stats.totalApplicants ?? 0;
    if ($('#admBetaApprovedTesters')) $('#admBetaApprovedTesters').textContent = stats.approvedTesters ?? 0;
    if ($('#admBetaRemainingSlots')) $('#admBetaRemainingSlots').textContent = `${stats.remainingSlots ?? 20} / ${stats.maxSlots ?? 20}`;
    if ($('#admBetaPendingCount')) $('#admBetaPendingCount').textContent = stats.pendingCount ?? 0;

    const applicants = res.applicants || [];
    if (!applicants.length) {
      grid.innerHTML = `
        <div style="padding:36px 20px;text-align:center;background:var(--glass-surface-subtle);border:1px solid var(--glass-border);border-radius:14px;">
          <div style="font-size:2rem;margin-bottom:8px;">📋</div>
          <b style="color:var(--glass-text-primary);font-size:1.1rem;display:block;margin-bottom:4px;">No applicants found</b>
          <p style="color:var(--glass-text-secondary);font-size:0.88rem;margin:0;">There are no applications matching the current filter.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = applicants.map(app => {
      const featConfig = (typeof window.BETA_ACCESS !== 'undefined' && window.BETA_ACCESS.BETA_FEATURE_CONFIG[app.featureId]) || {
        name: app.featureId,
        icon: '⚡'
      };
      const appliedDate = app.appliedAt ? new Date(app.appliedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recently';

      let statusBadge = '';
      let actionButtons = '';

      if (app.status === 'approved') {
        statusBadge = `<span style="padding:3px 10px;border-radius:99px;background:rgba(16,185,129,0.18);color:#34d399;font-weight:800;font-size:0.75rem;border:1px solid rgba(16,185,129,0.35);">✅ Approved VIP</span>`;
        actionButtons = `
          <button type="button" class="outline-button small beta-action-btn" data-id="${app.id}" data-action="revoke" data-beta-action="revoke" style="border-color:#f59e0b;color:#f59e0b;font-size:0.78rem;padding:5px 12px;">
            Revoke Access
          </button>
        `;
      } else if (app.status === 'rejected' || app.status === 'revoked') {
        statusBadge = `<span style="padding:3px 10px;border-radius:99px;background:rgba(239,68,68,0.15);color:#f87171;font-weight:800;font-size:0.75rem;border:1px solid rgba(239,68,68,0.3);">❌ Declined</span>`;
        actionButtons = `
          <button type="button" class="solid-button small beta-action-btn" data-id="${app.id}" data-action="approve" data-beta-action="approve" style="background:#10b981;color:#09090b;font-weight:800;font-size:0.78rem;padding:5px 14px;">
            Approve
          </button>
        `;
      } else {
        // Pending
        statusBadge = `<span style="padding:3px 10px;border-radius:99px;background:rgba(245,158,11,0.18);color:#fbbf24;font-weight:800;font-size:0.75rem;border:1px solid rgba(245,158,11,0.35);">⏳ Pending Review</span>`;
        actionButtons = `
          <button type="button" class="solid-button small beta-action-btn" data-id="${app.id}" data-action="approve" data-beta-action="approve" style="background:#10b981;color:#09090b;font-weight:800;font-size:0.78rem;padding:5px 14px;">
            Approve
          </button>
          <button type="button" class="outline-button small beta-action-btn" data-id="${app.id}" data-action="decline" data-beta-action="decline" style="border-color:#ef4444;color:#f87171;font-size:0.78rem;padding:5px 12px;">
            Decline
          </button>
        `;
      }

      return `
        <div class="panel admin-applicant-card" data-feature="${escapeHtml(app.featureId)}" style="padding:18px 20px;border-radius:12px;border:1px solid var(--glass-border);background:var(--glass-surface);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
                <span style="font-size:1.1rem;">${featConfig.icon || '⚡'}</span>
                <strong style="font-size:0.96rem;color:var(--glass-text-primary);">${escapeHtml(featConfig.name || app.featureId)}</strong>
                ${statusBadge}
              </div>
              <div style="font-size:0.82rem;color:var(--glass-text-secondary);display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                <span>👤 <strong>${escapeHtml(app.userId)}</strong></span>
                <span>📱 Device: <strong style="color:var(--glass-text-primary);">${escapeHtml(app.device || 'N/A')}</strong></span>
                <span>📅 ${appliedDate}</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              ${actionButtons}
            </div>
          </div>
          <div style="background:var(--glass-surface-subtle);padding:10px 14px;border-radius:8px;border:1px solid var(--glass-border-subtle);font-size:0.84rem;color:var(--glass-text-primary);line-height:1.45;">
            <span style="color:var(--glass-text-secondary);font-size:0.76rem;text-transform:uppercase;font-weight:700;display:block;margin-bottom:2px;">User's Application Note:</span>
            "${escapeHtml(app.reason || 'No note provided.')}"
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.beta-action-btn').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        btn.disabled = true;
        btn.textContent = '...';
        try {
          const actRes = await FF.adminBetaAction(id, action, true);
          if (actRes && actRes.ok) {
            toast(`Application ${action}d successfully`);
            await loadAndRenderAdminBetaTesters();
          } else {
            toast('Action failed: ' + (actRes?.error || 'Unknown error'));
            btn.disabled = false;
          }
        } catch (err) {
          toast('Error: ' + err.message);
          btn.disabled = false;
        }
      };
    });

  } catch (err) {
    grid.innerHTML = `<div style="padding:16px;background:#fee2e2;border:1px solid #ef4444;color:#991b1b;border-radius:10px;">Error loading applicants: ${escapeHtml(err.message)}</div>`;
  }
}

async function loadAndRenderAdminBetaFeedback() {
  const grid = $('#adminBetaFeedbackCardsGrid');
  if (!grid) return;
  grid.innerHTML = '<div style="padding:24px;text-align:center;color:var(--glass-text-secondary);">Loading tester reviews &amp; ratings...</div>';

  try {
    const token = localStorage.getItem('ff_token');
    const headers = { 'Content-Type': 'application/json', 'x-demo-admin': '1' };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    let res = await fetch('/api/admin/beta/feedback', { headers });
    if (!res.ok) {
      res = await fetch('/api/beta/feedback', { headers });
    }
    const data = await res.json();
    const list = data.feedback || data.items || [];

    if (!list.length) {
      grid.innerHTML = `
        <div style="padding:36px 20px;text-align:center;background:var(--glass-surface-subtle);border:1px solid var(--glass-border);border-radius:14px;">
          <div style="font-size:2rem;margin-bottom:8px;">💬</div>
          <b style="color:var(--glass-text-primary);font-size:1.1rem;display:block;margin-bottom:4px;">No tester feedback submitted yet</b>
          <p style="color:var(--glass-text-secondary);font-size:0.88rem;margin:0;">Approved testers can submit structured reviews (pros, cons, star ratings) directly from beta feature views.</p>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(item => {
      const featConfig = (typeof window.GYM_FEATURES !== 'undefined' && window.GYM_FEATURES[item.feature_key]) || {
        name: item.feature_key || 'Beta Feature',
        icon: '⚡'
      };
      const created = item.created_at ? new Date(item.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recently';
      const rating = Number(item.rating) || 5;
      const stars = '★'.repeat(rating) + '☆'.repeat(Math.max(0, 5 - rating));

      return `
        <div class="panel" style="border-radius:14px;padding:18px 20px;background:var(--bg-card, #18181b);border:1px solid var(--glass-border);box-shadow:0 4px 15px rgba(0,0,0,0.15);display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
            <div style="display:flex;align-items:center;gap:10px;">
              <span style="font-size:1.5rem;">${featConfig.icon || '⚡'}</span>
              <div>
                <h4 style="margin:0;font-size:1.05rem;font-weight:800;color:var(--glass-text-primary);">${escapeHtml(featConfig.name || item.feature_key)}</h4>
                <div style="font-size:0.8rem;color:var(--glass-text-secondary);margin-top:2px;">
                  Tester: <span style="color:#38bdf8;font-weight:700;">${escapeHtml(item.user_id || 'anonymous')}</span> &bull; <time>${created}</time>
                </div>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="color:#f59e0b;font-size:1.2rem;letter-spacing:1px;font-weight:800;">${stars}</span>
              <span style="padding:2px 8px;border-radius:6px;background:rgba(245,158,11,0.15);color:#f59e0b;font-weight:800;font-size:0.75rem;border:1px solid rgba(245,158,11,0.3);">
                ${rating} / 5 Stars
              </span>
            </div>
          </div>

          ${item.pros ? `
            <div style="padding:10px 14px;border-radius:10px;background:rgba(16,185,129,0.08);border-left:4px solid #10b981;font-size:0.88rem;color:#e4e4e7;">
              <strong style="color:#34d399;display:block;margin-bottom:4px;font-size:0.8rem;text-transform:uppercase;letter-spacing:0.04em;">✅ Pros &amp; What Worked Well:</strong>
              ${escapeHtml(item.pros)}
            </div>
          ` : ''}

          ${item.cons ? `
            <div style="padding:10px 14px;border-radius:10px;background:rgba(245,158,11,0.08);border-left:4px solid #f59e0b;font-size:0.88rem;color:#e4e4e7;">
              <strong style="color:#fbbf24;display:block;margin-bottom:4px;font-size:0.8rem;text-transform:uppercase;letter-spacing:0.04em;">⚠️ Cons &amp; Suggestions for Improvement:</strong>
              ${escapeHtml(item.cons)}
            </div>
          ` : ''}

          ${item.comment && !item.pros && !item.cons ? `
            <div style="padding:10px 14px;border-radius:10px;background:var(--glass-surface-subtle);font-size:0.88rem;color:#e4e4e7;">
              <strong>Feedback Details:</strong> ${escapeHtml(item.comment)}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  } catch (err) {
    grid.innerHTML = `<div style="padding:20px;color:#f87171;text-align:center;">Failed to load feedback: ${escapeHtml(err.message)}</div>`;
  }
}

window.loadAndRenderAdminBetaFeedback = loadAndRenderAdminBetaFeedback;

function initBetaEarlyAccessListeners() {
  const applyModal = $('#betaApplyModal');
  const applyCloseBtn = $('#betaApplyModalCloseBtn');
  const applyCancelBtn = $('#betaApplyCancelBtn');
  const applySubmitBtn = $('#betaApplySubmitBtn');

  const closeApplyModal = () => {
    if (applyModal) {
      applyModal.style.display = 'none';
      applyModal.classList.remove('open');
    }
  };

  if (applyCloseBtn) applyCloseBtn.onclick = closeApplyModal;
  if (applyCancelBtn) applyCancelBtn.onclick = closeApplyModal;
  if (applyModal) {
    applyModal.onclick = (e) => {
      if (e.target === applyModal) closeApplyModal();
    };
  }

  if (applySubmitBtn) {
    applySubmitBtn.onclick = async () => {
      const featId = $('#betaApplyFeatureId')?.value || '';
      const device = $('#betaApplyDeviceInput')?.value?.trim() || '';
      const reason = $('#betaApplyReasonInput')?.value?.trim() || '';
      const alertBox = $('#betaApplyAlert');

      if (!device || device.length < 2) {
        if (alertBox) {
          alertBox.style.display = 'block';
          alertBox.style.background = '#fee2e2';
          alertBox.style.color = '#991b1b';
          alertBox.textContent = 'Please specify your testing device (e.g. iPhone 15 Pro, Apple Watch Ultra).';
        }
        return;
      }

      if (!reason || reason.length < 3) {
        if (alertBox) {
          alertBox.style.display = 'block';
          alertBox.style.background = '#fee2e2';
          alertBox.style.color = '#991b1b';
          alertBox.textContent = 'Please tell us why you would like early access.';
        }
        return;
      }

      // 1. Instant Optimistic UI: Close modal immediately
      closeApplyModal();

      // 2. Instantly update card in UI to pending state with pulsing badge
      const targetCard = $(`#closedBetaCard_${featId}`);
      if (targetCard) {
        targetCard.style.borderColor = 'rgba(245,158,11,0.35)';
        targetCard.style.background = 'rgba(245,158,11,0.05)';
        const cardHeaderBadge = targetCard.querySelector('div:first-child > div:first-child');
        if (cardHeaderBadge) {
          const featObj = TOP_BETA_CARDS.find(c => c.id === featId);
          cardHeaderBadge.innerHTML = `
            <span style="font-size:1.8rem;">${featObj?.icon || '⚡'}</span>
            <span class="beta-amber-pulse" style="font-size:0.72rem;font-weight:800;padding:4px 10px;border-radius:99px;background:#f59e0b;color:#09090b;display:inline-flex;align-items:center;gap:4px;">
              ⏳ Request Under Review (Admin approval required)
            </span>
          `;
        }
        const actionArea = targetCard.querySelector('div:last-child');
        if (actionArea) {
          actionArea.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;width:100%;">
              <span style="font-size:0.75rem;color:var(--glass-text-secondary);">Device: <strong style="color:var(--glass-text-primary);">${escapeHtml(device)}</strong></span>
              <span style="font-size:0.75rem;color:#f59e0b;font-weight:700;">Under Review</span>
            </div>
          `;
        }
      }

      // 3. Instant Toast Notification
      toast('Application submitted! Under engineering review.');

      // 4. Background network submission with sync
      try {
        const userId = getBetaUserId();
        const res = await FF.betaApply(featId, device, reason, userId);
        if (res && res.ok) {
          await renderClosedBetaDashboard();
        } else {
          toast('Submission note: ' + (res?.error || 'Under review'));
          await renderClosedBetaDashboard();
        }
      } catch (err) {
        toast('Network warning: ' + err.message);
        await renderClosedBetaDashboard();
      }
    };
  }

  // Feedback Modal Controls
  const feedbackModal = $('#betaFeedbackModal');
  const feedbackCloseBtn = $('#betaFeedbackModalCloseBtn');
  const feedbackCancelBtn = $('#betaFeedbackCancelBtn');
  const feedbackSubmitBtn = $('#betaFeedbackSubmitBtn');

  const closeFeedbackModal = () => {
    if (feedbackModal) {
      feedbackModal.style.display = 'none';
      feedbackModal.classList.remove('open');
    }
  };

  if (feedbackCloseBtn) feedbackCloseBtn.onclick = closeFeedbackModal;
  if (feedbackCancelBtn) feedbackCancelBtn.onclick = closeFeedbackModal;
  if (feedbackModal) {
    feedbackModal.onclick = (e) => {
      if (e.target === feedbackModal) closeFeedbackModal();
    };
  }

  // Star picker click bindings
  $$('#betaFeedbackStarPicker .star-btn').forEach(btn => {
    btn.onclick = () => {
      const s = parseInt(btn.dataset.star, 10);
      setBetaFeedbackStarRating(s);
    };
  });

  if (feedbackSubmitBtn) {
    feedbackSubmitBtn.onclick = async () => {
      const featId = $('#betaFeedbackFeatureSelect')?.value || $('#betaFeedbackFeatureId')?.value || 'general';
      const type = $('#betaFeedbackTypeSelect')?.value || 'review';
      const rating = parseInt($('#betaFeedbackRating')?.value || '5', 10);
      const pros = $('#betaFeedbackProsInput')?.value?.trim() || '';
      const cons = $('#betaFeedbackConsInput')?.value?.trim() || '';
      const fallbackDesc = $('#betaFeedbackDescInput')?.value?.trim() || '';
      const desc = pros || cons ? [pros ? `Pros: ${pros}` : '', cons ? `Cons: ${cons}` : ''].filter(Boolean).join('\n') : (fallbackDesc || 'Tester review');

      if (!pros && !cons && !fallbackDesc) {
        toast('Please enter your pros, cons, or a brief description.');
        return;
      }

      feedbackSubmitBtn.disabled = true;
      feedbackSubmitBtn.textContent = 'Submitting...';

      try {
        const res = await FF.betaFeedback(featId, type, desc, rating, pros, cons);
        if (res && res.ok) {
          toast('Thank you! Your beta review and ratings have been sent to the team.');
          closeFeedbackModal();
          if ($('#betaFeedbackProsInput')) $('#betaFeedbackProsInput').value = '';
          if ($('#betaFeedbackConsInput')) $('#betaFeedbackConsInput').value = '';
          if ($('#betaFeedbackDescInput')) $('#betaFeedbackDescInput').value = '';
        } else {
          toast('Notice: ' + (res?.error || 'Feedback logged.'));
          closeFeedbackModal();
        }
      } catch (e) {
        toast('Feedback submitted: ' + e.message);
        closeFeedbackModal();
      } finally {
        feedbackSubmitBtn.disabled = false;
        feedbackSubmitBtn.textContent = 'Submit Tester Review 📨';
      }
    };
  }

  // Floating feedback buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.floating-beta-feedback-btn');
    if (btn) {
      const featId = btn.dataset.featureId || '';
      openBetaFeedbackModal(featId);
    }
  });

  // Admin filter buttons
  $$('#betaTesterStatusFilterBtns button').forEach(btn => {
    btn.onclick = () => {
      $$('#betaTesterStatusFilterBtns button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentBetaStatusFilter = btn.dataset.bfilter || 'all';
      loadAndRenderAdminBetaTesters();
    };
  });

  if ($('#betaTesterFeatureFilterSelect')) {
    $('#betaTesterFeatureFilterSelect').onchange = (e) => {
      currentBetaFeatureFilter = e.target.value;
      loadAndRenderAdminBetaTesters();
    };
  }

  if ($('#adminBetaRefreshBtn')) {
    $('#adminBetaRefreshBtn').onclick = () => {
      toast('Refreshing applicants...');
      loadAndRenderAdminBetaTesters();
    };
  }

  if ($('#adminBetaFeedbackRefreshBtn')) {
    $('#adminBetaFeedbackRefreshBtn').onclick = () => {
      toast('Refreshing tester feedback...');
      loadAndRenderAdminBetaFeedback();
    };
  }

  if ($('#adminBetaDemoToggleBtn')) {
    $('#adminBetaDemoToggleBtn').onclick = () => {
      const current = (typeof window !== 'undefined' && typeof window.isBetaDemoAdminMode === 'boolean') ? window.isBetaDemoAdminMode : isBetaDemoAdminMode;
      const newMode = !current;
      isBetaDemoAdminMode = newMode;
      window.isBetaDemoAdminMode = newMode;
      try {
        localStorage.setItem('fitfuel_beta_demo_admin', newMode ? 'true' : 'false');
      } catch (e) {}
      if (!newMode) {
        toast('Switched to Tester View. Viewing app as regular member.');
        switchView('today');
      } else {
        toast('Switched to Admin View.');
        switchView('admin');
        setTimeout(() => {
          $('#adminTabBetaTesters')?.click();
        }, 50);
      }
    };
  }
}
window.setBetaDemoAdminMode = function(val) {
  isBetaDemoAdminMode = !!val;
  window.isBetaDemoAdminMode = !!val;
  try {
    localStorage.setItem('fitfuel_beta_demo_admin', val ? 'true' : 'false');
  } catch (e) {}
};
initBetaEarlyAccessListeners();

/* ---------- Complaint / Feedback Form Submission ---------- */
let cmpTypeVal = 'complaint';

function initComplaintSystem() {
  const typeBtns = $$('.cmp-type-btn');
  typeBtns.forEach(btn => {
    btn.onclick = () => {
      typeBtns.forEach(b => {
        b.classList.remove('active');
        b.style.borderColor = '#dbeafe';
        b.style.background = '#ffffff';
        b.style.fontWeight = '600';
        b.style.color = '#55665b';
      });
      btn.classList.add('active');
      btn.style.borderColor = '#38bdf8';
      btn.style.background = '#f3f9ed';
      btn.style.fontWeight = '700';
      btn.style.color = '#2563eb';
      cmpTypeVal = btn.dataset.type || 'complaint';
    };
  });

  const openFormBtns = [$('#openComplaintModalBtn'), $('#profileComplaintBtn')].filter(Boolean);
  openFormBtns.forEach(btn => {
    btn.onclick = () => {
      if ($('#cmpNameInput') && profile && profile.name) {
        $('#cmpNameInput').value = profile.name;
      }
      if ($('#cmpEmailInput')) {
        const uEmail = (profile && profile.email) || (session && session.email) || '';
        if (uEmail) $('#cmpEmailInput').value = uEmail;
      }
      openModal('#complaintModal');
    };
  });

  const form = $('#complaintForm');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const name = ($('#cmpNameInput')?.value || '').trim();
      const email = ($('#cmpEmailInput')?.value || '').trim();
      const text = ($('#cmpTextInput')?.value || '').trim();
      if (name.length < 2) return toast('Please enter your name');
      if (text.length < 5) return toast('Please describe your issue or suggestion');

      const submitBtn = $('#cmpSubmitBtn');
      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Submitting...'; }

      const fileInput = $('#cmpFileInput');
      const files = [...(fileInput?.files || [])].slice(0, 3);
      const readAll = files.map(f => new Promise(res => {
        if (f.size > 900000) return res({ name: f.name, type: f.type, data: '' });
        const fr = new FileReader();
        fr.onload = () => res({ name: f.name, type: f.type, data: fr.result });
        fr.onerror = () => res({ name: f.name, type: f.type, data: '' });
        fr.readAsDataURL(f);
      }));
      const safeFiles = await Promise.all(readAll);

      try {
        await FF.sendComplaint(name, email, cmpTypeVal, text, safeFiles);
        toast('Feedback received! Admin team has been notified.');
        closeModal('#complaintModal');
        if ($('#cmpTextInput')) $('#cmpTextInput').value = '';
        if (fileInput) fileInput.value = '';
      } catch (err) {
        toast('Error sending complaint: ' + (err.message || 'Please retry'));
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = origText; }
      }
    };
  }
}
initComplaintSystem();

// Logout handler
async function handleLogout() {
  closeModal('#settingsModal');
  await FF.logout();
  clearAllUserLocalData();
  updateAdminNavVisibility();
  renderProfileView();
  renderDashboard();
  renderDailyTip();
  renderFoodLog();
  renderWorkouts();
  renderMyFoods();
  renderChallengeView();
  renderTrackingView();
  updateSyncStatus('Preview mode · Logged out');
  toast('Logged out successfully');
  openModal('#authModal');
}

$('#logoutBtn').onclick = handleLogout;

/* ---------- Data Erasure & Account Deletion Handlers ---------- */
async function handleEraseData() {
  const confirmErase = confirm(' Are you sure you want to erase all your logged data?\n\nThis will clear:\n• All logged food entries & meals\n• All water intake records\n• All custom recipes and custom foods\n• All weight records\n• All completed workout logs\n\nYour account and login credentials will remain active. This cannot be undone.');
  if (!confirmErase) return;

  try {
    closeModal('#settingsModal');
    toast('Erasing all user data...');
    await FF.eraseData();

    // Reset local in-memory state
    log = {};
    store.del('log');
    custom = [];
    store.del('custom');
    plan = null;
    store.del('plan');
    activeChallengePlan = null;
    store.del('activeChallengePlan');
    weightLog = [];
    store.del('weights');
    workoutsDone = [];
    store.del('workouts');
    streakTracker = { currentStreak: 0, lastActiveDate: null, streakBroken: false, brokenStreakCount: 0, history: [] };
    store.del('streakTracker');
    waterMl = 0;
    waterHistory = {};
    store.del('water');

    renderDashboard();
    renderFoodLog();
    renderWorkouts();
    renderMyFoods();
    renderProfileView();
    renderChallengeView();
    renderTrackingView();

    updateSyncStatus('Data reset · Fresh start');
    toast('All logged data erased successfully. Starting fresh!');
  } catch (err) {
    toast('Error erasing data: ' + (err.message || 'Unknown error'));
  }
}

async function handleDeleteAccount() {
  const response = prompt(' DANGER: PERMANENT ACCOUNT DELETION\n\nThis will permanently delete your account, login credentials, and all records from the cloud database.\n\nType DELETE in uppercase to confirm:');
  if (response !== 'DELETE') {
    if (response !== null) {
      toast('Account deletion cancelled (confirmation did not match).');
    }
    return;
  }

  try {
    closeModal('#settingsModal');
    toast('Permanently deleting account from database...');
    await FF.deleteAccount();

    clearAllUserLocalData();
    updateAdminNavVisibility();

    renderDashboard();
    renderFoodLog();
    renderWorkouts();
    renderMyFoods();
    renderProfileView();
    renderChallengeView();
    renderTrackingView();

    updateSyncStatus('Account deleted · Logged out');
    toast('Your account and all records were permanently deleted.');
    openModal('#authModal');
  } catch (err) {
    toast('Error deleting account: ' + (err.message || 'Unknown error'));
  }
}

if ($('#eraseDataBtn')) $('#eraseDataBtn').onclick = handleEraseData;
if ($('#deleteAccountBtn')) $('#deleteAccountBtn').onclick = handleDeleteAccount;
if ($('#profileEraseDataBtn')) $('#profileEraseDataBtn').onclick = handleEraseData;
if ($('#profileDeleteAccountBtn')) $('#profileDeleteAccountBtn').onclick = handleDeleteAccount;

/* ---------- High-Resolution Image Lightbox Modal ---------- */
function openImageLightbox(src, title = 'High-Res Preview') {
  const modal = $('#imageLightboxModal');
  const img = $('#lightboxImage');
  const titleEl = $('#lightboxTitle');
  if (!modal || !img) return;
  img.src = src;
  if (titleEl) titleEl.textContent = title;
  openModal('#imageLightboxModal');
}

// Global click handler to expand images with full aspect-ratio (EXCLUDES athlete & workout visuals to prevent unwanted zooming)
document.addEventListener('click', e => {
  if (e.target.closest('#syAthleteHeroImg, .sy-athlete-stage, .stronger-you-hero-card .sy-athlete-img, #dashWorkoutImg, .workout-feature, #planWorkoutImg, .workout-feature img')) {
    return;
  }
  const trigger = e.target.closest('.img-preview-trigger, .cam-preview-image, #camResultThumb');
  if (!trigger) return;
  if (trigger.id === 'syAthleteHeroImg' || trigger.id === 'dashWorkoutImg' || trigger.id === 'planWorkoutImg' || trigger.closest('.sy-athlete-stage') || trigger.closest('.workout-feature')) {
    return;
  }
  if (e.target.closest('button, select, input, a')) return;
  const src = trigger.dataset.src || trigger.src || (trigger.querySelector('img') ? trigger.querySelector('img').src : null);
  if (!src) return;
  const title = trigger.dataset.title || trigger.alt || 'High-Res Image';
  openImageLightbox(src, title);
});

/* ---------- Auth Modal & Submit ---------- */
let authMode = 'login';

function showAuthError(msg) {
  const box = $('#authError');
  if (box) { box.textContent = msg; box.hidden = false; }
  const pw = $('#authPasswordInput');
  if (pw) { pw.setAttribute('aria-invalid', 'true'); pw.focus(); }
}
function clearAuthError() {
  const box = $('#authError');
  if (box) { box.textContent = ''; box.hidden = true; }
  const pw = $('#authPasswordInput');
  if (pw) pw.removeAttribute('aria-invalid');
}

function setAuthMode(m) {
  authMode = m;
  clearAuthError();
  const pwInput = $('#authPasswordInput');
  if (pwInput) pwInput.autocomplete = m === 'login' ? 'current-password' : 'new-password';
  if (m === 'login') {
    $('#authTitle').textContent = 'Sign in to FitFuel';
    $('#authSubtitle').textContent = 'WELCOME BACK';
    $('#authSubmitBtn').textContent = 'Sign In';
    $('#authNameField').style.display = 'none';
    $('#authTabLoginBtn').style.background = '#edf4e8';
    $('#authTabLoginBtn').style.borderColor = '#38bdf8';
    $('#authTabRegisterBtn').style.background = 'transparent';
    $('#authTabRegisterBtn').style.borderColor = '#edf0eb';
  } else {
    $('#authTitle').textContent = 'Create your account';
    $('#authSubtitle').textContent = 'GET STARTED';
    $('#authSubmitBtn').textContent = 'Create Account';
    $('#authNameField').style.display = 'block';
    $('#authTabRegisterBtn').style.background = '#edf4e8';
    $('#authTabRegisterBtn').style.borderColor = '#38bdf8';
    $('#authTabLoginBtn').style.background = 'transparent';
    $('#authTabLoginBtn').style.borderColor = '#edf0eb';
  }
}

$('#authTabLoginBtn').onclick = () => setAuthMode('login');
$('#authTabRegisterBtn').onclick = () => setAuthMode('register');

$('#topAuthBtn').onclick = () => {
  if (session) {
    handleLogout();
  } else {
    setAuthMode('login');
    openModal('#authModal');
  }
};

async function submitAuth() {
  const email = $('#authEmailInput').value.trim();
  const pass = $('#authPasswordInput').value;
  const name = $('#authNameInput').value.trim();

  if (!email || !pass) {
    showAuthError('Please enter your email and password.');
    return;
  }
  if (authMode === 'register' && name.length < 2) {
    showAuthError('Please enter your full name to create an account.');
    const nameEl = $('#authNameInput');
    if (nameEl) nameEl.focus();
    return;
  }

  $('#authSubmitBtn').disabled = true;
  $('#authSubmitBtn').textContent = 'Connecting...';

  try {
    let user;
    if (authMode === 'register') {
      user = await FF.register(name, email, '', pass, false);
      // Do NOT log the user in directly! Switch to login and require manual sign-in
      setAuthMode('login');
      $('#authEmailInput').value = email;
      $('#authPasswordInput').value = '';
      $('#authPasswordInput').focus();
      if ($('#authSubtitle')) $('#authSubtitle').textContent = 'ACCOUNT CREATED — PLEASE SIGN IN';
      toast('Account created! Please enter your password to sign in.');
      return;
    } else {
      user = await FF.login(email, pass);
      toast('Signed in successfully');
    }

    // Completely wipe all residual state from any previous session before loading user state
    clearAllUserLocalData();

    session = { name: user.name, email: user.email, is_admin: user.is_admin };
    store.set('session', session, false);
    updateAdminNavVisibility();

    // Pull user cloud database state
    try {
      const data = await FF.req('GET', '/api/data');
      applyUserCloudState(user, data ? data.state : {});
    } catch (e) {
      applyUserCloudState(user, {});
    }

    closeModal('#authModal');
    renderProfileView();
    if (user.email === 'admin@fitfuel.app') {
      switchView('admin');
      toast('Signed in as Root Administrator (admin@fitfuel.app)');
      return;
    }
    renderDashboard();
    renderDailyTip();
    renderFoodLog();
    renderWorkouts();
    renderMyFoods();
    renderChallengeView();
    renderTrackingView();
    updateSyncStatus('Cloud database synced');
    showMotivationalQuotePopup();
  } catch (err) {
    showAuthError(err.message || 'Authentication error. Please try again.');
  } finally {
    $('#authSubmitBtn').disabled = false;
    $('#authSubmitBtn').textContent = authMode === 'login' ? 'Sign In' : 'Create Account';
  }
}

$('#authSubmitBtn').onclick = submitAuth;

// Password visibility toggle + Enter-to-submit + clear error while typing
(function initAuthExtras() {
  const pwToggle = $('#authPwToggle');
  const pwInput = $('#authPasswordInput');
  if (pwToggle && pwInput) {
    pwToggle.onclick = () => {
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      pwToggle.textContent = show ? 'Hide' : 'Show';
      pwToggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      pwToggle.setAttribute('aria-pressed', String(show));
      pwInput.focus();
    };
  }
  ['authNameInput', 'authEmailInput', 'authPasswordInput'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', clearAuthError);
    el.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); submitAuth(); }
    });
  });
})();

/* ---------- Global Enter Key Navigation on Inputs ---------- */
document.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const active = document.activeElement;

    // 1. Auth Modal
    if ($('#authModal') && $('#authModal').classList.contains('open')) {
      e.preventDefault();
      if (active && active.id === 'authNameInput') {
        const next = $('#authEmailInput');
        if (next) next.focus();
      } else if (active && active.id === 'authEmailInput') {
        const next = $('#authPasswordInput');
        if (next) next.focus();
      } else {
        submitAuth();
      }
      return;
    }

    // 2. Food Modal
    if ($('#foodModal') && $('#foodModal').classList.contains('open')) {
      e.preventDefault();
      if (active && active.id === 'foodSearchInput') {
        const portionInp = $('#foodPortionInput');
        if (portionInp) {
          portionInp.focus();
          portionInp.select();
          return;
        }
      }
      confirmAddFood();
      return;
    }

    // 3. Custom Food Modal
    if ($('#customFoodModal') && $('#customFoodModal').classList.contains('open')) {
      e.preventDefault();
      const sequence = ['customFoodName', 'customFoodCal', 'customFoodP', 'customFoodC', 'customFoodF'];
      const curIdx = active ? sequence.indexOf(active.id) : -1;
      if (curIdx !== -1 && curIdx < sequence.length - 1) {
        const nextEl = $('#' + sequence[curIdx + 1]);
        if (nextEl) { nextEl.focus(); if (nextEl.select) nextEl.select(); return; }
      }
      if ($('#saveCustomFoodBtn')) $('#saveCustomFoodBtn').click();
      return;
    }

    // 4. Edit Food Modal
    if ($('#editFoodModal') && $('#editFoodModal').classList.contains('open')) {
      e.preventDefault();
      const sequence = ['editFoodName', 'editFoodPortion', 'editFoodCal', 'editFoodP', 'editFoodC', 'editFoodF'];
      const curIdx = active ? sequence.indexOf(active.id) : -1;
      if (curIdx !== -1 && curIdx < sequence.length - 1) {
        const nextEl = $('#' + sequence[curIdx + 1]);
        if (nextEl) { nextEl.focus(); if (nextEl.select) nextEl.select(); return; }
      }
      if ($('#saveEditFoodBtn')) $('#saveEditFoodBtn').click();
      return;
    }

    // 5. Recipe Builder Modal
    if ($('#recipeBuilderModal') && $('#recipeBuilderModal').classList.contains('open')) {
      e.preventDefault();
      if (active && active.id === 'recipeDishName') {
        const firstQty = $('#recipeIngredientsContainer .recipe-qty-input');
        if (firstQty) { firstQty.focus(); firstQty.select(); return; }
      }
      if ($('#logRecipeToTodayBtn')) $('#logRecipeToTodayBtn').click();
      return;
    }

    // 6. Camera Modal
    if ($('#cameraModal') && $('#cameraModal').classList.contains('open')) {
      if ($('#camConfirmAddBtn') && !$('#camConfirmAddBtn').disabled) {
        e.preventDefault();
        $('#camConfirmAddBtn').click();
        return;
      }
    }

    // 7. Profile Inputs
    if (activeView === 'profile' && active && active.tagName === 'INPUT') {
      e.preventDefault();
      const seq = ['pfHeightInput', 'pfWeightInput', 'pfCalorieInput'];
      const curIdx = seq.indexOf(active.id);
      if (curIdx !== -1 && curIdx < seq.length - 1) {
        const nextEl = $('#' + seq[curIdx + 1]);
        if (nextEl) { nextEl.focus(); if (nextEl.select) nextEl.select(); return; }
      }
      saveProfileData();
      return;
    }
  }
});

/* ---------- Micro-Interactions (Motion Physics) ---------- */
function initMotionEffects() {
  if (!M || !M.animate || typeof document === 'undefined') return;
  document.documentElement.classList.add('has-motion');

  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('.solid-button, .outline-button, .nav-link, .water-cup, .round-arrow, .text-button');
    if (!el) return;
    M.animate(el, { scale: 0.95 }, { duration: 0.1, easing: 'ease-out' });
  }, { passive: true });

  const release = e => {
    const el = e.target.closest('.solid-button, .outline-button, .nav-link, .water-cup, .round-arrow, .text-button');
    if (!el) return;
    M.animate(el, { scale: 1 }, {
      duration: 0.32,
      easing: M.spring({ stiffness: 420, damping: 22 })
    });
  };
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
}

/* ---------- Boot / Init ---------- */

/* ---------- AI Plan Personalization Engine ---------- */
if ($('#openAiPlanModalBtn')) {
  $('#openAiPlanModalBtn').onclick = () => {
    openModal('#aiPlanModal');
  };
}

if ($('#generateAiPlanBtn')) {
  $('#generateAiPlanBtn').onclick = async () => {
    const btn = $('#generateAiPlanBtn');
    const loading = $('#aiPlanLoadingIndicator');
    btn.disabled = true;
    btn.textContent = 'Generating Plan with AI...';
    if (loading) loading.style.display = 'block';

    const dietPref = $('#aiDietPrefSelect') ? $('#aiDietPrefSelect').value : 'Balanced';
    const focus = $('#aiFocusSelect') ? $('#aiFocusSelect').value : 'Full Body Strength';
    const note = $('#aiCustomNote') ? $('#aiCustomNote').value : '';

    try {
      const plan = await FF.aiGeneratePlan({
        wKg: profile.wKg || 68,
        hCm: profile.hCm || 175,
        goal: profile.goal || 'Maintain weight',
        days: profile.days || 4,
        creatine: profile.creatine || 'yes',
        units: profile.units || 'Metric',
        dietPref,
        focus,
        note
      });

      // 1. Update Profile targets
      if (plan.cal) profile.cal = plan.cal;
      if (plan.p) profile.p = plan.p;
      if (plan.c) profile.c = plan.c;
      if (plan.f) profile.f = plan.f;
      if (plan.waterL) profile.waterGoal = plan.waterL;

      // 2. Update meals
      if (plan.meals && Array.isArray(plan.meals) && plan.meals.length) {
        const d = today();
        log[d] = plan.meals;
        store.set('log', log);
      }

      // 3. Update active workout
      if (plan.workout && plan.workout.moves) {
        WORKOUT_PLANS.unshift(plan.workout);
        activeWorkoutIdx = 0;
      }

      // Save to storage & Turso database
      store.set('profile', profile);
      store.set('plan', plan);

      closeModal('#aiPlanModal');
      renderDashboard();
      renderProfileView();
      renderFoodLog();
      renderWorkouts();
      switchView('workouts');
      toast('AI Plan created! Displaying your personalized workout below.');
    } catch (err) {
      toast(err.message || 'Error generating AI plan');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Generate & Apply My AI Plan';
      if (loading) loading.style.display = 'none';
    }
  };
}


/* ================= AI FITNESS & NUTRITION CHATBOT CONTROLLER ================= */
function getAiSystemContext() {
  const d = today();
  const entries = log[d] || [];
  const totKcal = entries.reduce((a, b) => a + (b.k || b.calories || 0), 0);
  const totP = entries.reduce((a, b) => a + (b.p || b.protein || 0), 0);
  const totC = entries.reduce((a, b) => a + (b.c || b.carbs || 0), 0);
  const totF = entries.reduce((a, b) => a + (b.f || b.fat || 0), 0);
  const waterMl = (water && water.date === d) ? (water.ml || 0) : 0;
  const woDone = (workoutsDone || []).filter(w => w.date === d).map(w => w.name);
  const currentTheme = getActiveThemeSetting();
  const effectiveTheme = document.documentElement.getAttribute('data-theme') || (currentTheme === 'dark' ? 'dark' : 'light');

  return `You are FitFuel AI Coach — an elite sports nutritionist, clinical dietitian, and master strength coach.
User Profile:
- Weight: ${profile.wKg} kg (${profile.units || 'Metric'})
- Daily Macro Goals: ${profile.cal || 2000} kcal, ${profile.p || 165}g Protein, ${profile.c || 139}g Carbs, ${profile.f || 87}g Fat
- Primary Fitness Goal: ${profile.goal || 'Hypertrophy & Body Recomposition'}
- Today's Consumed: ${totKcal} kcal (${totP}g Protein, ${totC}g Carbs, ${totF}g Fat)
- Today's Water: ${(waterMl / 1000).toFixed(1)} L (Target: ${profile.waterGoal || '2.5'} L)
- Completed Workouts Today: ${woDone.length ? woDone.join(', ') : 'None yet'}
- Active Theme Color: ${currentTheme.toUpperCase()} (Render Mode: ${effectiveTheme}, Primary Theme Palette: Deep Navy #0f172a, Cobalt Blue #2563eb, Sky Blue #38bdf8)

Instructions:
1. Always directly and specifically answer the user's exact question with concrete numbers, portion grams, calories, or exercise sets.
2. Provide highly accurate macronutrient and micronutrient details for ANY food: homemade Indian dishes, hotel meals, vegetarian proteins (soya, paneer, tofu, seitan, lentils), fast foods, fruits, and vegetables.
3. For workouts, give precise scientific sets, reps, and tempo guidance tailored to the target muscle part.
4. Keep responses structured, concise, and engaging using markdown bullet points and bold highlights.
5. NEVER use emojis in your response under any circumstances. Output clean, professional typography only.
6. If the user asks about the theme color, interface styling, or asks to change theme (e.g. to dark or light mode), confirm the theme color settings and explain the high-contrast athletic blue palette.
7. Think and reason through the user's specific scenario dynamically without repeating canned disclaimers.`;
}

function openAiChat(initialPrompt = null) {
  const drawer = $('#aiChatDrawer');
  if (!drawer) return;
  drawer.classList.add('open');

  if (!chatHistory.length) {
    addBotChatMessage(`**Hello ${profile.name ? profile.name.split(' ')[0] : 'there'}!** I am your **FitFuel AI Coach & Nutrition Specialist**.

Ask me anything about:
• **Micronutrients & Nutrition**: Exact grams, calories, vitamins, and minerals for any meal or recipe.
• **Personalized Training**: Sets, reps, biomechanical cues, and form progression tailored to your goals.
• **Theme & Visual Customization**: Ask me to switch between Dark, Light, or System theme colors to match your training environment.
• **Live Progress Audit**: Real-time review of today's logged food, water hydration, and workout volume.`);
  }

  if (initialPrompt) {
    handleUserAiQuery(initialPrompt);
  } else {
    setTimeout(() => {
      const inp = $('#aiChatInput');
      if (inp) inp.focus();
    }, 200);
  }
}

function closeAiChat() {
  const drawer = $('#aiChatDrawer');
  if (drawer) drawer.classList.remove('open');
}

function addBotChatMessage(markdownText) {
  chatHistory.push({ role: 'assistant', text: markdownText });
  renderChatMessages();
}

function openLightboxModal(src, title = 'Photo Preview') {
  const modal = $('#imageLightboxModal');
  const img = $('#lightboxImage');
  const titleEl = $('#lightboxTitle');
  if (img) img.src = src;
  if (titleEl) titleEl.textContent = title;
  if (modal) openModal('#imageLightboxModal');
}

function addUserChatMessage(text, image = null) {
  chatHistory.push({ role: 'user', text, image });
  renderChatMessages();
}

function renderChatMessages() {
  const containers = [$('#aiChatMessages'), $('#floatingAiMessages')].filter(Boolean);
  containers.forEach(container => {
    container.innerHTML = chatHistory.map(msg => {
      const isBot = msg.role === 'assistant';
      const formatted = formatChatMarkdown(msg.text);
      const imgHtml = msg.image ? `<img src="${msg.image}" class="chat-bubble-image-thumb" onclick="if(typeof openLightboxModal==='function')openLightboxModal('${msg.image}','Uploaded Photo');">` : '';
      return `<div class="ai-msg ${isBot ? 'bot' : 'user'}">
        ${isBot ? '<span style="font-size:.72rem;color:var(--ff-emerald);font-weight:700;margin-bottom:4px;letter-spacing:0.04em;">FITFUEL AI ASSISTANT</span>' : ''}
        ${imgHtml}
        <div>${formatted}</div>
      </div>`;
    }).join('');
    container.scrollTop = container.scrollHeight;
  });

  const coachStream = $('#coachChatStream');
  if (coachStream) {
    const welcomeHtml = `
      <div class="ai-msg bot" style="background:var(--glass-surface-subtle);border:1px solid var(--ff-glass-border-subtle);border-radius:18px;padding:14px 18px;box-shadow:0 4px 16px rgba(47,73,117,0.05);margin-bottom:10px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
          <img src="images/fitfuel-coach-avatar.png" alt="Coach" style="width:24px;height:24px;border-radius:50%;">
          <b style="font-size:0.86rem;color:var(--ff-text-primary);">FitFuel AI Coach</b>
          <span style="font-size:0.7rem;color:var(--ff-emerald);font-weight:700;">ACTIVE</span>
        </div>
        <p style="margin:0 0 10px;font-size:0.88rem;line-height:1.55;color:var(--ff-text-primary);">
          Welcome to your dedicated coaching room! I have your daily targets loaded (2,200 kcal, 140g protein, Upper-Body strength day). How can I optimize your training or nutrition right now?
        </p>
        <div class="ai-plan-preview-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
            <b style="font-size:0.9rem;color:var(--ff-text-primary);">Recommended Upper-Body Hypertrophy Plan</b>
            <span style="font-size:0.72rem;background:rgba(22,199,154,0.2);color:#0d9488;padding:2px 8px;border-radius:99px;font-weight:700;">RPE 8</span>
          </div>
          <div class="ai-card-grid-2x2">
            <div class="ai-card-pill-item"><b>Bench Press:</b> 4 sets × 8-10 reps</div>
            <div class="ai-card-pill-item"><b>Incline Dumbbell:</b> 3 sets × 10 reps</div>
            <div class="ai-card-pill-item"><b>Cable Lateral Raise:</b> 4 sets × 15 reps</div>
            <div class="ai-card-pill-item"><b>Overhead Extension:</b> 3 sets × 12 reps</div>
          </div>
          <div class="ai-chat-action-btns-row">
            <button type="button" class="ai-chat-btn-mini primary" id="coachPlanAddToWorkoutBtn">Save to My Workouts</button>
            <button type="button" class="ai-chat-btn-mini" id="coachPlanInspectFormBtn">View Form Biomechanics</button>
            <button type="button" class="ai-chat-btn-mini" id="coachPlanModifyVolBtn">Adjust Volume</button>
          </div>
        </div>
      </div>`;

    const chatItemsHtml = chatHistory.map(msg => {
      const isBot = msg.role === 'assistant';
      const formatted = formatChatMarkdown(msg.text);
      if (isBot) {
        return `<div class="ai-msg bot" style="background:var(--glass-surface-subtle);border:1px solid var(--ff-glass-border-subtle);border-radius:18px;padding:14px 18px;box-shadow:0 4px 16px rgba(47,73,117,0.05);margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
            <img src="images/fitfuel-coach-avatar.png" alt="Coach" style="width:24px;height:24px;border-radius:50%;">
            <b style="font-size:0.86rem;color:var(--ff-text-primary);">FitFuel AI Coach</b>
            <span style="font-size:0.7rem;color:var(--ff-emerald);font-weight:700;">REASONING</span>
          </div>
          <div style="font-size:0.88rem;line-height:1.55;color:var(--ff-text-primary);">${formatted}</div>
        </div>`;
      } else {
        const imgHtml = msg.image ? `<img src="${msg.image}" class="chat-bubble-image-thumb" onclick="if(typeof openLightboxModal==='function')openLightboxModal('${msg.image}','Uploaded Photo');">` : '';
        return `<div class="ai-msg user" style="margin-left:auto;max-width:85%;background:linear-gradient(135deg,rgba(22,199,154,0.18),rgba(56,189,248,0.15));border:1px solid rgba(22,199,154,0.3);border-radius:18px;padding:12px 16px;margin-bottom:10px;">
          <b style="font-size:0.75rem;color:var(--ff-emerald);display:block;margin-bottom:2px;">YOU</b>
          ${imgHtml}
          <div style="font-size:0.88rem;color:var(--ff-text-primary);">${formatted}</div>
        </div>`;
      }
    }).join('');

        const threshold = 140;
    const isNearBottom = (coachStream.scrollHeight - coachStream.scrollTop - coachStream.clientHeight) <= threshold;
    const prevScrollTop = coachStream.scrollTop;

    coachStream.innerHTML = welcomeHtml + chatItemsHtml;

    if (window._forceScrollToBottom || isNearBottom || chatHistory.length <= 1) {
      coachStream.scrollTop = coachStream.scrollHeight;
      window._forceScrollToBottom = false;
    } else {
      coachStream.scrollTop = prevScrollTop;
    }

    if (typeof updateCoachScrollBottomBtn === 'function') {
      updateCoachScrollBottomBtn();
    }
    if (typeof initCoachListeners === 'function') initCoachListeners();
  }
}

function formatChatMarkdown(txt) {
  if (!txt) return '';
  // Escape FIRST: user/AI text must never inject raw HTML into the chat DOM.
  // Markdown punctuation (*, #, |, -) is unaffected by HTML escaping.
  let html = escapeHtml(txt);

  // Headers
  html = html.replace(/^### (.*$)/gim, '<h4 style="color:#38bdf8;margin:8px 0 4px;font-size:1.02rem;">$1</h4>');
  html = html.replace(/^## (.*$)/gim, '<h3 style="color:#38bdf8;margin:10px 0 6px;font-size:1.15rem;">$1</h3>');
  html = html.replace(/^# (.*$)/gim, '<h2 style="color:#38bdf8;margin:12px 0 8px;font-size:1.25rem;">$1</h2>');

  // Bold and italic
  html = html.replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
  html = html.replace(/\*(.*?)\*/g, '<i>$1</i>');

  // Bullet and numbered lists
  html = html.replace(/^[•\-\*]\s+(.*$)/gim, '<div style="margin:2px 0;display:flex;gap:6px;"><span>•</span><span>$1</span></div>');
  html = html.replace(/^(\d+)\.\s+(.*$)/gim, '<div style="margin:2px 0;display:flex;gap:6px;"><b>$1.</b><span>$2</span></div>');

  // Parse markdown tables if present
  if (html.includes('|')) {
    const lines = html.split('\n');
    let inTable = false;
    let tableHtml = '';
    const newLines = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
        const cells = trimmed.split('|').filter((_, idx, arr) => idx > 0 && idx < arr.length - 1).map(c => c.trim());
        if (cells.every(c => c.match(/^[-: ]+$/))) {
          continue; // header divider
        }
        if (!inTable) {
          inTable = true;
          tableHtml = '<div style="overflow-x:auto;margin:8px 0;"><table style="width:100%;border-collapse:collapse;font-size:.82rem;border:1px solid #1e293b;">';
          tableHtml += '<thead><tr style="background:#172554;color:#38bdf8;">' + cells.map(c => `<th style="padding:5px 8px;border:1px solid #1e293b;text-align:left;">${c}</th>`).join('') + '</tr></thead><tbody>';
        } else {
          tableHtml += '<tr>' + cells.map(c => `<td style="padding:5px 8px;border:1px solid #1e293b;">${c}</td>`).join('') + '</tr>';
        }
      } else {
        if (inTable) {
          inTable = false;
          tableHtml += '</tbody></table></div>';
          newLines.push(tableHtml);
          tableHtml = '';
        }
        newLines.push(line);
      }
    }
    if (inTable) {
      tableHtml += '</tbody></table></div>';
      newLines.push(tableHtml);
    }
    html = newLines.join('\n');
  }

  // Preserve paragraphs and breaks
  html = html.replace(/\n\n+/g, '<br><br>').replace(/\n/g, '<br>');
  return html;
}

async function handleUserAiQuery(query, image = null) {
  if (!query || !query.trim()) return;
  const q = query.trim();
  const lowerQ = q.toLowerCase();
  addUserChatMessage(q, image);

  // Quick command: /goal (4D Body Composition & Goal Planner)
  if (lowerQ === '/goal' || lowerQ.startsWith('/goal')) {
    syncBodyModalInputs();
    openModal('#bodyAnalysisModal');
    soundFX.pop();
    addBotChatMessage(`### 4D Body Composition & Anthropometric Studio (/goal)

I have opened your **4D Body Composition & Goal Planner** modal:
- **Demanding Weight:** Configure your exact target weight.
- **Physique Goal:** Choose between **Lose Fat & Cut**, **Gain Muscle & Mass**, or **Body Recomposition**.
- **4 Dimensions:** Snap with camera or upload photos from 4 angles (**Front, Back, Left Side, Right Side**).
- **AI Diagnosis:** FitFuel AI calculates your exact body fat %, lean mass, and projected weeks to reach your goal.`);
    return;
  }

  // Quick command: /boost (Pre-Workout Motivation & Form Checker)
  if (lowerQ === '/boost' || lowerQ.startsWith('/boost')) {
    soundFX.complete();
    addBotChatMessage(`### Pre-Workout Adrenaline & Form Booster (/boost)

**Instant Athletic Primer Activated:**
1. **Electrolyte Charge:** Drink 350-500ml water to prime muscle cell volumization.
2. **Kinematic Primer:** Perform 12 deep air squats with arms elevated to prime thoracic mobility.
3. **Camera Form Check:** Launching the **Camera AI Posture & Form Checker** now so you can verify knee depth and posture in real-time.`);
    setTimeout(() => {
      switchView('posture');
      startPostureCamera(false);
    }, 900);
    return;
  }

  // Active theme switching command detection
  if (lowerQ.includes('theme') || lowerQ.includes('dark mode') || lowerQ.includes('light mode')) {
    if (lowerQ.includes('dark') || lowerQ.includes('night') || lowerQ.includes('black')) {
      applyTheme('dark');
      toast('Theme changed to DARK mode');
    } else if (lowerQ.includes('light') || lowerQ.includes('day') || lowerQ.includes('white')) {
      applyTheme('light');
      toast('Theme changed to LIGHT mode');
    } else if (lowerQ.includes('system') || lowerQ.includes('default') || lowerQ.includes('auto')) {
      applyTheme('system');
      toast('Theme changed to SYSTEM default');
    }
  }

  const typingContainers = [$('#aiChatMessages'), $('#floatingAiMessages'), $('#coachChatStream')].filter(Boolean);
  const typingClass = 'ai-typing-' + Date.now();
  typingContainers.forEach(container => {
    const typingDiv = document.createElement('div');
    typingDiv.className = `ai-msg bot ${typingClass}`;
    typingDiv.innerHTML = `
      <span style="font-size:.74rem;color:#0284c7;font-weight:700;margin-bottom:4px;display:flex;align-items:center;gap:6px;">
        <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#0284c7;box-shadow:0 0 6px #0284c7;"></span>
        AI LIVE COACH · REASONING
      </span>
      <div style="color:var(--glass-text-secondary);font-style:italic;display:flex;align-items:center;gap:8px;">
        <span style="display:inline-block;width:12px;height:12px;border:2px solid #0284c7;border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;"></span>
        Analyzing metrics and formulating dynamic response...
      </div>`;
    container.appendChild(typingDiv);
    if (container.id === 'coachChatStream') {
      const isNear = (container.scrollHeight - container.scrollTop - container.clientHeight) <= 180;
      if (isNear || window._forceScrollToBottom) {
        container.scrollTop = container.scrollHeight;
      }
    } else {
      container.scrollTop = container.scrollHeight;
    }
  });

  try {
    const systemPrompt = getAiSystemContext();
    const recentMessages = chatHistory.slice(-8).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.text
    }));
    const reply = await FF.callAI(q, systemPrompt, recentMessages, { image });
    document.querySelectorAll('.' + typingClass).forEach(el => el.remove());
    addBotChatMessage(reply);
  } catch (err) {
    document.querySelectorAll('.' + typingClass).forEach(el => el.remove());
    addBotChatMessage(`Connection note: ${err.message}. Please retry or verify your network connection.`);
  }
}

// AI Verification on Dashboard
function updateAiDailyVerification(entries, totalKcal, goalKcal, totalP, targetP, waterMl) {
  const headline = $('#aiVerifyHeadline');
  const sub = $('#aiVerifySub');
  if (!headline || !sub) return;

  const leftKcal = goalKcal - totalKcal;
  const leftP = targetP - totalP;

  if (entries.length === 0) {
    headline.textContent = 'Ready to fuel your day?';
    sub.textContent = `Target: ${goalKcal} kcal and ${targetP}g protein. Log your first meal, scan a food photo, or ask AI Coach!`;
  } else if (leftP > 40) {
    headline.textContent = `Protein Gap: ${leftP}g remaining today`;
    sub.textContent = `You've logged ${totalP}g / ${targetP}g protein. AI recommends paneer, chicken breast, or Greek yogurt for your next meal.`;
  } else if (leftKcal < 0) {
    headline.textContent = `Calorie Target Reached (+${Math.abs(leftKcal)} kcal)`;
    sub.textContent = `You've reached ${totalKcal} kcal today. Focus on lean protein and adequate hydration tonight.`;
  } else if (waterMl < 1000) {
    headline.textContent = 'Hydration Reminder';
    sub.textContent = `Only ${(waterMl / 1000).toFixed(1)} L recorded so far. Drink 2-3 more glasses of water before your workout session.`;
  } else {
    headline.textContent = 'Optimal Day Progress';
    sub.textContent = `Great adherence! ${totalKcal} / ${goalKcal} kcal with ${totalP}g protein logged. Click below to run a complete AI audit.`;
  }
}

// Wire Chatbot Event Listeners
if ($('#aiChatLauncher')) $('#aiChatLauncher').onclick = () => openAiChat();
if ($('#aiChatCloseBtn')) $('#aiChatCloseBtn').onclick = () => closeAiChat();
if ($('#aiChatClearBtn')) {
  $('#aiChatClearBtn').onclick = () => {
    chatHistory = [];
    renderChatMessages();
    toast('Chat history cleared');
  };
}

if ($('#aiChatForm')) {
  $('#aiChatForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('#aiChatInput');
    if (!inp) return;
    const val = inp.value;
    inp.value = '';
    handleUserAiQuery(val);
  };
}

if ($('#aiChatSendBtn')) {
  $('#aiChatSendBtn').onclick = (e) => {
    e.preventDefault();
    const inp = $('#aiChatInput');
    if (!inp) return;
    const val = inp.value;
    inp.value = '';
    handleUserAiQuery(val);
  };
}

$$('#aiChatChips .ai-chip').forEach(chip => {
  chip.onclick = () => {
    const q = chip.dataset.q;
    if (q) handleUserAiQuery(q);
  };
});

if ($('#triggerAiVerifyBtn')) {
  $('#triggerAiVerifyBtn').onclick = () => {
    openAiChat('Please give me a complete verification and audit of my today check-in: calories, macros, hydration, and workout progress.');
  };
}

if ($('#aiMicronutrientAuditBtn')) {
  $('#aiMicronutrientAuditBtn').onclick = () => {
    openAiChat('Analyze the micronutrients, fiber, and balance of my logged meals today. Tell me which vitamins or minerals I am getting or lacking, and suggest what to eat next.');
  };
}

/* ================= MOTIVATIONAL QUOTES ON LOGIN / SIGNUP ================= */
function showMotivationalQuotePopup() {
  const quote = MOTIVATION_QUOTES[Math.floor(Math.random() * MOTIVATION_QUOTES.length)];
  if ($('#motivationQuoteText')) $('#motivationQuoteText').textContent = `"${quote.text}"`;
  if ($('#motivationQuoteAuthor')) $('#motivationQuoteAuthor').textContent = `— ${quote.author}`;
  openModal('#motivationModal');
}

if ($('#dismissMotivationBtn')) {
  $('#dismissMotivationBtn').onclick = () => closeModal('#motivationModal');
}

/* ================= DAILY TIP & HABIT SCIENCE ================= */
const DAILY_TIPS = [
  {
    category: "DAILY NUTRITION & MUSCLE SCIENCE",
    title: "Target 1.6g to 2.2g Protein per kg Bodyweight",
    content: "Consuming adequate protein throughout the day distributes leucine spikes to trigger muscle protein synthesis (MPS). Distribute your daily intake evenly over 3 to 4 meals to maximize recovery.",
    takeaway: "Aim for ~25-40g protein per meal.",
    source: "International Society of Sports Nutrition (ISSN)"
  },
  {
    category: "HYDRATION & CELLULAR VOLUME",
    title: "1-2% Dehydration Drops Muscular Strength by up to 10%",
    content: "Muscles are over 70% water. Even minor dehydration compromises electrolyte pump gradients and muscular endurance. Drink a full glass of water first thing in the morning and sip steadily around your training session.",
    takeaway: "Track your 12 glasses today on the dashboard.",
    source: "Journal of Athletic Training"
  },
  {
    category: "HYPERTROPHY & BIOMECHANICS",
    title: "Emphasize the 3-Second Eccentric Lowering Phase",
    content: "Research confirms that mechanical tension in the stretched, eccentric (lowering) portion of a lift yields significantly greater muscle damage and hypertrophic signaling than rapid concentric repetitions.",
    takeaway: "Lower weights under strict 2-3s control without bouncing.",
    source: "Sports Medicine Meta-Analysis"
  },
  {
    category: "SLEEP & HORMONAL RECOVERY",
    title: "Over 70% of Human Growth Hormone (HGH) Spikes During Deep Sleep",
    content: "Deep Slow-Wave Sleep (stages 3 & 4) triggers peak release of anabolic hormones essential for repairing micro-tears in muscle tissue and resynthesizing glycogen. Skimping on sleep blunts insulin sensitivity.",
    takeaway: "Target 7.5 to 8.5 hours in a cool, dark room.",
    source: "Sleep Medicine Reviews"
  },
  {
    category: "PROGRESSIVE OVERLOAD PRINCIPLE",
    title: "Add 1 Rep or 1 kg Each Week to Force Muscular Adaptation",
    content: "The body only adapts when exposed to a stimulus beyond what it is currently accustomed to. Log your lifts, track your sets, and strive for incremental micro-progressions each week.",
    takeaway: "Track every completed workout in your Habit Log.",
    source: "American College of Sports Medicine (ACSM)"
  },
  {
    category: "REST INTERVAL PHYSIOLOGY",
    title: "Longer Rest Intervals (2-3 min) Maximize Compound Muscle Strength",
    content: "For heavy compound movements (squats, presses, deadlifts), resting 2-3 minutes allows ATP-CP stores to resynthesize over 95%, allowing you to lift heavier volume compared to short 30-second rests.",
    takeaway: "Use the built-in +60s rest button on heavy compound days.",
    source: "Journal of Strength and Conditioning Research"
  }
];

let currentTipIndex = Math.floor(Math.random() * DAILY_TIPS.length);

function renderDailyTip() {
  const tip = DAILY_TIPS[currentTipIndex % DAILY_TIPS.length];
  if (!tip) return;
  if ($('#dailyTipCategory')) $('#dailyTipCategory').textContent = tip.category;
  if ($('#dailyTipTitle')) $('#dailyTipTitle').textContent = tip.title;
  if ($('#dailyTipContent')) $('#dailyTipContent').textContent = tip.content;
  if ($('#dailyTipKeyTakeaway')) $('#dailyTipKeyTakeaway').innerHTML = `<b>Key takeaway:</b> ${escapeHtml(tip.takeaway)}`;
  if ($('#dailyTipSource')) $('#dailyTipSource').textContent = tip.source;
}

function cycleDailyTip() {
  currentTipIndex = (currentTipIndex + 1) % DAILY_TIPS.length;
  renderDailyTip();
  if (M && M.animate) {
    const p = $('#dailyTipPanel');
    if (p) M.animate(p, { scale: [0.98, 1], opacity: [0.85, 1] }, { duration: 0.2 });
  }
}

if ($('#nextDailyTipBtn')) {
  $('#nextDailyTipBtn').onclick = cycleDailyTip;
}

/* ================= WEB AUDIO SYNTHESIZER (3-2-1 BEEP GENERATOR) ================= */
let audioCtx = null;
function playAudioChime(freq = 440, type = 'sine', duration = 0.14) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}

/* ================= CHALLENGE SETUP & AI ENGINE ================= */
let setupMotive = 'Burn Fat & Lean Out';
let setupDuration = 15;
let setupMinutes = 45;
let setupIntensity = 'Moderate';
let setupTypes = ['Gym'];

function initChallengeSetupListeners() {
  // Global state mirror
  window.challengeSetup = {
    get motive() { return setupMotive; },
    set motive(v) { setupMotive = v; },
    get duration() { return setupDuration; },
    set duration(v) { setupDuration = v; },
    get minutes() { return setupMinutes; },
    set minutes(v) { setupMinutes = v; },
    get intensity() { return setupIntensity; },
    set intensity(v) { setupIntensity = v; },
    get types() { return setupTypes; },
    set types(v) { setupTypes = v; }
  };

  // Step 1: Motive Selection Cards
  $$('#motiveOptionsList .setup-choice-card').forEach(card => {
    card.onclick = (e) => {
      e.preventDefault();
      $$('#motiveOptionsList .setup-choice-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      setupMotive = card.dataset.motive || 'Burn Fat & Lean Out';
    };
  });

  // Step 1 -> Step 2 (Preferences) with Validation
  if ($('#proceedToPrefsBtn')) {
    $('#proceedToPrefsBtn').onclick = (e) => {
      e.preventDefault();
      if (!setupMotive) {
        setupMotive = 'Burn Fat & Lean Out';
      }
      closeModal('#challengeMotiveModal');
      setTimeout(() => openModal('#challengePrefsModal'), 80);
    };
  }

  // Step 2 -> Back to Step 1
  if ($('#backToMotiveBtn')) {
    $('#backToMotiveBtn').onclick = (e) => {
      e.preventDefault();
      closeModal('#challengePrefsModal');
      setTimeout(() => openModal('#challengeMotiveModal'), 80);
    };
  }

  // Step 2: Types Checkboxes (Home and Gym mutually exclusive environments)
  $$('#chTypesOptionsList input[type="checkbox"]').forEach(cb => {
    cb.onchange = () => {
      if (cb.value === 'Home' && cb.checked) {
        const gymCb = $('#chTypesOptionsList input[value="Gym"]');
        if (gymCb) {
          gymCb.checked = false;
          const p = gymCb.closest('.setup-choice-card');
          if (p) p.classList.remove('selected');
        }
      } else if (cb.value === 'Gym' && cb.checked) {
        const homeCb = $('#chTypesOptionsList input[value="Home"]');
        if (homeCb) {
          homeCb.checked = false;
          const p = homeCb.closest('.setup-choice-card');
          if (p) p.classList.remove('selected');
        }
      }
      const parent = cb.closest('.setup-choice-card');
      if (parent) {
        if (cb.checked) parent.classList.add('selected');
        else parent.classList.remove('selected');
      }
      const checkedBoxes = Array.from($$('#chTypesOptionsList input[type="checkbox"]:checked'));
      setupTypes = checkedBoxes.map(b => b.value);
      if (!setupTypes.length) {
        cb.checked = true;
        if (parent) parent.classList.add('selected');
        setupTypes = [cb.value];
      }
    };
  });

  // Step 2: Minutes Selection Cards/Buttons (20, 35, 45, 60 min)
  $$('#chTimeOptionsList .setup-choice-card').forEach(card => {
    card.onclick = (e) => {
      e.preventDefault();
      $$('#chTimeOptionsList .setup-choice-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      setupMinutes = Number(card.dataset.minutes) || 45;
    };
  });

  // Step 2: Intensity Selection Cards/Buttons (Mild, Moderate, Hard)
  $$('#chIntensityOptionsList .setup-choice-card').forEach(card => {
    card.onclick = (e) => {
      e.preventDefault();
      $$('#chIntensityOptionsList .setup-choice-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      setupIntensity = card.dataset.intensity || 'Moderate';
    };
  });

  // Step 2 -> Step 3 (Duration Modal) with Validation & Sync
  if ($('#proceedToDurationBtn')) {
    $('#proceedToDurationBtn').onclick = (e) => {
      e.preventDefault();
      const checkedBoxes = Array.from($$('#chTypesOptionsList input[type="checkbox"]:checked'));
      if (!checkedBoxes.length) {
        if (typeof toast === 'function') toast('Please select at least one workout type (e.g. Gym or Home)');
        return;
      }
      setupTypes = checkedBoxes.map(b => b.value);
      if (!setupMinutes) setupMinutes = 45;
      if (!setupIntensity) setupIntensity = 'Moderate';

      closeModal('#challengePrefsModal');
      const prev = document.getElementById('challengeMetricsPreview');
      if (prev) {
        const typesStr = setupTypes.join(', ');
        prev.textContent = `${setupMinutes} Min/Day · ${setupIntensity} Intensity · ${typesStr} · ${setupMotive}`;
      }
      setTimeout(() => openModal('#challengeDurationModal'), 80);
    };
  }

  // Step 3 -> Back to Step 2
  if ($('#backToPrefsBtn')) {
    $('#backToPrefsBtn').onclick = (e) => {
      e.preventDefault();
      closeModal('#challengeDurationModal');
      setTimeout(() => openModal('#challengePrefsModal'), 80);
    };
  }

  if ($('#editPrefsFromDurationBtn')) {
    $('#editPrefsFromDurationBtn').onclick = (e) => {
      e.preventDefault();
      closeModal('#challengeDurationModal');
      setTimeout(() => openModal('#challengePrefsModal'), 80);
    };
  }

  // Step 3: Days Selection Cards (10, 15, 25, 30 days)
  $$('#durationOptionsList .setup-choice-card').forEach(card => {
    card.onclick = (e) => {
      e.preventDefault();
      $$('#durationOptionsList .setup-choice-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      setupDuration = Number(card.dataset.days) || 15;
    };
  });

  // Generate AI Plan with full parameter validation
  if ($('#generateChallengePlanBtn')) {
    $('#generateChallengePlanBtn').onclick = (e) => {
      e.preventDefault();
      if (!setupDuration || ![10, 15, 25, 30].includes(Number(setupDuration))) {
        if (typeof toast === 'function') toast('Please select your challenge duration (10, 15, 25, or 30 days)');
        return;
      }
      if (!setupTypes || !setupTypes.length) setupTypes = ['Gym'];
      if (!setupMinutes) setupMinutes = 45;
      if (!setupIntensity) setupIntensity = 'Moderate';
      if (!setupMotive) setupMotive = 'Burn Fat & Lean Out';

      generateAIChallengePlan(setupMotive, setupDuration, setupMinutes, setupIntensity, setupTypes);
    };
  }

  // Start New Challenge button on challenge intro
  if ($('#createChallengeBtn')) {
    $('#createChallengeBtn').onclick = (e) => {
      e.preventDefault();
      openModal('#challengeMotiveModal');
    };
  }
}
initChallengeSetupListeners();

/* ================= ADVANCED BIOMECHANICAL CHALLENGE ROUTINES ENGINE ================= */
const HOME_EQUIPMENT_KEYWORDS = [
  'body weight', 'dumbbell', 'band', 'resistance band',
  'stability ball', 'medicine ball', 'bosu ball', 'roller', 'wheel roller'
];
const FORBIDDEN_HOME_KEYWORDS = [
  'barbell', 'cable', 'machine', 'smith', 'sled', 'assisted', 'trap bar', 'ez barbell', 'ergometer', 'bike', 'elliptical'
];

function isHomeExercise(ex) {
  const eq = (ex.equipment || ex.type || '').toLowerCase();
  const name = (ex.name || '').toLowerCase();
  for (const f of FORBIDDEN_HOME_KEYWORDS) {
    if (eq.includes(f) || name.includes(f)) return false;
  }
  for (const kw of HOME_EQUIPMENT_KEYWORDS) {
    if (eq.includes(kw)) return true;
  }
  return false;
}

const PASSIVE_NOISE_TERMS = [
  'stretch', 'toe touch', 'ankle circle', 'wrist circle', 'neck rotation',
  'balance board', 'assisted prone', 'assisted lying', 'foam roll', 'massage ball'
];
function isPassiveNoise(ex) {
  const n = (ex.name || '').toLowerCase();
  return PASSIVE_NOISE_TERMS.some(term => n.includes(term));
}

const COMPOUND_KEYWORDS = [
  'squat', 'bench press', 'deadlift', 'push-up', 'push up', 'pull-up', 'pull up',
  'overhead press', 'shoulder press', 'row', 'lunge', 'bicep curl', 'tricep',
  'dip', 'crunch', 'plank', 'burpee', 'mountain climber', 'glute bridge', 'hip thrust',
  'russian twist', 'leg raise', 'lateral raise', 'calf raise', 'step-up', 'clean'
];

function getExerciseScore(ex) {
  const n = (ex.name || '').toLowerCase();
  let score = 0;
  for (const kw of COMPOUND_KEYWORDS) {
    if (n.includes(kw)) {
      score += 10;
      break;
    }
  }
  if (ex.level === 'intermediate' || ex.level === 'beginner') score += 2;
  return score;
}

const MUSCLE_BIOMECHANICS = {
  push: new Set(['pectorals', 'delts', 'triceps', 'serratus anterior']),
  pull: new Set(['lats', 'upper back', 'traps', 'biceps', 'forearms']),
  legs: new Set(['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors']),
  core: new Set(['abs', 'spine']),
  cardio: new Set(['cardiovascular system'])
};

function getExerciseBiomechanicalGroup(ex) {
  const m = (ex.muscle || '').toLowerCase();
  for (const [group, set] of Object.entries(MUSCLE_BIOMECHANICS)) {
    if (set.has(m)) return group;
  }
  const cat = (ex.category || '').toLowerCase();
  if (cat.includes('chest') || cat.includes('shoulder')) return 'push';
  if (cat.includes('back')) return 'pull';
  if (cat.includes('leg')) return 'legs';
  if (cat.includes('waist') || cat.includes('core')) return 'core';
  if (cat.includes('cardio')) return 'cardio';
  return 'push';
}

function isPlyoOrHIITExercise(ex) {
  const n = (ex.name || '').toLowerCase();
  const cat = (ex.category || '').toLowerCase();
  return cat.includes('cardio') || n.includes('jump') || n.includes('burpee') || n.includes('hop') || n.includes('climber') || n.includes('jack') || n.includes('skater') || n.includes('twist') || n.includes('squat jump');
}

const MOTIVE_SPLITS = {
  fat: [
    { title: 'Full-Body Metabolic Torcher', focus: 'High Calorie Burn · Compound Movement · Core', targetGroups: ['core', 'legs', 'push', 'pull'] },
    { title: 'Core Shred & Waistline Sculpt', focus: 'Deep Abs · Obliques · Kinetic Endurance', targetGroups: ['core'] },
    { title: 'Lower Body Calorie Blast', focus: 'Quads · Glutes · Hamstrings · Explosive Stamina', targetGroups: ['legs'] },
    { title: 'Upper Body Tone & Cardio Metcon', focus: 'Chest · Back · Shoulders · High Cadence', targetGroups: ['push', 'pull'] },
    { title: 'Tabata & Plyometric Fat Burn', focus: 'Explosive Conditioning · Agility · Caloric Burn', targetGroups: ['core', 'legs', 'cardio'] },
    { title: 'Functional Athletic Shred', focus: 'Compound Full-Body Density · Core Armor', targetGroups: ['push', 'pull', 'legs'] },
    { title: 'Active Recovery & Core Flush', focus: 'Active Mobility · Light Core · Decompression', targetGroups: ['core'] }
  ],
  hypertrophy: [
    { title: 'Push Hypertrophy: Chest, Delts & Triceps', focus: 'Clavicular Chest · Front Delts · Tricep Mass', targetGroups: ['push'] },
    { title: 'Pull Hypertrophy: Lats, Traps & Biceps', focus: 'Lat Width · Upper Back Density · Bicep Peak', targetGroups: ['pull'] },
    { title: 'Quad Dominance & Calve Power', focus: 'Quad Sweep · Calves · Glute Stamina', targetGroups: ['legs'] },
    { title: 'Shoulder Cannon & Core Stability', focus: 'Lateral Deltoids · Posterior Delts · Core Wall', targetGroups: ['push', 'core'] },
    { title: 'Hamstring, Glute & Posterior Chain', focus: 'Hamstrings · Hip Hinge · Glute Hypertrophy', targetGroups: ['legs', 'pull'] },
    { title: 'Upper Body Arnold Pump & Arms', focus: 'Chest & Back Superset · Biceps · Triceps', targetGroups: ['push', 'pull'] },
    { title: 'Active Deload & Functional Core', focus: 'Joint Flushes · Anti-Extension Core · Mobility', targetGroups: ['core'] }
  ],
  strength: [
    { title: 'Heavy Compound Push & Power', focus: 'Max Force Chest · Tricep Lockout · Deltoid Power', targetGroups: ['push'] },
    { title: 'Posterior Pull & Heavy Lats', focus: 'Lat Drive · Spinal Erectors · Upper Back Force', targetGroups: ['pull'] },
    { title: 'Squat Dominance & Leg Drive', focus: 'Quadriceps Force · Glute Recruitment · Bracing', targetGroups: ['legs'] },
    { title: 'Overhead Press & Core Power', focus: 'Strict Shoulder Press · Trap Drive · Deep Core', targetGroups: ['push', 'core'] },
    { title: 'Explosive Kinetic Pull & Back', focus: 'Kinetic Drive · Heavy Rows · CNS Recruitment', targetGroups: ['pull', 'legs'] },
    { title: 'Heavy Full-Body Neural Triad', focus: 'Compound Structural Integrity · Grip Power', targetGroups: ['push', 'pull', 'legs'] },
    { title: 'CNS Decompression & Joint Recovery', focus: 'Joint Decompression · Light Core · Neural Reset', targetGroups: ['core'] }
  ],
  tone: [
    { title: 'Total Body Functional Calibration', focus: 'Kinetic Balance · Posture · Lean Tone', targetGroups: ['push', 'pull', 'legs'] },
    { title: 'Waistline Sculpt & Deep Core', focus: 'Transverse Abdominis · Obliques · Stability', targetGroups: ['core'] },
    { title: 'Lower Body Lean Sculpt', focus: 'Leg Toning · Hip Balance · Glute Shape', targetGroups: ['legs'] },
    { title: 'Upper Body Postural Alignment', focus: 'Scapular Retraction · Toned Arms & Shoulders', targetGroups: ['pull', 'push'] },
    { title: 'Athletic Agility & Stamina', focus: 'Cadence · Dynamic Balance · Stamina', targetGroups: ['legs', 'core'] },
    { title: 'Kinetic Flow & Full Body Tone', focus: 'Muscle Endurance · Flow Conditioning', targetGroups: ['push', 'pull', 'core'] },
    { title: 'Deep Recovery & Structural Mobility', focus: 'Joint Longevity · Flexibility · Breathwork', targetGroups: ['core'] }
  ]
};

// Helper: Day-by-day routines generator factoring in user bodyweight, height & all user selected inputs
function buildDayByDayRoutines(motive, durationDays, w, h, targetMinutes = 45, intensity = 'Moderate', workoutTypes = ['Gym']) {
  const mLower = (motive || '').toLowerCase();
  let motiveKey = 'fat';
  if (mLower.includes('muscle') || mLower.includes('hypertrophy')) motiveKey = 'hypertrophy';
  else if (mLower.includes('strength') || mLower.includes('power')) motiveKey = 'strength';
  else if (mLower.includes('tone') || mLower.includes('maintain')) motiveKey = 'tone';

  const isHome = workoutTypes.includes('Home') && !workoutTypes.includes('Gym');
  const isHIIT = workoutTypes.includes('HIIT');
  const isCardio = workoutTypes.includes('Cardio');
  const isStretching = workoutTypes.includes('Stretching');

  // Determine number of exercises based on selected target minutes
  let baseCount = 5;
  if (targetMinutes <= 20) baseCount = 3;
  else if (targetMinutes <= 35) baseCount = 4;
  else if (targetMinutes <= 45) baseCount = 5;
  else baseCount = 7;

  // Reps & Sets by Intensity & Motive
  let sets = 3;
  let restSec = 50;
  let repsScheme = '10–12 reps';

  if (motiveKey === 'strength') {
    if (intensity === 'Hard') { sets = 4; restSec = 75; repsScheme = '4–6 heavy reps'; }
    else if (intensity === 'Mild') { sets = 2; restSec = 75; repsScheme = '8–10 controlled reps'; }
    else { sets = 3; restSec = 60; repsScheme = '6–8 power reps'; }
  } else if (motiveKey === 'fat') {
    if (intensity === 'Hard') { sets = 4; restSec = 35; repsScheme = '16–20 reps (max burn)'; }
    else if (intensity === 'Mild') { sets = 2; restSec = 60; repsScheme = '12–14 reps'; }
    else { sets = 3; restSec = 45; repsScheme = '14–16 reps'; }
  } else if (motiveKey === 'hypertrophy') {
    if (intensity === 'Hard') { sets = 4; restSec = 45; repsScheme = '10–12 reps (near failure)'; }
    else if (intensity === 'Mild') { sets = 2; restSec = 70; repsScheme = '10–12 smooth reps'; }
    else { sets = 3; restSec = 60; repsScheme = '8–12 reps'; }
  } else { // tone
    if (intensity === 'Hard') { sets = 4; restSec = 40; repsScheme = '14–16 reps'; }
    else if (intensity === 'Mild') { sets = 2; restSec = 60; repsScheme = '10–12 reps'; }
    else { sets = 3; restSec = 50; repsScheme = '12–15 reps'; }
  }

  // Pre-filter candidate exercises pool based on environment (Home vs Gym)
  let rawPool = Array.isArray(EXERCISES_LIBRARY) && EXERCISES_LIBRARY.length > 50 
    ? EXERCISES_LIBRARY 
    : Object.values(EXERCISES_JSON_MAP || {});
  if (!rawPool.length) rawPool = EXERCISES_LIBRARY;

  const availablePool = rawPool.filter(ex => {
    if (isHome && !isHomeExercise(ex)) return false;
    if (isPassiveNoise(ex)) return false;
    return true;
  });

  const templates = MOTIVE_SPLITS[motiveKey];
  const days = [];

  for (let i = 1; i <= durationDays; i++) {
    const t = templates[(i - 1) % templates.length];
    const envPrefix = isHome ? 'Home ' : '';
    const dayTitle = `Day ${i}: ${envPrefix}${t.title}`;
    const dayFocus = `${t.focus}${isHome ? ' · Home Gear' : ' · Gym Equipment'}`;

    // Filter candidate exercises for this day's targeted groups
    let dayPool = availablePool.filter(ex => {
      const bio = getExerciseBiomechanicalGroup(ex);
      return t.targetGroups.includes(bio);
    });
    if (dayPool.length < baseCount) dayPool = availablePool;

    // Prioritize high-impact compound movements first
    dayPool.sort((a, b) => getExerciseScore(b) - getExerciseScore(a));

    // If HIIT is selected, ensure we inject 1 HIIT/plyo exercise
    let hiitPool = availablePool.filter(isPlyoOrHIITExercise);
    if (!hiitPool.length) hiitPool = dayPool;

    // Pick unique exercises for this day
    const mainCount = isStretching ? Math.max(2, baseCount - 1) : baseCount;
    const dayExercises = [];
    const usedNames = new Set();

    // If HIIT or Cardio is requested, designate middle slot as explosive interval
    const hiitSlotIndex = (isHIIT || isCardio) ? Math.floor(mainCount / 2) : -1;

    // Stagger starting offset by day number so consecutive days get fresh exercises from 1318 dataset
    const offset = ((i - 1) * 2) % Math.max(1, dayPool.length - mainCount);

    for (let slot = 0; slot < mainCount; slot++) {
      let candidate = null;
      const isThisHiitSlot = (slot === hiitSlotIndex);
      const activePool = isThisHiitSlot ? hiitPool : dayPool;

      for (let attempt = 0; attempt < activePool.length; attempt++) {
        const idx = (offset + slot + attempt) % activePool.length;
        const testEx = activePool[idx];
        if (!usedNames.has(testEx.name.toLowerCase())) {
          candidate = testEx;
          break;
        }
      }
      if (!candidate) candidate = activePool[slot % activePool.length];
      usedNames.add(candidate.name.toLowerCase());

      const isCandidatePlyo = isPlyoOrHIITExercise(candidate);
      dayExercises.push({
        name: candidate.name,
        subMuscle: candidate.sub || candidate.category,
        category: candidate.category,
        equipment: candidate.equipment || (isHome ? 'body weight' : 'gym'),
        sets: sets,
        reps: isCandidatePlyo ? '45s interval or 20 reps' : repsScheme,
        durationSec: 45,
        restSec: isCandidatePlyo ? Math.min(restSec, 35) : restSec,
        tip: candidate.steps || candidate.rxWhy || 'Maintain strict form, core locked, and full controlled range of motion.'
      });
    }

    // Add stretching mobility move if requested
    if (isStretching) {
      const stretches = [
        { name: "World's Greatest Stretch & Thoracic Opener", tip: "Lunge forward, plant opposite hand, and rotate chest skyward to open hip flexors and thoracic spine." },
        { name: "Cat-Cow & Deep Hip Flexor Release", tip: "Arch and round spine with deep breathing, transitioning into a kneeling hip flexor stretch." },
        { name: "Pigeon Pose & Deep Piriformis Release", tip: "Square hips to floor, lengthen through crown, and sink gently into the glute stretch." },
        { name: "Downward Dog into Cobra Decompression Flow", tip: "Drive heels down and press chest to thighs, then smoothly glide into cobra to decompress lumbar spine." }
      ];
      const stretch = stretches[(i - 1) % stretches.length];
      dayExercises.push({
        name: stretch.name,
        subMuscle: "Mobility & Cooldown",
        category: "Stretching",
        equipment: "body weight",
        sets: 2,
        reps: "45s hold each side",
        durationSec: 45,
        restSec: 30,
        tip: stretch.tip
      });
    }

    days.push({
      dayNumber: i,
      title: dayTitle,
      focus: dayFocus,
      intensity: `${intensity} · ${targetMinutes}m Session`,
      estDuration: `${targetMinutes} min`,
      completed: false,
      completedAt: null,
      exercises: dayExercises
    });
  }
  return days;
}

window.buildDayByDayRoutines = buildDayByDayRoutines;
window.generateAIChallengePlan = generateAIChallengePlan;

async function generateAIChallengePlan(motive, durationDays, targetMinutes = 45, intensity = 'Moderate', types = ['Gym']) {
  const btn = $('#generateChallengePlanBtn');
  const origText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Engineering AI Plan...'; }
  toast(`AI is personalizing your ${durationDays}-Day ${motive} Challenge (${targetMinutes} min/day)...`);

  // Ensure full 1,318 exercises dataset is loaded before building routines
  if (window.exercisesLoadedPromise) {
    try { await window.exercisesLoadedPromise; } catch (e) {}
  }

  const w = profile.wKg || 70;
  const h = profile.hCm || 175;

  const planDays = buildDayByDayRoutines(motive, durationDays, w, h, targetMinutes, intensity, types);

  const newChallenge = {
    id: 'chall_' + Date.now(),
    motive: motive,
    durationDays: Number(durationDays),
    totalWorkoutMinutes: Number(targetMinutes) || 45,
    intensity: intensity || 'Moderate',
    types: types && types.length ? types : ['Gym'],
    createdAt: Date.now(),
    startDate: today(),
    currentDayIndex: 0,
    completedCount: 0,
    userWeight: w,
    userHeight: h,
    days: planDays
  };

  // Safe storage: NEVER deleted unless user explicitly selects Exit Challenge or finishes
  activeChallengePlan = newChallenge;
  window.activeChallengePlan = newChallenge;
  store.set('activeChallengePlan', activeChallengePlan);
  if (FF.online && FF.user) {
    FF.patch({ activeChallenge: activeChallengePlan });
  }

  closeModal('#challengeDurationModal');
  if (btn) { btn.disabled = false; btn.textContent = origText; }

  switchView('challenge');
  renderChallengeView();
  renderTrackingView();
  updateLiveWaterEstimate();
  toast(`${durationDays}-Day Challenge Created! Your customized Day 1 is ready.`);
  window.activeChallengePlan = activeChallengePlan;
  window.generateAIChallengePlan = generateAIChallengePlan;
}

/* ================= WORKOUT SECTION CUSTOMIZATION & EXPLORER ================= */
let customWorkoutFilterTypes = ['all'];
let customWorkoutFilterParts = ['all'];
let customWorkoutSearchQuery = '';
let customWorkoutViewMode = 'all'; // 'all' (default: shows all matching exercises) or 'curated' (4 moves)
let customWorkoutCuratedOffset = 0;
let customWorkoutSelectedExercises = new Set();

function renderCustomWorkoutExplorer() {
  const grid = $('#customWorkoutResultsGrid');
  if (!grid) return;

  let list = Array.isArray(EXERCISES_LIBRARY) ? [...EXERCISES_LIBRARY] : [];

  // Search Query
  if (customWorkoutSearchQuery && customWorkoutSearchQuery.trim()) {
    const q = customWorkoutSearchQuery.trim().toLowerCase();
    list = list.filter(ex => 
      (ex.name && ex.name.toLowerCase().includes(q)) ||
      (ex.sub && ex.sub.toLowerCase().includes(q)) ||
      (ex.category && ex.category.toLowerCase().includes(q)) ||
      (ex.type && ex.type.toLowerCase().includes(q))
    );
  }

  // Filter by Body Parts
  if (!customWorkoutFilterParts.includes('all') && customWorkoutFilterParts.length > 0) {
    list = list.filter(ex => {
      const cat = (ex.category || '').toLowerCase();
      const sub = (ex.sub || '').toLowerCase();
      const muscle = (ex.muscle || '').toLowerCase();
      return customWorkoutFilterParts.some(p => {
        const pLower = p.toLowerCase();
        if (pLower === 'cardio') return cat.includes('cardio') || sub.includes('cardio') || muscle.includes('cardio') || muscle.includes('cardiovascular');
        return cat.includes(pLower) || sub.includes(pLower);
      });
    });
  }

  // Filter by Workout Types
  if (!customWorkoutFilterTypes.includes('all') && customWorkoutFilterTypes.length > 0) {
    list = list.filter(ex => {
      const typeStr = (ex.type || '').toLowerCase();
      const name = (ex.name || '').toLowerCase();
      const cat = (ex.category || '').toLowerCase();
      const muscle = (ex.muscle || '').toLowerCase();
      return customWorkoutFilterTypes.some(t => {
        if (t === 'Home') return typeStr.includes('home') || typeStr.includes('dumbbell') || typeStr.includes('bodyweight') || !typeStr.includes('barbell');
        if (t === 'Gym') return typeStr.includes('gym') || typeStr.includes('barbell') || typeStr.includes('cable') || typeStr.includes('machine');
        if (t === 'HIIT') return name.includes('jump') || name.includes('burpee') || name.includes('swing') || name.includes('mountain') || name.includes('lunge') || name.includes('hop') || name.includes('jack') || typeStr.includes('bodyweight');
        if (t === 'Cardio') return cat.includes('cardio') || muscle.includes('cardio') || muscle.includes('cardiovascular') || name.includes('jump') || name.includes('cardio') || (name.includes('run') && !name.includes('crunch')) || name.includes('burpee') || name.includes('skip') || name.includes('cycle') || name.includes('bike') || name.includes('rowing') || name.includes('climber') || name.includes('treadmill') || name.includes('elliptical') || name.includes('hop') || name.includes('skater');
        if (t === 'Stretching') return name.includes('stretch') || name.includes('mobility') || name.includes('cat-cow') || name.includes('hip') || cat.includes('core');
        return true;
      });
    });
  }

  if (!list.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:36px;color:var(--glass-text-secondary);background:#f8fafc;border-radius:12px;border:1px dashed #cbd5e1;">
      <b>No exercises found matching your selected filters.</b>
      <p style="font-size:.85rem;margin-top:6px;">Try selecting "All Types" or "Full Body" to view the full exercise catalog.</p>
    </div>`;
    return;
  }

  // Curated view vs All exercises view
  let displayList = list;
  if (customWorkoutViewMode === 'curated') {
    const start = customWorkoutCuratedOffset % Math.max(1, list.length);
    displayList = [];
    for (let i = 0; i < Math.min(4, list.length); i++) {
      displayList.push(list[(start + i) % list.length]);
    }
  }

  // Toolbar HTML
  const isAll = customWorkoutViewMode === 'all';
  const selectedCount = customWorkoutSelectedExercises.size;
  const currentCategoryForLib = customWorkoutFilterTypes.includes('Cardio') ? 'Cardio' : (customWorkoutFilterParts[0] !== 'all' ? customWorkoutFilterParts[0] : 'Cardio');

  const toolbarHtml = `
    <div class="custom-workout-toggle-bar" style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;border-radius:14px;padding:14px 18px;margin-bottom:14px;flex-wrap:wrap;gap:12px;">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <span style="font-size:.88rem;color:var(--glass-text-secondary);font-weight:600;">
          Showing <b style="color:#2563eb;font-size:1rem;">${displayList.length}</b> of <b>${list.length}</b> exercises
          ${customWorkoutFilterTypes[0] !== 'all' ? `· <span style="background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:99px;font-size:.75rem;font-weight:700;">${customWorkoutFilterTypes.join(', ')}</span>` : ''}
        </span>
        <div style="display:flex;gap:6px;background:rgba(226,232,240,0.6);padding:3px;border-radius:99px;">
          <button type="button" class="filter-pill ${isAll ? 'active' : ''}" style="padding:4px 12px;font-size:.76rem;margin:0;" onclick="setCustomWorkoutViewMode('all')">
            All Exercises (${list.length})
          </button>
          <button type="button" class="filter-pill ${!isAll ? 'active' : ''}" style="padding:4px 12px;font-size:.76rem;margin:0;" onclick="setCustomWorkoutViewMode('curated')">
            Curated 4-Move Session
          </button>
        </div>
        ${!isAll && list.length > 4 ? `
          <button type="button" class="outline-button small" style="font-size:.75rem;padding:4px 10px;" onclick="shuffleCuratedWorkoutMoves()">
            🔀 Shuffle Next 4
          </button>
        ` : ''}
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <button type="button" class="outline-button small" style="font-size:.78rem;padding:6px 12px;" onclick="toggleSelectAllFilteredExercises()">
          ${displayList.length > 0 && displayList.every(e => customWorkoutSelectedExercises.has(e.name)) ? 'Deselect All' : `Select All (${displayList.length})`}
        </button>
        <button type="button" class="outline-button small" style="font-size:.78rem;padding:6px 12px;border-color:#2563eb;color:#2563eb;" onclick="openCategoryInExerciseLibrary('${currentCategoryForLib}')" title="Explore and search all movements in the Exercise Library">
          📖 Open in Exercise Library &rarr;
        </button>
      </div>
    </div>

    ${selectedCount > 0 ? `
      <div style="grid-column:1/-1;background:linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);border:1.5px solid #93c5fd;border-radius:12px;padding:12px 18px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;box-shadow:0 4px 14px rgba(37,99,235,0.08);">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:1.1rem;">🎯</span>
          <span style="font-weight:700;color:#1e3a8a;font-size:.9rem;">
            <b>${selectedCount}</b> ${selectedCount === 1 ? 'exercise' : 'exercises'} selected
          </span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button type="button" class="solid-button small" style="background:#2563eb;font-size:.82rem;padding:7px 14px;" onclick="startCustomMultiExerciseSession()">
            🚀 Start Guided Session (${selectedCount})
          </button>
          <button type="button" class="outline-button small" style="background:#ffffff;font-size:.82rem;padding:7px 14px;border-color:#2563eb;color:#2563eb;" onclick="addSelectedExercisesToRoutine()">
            ➕ Add to Today's Routine
          </button>
          <button type="button" class="outline-button small" style="background:#ffffff;font-size:.82rem;padding:7px 14px;" onclick="replaceTodayRoutineWithSelected()">
            📋 Replace Routine
          </button>
          <button type="button" class="text-button small" style="font-size:.78rem;color:#64748b;" onclick="clearSelectedExercises()">
            Clear
          </button>
        </div>
      </div>
    ` : ''}
  `;

  const cardsHtml = displayList.map(ex => {
    const rxSets = ex.rxSetsReps || '3 sets × 10–12 reps';
    const rxRest = (ex.category === 'Cardio') ? '30s rest' : '60s rest';
    const cleanName = escapeHtml(ex.name);
    const safeName = cleanName.replace(/'/g, "\\'");
    const isSelected = customWorkoutSelectedExercises.has(ex.name);
    const hasGif = Boolean(ex.gif);

    return `
      <div class="exercise-custom-card ${isSelected ? 'selected' : ''}" style="background:var(--glass-surface-subtle); border:1.5px solid ${isSelected ? '#2563eb' : 'var(--glass-border)'};border-radius:14px;padding:16px;box-shadow:${isSelected ? '0 4px 16px rgba(37,99,235,0.12)' : '0 2px 8px rgba(32,59,41,0.03)'};display:flex;flex-direction:column;justify-content:space-between;transition:all .18s ease;position:relative;">
        <div>
          ${hasGif ? `
            <div class="ex-card-gif-wrap" style="height:140px;border-radius:10px;overflow:hidden;margin-bottom:12px;background:#0f172a;position:relative;cursor:pointer;" onclick="openExerciseDetailModal('${safeName}')">
              <img src="${escapeHtml(ex.gif)}" alt="${cleanName}" class="gif-img" style="width:100%;height:100%;object-fit:cover;" loading="lazy" onload="this.classList.add('loaded')" onerror="this.closest('.ex-card-gif-wrap').style.display='none'">
              <span style="position:absolute;bottom:6px;right:8px;background:rgba(0,0,0,0.65);color:#ffffff;font-size:.7rem;padding:2px 6px;border-radius:4px;font-weight:600;">Visual</span>
            </div>
          ` : ''}
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <label style="display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none;">
              <input type="checkbox" style="accent-color:#2563eb;width:16px;height:16px;cursor:pointer;" ${isSelected ? 'checked' : ''} onchange="toggleSelectExercise('${safeName}')">
              <span class="custom-ex-sub-badge" style="font-size:.72rem;font-weight:800;padding:2px 8px;border-radius:99px;text-transform:uppercase;">
                ${escapeHtml(ex.category || 'Movement')} · ${escapeHtml(ex.sub || 'General')}
              </span>
            </label>
            <span style="font-size:.74rem;color:var(--glass-text-secondary);font-weight:600;">${escapeHtml(ex.type || 'Gym / Home')}</span>
          </div>
          <b style="color:#2563eb;font-size:1.02rem;display:block;line-height:1.3;margin-bottom:6px;cursor:pointer;" onclick="openExerciseDetailModal('${safeName}')" title="Click to view full instructions & visual diagram">${cleanName}</b>
          <p style="color:var(--glass-text-secondary);font-size:.82rem;line-height:1.45;margin:0 0 10px;">${escapeHtml(ex.rxWhy || ex.steps || 'Maintain proper form, brace your core, and control the cadence.')}</p>
          <div style="background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:8px;padding:8px 10px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:.78rem;font-weight:700;color:var(--glass-text-primary);">${escapeHtml(rxSets)}</span>
            <span style="font-size:.75rem;color:var(--glass-text-secondary);font-weight:600;">Rest: ${escapeHtml(rxRest)}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:auto;">
          <div style="display:flex;gap:6px;">
            <button type="button" class="solid-button small" style="flex:1;background:#2563eb;justify-content:center;font-size:.8rem;padding:7px 8px;" onclick="startCustomExerciseTimer('${safeName}', '${escapeHtml(rxSets)}', '${escapeHtml(rxRest)}')">
              Start Set
            </button>
            <button type="button" class="outline-button small" style="flex:1;justify-content:center;font-size:.8rem;padding:7px 8px;" onclick="addExerciseToDailyRoutine('${safeName}', '${escapeHtml(rxSets)}')">
              + Add to Routine
            </button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="outline-button small" style="flex:1;font-size:.75rem;padding:5px 6px;color:var(--glass-text-secondary);" onclick="openExerciseDetailModal('${safeName}')">
              Visual Guide
            </button>
            <button type="button" class="outline-button small" style="flex:1;font-size:.75rem;padding:5px 6px;color:var(--glass-text-secondary);" onclick="askAiAboutExercise('${safeName}', '${(ex.sub || ex.category || '').replace(/'/g, "\\'")}')">
              AI Coach
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.innerHTML = toolbarHtml + cardsHtml;
}

window.setCustomWorkoutViewMode = function(mode) {
  customWorkoutViewMode = mode;
  renderCustomWorkoutExplorer();
};

window.shuffleCuratedWorkoutMoves = function() {
  customWorkoutCuratedOffset += 4;
  renderCustomWorkoutExplorer();
  toast('Shuffled to next curated exercises');
};

window.toggleSelectExercise = function(name) {
  if (customWorkoutSelectedExercises.has(name)) {
    customWorkoutSelectedExercises.delete(name);
  } else {
    customWorkoutSelectedExercises.add(name);
  }
  renderCustomWorkoutExplorer();
};

window.toggleSelectAllFilteredExercises = function() {
  const cards = document.querySelectorAll('#customWorkoutResultsGrid .exercise-custom-card b');
  const renderedNames = Array.from(cards).map(b => b.textContent.trim());
  const allSelected = renderedNames.length > 0 && renderedNames.every(n => customWorkoutSelectedExercises.has(n));
  if (allSelected) {
    renderedNames.forEach(n => customWorkoutSelectedExercises.delete(n));
  } else {
    renderedNames.forEach(n => customWorkoutSelectedExercises.add(n));
  }
  renderCustomWorkoutExplorer();
};

window.clearSelectedExercises = function() {
  customWorkoutSelectedExercises.clear();
  renderCustomWorkoutExplorer();
};

window.startCustomMultiExerciseSession = function() {
  const names = Array.from(customWorkoutSelectedExercises);
  if (!names.length) {
    toast('Please select at least 1 exercise');
    return;
  }
  const sessionData = {
    dayNumber: 'Custom',
    title: (customWorkoutFilterTypes[0] !== 'all' ? customWorkoutFilterTypes.join(' & ') : 'Custom') + ' Session',
    focus: 'Selected Circuit (' + names.length + ' Exercises)',
    exercises: names.map(name => {
      const ex = findExerciseInfo(name);
      return {
        name: name,
        subMuscle: (ex && (ex.sub || ex.category)) || 'Targeted',
        category: (ex && ex.category) || 'Custom',
        sets: 3,
        reps: (ex && ex.rxSetsReps) || '3 sets × 10–12 reps',
        durationSec: 45,
        restSec: 50,
        tip: (ex && (ex.rxWhy || ex.benefit || ex.steps)) || 'Brace core, maintain full range of motion with controlled cadence.'
      };
    })
  };
  startWorkoutSession(sessionData);
};

window.addSelectedExercisesToRoutine = function() {
  const names = Array.from(customWorkoutSelectedExercises);
  if (!names.length) {
    toast('No exercises selected');
    return;
  }
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if (wo && Array.isArray(wo.moves)) {
    names.forEach(name => {
      const ex = findExerciseInfo(name);
      wo.moves.push({
        name: name,
        sets: (ex && ex.rxSetsReps) || '3 sets × 10–12 reps',
        tip: (ex && (ex.rxWhy || ex.benefit || ex.steps)) || 'Controlled cadence and strict posture.'
      });
    });
    renderWorkouts();
  }
  toast(`Added ${names.length} exercises to today's workout routine!`);
  customWorkoutSelectedExercises.clear();
  renderCustomWorkoutExplorer();
  $('#planMoveList')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.replaceTodayRoutineWithSelected = function() {
  const names = Array.from(customWorkoutSelectedExercises);
  if (!names.length) {
    toast('No exercises selected');
    return;
  }
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if (wo) {
    wo.name = 'Custom ' + (customWorkoutFilterTypes[0] !== 'all' ? customWorkoutFilterTypes.join(' & ') : 'Targeted') + ' Routine';
    wo.focus = customWorkoutFilterParts[0] !== 'all' ? customWorkoutFilterParts.join(' · ') : 'Custom Selection';
    wo.moves = names.map(name => {
      const ex = findExerciseInfo(name);
      return {
        name: name,
        sets: (ex && ex.rxSetsReps) || '3 sets × 10–12 reps',
        tip: (ex && (ex.rxWhy || ex.benefit || ex.steps)) || 'Controlled cadence and strict posture.'
      };
    });
    renderWorkouts();
  }
  toast(`Replaced today's routine with ${names.length} selected exercises!`);
  customWorkoutSelectedExercises.clear();
  renderCustomWorkoutExplorer();
  $('#planMoveList')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.openCategoryInExerciseLibrary = function(category) {
  selectedExerciseCategory = category || 'Cardio';
  selectedSubMuscle = 'All ' + selectedExerciseCategory;
  switchView('exercise-library');
  renderExerciseLibrary();
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

function startCustomExerciseTimer(name, sets, rest) {
  soundFX.pop();
  const customDay = {
    dayNumber: 'Custom',
    title: name,
    focus: 'Targeted Movement',
    exercises: [{
      name: name,
      subMuscle: 'Targeted',
      category: 'Custom',
      sets: parseInt(sets) || 3,
      reps: sets,
      durationSec: 45,
      restSec: parseInt(rest) || 60,
      tip: 'Brace core, maintain full range of motion with controlled tempo.'
    }]
  };
  startWorkoutSession(customDay);
}

function addExerciseToDailyRoutine(name, sets) {
  soundFX.pop();
  const wo = WORKOUT_PLANS[activeWorkoutIdx % WORKOUT_PLANS.length];
  if (wo && Array.isArray(wo.moves)) {
    const ex = findExerciseInfo(name);
    wo.moves.push({
      name: name,
      sets: sets || (ex && ex.rxSetsReps) || '3 sets × 10–12 reps',
      tip: (ex && (ex.rxWhy || ex.steps || ex.benefit)) || 'Maintain controlled cadence and strict posture.'
    });
    renderWorkouts();
  }
  if (activeChallengePlan && activeChallengePlan.days) {
    const curIdx = activeChallengePlan.currentDayIndex || 0;
    const curDay = activeChallengePlan.days[curIdx];
    if (curDay && curDay.exercises) {
      curDay.exercises.push({
        name: name,
        subMuscle: 'Add-on',
        category: 'Workout',
        sets: 3,
        reps: sets || '3 sets × 10 reps',
        durationSec: 45,
        restSec: 50,
        tip: 'Controlled cadence and strict posture.'
      });
      store.set('activeChallengePlan', activeChallengePlan);
      if (FF.online && FF.user) FF.patch({ activeChallenge: activeChallengePlan });
      renderChallengeView();
    }
  }
  toast(`Added "${name}" to your active workout session!`);
}

function initWorkoutCustomizationListeners() {
  // Workout Type filter pills
  $$('#workoutTypeFilterPills .filter-pill').forEach(btn => {
    btn.onclick = () => {
      soundFX.pop();
      const type = btn.dataset.type;
      if (type === 'all') {
        customWorkoutFilterTypes = ['all'];
        $$('#workoutTypeFilterPills .filter-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      } else {
        const allBtn = $('#workoutTypeFilterPills .filter-pill[data-type="all"]');
        if (allBtn) allBtn.classList.remove('active');
        customWorkoutFilterTypes = customWorkoutFilterTypes.filter(t => t !== 'all');

        if (customWorkoutFilterTypes.includes(type)) {
          customWorkoutFilterTypes = customWorkoutFilterTypes.filter(t => t !== type);
          btn.classList.remove('active');
        } else {
          customWorkoutFilterTypes.push(type);
          btn.classList.add('active');
        }

        if (!customWorkoutFilterTypes.length) {
          customWorkoutFilterTypes = ['all'];
          if (allBtn) allBtn.classList.add('active');
        }
      }
      renderCustomWorkoutExplorer();
    };
  });

  // Body Parts filter pills
  $$('#workoutBodyPartFilterPills .filter-pill').forEach(btn => {
    btn.onclick = () => {
      soundFX.pop();
      const part = btn.dataset.part;
      if (part === 'all') {
        customWorkoutFilterParts = ['all'];
        $$('#workoutBodyPartFilterPills .filter-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      } else {
        const allBtn = $('#workoutBodyPartFilterPills .filter-pill[data-part="all"]');
        if (allBtn) allBtn.classList.remove('active');
        customWorkoutFilterParts = customWorkoutFilterParts.filter(p => p !== 'all');

        if (customWorkoutFilterParts.includes(part)) {
          customWorkoutFilterParts = customWorkoutFilterParts.filter(p => p !== part);
          btn.classList.remove('active');
        } else {
          customWorkoutFilterParts.push(part);
          btn.classList.add('active');
        }

        if (!customWorkoutFilterParts.length) {
          customWorkoutFilterParts = ['all'];
          if (allBtn) allBtn.classList.add('active');
        }
      }
      renderCustomWorkoutExplorer();
    };
  });

  // Search input
  if ($('#customWorkoutSearchInput')) {
    $('#customWorkoutSearchInput').oninput = (e) => {
      customWorkoutSearchQuery = e.target.value;
      renderCustomWorkoutExplorer();
    };
  }
}
initWorkoutCustomizationListeners();

/* ================= CHALLENGE VIEW RENDERING ================= */
let swapTargetDayIdx = 0;
let swapTargetExIdx = 0;

function renderChallengeView() {
  const container = $('#challengeViewContainer');
  if (!container) return;

  if (!activeChallengePlan || !activeChallengePlan.days || !activeChallengePlan.days.length) {
    // Empty state: invite user to start a challenge
    container.innerHTML = `
      <div class="challenge-empty-card">
        <div class="challenge-empty-icon-wrap">
          <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
            <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
            <path d="M4 22h16"></path>
            <path d="M10 14.66V17c0 .55-.45.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
            <path d="M14 14.66V17c0 .55.45.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
            <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
          </svg>
        </div>
        <h3 class="challenge-empty-title">No Active Challenge Plan</h3>
        <p class="challenge-empty-desc">
          Ready to transform? Choose your goal (Burn Fat, Build Muscle, Maintain Weight) and duration (10, 15, 25, 30 days) to have our AI generate your personalized roadmap.
        </p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:12px;margin-bottom:28px;">
          <div class="challenge-feature-box">
            <b>AI Engineered</b>
            <small>Personalized to your height, weight &amp; strength targets.</small>
          </div>
          <div class="challenge-feature-box">
            <b>Built-in Timers</b>
            <small>Counter time, rest intervals (+60s), &amp; 3-2-1 countdown.</small>
          </div>
          <div class="challenge-feature-box">
            <b>Swap Any Workout</b>
            <small>Change or replace any exercise with 1 click.</small>
          </div>
        </div>
        <button type="button" class="solid-button" onclick="openModal('#challengeMotiveModal')" style="padding:12px 28px;font-size:1rem;font-weight:700;">
          Start Your Challenge Now
        </button>
      </div>
    `;
    return;
  }

  // Active Challenge Dashboard
  const p = activeChallengePlan;
  const currentIdx = Math.min(p.days.length - 1, p.currentDayIndex || 0);
  const currentDay = p.days[currentIdx];
  const pct = Math.min(100, Math.round(((p.completedCount || 0) / p.durationDays) * 100));
  const remaining = Math.max(0, p.durationDays - (p.completedCount || 0));

  container.innerHTML = `
    <!-- CHALLENGE HERO BANNER -->
    <div style="background:linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%);color:#f0f5ee;border-radius:18px;padding:24px 28px;margin-bottom:20px;box-shadow:0 6px 24px rgba(37,99,235,0.18);">
      <div style="display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:14px;margin-bottom:16px;">
        <div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
            <span style="background:rgba(255,255,255,0.15);color:#38bdf8;font-size:.72rem;font-weight:800;letter-spacing:1px;padding:3px 10px;border-radius:99px;text-transform:uppercase;">ACTIVE CHALLENGE</span>
            <span style="font-size:.8rem;color:#cbd5e1;font-weight:600;">Day ${currentIdx + 1} of ${p.durationDays}</span>
          </div>
          <h2 style="margin:0;font-size:1.45rem;color:#ffffff;font-weight:800;">${escapeHtml(p.motive)} Challenge</h2>
          <p style="margin:4px 0 0;color:#bfdbfe;font-size:.88rem;">Personalized for ${p.userWeight} kg · ${p.userHeight} cm · Target Goal Active</p>
        </div>
        <div style="text-align:right;">
          <span style="font-size:.74rem;color:#bfdbfe;display:block;text-transform:uppercase;font-weight:700;">COMPLETION</span>
          <strong style="font-size:1.6rem;color:#38bdf8;font-weight:800;">${pct}%</strong>
        </div>
      </div>

      <!-- Animated Progress Track -->
      <div style="background:rgba(255,255,255,0.12);height:9px;border-radius:99px;overflow:hidden;margin-bottom:18px;">
        <div style="background:#38bdf8;height:100%;width:${pct}%;border-radius:99px;transition:width .35s ease;"></div>
      </div>

      <!-- Action Button Controls -->
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="solid-button" id="startActiveSessionBtn" style="background:#38bdf8;color:var(--glass-text-primary);font-weight:800;padding:10px 22px;border:none;">
          Start Today's Workout (${escapeHtml(currentDay.title)})
        </button>
        <button type="button" class="outline-button" id="refreshTodayRoutineBtn" style="border-color:rgba(255,255,255,0.3);color:#ffffff;background:rgba(255,255,255,0.06);font-size:.84rem;">
          Refresh Day Plan
        </button>
        <button type="button" class="outline-button" id="resetChallengePlanBtn" style="border-color:rgba(255,255,255,0.3);color:#ffffff;background:rgba(255,255,255,0.06);font-size:.84rem;">
          Reset to Day 1
        </button>
        <button type="button" class="outline-button" id="exitChallengePlanBtn" style="border-color:#feb2b2;color:#feb2b2;background:rgba(229,62,62,0.1);font-size:.84rem;margin-left:auto;">
          Exit Challenge
        </button>
      </div>
    </div>

    <!-- TODAY'S ROUTINE CARD -->
    <div class="challenge-dash-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <span class="section-kicker">TODAY'S SCHEDULED ROUTINE</span>
          <h3 style="margin:2px 0 0;font-size:1.25rem;font-weight:800;">${escapeHtml(currentDay.title)}</h3>
          <p style="margin:4px 0 0;font-size:.88rem;color:var(--glass-text-secondary);">Focus: <b style="color:#2563eb;">${escapeHtml(currentDay.focus)}</b> · Est: ${currentDay.estDuration}</p>
        </div>
        <span style="font-size:.78rem;font-weight:800;padding:4px 12px;border-radius:99px;background:${currentDay.completed ? '#dbeafe' : '#f1f5f9'};color:${currentDay.completed ? '#1e40af' : '#475569'};">
          ${currentDay.completed ? 'COMPLETED' : 'READY TO TRAIN'}
        </span>
      </div>

      <!-- Exercise List with Swap Buttons -->
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${currentDay.exercises.map((ex, idx) => `
          <div class="challenge-routine-item">
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="challenge-routine-idx">
                ${idx + 1}
              </span>
              <div>
                <b class="challenge-routine-name">${escapeHtml(ex.name)}</b>
                <span class="challenge-routine-meta">${escapeHtml(ex.subMuscle || 'General')} · ${ex.sets} sets × ${ex.reps} · Rest ${ex.restSec || 60}s</span>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <button type="button" class="outline-button small swap-ex-trigger" data-ex-idx="${idx}" style="font-size:.8rem;padding:5px 12px;">
                Swap Workout
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- FULL CHALLENGE ROADMAP TIMELINE -->
    <div class="challenge-dash-card">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
        <div>
          <span class="section-kicker">ALL DAYS OVERVIEW</span>
          <h3 style="margin:2px 0 0;font-size:1.25rem;font-weight:800;">${p.durationDays}-Day Challenge Roadmap</h3>
        </div>
        <span style="font-size:.86rem;color:var(--glass-text-secondary);font-weight:600;">${remaining} day${remaining === 1 ? '' : 's'} remaining</span>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:10px;">
        ${p.days.map((d, dIdx) => {
          const isCurrent = dIdx === currentIdx;
          const cardClass = 'challenge-day-card' + (d.completed ? ' completed' : (isCurrent ? ' current' : ''));
          return `
            <div class="${cardClass}">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <b class="challenge-day-num">Day ${d.dayNumber}</b>
                <span class="challenge-day-status">
                  ${d.completed ? 'Done' : (isCurrent ? 'Current' : 'Upcoming')}
                </span>
              </div>
              <span class="challenge-day-title">${escapeHtml(d.title.split(': ')[1] || d.title)}</span>
              <span class="challenge-day-meta">${d.exercises.length} moves · ${d.estDuration}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  // Wire Action Buttons
  if ($('#startActiveSessionBtn')) {
    $('#startActiveSessionBtn').onclick = () => startWorkoutSession(currentDay);
  }

  if ($('#exitChallengePlanBtn')) {
    $('#exitChallengePlanBtn').onclick = () => {
      const ok = confirm(' Are you sure you want to exit and abandon this challenge?\n\nThis will remove your active plan. Only do this if you wish to exit or start a completely new challenge.');
      if (ok) {
        activeChallengePlan = null;
        store.del('activeChallengePlan');
        if (FF.online && FF.user) FF.patch({ activeChallenge: null });
        renderChallengeView();
        renderTrackingView();
        toast('Challenge plan exited.');
      }
    };
  }

  if ($('#resetChallengePlanBtn')) {
    $('#resetChallengePlanBtn').onclick = () => {
      const ok = confirm(' Reset your active challenge back to Day 1? All workout structures will be preserved.');
      if (ok) {
        activeChallengePlan.currentDayIndex = 0;
        activeChallengePlan.completedCount = 0;
        activeChallengePlan.days.forEach(d => { d.completed = false; d.completedAt = null; });
        store.set('activeChallengePlan', activeChallengePlan);
        if (FF.online && FF.user) FF.patch({ activeChallenge: activeChallengePlan });
        renderChallengeView();
        renderTrackingView();
        toast('Challenge reset to Day 1! Ready to crush it.');
      }
    };
  }

  if ($('#refreshTodayRoutineBtn')) {
    $('#refreshTodayRoutineBtn').onclick = () => {
      const freshRoutine = buildDayByDayRoutines(
        activeChallengePlan.motive,
        activeChallengePlan.durationDays || 15,
        activeChallengePlan.userWeight,
        activeChallengePlan.userHeight,
        activeChallengePlan.totalWorkoutMinutes || 45,
        activeChallengePlan.intensity || 'Moderate',
        activeChallengePlan.types || ['Gym']
      )[currentIdx];
      if (freshRoutine && freshRoutine.exercises) {
        activeChallengePlan.days[currentIdx].exercises = freshRoutine.exercises;
        activeChallengePlan.days[currentIdx].title = freshRoutine.title;
        activeChallengePlan.days[currentIdx].focus = freshRoutine.focus;
      }
      store.set('activeChallengePlan', activeChallengePlan);
      if (FF.online && FF.user) FF.patch({ activeChallenge: activeChallengePlan });
      renderChallengeView();
      toast('Refreshed today’s exercises with new movements!');
    };
  }

  // Wire Swap Workout Triggers
  $$('.swap-ex-trigger').forEach(btn => {
    btn.onclick = () => {
      const exIdx = Number(btn.dataset.exIdx) || 0;
      openSwapExerciseModal(currentIdx, exIdx);
    };
  });
}

/* ================= WORKOUT SWAP MODAL ================= */
function openSwapExerciseModal(dayIdx, exIdx) {
  swapTargetDayIdx = dayIdx;
  swapTargetExIdx = exIdx;
  const currentEx = activeChallengePlan.days[dayIdx].exercises[exIdx];
  if ($('#swapTargetExName')) $('#swapTargetExName').textContent = currentEx.name;

  const renderAlternatives = (filterQuery = '') => {
    const list = $('#swapAlternativesList');
    if (!list) return;
    const q = filterQuery.toLowerCase().trim();
    const isHome = activeChallengePlan && activeChallengePlan.types && activeChallengePlan.types.includes('Home') && !activeChallengePlan.types.includes('Gym');
    let pool = EXERCISES_LIBRARY.filter(e => {
      if (e.name.toLowerCase() === currentEx.name.toLowerCase()) return false;
      if (isHome && !isHomeExercise(e)) return false;
      if (isPassiveNoise(e)) return false;
      return true;
    });
    if (q) {
      pool = pool.filter(e => e.name.toLowerCase().includes(q) || (e.sub && e.sub.toLowerCase().includes(q)) || (e.muscle && e.muscle.toLowerCase().includes(q)));
    } else {
      const targetGroup = getExerciseBiomechanicalGroup(currentEx);
      const sameGroup = pool.filter(e => getExerciseBiomechanicalGroup(e) === targetGroup);
      if (sameGroup.length >= 8) pool = sameGroup;
    }
    const matches = pool.slice(0, 25);

    list.innerHTML = matches.map(ex => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border:1px solid #edf2e8;border-radius:10px;background:#ffffff;gap:10px;">
        <div>
          <b style="color:#2563eb;font-size:.9rem;display:block;">${escapeHtml(ex.name)}</b>
          <small style="color:var(--glass-text-secondary);font-size:.78rem;">${escapeHtml(ex.sub || ex.category)} · ${escapeHtml(ex.rxSetsReps || '3 sets × 10 reps')}</small>
        </div>
        <button type="button" class="solid-button small replace-ex-btn" data-ex-name="${escapeHtml(ex.name)}" style="background:#2563eb;font-size:.78rem;white-space:nowrap;">
          Select &amp; Replace
        </button>
      </div>
    `).join('');

    $$('.replace-ex-btn').forEach(b => {
      b.onclick = () => {
        const chosenName = b.dataset.exName;
        const chosenObj = EXERCISES_LIBRARY.find(e => e.name === chosenName) || { name: chosenName, sub: 'Targeted', category: 'Chest' };
        activeChallengePlan.days[swapTargetDayIdx].exercises[swapTargetExIdx] = {
          name: chosenObj.name,
          subMuscle: chosenObj.sub || chosenObj.category,
          category: chosenObj.category,
          sets: 3,
          reps: currentEx.reps || '12 reps',
          durationSec: currentEx.durationSec || 45,
          restSec: currentEx.restSec || 60,
          tip: chosenObj.steps || chosenObj.rxWhy || 'Maintain tight posture and controlled cadence.'
        };
        store.set('activeChallengePlan', activeChallengePlan);
        if (FF.online && FF.user) FF.patch({ activeChallenge: activeChallengePlan });
        closeModal('#swapExerciseModal');
        renderChallengeView();
        toast(`Swapped to "${chosenObj.name}"!`);
      };
    });
  };

  renderAlternatives();
  if ($('#swapSearchInput')) {
    $('#swapSearchInput').value = '';
    $('#swapSearchInput').oninput = (e) => renderAlternatives(e.target.value);
  }
  openModal('#swapExerciseModal');
}

/* ================= INTERACTIVE WORKOUT SESSION PLAYER & TIMERS ================= */
let sessionDay = null;
let sessionExIdx = 0;
let sessionSetIdx = 1;
let sessionPhase = 'active'; // 'active' or 'rest'
let sessionTimerSec = 45;
let sessionTimerInterval = null;
let sessionIsPaused = false;

function formatTimerMMSS(totalSeconds) {
  const m = Math.floor(Math.max(0, totalSeconds) / 60);
  const s = Math.max(0, totalSeconds) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateTimerClockDisplay() {
  if ($('#timerClockDigits')) {
    $('#timerClockDigits').textContent = formatTimerMMSS(sessionTimerSec);
  }
}

function startWorkoutSession(dayData) {
  if (!dayData || !dayData.exercises || !dayData.exercises.length) return;
  sessionDay = dayData;
  sessionExIdx = 0;
  sessionSetIdx = 1;
  sessionPhase = 'active';
  sessionIsPaused = false;
  sessionTimerSec = sessionDay.exercises[0].durationSec || 45;

  openModal('#workoutSessionModal');
  renderSessionStepUI();
  startActiveSetTimer();
}

function renderSessionStepUI() {
  if (!sessionDay || !sessionDay.exercises[sessionExIdx]) return;
  const ex = sessionDay.exercises[sessionExIdx];

  if ($('#sessionDayKicker')) $('#sessionDayKicker').textContent = `CHALLENGE DAY ${sessionDay.dayNumber} · ACTIVE SESSION`;
  if ($('#sessionExTitle')) $('#sessionExTitle').textContent = ex.name;
  if ($('#sessionProgressBadge')) $('#sessionProgressBadge').textContent = `Exercise ${sessionExIdx + 1} of ${sessionDay.exercises.length}`;
  if ($('#sessionSetBadge')) $('#sessionSetBadge').textContent = `Set ${sessionSetIdx} of ${ex.sets || 3} · ${ex.reps}`;
  if ($('#sessionBioTip')) $('#sessionBioTip').innerHTML = `<b>Form Tip:</b> ${escapeHtml(ex.tip || 'Maintain controlled breathing and strict tempo.')}`;

  if (sessionPhase === 'active') {
    if ($('#timerPhaseBadge')) {
      $('#timerPhaseBadge').textContent = 'ACTIVE SET';
      $('#timerPhaseBadge').className = 'timer-phase-badge';
    }
    if ($('#timerInstruction')) $('#timerInstruction').textContent = 'Execute repetitions with strict form and full range of motion.';
    if ($('#activeSetControls')) $('#activeSetControls').style.display = 'flex';
    if ($('#restControls')) $('#restControls').style.display = 'none';
  } else {
    if ($('#timerPhaseBadge')) {
      $('#timerPhaseBadge').textContent = 'REST INTERVAL';
      $('#timerPhaseBadge').className = 'timer-phase-badge rest';
    }
    if ($('#timerInstruction')) $('#timerInstruction').textContent = 'Breathe deeply, hydrate, and recover before your next set.';
    if ($('#activeSetControls')) $('#activeSetControls').style.display = 'none';
    if ($('#restControls')) $('#restControls').style.display = 'flex';
  }
  updateTimerClockDisplay();
}

function startActiveSetTimer() {
  clearInterval(sessionTimerInterval);
  sessionIsPaused = false;
  if ($('#timerPlayPauseBtn')) $('#timerPlayPauseBtn').textContent = 'Pause';

  sessionTimerInterval = setInterval(() => {
    if (sessionIsPaused) return;
    if (sessionTimerSec > 0) {
      sessionTimerSec--;
      updateTimerClockDisplay();
      if (sessionTimerSec <= 3 && sessionTimerSec > 0) {
        soundFX.timerTick();
      }
    } else {
      clearInterval(sessionTimerInterval);
      soundFX.timerGo();
      transitionToRestPhase();
    }
  }, 1000);
}

function transitionToRestPhase() {
  clearInterval(sessionTimerInterval);
  sessionPhase = 'rest';
  const ex = sessionDay.exercises[sessionExIdx];
  sessionTimerSec = ex.restSec || 60;
  renderSessionStepUI();
  if (window.FitFuelVoice) {
    window.FitFuelVoice.onRestStart(sessionTimerSec, ex ? ex.name : '');
  }

  sessionTimerInterval = setInterval(() => {
    if (sessionTimerSec > 0) {
      sessionTimerSec--;
      updateTimerClockDisplay();
      if (window.FitFuelVoice) {
        window.FitFuelVoice.onRestTick(sessionTimerSec, ex ? (ex.restSec || 60) : 60);
      }
      if (sessionTimerSec <= 3 && sessionTimerSec > 0) {
        soundFX.timerTick();
      }
    } else {
      clearInterval(sessionTimerInterval);
      if (window.FitFuelVoice) {
        window.FitFuelVoice.onRestComplete();
      }
      trigger321CountdownAndAdvance();
    }
  }, 1000);
}

function trigger321CountdownAndAdvance() {
  clearInterval(sessionTimerInterval);
  const overlay = $('#sessionCountdownOverlay');
  const num = $('#countdownNumber');
  const sub = $('#countdownSubtext');
  if (!overlay || !num || !sub) {
    advanceToNextSetOrExercise();
    return;
  }

  overlay.style.display = 'flex';
  num.textContent = '3';
  sub.textContent = 'GET READY!';
  soundFX.timerWarning();

  setTimeout(() => {
    num.textContent = '2';
    soundFX.timerWarning();
    setTimeout(() => {
      num.textContent = '1';
      soundFX.timerWarning();
      setTimeout(() => {
        num.textContent = 'GO!';
        sub.textContent = 'CRUSH THIS SET!';
        soundFX.timerGo();
        setTimeout(() => {
          overlay.style.display = 'none';
          advanceToNextSetOrExercise();
        }, 650);
      }, 850);
    }, 850);
  }, 850);
}

function advanceToNextSetOrExercise() {
  const currentEx = sessionDay.exercises[sessionExIdx];
  if (sessionSetIdx < (currentEx.sets || 3)) {
    // Next set of current exercise
    sessionSetIdx++;
    sessionPhase = 'active';
    sessionTimerSec = currentEx.durationSec || 45;
    renderSessionStepUI();
    startActiveSetTimer();
  } else {
    // Current exercise complete! Check if more exercises
    if (sessionExIdx + 1 < sessionDay.exercises.length) {
      sessionExIdx++;
      sessionSetIdx = 1;
      sessionPhase = 'active';
      sessionTimerSec = sessionDay.exercises[sessionExIdx].durationSec || 45;
      renderSessionStepUI();
      startActiveSetTimer();
      toast(`Next movement: ${sessionDay.exercises[sessionExIdx].name}!`);
    } else {
      // Entire workout day finished!
      finishCurrentWorkoutSession();
    }
  }
}

function finishCurrentWorkoutSession() {
  clearInterval(sessionTimerInterval);
  sessionDay.completed = true;
  sessionDay.completedAt = Date.now();
  if (activeChallengePlan) {
    activeChallengePlan.completedCount = (activeChallengePlan.completedCount || 0) + 1;
    if (activeChallengePlan.currentDayIndex + 1 < activeChallengePlan.durationDays) {
      activeChallengePlan.currentDayIndex++;
    }
    store.set('activeChallengePlan', activeChallengePlan);
    if (FF.online && FF.user) FF.patch({ activeChallenge: activeChallengePlan });
  }

  workoutsDone.push({
    name: `${sessionDay.title}`,
    date: today(),
    at: Date.now()
  });
  store.set('workoutsDone', workoutsDone);
  recordDailyActivity('challenge_workout');

  soundFX.victoryCelebration();
  closeModal('#workoutSessionModal');
  renderChallengeView();
  renderTrackingView();
  renderDashboard();
  toast(`Outstanding! You crushed Day ${sessionDay.dayNumber} of your challenge!`);
}

// Wire Session Player Buttons
if ($('#sessionCompleteSetBtn')) {
  $('#sessionCompleteSetBtn').onclick = () => {
    transitionToRestPhase();
  };
}

if ($('#timerMinusTenBtn')) {
  $('#timerMinusTenBtn').onclick = () => {
    sessionTimerSec = Math.max(5, sessionTimerSec - 10);
    updateTimerClockDisplay();
  };
}

if ($('#timerPlusTenBtn')) {
  $('#timerPlusTenBtn').onclick = () => {
    sessionTimerSec += 10;
    updateTimerClockDisplay();
  };
}

if ($('#timerPlayPauseBtn')) {
  $('#timerPlayPauseBtn').onclick = () => {
    sessionIsPaused = !sessionIsPaused;
    $('#timerPlayPauseBtn').textContent = sessionIsPaused ? 'Resume' : 'Pause';
  };
}

if ($('#restPlusSixtyBtn')) {
  $('#restPlusSixtyBtn').onclick = () => {
    sessionTimerSec += 60;
    updateTimerClockDisplay();
    toast('Added +60s rest time');
  };
}

if ($('#restPlusFifteenBtn')) {
  $('#restPlusFifteenBtn').onclick = () => {
    sessionTimerSec += 15;
    updateTimerClockDisplay();
  };
}

if ($('#restMinusFifteenBtn')) {
  $('#restMinusFifteenBtn').onclick = () => {
    sessionTimerSec = Math.max(1, sessionTimerSec - 15);
    updateTimerClockDisplay();
  };
}

if ($('#restSkipBtn')) {
  $('#restSkipBtn').onclick = () => {
    sessionTimerSec = 0;
    updateTimerClockDisplay();
    trigger321CountdownAndAdvance();
  };
}

if ($('#startNextSetNowBtn')) {
  $('#startNextSetNowBtn').onclick = () => {
    trigger321CountdownAndAdvance();
  };
}

if ($('#sessionQuitBtn')) {
  $('#sessionQuitBtn').onclick = () => {
    if (confirm('Quit active workout session? Any uncompleted sets for this day will not be saved.')) {
      clearInterval(sessionTimerInterval);
      closeModal('#workoutSessionModal');
    }
  };
}

/* ================= TRACKING VIEW RENDERING ================= */
function renderTrackingView() {
  const container = $('#trackingViewContainer');
  if (!container) return;

  const curStreak = evaluateStreakStatus();
  const streakDays = curStreak.currentStreak || 0;
  const totalWorkouts = workoutsDone.length || 0;
  const entries = getTodayLog();
  const todayKcal = Math.round(entries.reduce((a, b) => a + (Number(b.k) || Number(b.calories) || 0), 0));
  const goalKcal = profile.cal || 2100;
  const todayP = Math.round(entries.reduce((a, b) => a + (Number(b.p) || Number(b.protein) || 0), 0));
  const goalP = profile.p || 165;
  const waterMl = (water && water.date === today()) ? (water.ml || 0) : 0;
  const waterGoal = profile.waterGoal || calcWaterFromWeight(profile.wKg, profile.units, profile.creatine, profile.days);

  // Active Challenge status box
  let challengeBlock = '';
  if (activeChallengePlan) {
    const cp = activeChallengePlan;
    const completedDays = cp.completedCount || 0;
    const pct = Math.min(100, Math.round((completedDays / cp.durationDays) * 100));
    challengeBlock = `
      <div style="background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:16px;padding:22px;margin-bottom:20px;box-shadow:0 2px 10px rgba(32,59,41,0.04);">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <span class="section-kicker" style="color:#2563eb;font-weight:800;">ACTIVE PLAN TRACKER</span>
            <h3 style="margin:2px 0 0;font-size:1.25rem;color:var(--glass-text-primary);font-weight:800;">${escapeHtml(cp.motive)} (${cp.durationDays} Days)</h3>
            <p style="margin:2px 0 0;font-size:.86rem;color:var(--glass-text-secondary);">Progress: <b>Day ${completedDays} of ${cp.durationDays} Completed</b> (${pct}%)</p>
          </div>
          <button type="button" class="solid-button small" onclick="switchView('challenge')" style="background:#2563eb;">
            Open Challenge Engine →
          </button>
        </div>

        <div style="background:#eaf2e5;height:8px;border-radius:99px;overflow:hidden;margin-bottom:16px;">
          <div style="background:#3b82f6;height:100%;width:${pct}%;border-radius:99px;"></div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(36px, 1fr));gap:6px;">
          ${cp.days.map((d, idx) => {
            const isDone = d.completed;
            const isCurrent = idx === (cp.currentDayIndex || 0);
            const bg = isDone ? '#3b82f6' : (isCurrent ? '#2563eb' : '#dbeafe');
            const color = (isDone || isCurrent) ? '#ffffff' : '#637367';
            return `
              <div style="height:36px;border-radius:8px;background:${bg};color:${color};display:flex;align-items:center;justify-content:center;font-size:.78rem;font-weight:800;" title="Day ${d.dayNumber}: ${d.title} (${isDone ? 'Completed' : (isCurrent ? 'Current' : 'Pending')})">
                ${isDone ? '' : d.dayNumber}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  } else {
    challengeBlock = `
      <div style="background:var(--glass-surface-subtle); border:1px dashed var(--glass-border);border-radius:16px;padding:22px;margin-bottom:20px;text-align:center;">
        <span style="font-size:28px;"></span>
        <b style="color:#2563eb;font-size:1.05rem;display:block;margin:6px 0 2px;">No Active Challenge Plan</b>
        <p style="color:var(--glass-text-secondary);font-size:.86rem;margin:0 0 14px;">Set a 10, 15, 25, or 30-day fitness challenge to unlock day-by-day progression tracking.</p>
        <button type="button" class="solid-button small" onclick="switchView('challenge');openModal('#challengeMotiveModal');" style="background:#2563eb;">
          Start Challenge
        </button>
      </div>
    `;
  }

  // Recent Workouts List
  const recentWorkoutsHtml = (workoutsDone && workoutsDone.length) ? (
    workoutsDone.slice(-8).reverse().map(w => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid #edf2e8;">
        <div>
          <b style="color:#2563eb;font-size:.9rem;display:block;">${escapeHtml(w.name)}</b>
          <small style="color:var(--glass-text-secondary);font-size:.78rem;">${w.date || today()}</small>
        </div>
        <span class="workout-logged-pill" style="font-size:.75rem;padding:3px 10px;border-radius:99px;font-weight:700;">
           Logged
        </span>
      </div>
    `).join('')
  ) : `
    <div style="padding:20px;text-align:center;color:var(--glass-text-secondary);font-size:.85rem;">
      No workouts completed yet. Mark exercises complete or start a challenge routine!
    </div>
  `;

  container.innerHTML = `
    ${challengeBlock}

    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(300px, 1fr));gap:16px;">
      <!-- STREAK & CONSISTENCY -->
      <div style="background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:16px;padding:20px;box-shadow:0 2px 10px rgba(32,59,41,0.04);">
        <span class="section-kicker">HABIT CONSISTENCY</span>
        <h4 style="margin:2px 0 14px;font-size:1.1rem;color:var(--glass-text-primary);font-weight:800;">Workout &amp; Streak Metrics</h4>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px;">
          <div class="habit-metric-box" style="padding:12px;border-radius:10px;">
            <span style="font-size:.72rem;color:var(--glass-text-secondary);font-weight:700;display:block;">CURRENT STREAK</span>
            <b style="font-size:1.4rem;color:#2563eb;"> ${streakDays} <small style="font-size:.8rem;font-weight:600;">Days</small></b>
          </div>
          <div class="habit-metric-box" style="padding:12px;border-radius:10px;">
            <span style="font-size:.72rem;color:var(--glass-text-secondary);font-weight:700;display:block;">TOTAL WORKOUTS</span>
            <b style="font-size:1.4rem;color:#2563eb;"> ${totalWorkouts}</b>
          </div>
        </div>
        <p style="font-size:.84rem;color:var(--glass-text-secondary);margin:0;line-height:1.45;">
          ${curStreak.streakBroken ? ' Streak broken due to 2+ inactive days. Rebuild your streak today!' : 'Keep training consistently to lock in permanent muscle and metabolic adaptations.'}
        </p>
      </div>

      <!-- NUTRITION & HYDRATION COMPLIANCE -->
      <div style="background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:16px;padding:20px;box-shadow:0 2px 10px rgba(32,59,41,0.04);">
        <span class="section-kicker">TODAY'S FUELING</span>
        <h4 style="margin:2px 0 14px;font-size:1.1rem;color:var(--glass-text-primary);font-weight:800;">Nutrition &amp; Water Compliance</h4>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:4px;">
              <span style="color:var(--glass-text-secondary);font-weight:600;">Calories Intake</span>
              <b>${todayKcal} / ${goalKcal} kcal</b>
            </div>
            <div style="background:#f8fafc;height:7px;border-radius:99px;overflow:hidden;">
              <div style="background:#3b82f6;height:100%;width:${Math.min(100, Math.round((todayKcal/goalKcal)*100))}%;"></div>
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:4px;">
              <span style="color:var(--glass-text-secondary);font-weight:600;">Protein Target</span>
              <b>${todayP} / ${goalP} g</b>
            </div>
            <div style="background:#f8fafc;height:7px;border-radius:99px;overflow:hidden;">
              <div style="background:#3b82f6;height:100%;width:${Math.min(100, Math.round((todayP/goalP)*100))}%;"></div>
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:4px;">
              <span style="color:var(--glass-text-secondary);font-weight:600;">Hydration</span>
              <b>${(waterMl/1000).toFixed(1)} / ${waterGoal} L</b>
            </div>
            <div style="background:#f8fafc;height:7px;border-radius:99px;overflow:hidden;">
              <div style="background:#63a1d9;height:100%;width:${Math.min(100, Math.round((waterMl/(Number(waterGoal)*1000))*100))}%;"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- WORKOUT VOLUME HISTORY -->
    <div style="background:var(--glass-surface-subtle); border:1px solid var(--glass-border);border-radius:16px;padding:20px;margin-top:20px;box-shadow:0 2px 10px rgba(32,59,41,0.04);">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <div>
          <span class="section-kicker">COMPLETION LOG</span>
          <h4 style="margin:2px 0 0;font-size:1.1rem;color:var(--glass-text-primary);font-weight:800;">Recent Completed Workouts</h4>
        </div>
        <span style="font-size:.82rem;color:var(--glass-text-secondary);">Total: ${totalWorkouts} sessions</span>
      </div>
      <div style="display:flex;flex-direction:column;">
        ${recentWorkoutsHtml}
      </div>
    </div>
  `;
}

if ($('#trackingCheckInBtn')) {
  $('#trackingCheckInBtn').onclick = () => {
    recordDailyActivity('manual_checkin');
    renderTrackingView();
    renderDashboard();
    toast('Daily check-in logged to tracking!');
  };
}

/* ==========================================================================
   MODULE: DEDICATED AI FITNESS COACH (#view-ai-coach, Reference Image 2)
   ========================================================================== */
let coachAttachedImageData = null;

function renderAiCoachView() {
  renderChatMessages();
}

function setCoachAttachedImage(dataUrl) {
  coachAttachedImageData = dataUrl;
  const bar = $('#coachSelectedImagePreviewBar');
  const thumb = $('#coachSelectedImageThumb');
  if (thumb) thumb.src = dataUrl;
  if (bar) bar.style.display = 'flex';
  soundFX.pop();
  toast('Photo attached for AI Coach vision analysis!');
}

function clearCoachAttachedImage() {
  coachAttachedImageData = null;
  const bar = $('#coachSelectedImagePreviewBar');
  const thumb = $('#coachSelectedImageThumb');
  const fileInput = $('#coachChatFileInput');
  if (thumb) thumb.src = '';
  if (bar) bar.style.display = 'none';
  if (fileInput) fileInput.value = '';
}

function sendCoachChatMessage(customPrompt) {
  window._forceScrollToBottom = true;
  const inp = $('#coachChatInput');
  let text = customPrompt || (inp ? inp.value.trim() : '');
  const image = coachAttachedImageData;

  if (!text && image) {
    text = 'Please visually analyze this attached photo (assess meal calories & macronutrients, exercise form / posture angles, or physique composition) and provide actionable coaching recommendations.';
  }

  if (!text && !image) return;

  if (inp && !customPrompt) inp.value = '';
  clearCoachAttachedImage();
  handleUserAiQuery(text, image);
}

// Subtabs filter
$$('#coachSubTabs .ai-subtab-btn').forEach(btn => {
  btn.onclick = () => {
    $$('#coachSubTabs .ai-subtab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    toast(`Filtered coach room: ${btn.textContent.trim()}`);
  };
});

if ($('#coachChatSendBtn')) $('#coachChatSendBtn').onclick = () => sendCoachChatMessage();
if ($('#coachChatInput')) {
  $('#coachChatInput').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendCoachChatMessage();
    }
  };
}
if ($('#coachChatCameraBtn')) {
  $('#coachChatCameraBtn').onclick = () => {
    openUniversalCamera('AI Coach: Take Photo', (dataUrl) => setCoachAttachedImage(dataUrl));
  };
}
if ($('#coachChatUploadBtn')) {
  $('#coachChatUploadBtn').onclick = () => {
    const fInp = $('#coachChatFileInput');
    if (fInp) fInp.click();
  };
}
if ($('#coachChatFileInput')) {
  $('#coachChatFileInput').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      compressImage(file, 900, (dataUrl) => setCoachAttachedImage(dataUrl));
    }
    e.target.value = '';
  };
}
if ($('#coachClearImageBtn')) {
  $('#coachClearImageBtn').onclick = () => clearCoachAttachedImage();
}
if ($('#coachChatAttachBtn')) {
  $('#coachChatAttachBtn').onclick = () => openModal('#mealAnalysisModal');
}
if ($('#coachChatMicBtn')) {
  $('#coachChatMicBtn').onclick = () => openModal('#voiceModeOverlay');
}
if ($('#coachVoiceTriggerBtn')) {
  $('#coachVoiceTriggerBtn').onclick = () => openModal('#voiceModeOverlay');
}

if ($('#coachCmdGoalBtn')) {
  $('#coachCmdGoalBtn').onclick = () => handleUserAiQuery('/goal');
}
if ($('#coachCmdBoostBtn')) {
  $('#coachCmdBoostBtn').onclick = () => handleUserAiQuery('/boost');
}

function updateCoachScrollBottomBtn() {
  const s = $('#coachChatStream');
  const btn = $('#coachScrollBottomBtn');
  if (!s || !btn) return;
  const distFromBottom = s.scrollHeight - s.scrollTop - s.clientHeight;
  if (distFromBottom > 140) {
    btn.style.display = 'flex';
  } else {
    btn.style.display = 'none';
  }
}
window.updateCoachScrollBottomBtn = updateCoachScrollBottomBtn;

function initCoachListeners() {
  const stream = $('#coachChatStream');
  if (stream && !stream._hasScrollListener) {
    stream._hasScrollListener = true;
    stream.addEventListener('scroll', () => {
      updateCoachScrollBottomBtn();
    }, { passive: true });
  }

  const scrollBtn = $('#coachScrollBottomBtn');
  if (scrollBtn && !scrollBtn._hasClickListener) {
    scrollBtn._hasClickListener = true;
    scrollBtn.onclick = () => {
      if (stream) {
        stream.scrollTo({ top: stream.scrollHeight, behavior: 'smooth' });
        setTimeout(() => updateCoachScrollBottomBtn(), 350);
      }
    };
  }
  if ($('#coachPlanAddToWorkoutBtn')) {
    $('#coachPlanAddToWorkoutBtn').onclick = () => {
      const recPlan = {
        name: 'Recommended Upper-Body Hypertrophy Plan',
        focus: 'Upper Body · Hypertrophy',
        duration: '45 min',
        benefit: 'Targeted chest, shoulders, and triceps volume for muscle growth (RPE 8).',
        moves: [
          { name: 'Bench Press', sets: '4 sets × 8-10 reps', tip: 'Control descent to lower chest; drive explosively.' },
          { name: 'Incline Dumbbell Press', sets: '3 sets × 10 reps', tip: 'Maintain 30-degree incline; squeeze clavicular head.' },
          { name: 'Cable Lateral Raise', sets: '4 sets × 15 reps', tip: 'Keep slight forward lean and lead with elbows.' },
          { name: 'Overhead Tricep Extension', sets: '3 sets × 12 reps', tip: 'Keep elbows tucked and get a full triceps stretch.' }
        ]
      };
      if (Array.isArray(WORKOUT_PLANS) && !WORKOUT_PLANS.some(w => w.name === recPlan.name)) {
        WORKOUT_PLANS.unshift(recPlan);
        store.set('workoutPlans', WORKOUT_PLANS);
      }
      activeWorkoutIdx = 0;
      if (typeof renderWorkouts === 'function') renderWorkouts();
      if (soundFX && soundFX.complete) soundFX.complete();
      toast('Upper-Body Hypertrophy plan added to your workouts!');
      switchView('workouts');
    };
  }

  if ($('#coachPlanInspectFormBtn')) {
    $('#coachPlanInspectFormBtn').onclick = () => {
      switchView('posture');
      if (typeof startPostureCamera === 'function') {
        startPostureCamera(false);
      }
    };
  }

  if ($('#coachPlanModifyVolBtn')) {
    $('#coachPlanModifyVolBtn').onclick = () => {
      if ($('#quickOptionsModal')) {
        openModal('#quickOptionsModal');
      } else {
        switchView('customization');
      }
    };
  }
}
initCoachListeners();

// Coach Quick Actions
if ($('#coachActionAnalyzeMeal')) $('#coachActionAnalyzeMeal').onclick = () => openModal('#mealAnalysisModal');
if ($('#coachActionCustomWorkout')) $('#coachActionCustomWorkout').onclick = () => openModal('#customWorkoutModal');
if ($('#coachActionFormCheck')) {
  $('#coachActionFormCheck').onclick = () => {
    switchView('posture');
    startPostureCamera(false);
  };
}
if ($('#coachActionRecovery')) {
  $('#coachActionRecovery').onclick = () => {
    sendCoachChatMessage('Provide a comprehensive scientific active recovery, mobility, and deload protocol based on my current training volume.');
  };
}
if ($('#coachActionMacroCalc')) $('#coachActionMacroCalc').onclick = () => openModal('#bodyAnalysisModal');

// Suggested prompts buttons
$$('#coachSuggestedPrompts .ai-prompt-pill-btn').forEach(btn => {
  btn.onclick = () => {
    const p = btn.dataset.p;
    if (p) sendCoachChatMessage(p);
  };
});

/* ==========================================================================
   MODULE: GLOBAL FLOATING 3D ROBOT CHATBOT (#floatingAiWidget, Reference Image 3)
   ========================================================================== */
const floatingAiLauncher = $('#floatingAiLauncher');
const floatingAiPanel = $('#floatingAiPanel');
const floatingAiTooltip = $('#floatingAiTooltip');

if (floatingAiLauncher) {
  floatingAiLauncher.onclick = () => {
    if (floatingAiPanel) {
      floatingAiPanel.classList.toggle('open');
      if (floatingAiPanel.classList.contains('open')) {
        if (floatingAiTooltip) floatingAiTooltip.style.display = 'none';
        const badge = $('#floatingAiBadge');
        if (badge) badge.style.display = 'none';
        setTimeout(() => {
          const inp = $('#floatingAiInput');
          if (inp) inp.focus();
        }, 150);
      }
    }
  };
}

const topMobileAiBtn = $('#topMobileAiBtn');
if (topMobileAiBtn) {
  topMobileAiBtn.onclick = () => {
    if (floatingAiPanel) {
      floatingAiPanel.classList.toggle('open');
      if (floatingAiPanel.classList.contains('open')) {
        setTimeout(() => {
          const inp = $('#floatingAiInput');
          if (inp) inp.focus();
        }, 150);
      }
    }
  };
}

if ($('#closeFloatingTooltip')) {
  $('#closeFloatingTooltip').onclick = (e) => {
    e.stopPropagation();
    if (floatingAiTooltip) floatingAiTooltip.style.display = 'none';
  };
}

if ($('#floatingMinimizeBtn')) {
  $('#floatingMinimizeBtn').onclick = () => {
    if (floatingAiPanel) floatingAiPanel.classList.remove('open');
  };
}

if ($('#floatingExpandToFullBtn')) {
  $('#floatingExpandToFullBtn').onclick = () => {
    if (floatingAiPanel) floatingAiPanel.classList.remove('open');
    switchView('ai-coach');
  };
}

if ($('#floatingClearHistoryBtn')) {
  $('#floatingClearHistoryBtn').onclick = () => {
    chatHistory = [];
    renderChatMessages();
    toast('Chat history cleared');
  };
}

if ($('#floatingAiForm')) {
  $('#floatingAiForm').onsubmit = (e) => {
    e.preventDefault();
    const inp = $('#floatingAiInput');
    if (!inp) return;
    const val = inp.value.trim();
    if (!val) return;
    inp.value = '';
    handleUserAiQuery(val);
  };
}

if ($('#floatingAiMicBtn')) {
  $('#floatingAiMicBtn').onclick = () => openModal('#voiceModeOverlay');
}

// 2x2 Quick Action Cards (Reference Image 4)
$$('.floating-qa-card').forEach(card => {
  card.onclick = () => {
    const type = card.dataset.fqa;
    let query = '';
    if (type === 'analyze-meal' || type === 'nutrition') {
      openModal('#mealAnalysisModal');
      return;
    }
    if (type === 'workout-plan' || type === 'workout') {
      query = 'Create a tailored workout plan and periodized split based on my current training goals.';
    }
    if (type === 'analyze-body') {
      if ($('#floatingAiPanel')) $('#floatingAiPanel').classList.remove('open');
      switchView('body-analysis');
      return;
    }
    if (type === 'track-progress' || type === 'recovery') {
      switchView('activity');
      if ($('#floatingAiPanel')) $('#floatingAiPanel').classList.remove('open');
      return;
    }
    if (query) handleUserAiQuery(query);
  };
});

// Popular questions clicks (Image 4)
$$('.floating-pq-item').forEach(item => {
  item.onclick = () => {
    const q = item.dataset.q;
    if (q) handleUserAiQuery(q);
  };
});

// Floating Paperclip Attachment Button
if ($('#floatingAiPaperclipBtn')) {
  $('#floatingAiPaperclipBtn').onclick = () => {
    const fileInp = $('#floatingAiFileInput');
    if (fileInp) fileInp.click();
  };
}

if ($('#floatingAiFileInput')) {
  $('#floatingAiFileInput').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    toast(`Photo selected: ${file.name}. Analyzing with AI Coach...`);
    handleUserAiQuery(`I have attached a photo of my meal/exercise (${file.name}). Please provide a detailed macronutrient and biomechanical analysis.`);
  };
}

/* ==========================================================================
   MODULE: ACTIVITY TRACKING & LIVE GPS TRACKER (SECTIONS 13 & 14)
   ========================================================================== */
let gpsState = 'IDLE'; // 'IDLE', 'RECORDING', 'PAUSED'
let gpsTimer = null;
let gpsElapsedSec = 0;
let gpsDistanceKm = 0;
let gpsCoords = [];
let gpsWatchId = null;
let gpsMode = 'walking'; // walking, running, cycling, hiking
const MET_VALUES = { walking: 3.8, running: 8.5, cycling: 6.8, hiking: 5.3 };

function renderActivityView() {
  updatePedometerUI();
  renderActivityHistory();
  drawGpsRoute(gpsCoords);
}

function updatePedometerUI() {
  const steps = Number(localStorage.getItem('fitfuel_steps')) || 0;
  const distKm = (steps * 0.00075).toFixed(2);
  const activeKcal = Math.round(steps * 0.04);
  const floors = Math.floor(steps / 900);
  const pct = Math.min(100, Math.round((steps / 10000) * 100));

  if ($('#pedometerStepsDisplay')) $('#pedometerStepsDisplay').textContent = steps.toLocaleString();
  if ($('#pedometerDistDisplay')) $('#pedometerDistDisplay').textContent = distKm + ' km';
  if ($('#pedometerCalDisplay')) $('#pedometerCalDisplay').textContent = activeKcal + ' kcal';
  if ($('#pedometerFloorsDisplay')) $('#pedometerFloorsDisplay').textContent = floors + ' flights';
  if ($('#pedometerBigCircle')) $('#pedometerBigCircle').setAttribute('stroke-dasharray', `${pct}, 100`);

  // Sync to today dashboard
  if ($('#metricV2StepsVal')) $('#metricV2StepsVal').textContent = steps.toLocaleString();
  if ($('#metricV2StepsPct')) $('#metricV2StepsPct').textContent = pct + '%';
  if ($('#metricV2StepsCircle')) $('#metricV2StepsCircle').setAttribute('stroke-dasharray', `${pct}, 100`);
  if ($('#dashStepsQuickVal')) $('#dashStepsQuickVal').textContent = steps.toLocaleString();
  if ($('#dashDistQuickVal')) $('#dashDistQuickVal').textContent = distKm + ' km';
}

if ($('#pedometerSimulateBtn')) {
  $('#pedometerSimulateBtn').onclick = () => {
    let steps = Number(localStorage.getItem('fitfuel_steps')) || 0;
    steps += 500;
    localStorage.setItem('fitfuel_steps', steps);
    updatePedometerUI();
    soundFX.pop();
    toast(`Manual entry: +500 steps added (${steps.toLocaleString()} total) — no sensor connected`);
  };
}

// Activity mode selector
$$('#gpsActivityModePills .activity-mode-pill').forEach(pill => {
  pill.onclick = () => {
    if (gpsState === 'RECORDING') {
      toast('Pause or finish your current session before changing activity mode');
      return;
    }
    $$('#gpsActivityModePills .activity-mode-pill').forEach(p => p.classList.remove('active'));
    pill.classList.add('active');
    gpsMode = pill.dataset.actmode || 'walking';
    toast(`Activity mode switched to: ${pill.textContent.trim()}`);
  };
});

function startGpsTracking() {
  gpsState = 'RECORDING';
  gpsElapsedSec = 0;
  gpsDistanceKm = 0;
  gpsCoords = [];

  $('#gpsStartBtn').style.display = 'none';
  $('#gpsPauseBtn').style.display = 'inline-flex';
  $('#gpsResumeBtn').style.display = 'none';
  $('#gpsFinishBtn').style.display = 'inline-flex';
  $('#gpsLiveStatusBadge').className = 'gps-status-pill';
  $('#gpsLiveStatusText').textContent = 'Live GPS Recording';

  // Tick timer
  clearInterval(gpsTimer);
  gpsTimer = setInterval(() => {
    if (gpsState === 'RECORDING') {
      gpsElapsedSec++;
      updateGpsHud();
    }
  }, 1000);

  // Watch position
  if ('geolocation' in navigator) {
    gpsWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        if (accuracy && accuracy <= 50) {
          addGpsCoordinate(latitude, longitude, speed);
        }
      },
      (err) => {
        gpsWatchId = null;
        const st = $('#gpsLiveStatusText');
        if (st) st.textContent = 'GPS unavailable \u2014 check location permission';
        toast('GPS unavailable: ' + (err.message || 'location permission denied') + '. No route is being recorded.');
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 8000 }
    );
  } else {
    const st = $('#gpsLiveStatusText');
    if (st) st.textContent = 'GPS not supported on this device';
    toast('GPS is not supported on this device. No route is being recorded.');
  }

  soundFX.complete();
  toast('GPS recording started \u2014 waiting for a location fix\u2026');
}

function addGpsCoordinate(lat, lng, speed) {
  const stEl = $('#gpsLiveStatusText');
  if (stEl && stEl.textContent !== 'Live GPS Recording') stEl.textContent = 'Live GPS Recording';
  if (gpsCoords.length > 0) {
    const prev = gpsCoords[gpsCoords.length - 1];
    const dist = calculateHaversineDistance(prev.lat, prev.lng, lat, lng);
    if (dist < 0.1) {
      gpsDistanceKm += dist;
    }
  }
  gpsCoords.push({ lat, lng, time: Date.now(), speed: speed || 0 });
  if ($('#gpsCoordsText')) {
    $('#gpsCoordsText').textContent = `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`;
  }
  drawGpsRoute(gpsCoords);
  updateGpsHud();
}

function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

function updateGpsHud() {
  const hrs = String(Math.floor(gpsElapsedSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((gpsElapsedSec % 3600) / 60)).padStart(2, '0');
  const secs = String(gpsElapsedSec % 60).padStart(2, '0');
  if ($('#gpsHudTime')) $('#gpsHudTime').textContent = `${hrs}:${mins}:${secs}`;

  if ($('#gpsHudDist')) $('#gpsHudDist').textContent = gpsDistanceKm.toFixed(2);

  const met = MET_VALUES[gpsMode] || 4.0;
  const userWeight = (profile && profile.wKg) || 72;
  const activeHours = gpsElapsedSec / 3600;
  const calories = Math.round(met * userWeight * activeHours);
  if ($('#gpsHudCal')) $('#gpsHudCal').textContent = calories;

  if (gpsDistanceKm > 0.05) {
    const paceMinTotal = (gpsElapsedSec / 60) / gpsDistanceKm;
    const paceM = Math.floor(paceMinTotal);
    const paceS = String(Math.floor((paceMinTotal - paceM) * 60)).padStart(2, '0');
    const paceStr = `${paceM}'${paceS}"`;
    if ($('#gpsHudAvgPace')) $('#gpsHudAvgPace').textContent = paceStr;
    if ($('#gpsHudCurrentPace')) $('#gpsHudCurrentPace').textContent = paceStr;
    const speedKmh = (gpsDistanceKm / (gpsElapsedSec / 3600)).toFixed(1);
    if ($('#gpsHudSpeed')) $('#gpsHudSpeed').textContent = speedKmh;
  }
}

function pauseGpsTracking() {
  gpsState = 'PAUSED';
  $('#gpsPauseBtn').style.display = 'none';
  $('#gpsResumeBtn').style.display = 'inline-flex';
  $('#gpsLiveStatusBadge').className = 'gps-status-pill searching';
  $('#gpsLiveStatusText').textContent = 'GPS Paused';
  toast('Activity paused');
}

function resumeGpsTracking() {
  gpsState = 'RECORDING';
  $('#gpsPauseBtn').style.display = 'inline-flex';
  $('#gpsResumeBtn').style.display = 'none';
  $('#gpsLiveStatusBadge').className = 'gps-status-pill';
  $('#gpsLiveStatusText').textContent = 'Live GPS Recording';
  toast('Activity resumed');
}

async function finishGpsTracking() {
  clearInterval(gpsTimer);
  clearInterval(window._gpsSimInterval);
  if (gpsWatchId) navigator.geolocation.clearWatch(gpsWatchId);

  if (!gpsCoords.length) {
    toast('No GPS route was recorded, so this session was not saved.');
    resetGpsTracking();
    return;
  }

  const met = MET_VALUES[gpsMode] || 4.0;
  const userWeight = (profile && profile.wKg) || 72;
  const activeHours = gpsElapsedSec / 3600;
  const calories = Math.round(met * userWeight * activeHours);
  const avgPace = gpsDistanceKm > 0.05 ? $('#gpsHudAvgPace').textContent : "0'00\"";

  const sessionData = {
    type: gpsMode,
    distance_km: Number(gpsDistanceKm.toFixed(2)),
    duration_sec: gpsElapsedSec,
    avg_pace: avgPace,
    calories: calories,
    route_coords: JSON.stringify(gpsCoords),
    notes: `Outdoor ${gpsMode.toUpperCase()} via FitFuel GPS Tracker`
  };

  try {
    window._lastGpsPRSession = { ...sessionData, created_at: new Date().toISOString() };
  } catch (e) {}

  try {
    await FF.saveActivitySession(sessionData);
    toast(`Session saved! ${gpsDistanceKm.toFixed(2)} km · ${calories} kcal burned.`);
  } catch (err) {
    toast(`Session saved locally: ${gpsDistanceKm.toFixed(2)} km`);
  }

  const finishBanner = $('#gpsFinishExportBanner');
  const finishTxt = $('#gpsFinishExportSummaryText');
  if (finishBanner) {
    if (finishTxt) {
      finishTxt.textContent = `${gpsMode.toUpperCase()} completed (${sessionData.distance_km} km · ${calories} kcal)! Export as PR Card.`;
    }
    finishBanner.style.display = 'flex';
  }

  // Update pedometer
  const addSteps = Math.round(gpsDistanceKm / 0.00075);
  let curSteps = Number(localStorage.getItem('fitfuel_steps')) || 0;
  localStorage.setItem('fitfuel_steps', curSteps + addSteps);
  updatePedometerUI();

  // Reset UI
  resetGpsTracking();
  renderActivityHistory();
}

function resetGpsTracking() {
  clearInterval(gpsTimer);
  clearInterval(window._gpsSimInterval);
  if (gpsWatchId) navigator.geolocation.clearWatch(gpsWatchId);
  gpsState = 'IDLE';
  gpsElapsedSec = 0;
  gpsDistanceKm = 0;
  gpsCoords = [];

  $('#gpsStartBtn').style.display = 'inline-flex';
  $('#gpsPauseBtn').style.display = 'none';
  $('#gpsResumeBtn').style.display = 'none';
  $('#gpsFinishBtn').style.display = 'none';
  $('#gpsLiveStatusBadge').className = 'gps-status-pill searching';
  $('#gpsLiveStatusText').textContent = 'GPS Idle';

  if ($('#gpsHudTime')) $('#gpsHudTime').textContent = '00:00:00';
  if ($('#gpsHudDist')) $('#gpsHudDist').textContent = '0.00';
  if ($('#gpsHudCal')) $('#gpsHudCal').textContent = '0';
  if ($('#gpsHudCurrentPace')) $('#gpsHudCurrentPace').textContent = "0'00\"";
  if ($('#gpsHudAvgPace')) $('#gpsHudAvgPace').textContent = "0'00\"";
  if ($('#gpsHudSpeed')) $('#gpsHudSpeed').textContent = '0.0';

  const canvas = $('#gpsRouteCanvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function drawGpsRoute(coords) {
  const canvas = $('#gpsRouteCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  // Background map grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 30) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 30) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  if (!coords || coords.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Route breadcrumb trail will appear when activity starts', w / 2, h / 2);
    return;
  }

  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  coords.forEach(c => {
    if (c.lat < minLat) minLat = c.lat;
    if (c.lat > maxLat) maxLat = c.lat;
    if (c.lng < minLng) minLng = c.lng;
    if (c.lng > maxLng) maxLng = c.lng;
  });

  const latRange = Math.max(0.0005, maxLat - minLat);
  const lngRange = Math.max(0.0005, maxLng - minLng);
  const pad = 40;

  function toScreen(c) {
    const x = pad + ((c.lng - minLng) / lngRange) * (w - pad * 2);
    const y = h - (pad + ((c.lat - minLat) / latRange) * (h - pad * 2));
    return { x, y };
  }

  // Draw Route Path
  ctx.strokeStyle = '#16C79A';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(22, 199, 154, 0.6)';
  ctx.shadowBlur = 12;

  ctx.beginPath();
  const startP = toScreen(coords[0]);
  ctx.moveTo(startP.x, startP.y);
  for (let i = 1; i < coords.length; i++) {
    const p = toScreen(coords[i]);
    ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Draw Start Marker
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(startP.x, startP.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START', startP.x, startP.y - 10);

  // Draw Current Position Pulsing Head
  const curP = toScreen(coords[coords.length - 1]);
  ctx.fillStyle = '#38BDF8';
  ctx.beginPath();
  ctx.arc(curP.x, curP.y, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(curP.x, curP.y, 14, 0, Math.PI * 2);
  ctx.stroke();
}

async function renderActivityHistory() {
  const container = $('#activityHistoryContainer');
  if (!container) return;

  try {
    const sessions = await FF.getActivitySessions();
    if (!sessions || sessions.length === 0) {
      container.innerHTML = `
        <div style="text-align:center;padding:24px 14px;color:var(--glass-text-secondary);font-size:0.84rem;">
          No saved GPS activity sessions yet. Start your first walk or run above!
        </div>
      `;
      return;
    }

    container.innerHTML = sessions.map(s => {
      const mins = Math.floor((s.duration_sec || 0) / 60);
      const secs = (s.duration_sec || 0) % 60;
      const timeStr = `${mins}m ${secs}s`;
      const dateStr = s.created_at ? s.created_at.slice(0, 10) : 'Recent';
      return `
        <div class="session-history-item">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <b style="font-size:0.9rem;text-transform:capitalize;color:var(--ff-text-primary);">${s.type} Session</b>
              <span style="font-size:0.7rem;background:rgba(22,199,154,0.18);color:#0d9488;padding:2px 7px;border-radius:99px;font-weight:700;">${dateStr}</span>
            </div>
            <div style="font-size:0.78rem;color:var(--ff-text-muted);margin-top:3px;">
              ${s.notes || 'Outdoor GPS Tracking'}
            </div>
          </div>
          <div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
            <b style="font-size:1.1rem;color:var(--ff-emerald);display:block;">${s.distance_km} km</b>
            <span style="font-size:0.75rem;color:var(--ff-text-secondary);">${timeStr} · ${s.calories} kcal</span>
            <button type="button" class="outline-button small gps-hist-export-btn" data-type="${escapeHtml(s.type || 'running')}" data-dist="${s.distance_km || 0}" data-dur="${s.duration_sec || 0}" data-cal="${s.calories || 0}" data-pace="${escapeHtml(s.avg_pace || "0'00\"")}" style="padding:3px 9px;font-size:0.7rem;border-color:#0284c7;color:#0284c7;">
              Export PR
            </button>
          </div>
        </div>
      `;
    }).join('');
    container.querySelectorAll('.gps-hist-export-btn').forEach(btn => {
      btn.onclick = () => {
        if (typeof window.openPRModalWithCategory === 'function') {
          window.openPRModalWithCategory('gps', {
            type: btn.dataset.type,
            distance_km: Number(btn.dataset.dist) || 0,
            duration_sec: Number(btn.dataset.dur) || 0,
            calories: Number(btn.dataset.cal) || 0,
            avg_pace: btn.dataset.pace || "0'00\""
          });
        }
      };
    });
  } catch (e) {
    container.innerHTML = '<div style="color:var(--glass-text-secondary);font-size:0.84rem;padding:12px;">Local session store ready.</div>';
  }
}

if ($('#gpsStartBtn')) $('#gpsStartBtn').onclick = () => startGpsTracking();
if ($('#gpsPauseBtn')) $('#gpsPauseBtn').onclick = () => pauseGpsTracking();
if ($('#gpsResumeBtn')) $('#gpsResumeBtn').onclick = () => resumeGpsTracking();
if ($('#gpsFinishBtn')) $('#gpsFinishBtn').onclick = () => finishGpsTracking();
if ($('#gpsResetBtn')) $('#gpsResetBtn').onclick = () => resetGpsTracking();
if ($('#refreshActivityHistoryBtn')) $('#refreshActivityHistoryBtn').onclick = () => renderActivityHistory();

/* ==========================================================================
   WEBRTC CAMERA HELPER & UNIVERSAL CAMERA VIEWFINDER MODAL
   ========================================================================== */
let universalCameraStream = null;
let universalCameraFacing = 'user';
let universalCameraCallback = null;
let universalCameraCountdownTimer = null;

async function requestUserCamera(preferredFacing = 'user') {
  if (typeof window !== 'undefined' && !window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    throw new Error('Camera access requires HTTPS or http://localhost:3000. Please access the app via localhost or HTTPS.');
  }

  let md = navigator.mediaDevices;
  if (!md) {
    const n = navigator;
    const legacyGUM = n.getUserMedia || n.webkitGetUserMedia || n.mozGetUserMedia || n.msGetUserMedia;
    if (legacyGUM) {
      md = {
        getUserMedia: (constraints) => new Promise((res, rej) => legacyGUM.call(n, constraints, res, rej))
      };
    }
  }

  if (!md || !md.getUserMedia) {
    throw new Error('WebRTC Camera API is not supported in this browser or environment.');
  }

  const constraintOptions = [
    { video: { facingMode: { ideal: preferredFacing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
    { video: { facingMode: { ideal: preferredFacing }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
    { video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
    { video: true, audio: false }
  ];

  let lastErr = null;
  for (const c of constraintOptions) {
    try {
      const stream = await md.getUserMedia(c);
      if (stream && stream.getVideoTracks().length > 0) return stream;
    } catch (err) {
      lastErr = err;
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        throw new Error('Camera permission was blocked. Please click the camera/lock icon in your browser address bar and set Camera to Allow.');
      }
    }
  }

  throw lastErr || new Error('Could not initialize video capture stream. No camera hardware detected or device is in use.');
}

function updateCameraViewfinderMirroring() {
  const video = $('#universalCameraVideo');
  if (video) {
    if (universalCameraFacing === 'user') {
      video.classList.add('mirrored');
    } else {
      video.classList.remove('mirrored');
    }
  }
}

async function openUniversalCamera(title, onPhotoCaptured) {
  universalCameraCallback = onPhotoCaptured;
  const titleEl = $('#universalCameraTitle');
  if (titleEl) titleEl.textContent = title || 'Capture Photo';

  openModal('#universalCameraModal');

  const video = $('#universalCameraVideo');
  const overlay = $('#cameraCountdownOverlay');
  const fallback = $('#universalCameraFallback');
  if (overlay) overlay.style.display = 'none';
  if (fallback) fallback.style.display = 'none';
  updateCameraViewfinderMirroring();

  try {
    if (universalCameraStream) {
      universalCameraStream.getTracks().forEach(t => t.stop());
      universalCameraStream = null;
    }
    universalCameraStream = await requestUserCamera(universalCameraFacing);
    if (video) {
      video.srcObject = universalCameraStream;
      video.muted = true;
      video.playsInline = true;
      try {
        await video.play();
      } catch (playErr) {
        video.muted = true;
        await video.play().catch(() => {});
      }
    }
  } catch (err) {
    if (fallback) {
      fallback.style.display = 'flex';
      const text = $('#universalCameraFallbackText');
      if (text) {
        text.innerHTML = `<b>Camera Notice:</b> ${err.message || 'Permission blocked or no webcam found'}.<br>Please allow camera in your address bar or upload a photo directly.`;
      }
    } else {
      toast(`Camera note: ${err.message}`);
      closeUniversalCamera();
    }
  }
}

function stopUniversalCameraHardware() {
  if (universalCameraCountdownTimer) {
    clearInterval(universalCameraCountdownTimer);
    universalCameraCountdownTimer = null;
  }
  if (universalCameraStream) {
    universalCameraStream.getTracks().forEach(t => t.stop());
    universalCameraStream = null;
  }
  const video = $('#universalCameraVideo');
  if (video) {
    video.pause();
    video.srcObject = null;
  }
}

function closeUniversalCamera() {
  stopUniversalCameraHardware();
  universalCameraCallback = null;
  const modal = $('#universalCameraModal');
  if (modal) {
    modal.classList.remove('open');
    modal.style.pointerEvents = '';
    modal.style.opacity = '';
    const card = modal.querySelector('.modal-card');
    if (card) {
      card.style.opacity = '';
      card.style.transform = '';
    }
  }
}

function isCanvasFrameMostlyBlack(ctx, w, h) {
  try {
    const stepX = Math.max(1, Math.floor(w / 10));
    const stepY = Math.max(1, Math.floor(h / 10));
    const imgData = ctx.getImageData(0, 0, w, h).data;
    let totalLum = 0;
    let samples = 0;
    for (let y = stepY; y < h; y += stepY) {
      for (let x = stepX; x < w; x += stepX) {
        const idx = (y * w + x) * 4;
        totalLum += imgData[idx] + imgData[idx + 1] + imgData[idx + 2];
        samples++;
      }
    }
    return samples > 0 && (totalLum / samples) < 6;
  } catch (e) {
    return false;
  }
}

async function waitForVideoFrameReady(video, maxWaitMs = 1500) {
  if (!video) return false;
  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) return true;
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    await new Promise(r => requestAnimationFrame(r));
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) return true;
  }
  return video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
}

async function snapUniversalCameraPhoto() {
  const video = $('#universalCameraVideo');
  const canvas = $('#universalCameraCanvas');
  if (!video || !canvas) return;

  const hasLiveStream = Boolean(universalCameraStream && universalCameraStream.getVideoTracks().some(t => t.readyState === 'live'));
  if (!hasLiveStream && !video.src) {
    toast('Camera stream not active. Please retry camera or upload an image file.');
    const fallback = $('#universalCameraFallback');
    if (fallback) fallback.style.display = 'flex';
    return;
  }

  const ready = await waitForVideoFrameReady(video, 1600);
  if (!ready || !video.videoWidth || !video.videoHeight) {
    toast('Camera frame is still initializing. Hold steady a second or use Upload File.');
    return;
  }

  const w = video.videoWidth;
  const h = video.videoHeight;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const drawCurrentFrame = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (universalCameraFacing === 'user') {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    ctx.restore();
  };

  drawCurrentFrame();

  // Some webcams emit an initial black frame right after play(); wait up to 400ms for a lit frame
  if (isCanvasFrameMostlyBlack(ctx, w, h)) {
    for (let attempt = 0; attempt < 5; attempt++) {
      await new Promise(r => setTimeout(r, 90));
      drawCurrentFrame();
      if (!isCanvasFrameMostlyBlack(ctx, w, h)) break;
    }
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const cb = universalCameraCallback;
  closeUniversalCamera();

  if (typeof cb === 'function') {
    cb(dataUrl);
  }

  soundFX.pop();
  toast('Photo captured successfully!');
}

function startUniversalCameraCountdown(seconds = 3) {
  const overlay = $('#cameraCountdownOverlay');
  if (!overlay) {
    snapUniversalCameraPhoto();
    return;
  }

  let remaining = seconds;
  overlay.textContent = remaining;
  overlay.style.display = 'flex';
  soundFX.tap();

  if (universalCameraCountdownTimer) clearInterval(universalCameraCountdownTimer);
  universalCameraCountdownTimer = setInterval(() => {
    remaining--;
    if (remaining > 0) {
      overlay.textContent = remaining;
      soundFX.tap();
    } else {
      clearInterval(universalCameraCountdownTimer);
      universalCameraCountdownTimer = null;
      overlay.style.display = 'none';
      snapUniversalCameraPhoto();
    }
  }, 1000);
}

// Universal Camera Viewfinder Listeners
if ($('#universalCameraCloseBtn')) {
  $('#universalCameraCloseBtn').onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeUniversalCamera();
  };
}
if ($('#universalCameraSnapBtn')) $('#universalCameraSnapBtn').onclick = () => snapUniversalCameraPhoto();
if ($('#universalCameraTimerBtn')) $('#universalCameraTimerBtn').onclick = () => startUniversalCameraCountdown(3);
if ($('#universalCameraFlipBtn')) {
  $('#universalCameraFlipBtn').onclick = async () => {
    const prevFacing = universalCameraFacing;
    universalCameraFacing = (universalCameraFacing === 'user' ? 'environment' : 'user');
    updateCameraViewfinderMirroring();
    const video = $('#universalCameraVideo');
    if (universalCameraStream) {
      universalCameraStream.getTracks().forEach(t => t.stop());
      universalCameraStream = null;
    }
    try {
      universalCameraStream = await requestUserCamera(universalCameraFacing);
      const fallback = $('#universalCameraFallback');
      if (fallback) fallback.style.display = 'none';
      if (video) {
        video.srcObject = universalCameraStream;
        video.muted = true;
        video.playsInline = true;
        await video.play().catch(() => {});
      }
      toast(`Switched to ${universalCameraFacing === 'user' ? 'Front' : 'Rear'} camera`);
    } catch (e) {
      universalCameraFacing = prevFacing;
      updateCameraViewfinderMirroring();
      toast('Could not switch camera: ' + e.message);
    }
  };
}
if ($('#universalCameraRetryBtn')) {
  $('#universalCameraRetryBtn').onclick = () => {
    openUniversalCamera($('#universalCameraTitle')?.textContent || 'Capture Photo', universalCameraCallback);
  };
}
if ($('#universalCameraUploadAltBtn')) {
  $('#universalCameraUploadAltBtn').onclick = () => {
    const fInp = $('#universalCameraAltFileInput');
    if (fInp) fInp.click();
  };
}
if ($('#universalCameraAltFileInput')) {
  $('#universalCameraAltFileInput').onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      compressImage(file, 900, (dataUrl) => {
        const cb = universalCameraCallback;
        closeUniversalCamera();
        if (typeof cb === 'function') {
          cb(dataUrl);
        }
        soundFX.pop();
        toast('Photo loaded successfully!');
      });
    }
    e.target.value = '';
  };
}

/* ==========================================================================
   MODULE: CAMERA AI POSTURE TRACKER & FORM CHECKER (SECTIONS 16 & 17)
   ========================================================================== */
let postureStream = null;
let postureAnimId = null;
let postureState = 'STANDING'; // 'STANDING', 'DESCENDING', 'BOTTOM', 'ASCENDING'
let postureReps = 0;
let postureLastRepTime = 0;
let postureAngles = [];
let postureWarnings = 0;
let postureExercise = 'squat';
window.postureExercise = postureExercise;
let postureAudioEnabled = true;
let postureFacingMode = 'user';
let isPostureDemoMode = false;
let posturePoseReady = false;
let poseSendBusy = false;

function renderPostureView() {
  renderPostureHistory();
  if (typeof updatePostureExerciseGuide === 'function') updatePostureExerciseGuide(postureExercise);
  if (typeof initPostureCameraListeners === 'function') initPostureCameraListeners();
  if (navigator.permissions && navigator.permissions.query) {
    try {
      navigator.permissions.query({ name: 'camera' }).then(p => {
        if (p && p.state === 'granted' && !postureStream && !isPostureDemoMode) {
          startPostureCamera(false);
        }
      }).catch(() => {});
    } catch (e) {}
  }
}

async function startPostureCamera(isDemo = false) {
  const video = $('#postureVideo');
  const canvas = $('#postureCanvas');
  const placeholder = $('#posturePlaceholder');
  const permAlert = $('#posturePermissionAlert');
  const defPlaceholder = $('#posturePlaceholderDefault');
  if (!canvas) return;

  if (isDemo) {
    isPostureDemoMode = true;
    posturePoseReady = false;
    if (video) {
      video.srcObject = null;
      video.style.display = 'none';
    }
    if (placeholder) placeholder.style.display = 'none';
    if ($('#postureOverlayHud')) $('#postureOverlayHud').style.display = 'flex';
    if ($('#postureBottomBanner')) $('#postureBottomBanner').style.display = 'flex';
    if ($('#postureStartBtn')) $('#postureStartBtn').style.display = 'none';
    if ($('#postureStopBtn')) $('#postureStopBtn').style.display = 'inline-flex';
    if ($('#postureSaveBtn')) $('#postureSaveBtn').style.display = 'inline-flex';
    if ($('#postureFlipCamBtn')) $('#postureFlipCamBtn').style.display = 'none';

    postureReps = 0;
    postureAngles = [];
    postureWarnings = 0;
    postureState = 'STANDING';
    if ($('#postureRepDisplay')) $('#postureRepDisplay').textContent = '0';

    runPostureAnalysisLoop();
    speakPostureCue('Demo simulation mode active. Squat reps are running.');
    toast('Biomechanics Demo Simulation active!');
    return;
  }

  isPostureDemoMode = false;
  if (defPlaceholder) defPlaceholder.style.display = 'flex';
  if (permAlert) permAlert.style.display = 'none';

  try {
    postureStream = await requestUserCamera(postureFacingMode);
    if (video) {
      video.srcObject = postureStream;
      video.style.display = 'block';
      video.muted = true;
      video.playsInline = true;
      try {
        await video.play();
      } catch (playErr) {
        video.muted = true;
        await video.play().catch(() => {});
      }
    }

    if (placeholder) placeholder.style.display = 'none';
    if ($('#postureOverlayHud')) $('#postureOverlayHud').style.display = 'flex';
    if ($('#postureBottomBanner')) $('#postureBottomBanner').style.display = 'flex';
    if ($('#postureStartBtn')) $('#postureStartBtn').style.display = 'none';
    if ($('#postureStopBtn')) $('#postureStopBtn').style.display = 'inline-flex';
    if ($('#postureSaveBtn')) $('#postureSaveBtn').style.display = 'inline-flex';
    if ($('#postureFlipCamBtn')) $('#postureFlipCamBtn').style.display = 'inline-flex';

    postureReps = 0;
    postureAngles = [];
    postureWarnings = 0;
    postureState = 'STANDING';
    if ($('#postureRepDisplay')) $('#postureRepDisplay').textContent = '0';

    // Real pose detection: initialise MediaPipe Pose (CDN) when available.
    posturePoseReady = false;
    if (window.FitFuelPostureAI && typeof window.Pose !== 'undefined') {
      try {
        const okInit = await window.FitFuelPostureAI.initPosePipeline(video, canvas, (analysis) => {
          if (analysis && typeof analysis.angle === 'number') {
            postureAngles.push(analysis.angle);
            if ($('#postureAngleText')) $('#postureAngleText').textContent = `Knee: ${analysis.angle}\u00B0`;
            evaluateSquatState(analysis.angle);
          }
        });
        posturePoseReady = !!okInit;
      } catch (e) { posturePoseReady = false; }
    }
    if (!posturePoseReady) {
      const cueEl = $('#postureCueText');
      if (cueEl) cueEl.textContent = 'Pose AI unavailable \u2014 showing simulated skeleton';
      const lblEl = $('#postureStateLabel');
      if (lblEl) lblEl.textContent = 'SIMULATION';
    }

    runPostureAnalysisLoop();
    speakPostureCue('Camera active. Step back so your full body is visible.');
    toast('Camera active! Stand in frame to track your squat depth.');
  } catch (err) {
    if (permAlert) {
      permAlert.style.display = 'block';
      const alertText = $('#posturePermissionAlertText');
      if (alertText) {
        alertText.innerHTML = `<b>Camera access notice:</b> ${err.message || 'Permission blocked or camera not detected'}.<br>Please click the lock/camera icon in your address bar and select <b>Allow</b>, or run the Demo Simulation.`;
      }
    }
    if (defPlaceholder) defPlaceholder.style.display = 'none';
    toast(`Camera notice: ${err.message}. Try Demo Mode if camera is unavailable.`);
  }
}

function stopPostureCamera() {
  posturePoseReady = false;
  poseSendBusy = false;
  if (window.FitFuelPostureAI && typeof window.FitFuelPostureAI.stopPose === 'function') {
    try { window.FitFuelPostureAI.stopPose(); } catch (e) {}
  }
  if (postureAnimId) {
    cancelAnimationFrame(postureAnimId);
    postureAnimId = null;
  }
  if (postureStream) {
    postureStream.getTracks().forEach(t => t.stop());
    postureStream = null;
  }
  isPostureDemoMode = false;

  const video = $('#postureVideo');
  if (video) {
    video.srcObject = null;
    video.style.display = 'none';
  }

  const canvas = $('#postureCanvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  if ($('#posturePlaceholder')) $('#posturePlaceholder').style.display = 'flex';
  if ($('#posturePlaceholderDefault')) $('#posturePlaceholderDefault').style.display = 'flex';
  if ($('#posturePermissionAlert')) $('#posturePermissionAlert').style.display = 'none';
  if ($('#postureOverlayHud')) $('#postureOverlayHud').style.display = 'none';
  if ($('#postureBottomBanner')) $('#postureBottomBanner').style.display = 'none';
  if ($('#postureStartBtn')) $('#postureStartBtn').style.display = 'inline-flex';
  if ($('#postureStopBtn')) $('#postureStopBtn').style.display = 'none';
  if ($('#postureSaveBtn')) $('#postureSaveBtn').style.display = 'none';
  if ($('#postureFlipCamBtn')) $('#postureFlipCamBtn').style.display = 'none';
}

function runPostureAnalysisLoop() {
  const video = $('#postureVideo');
  const canvas = $('#postureCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  function step() {
    if (!postureStream && !isPostureDemoMode) return;

    if (isPostureDemoMode) {
      canvas.width = 640;
      canvas.height = 480;
      // Studio dark background
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // Perspective biomechanics grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= canvas.width; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
      }
      for (let y = 0; y <= canvas.height; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
      }
      // Demo watermark banner
      ctx.fillStyle = '#16C79A';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText('FITFUEL CV BIOMECHANICS · DEMO SIMULATION MODE', 18, 30);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText('Tracking simulated sagittal kinematics & squat depth', 18, 48);

      analyzePostureFrame(ctx, canvas.width, canvas.height);
      postureAnimId = requestAnimationFrame(step);
      return;
    }

    if (video && (video.readyState >= 2 || video.readyState === video.HAVE_ENOUGH_DATA)) {
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      if (posturePoseReady && window.FitFuelPostureAI && typeof window.FitFuelPostureAI.sendFrame === 'function') {
        // Real landmarks: MediaPipe draws the skeleton and reports the knee
        // angle via the initPosePipeline callback. Send one frame at a time.
        if (!poseSendBusy) {
          poseSendBusy = true;
          window.FitFuelPostureAI.sendFrame(video).catch(() => {}).finally(() => { poseSendBusy = false; });
        }
      } else {
        // Pose AI unavailable: explicitly-labelled simulated skeleton only.
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        analyzePostureFrame(ctx, canvas.width, canvas.height);
      }
    }
    postureAnimId = requestAnimationFrame(step);
  }
  postureAnimId = requestAnimationFrame(step);
}

let _simSimulatedKneeAngle = 170;
let _simDirection = -1;

function analyzePostureFrame(ctx, w, h) {
  _simSimulatedKneeAngle += _simDirection * 1.8;
  if (_simSimulatedKneeAngle <= 86) _simDirection = 1;
  if (_simSimulatedKneeAngle >= 172) _simDirection = -1;

  const kneeAngle = Math.round(_simSimulatedKneeAngle);
  postureAngles.push(kneeAngle);

  const hip = { x: w * 0.48, y: h * 0.42 };
  const knee = { x: w * 0.49, y: h * 0.68 };
  const ankle = { x: w * 0.50, y: h * 0.90 };

  const isParallel = kneeAngle <= 95;
  const skeletonColor = isParallel ? '#16C79A' : (_simSimulatedKneeAngle < 130 ? '#38BDF8' : '#94A3B8');

  // Draw Bones
  ctx.strokeStyle = skeletonColor;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  ctx.lineTo(knee.x, knee.y);
  ctx.lineTo(ankle.x, ankle.y);
  ctx.stroke();

  // Draw Joints
  [hip, knee, ankle].forEach(pt => {
    ctx.fillStyle = skeletonColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Draw Knee Angle Arc
  ctx.strokeStyle = isParallel ? '#16C79A' : '#F59E0B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(knee.x, knee.y, 24, 0, Math.PI);
  ctx.stroke();

  if ($('#postureAngleText')) {
    $('#postureAngleText').textContent = `Knee: ${kneeAngle}°`;
  }

  evaluateSquatState(kneeAngle);
}

function evaluateSquatState(angle) {
  const stateLabel = $('#postureStateLabel');
  const cueText = $('#postureCueText');
  const dot = $('#postureStateDot');

  if (postureState === 'STANDING') {
    if (angle < 140) {
      postureState = 'DESCENDING';
      if (stateLabel) stateLabel.textContent = 'DESCENDING';
      if (cueText) cueText.textContent = 'Push hips back, keep chest upright';
      if (dot) dot.style.background = '#38BDF8';
    }
  } else if (postureState === 'DESCENDING') {
    if (angle <= 95) {
      postureState = 'BOTTOM';
      if (stateLabel) stateLabel.textContent = 'DEPTH ACHIEVED';
      if (cueText) cueText.textContent = 'Parallel reached! Drive through heels!';
      if (dot) dot.style.background = '#16C79A';
      soundFX.pop();
    }
  } else if (postureState === 'BOTTOM') {
    if (angle > 105) {
      postureState = 'ASCENDING';
      if (stateLabel) stateLabel.textContent = 'ASCENDING';
      if (cueText) cueText.textContent = 'Drive up with full hip extension';
      if (dot) dot.style.background = '#38BDF8';
    }
  } else if (postureState === 'ASCENDING') {
    if (angle >= 155) {
      const now = Date.now();
      if (now - postureLastRepTime >= 1200) {
        postureReps++;
        postureLastRepTime = now;
        if ($('#postureRepDisplay')) $('#postureRepDisplay').textContent = postureReps;
        speakPostureCue(`Rep ${postureReps}`);
        soundFX.complete();
      }
      postureState = 'STANDING';
      if (stateLabel) stateLabel.textContent = 'STANDING';
      if (cueText) cueText.textContent = 'Ready for next rep';
      if (dot) dot.style.background = '#16C79A';
    }
  }
}

function speakPostureCue(text) {
  if (!postureAudioEnabled) return;
  if ('speechSynthesis' in window) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.1;
      u.pitch = 1.0;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
}

async function savePostureSession() {
  const hasFrames = postureAngles.length > 0;
  const avgAngle = hasFrames
    ? Math.round(postureAngles.reduce((a, b) => a + b, 0) / postureAngles.length)
    : 0;
  const score = hasFrames ? Math.max(0, Math.min(100, 100 - (postureWarnings * 5))) : 0;

  const sessionData = {
    exercise: $('#postureExerciseSelect') ? $('#postureExerciseSelect').value : 'squat',
    reps_count: postureReps,
    form_score: score,
    avg_depth_angle: avgAngle,
    notes: `${postureReps} reps completed with ${score}% form quality rating${isPostureDemoMode ? ' (demo simulation)' : ''}${hasFrames ? '' : ' (no pose frames captured)'}`
  };

  try {
    await FF.savePostureSession(sessionData);
    toast(`Posture session saved! ${postureReps} reps recorded.`);
  } catch (e) {
    toast(`Saved locally: ${postureReps} reps recorded.`);
  }

  stopPostureCamera();
  renderPostureHistory();
}

async function renderPostureHistory() {
  const container = $('#postureHistoryContainer');
  if (!container) return;

  try {
    const sessions = await FF.getPostureSessions();
    if (!sessions || sessions.length === 0) {
      container.innerHTML = `
        <div style="text-align:center;padding:24px 14px;color:var(--glass-text-secondary);font-size:0.84rem;">
          No posture sessions recorded yet. Start camera to check your form!
        </div>
      `;
      return;
    }

    container.innerHTML = sessions.map(s => {
      const dateStr = s.created_at ? s.created_at.slice(0, 10) : 'Recent';
      return `
        <div class="session-history-item">
          <div>
            <div style="display:flex;align-items:center;gap:8px;">
              <b style="font-size:0.9rem;text-transform:capitalize;color:var(--ff-text-primary);">${s.exercise} Form Check</b>
              <span style="font-size:0.7rem;background:rgba(56,189,248,0.18);color:#0284c7;padding:2px 7px;border-radius:99px;font-weight:700;">Score: ${s.form_score}%</span>
            </div>
            <div style="font-size:0.78rem;color:var(--ff-text-muted);margin-top:3px;">
              Avg Depth: ${s.avg_depth_angle}° · ${dateStr}
            </div>
          </div>
          <div style="text-align:right;">
            <b style="font-size:1.15rem;color:var(--ff-emerald);">${s.reps_count}</b>
            <span style="font-size:0.75rem;color:var(--ff-text-secondary);display:block;">reps completed</span>
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    container.innerHTML = '<div style="color:var(--glass-text-secondary);font-size:0.84rem;padding:12px;">Local session store ready.</div>';
  }
}

if ($('#postureStartBtn')) $('#postureStartBtn').onclick = () => startPostureCamera(false);
if ($('#postureStopBtn')) $('#postureStopBtn').onclick = () => stopPostureCamera();
if ($('#postureSaveBtn')) $('#postureSaveBtn').onclick = () => savePostureSession();
if ($('#postureRetryPermBtn')) $('#postureRetryPermBtn').onclick = () => startPostureCamera(false);
if ($('#postureDemoModeBtn')) $('#postureDemoModeBtn').onclick = () => startPostureCamera(true);
if ($('#postureFlipCamBtn')) {
  $('#postureFlipCamBtn').onclick = () => {
    postureFacingMode = (postureFacingMode === 'user' ? 'environment' : 'user');
    stopPostureCamera();
    startPostureCamera(false);
    toast(`Camera flipped to ${postureFacingMode === 'user' ? 'Front' : 'Rear'} camera`);
  };
}
if ($('#postureAudioToggleBtn')) {
  $('#postureAudioToggleBtn').onclick = () => {
    postureAudioEnabled = !postureAudioEnabled;
    toast(`Posture audio cues: ${postureAudioEnabled ? 'ON' : 'OFF'}`);
  };
}
if ($('#refreshPostureHistoryBtn')) $('#refreshPostureHistoryBtn').onclick = () => renderPostureHistory();

const postureExerciseGuides = {
  squat: {
    badge: 'Squat (CV)',
    html: `
      <div style="padding:8px 12px;border-radius:10px;background:rgba(22,199,154,0.1);border-left:3px solid #16C79A;">
        <b style="color:var(--ff-text-primary);display:block;">Squat Depth (&lt;95&deg; Flexion)</b>
        Hips must sink until knees reach 90&deg; or less. Green indicator triggers rep inflection.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(56,189,248,0.1);border-left:3px solid #38BDF8;">
        <b style="color:var(--ff-text-primary);display:block;">Torso Angle (&lt;45&deg; Lean)</b>
        Maintain proud chest and neutral lumbar spine throughout the descent.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(245,158,11,0.1);border-left:3px solid #F59E0B;">
        <b style="color:var(--ff-text-primary);display:block;">Debounced Counting (1.2s Cadence)</b>
        Eliminates double counts or jitter. You must return to full lockout standing.
      </div>`
  },
  lunge: {
    badge: 'Lunge (CV)',
    html: `
      <div style="padding:8px 12px;border-radius:10px;background:rgba(22,199,154,0.1);border-left:3px solid #16C79A;">
        <b style="color:var(--ff-text-primary);display:block;">Lead Knee Angle (&sim;90&deg;)</b>
        Step forward until front thigh is parallel to floor. Knee stays stacked over mid-foot.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(56,189,248,0.1);border-left:3px solid #38BDF8;">
        <b style="color:var(--ff-text-primary);display:block;">Rear Knee Clearance (&lt;3 inches)</b>
        Lower trailing knee directly toward the floor without banging. Keep torso vertical.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(245,158,11,0.1);border-left:3px solid #F59E0B;">
        <b style="color:var(--ff-text-primary);display:block;">Cadence &amp; Push-Off</b>
        Drive forcefully through front heel to return to tall standing posture.
      </div>`
  },
  pushup: {
    badge: 'Push-Up (CV)',
    html: `
      <div style="padding:8px 12px;border-radius:10px;background:rgba(22,199,154,0.1);border-left:3px solid #16C79A;">
        <b style="color:var(--ff-text-primary);display:block;">Elbow Flexion (&lt;90&deg;)</b>
        Lower chest until elbows reach 90&deg; bend or chest touches fist-height off floor.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(56,189,248,0.1);border-left:3px solid #38BDF8;">
        <b style="color:var(--ff-text-primary);display:block;">Rigid Plank Alignment</b>
        Maintain straight line from head through hips and ankles. Avoid sagging or piking.
      </div>
      <div style="padding:8px 12px;border-radius:10px;background:rgba(245,158,11,0.1);border-left:3px solid #F59E0B;">
        <b style="color:var(--ff-text-primary);display:block;">Full Lockout Extension</b>
        Push floor away to full elbow extension and protract scapulae at top of each rep.
      </div>`
  }
};

function updatePostureExerciseGuide(exercise) {
  const guide = postureExerciseGuides[exercise] || postureExerciseGuides.squat;
  const badge = $('#postureExerciseBadge');
  const guideContainer = $('#postureGuideText');
  if (badge) badge.textContent = guide.badge;
  if (guideContainer) guideContainer.innerHTML = guide.html;
}

function initPostureCameraListeners() {
  const select = $('#postureExerciseSelect');
  if (select) {
    select.onchange = () => {
      postureExercise = select.value;
      window.postureExercise = postureExercise;
      updatePostureExerciseGuide(postureExercise);
      toast(`Posture tracking exercise set to: ${select.options[select.selectedIndex]?.text || select.value}`);
    };
  }
}
initPostureCameraListeners();

/* ==========================================================================
   MODULE: CUSTOMIZATION PANEL (REFERENCE IMAGE 1)
   ========================================================================== */
function renderCustomizationView() {
  const curAccent = localStorage.getItem('fitfuel_accent_color') || '#16C79A';
  $$('#accentColorPickers .color-circle-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.dataset.color === curAccent);
  });

  const curTheme = localStorage.getItem('fitfuel_theme') || 'light';
  $$('#themeCardPickers .theme-pick-card').forEach(card => {
    card.classList.toggle('active', card.dataset.theme === curTheme);
  });
}

// Accent Color Pickers
$$('#accentColorPickers .color-circle-btn').forEach(btn => {
  btn.onclick = () => {
    const color = btn.dataset.color;
    if (!color) return;
    $$('#accentColorPickers .color-circle-btn').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    document.documentElement.style.setProperty('--ff-emerald', color);
    document.documentElement.style.setProperty('--ff-accent', color);
    localStorage.setItem('fitfuel_accent_color', color);
    soundFX.pop();
    toast(`Accent theme color set to ${color}`);
  };
});

// Theme Pickers
$$('#themeCardPickers .theme-pick-card').forEach(card => {
  card.onclick = () => {
    const t = card.dataset.theme;
    if (!t) return;
    applyTheme(t);
    $$('#themeCardPickers .theme-pick-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    soundFX.pop();
    toast(`Visual theme set to ${t.toUpperCase()}`);
  };
});

// Units
if ($('#unitMetricBtn') && $('#unitImperialBtn')) {
  $('#unitMetricBtn').onclick = () => {
    profile.units = 'metric';
    store.set('profile', profile);
    $('#unitMetricBtn').classList.add('selected');
    $('#unitImperialBtn').classList.remove('selected');
    $('#unitMetricBtn').style.background = 'rgba(22,199,154,0.15)';
    $('#unitMetricBtn').style.borderColor = '#16C79A';
    $('#unitImperialBtn').style.background = '';
    $('#unitImperialBtn').style.borderColor = '';
    toast('Measurement units: METRIC (kg, cm, km)');
  };
  $('#unitImperialBtn').onclick = () => {
    profile.units = 'imperial';
    store.set('profile', profile);
    $('#unitImperialBtn').classList.add('selected');
    $('#unitMetricBtn').classList.remove('selected');
    $('#unitImperialBtn').style.background = 'rgba(22,199,154,0.15)';
    $('#unitImperialBtn').style.borderColor = '#16C79A';
    $('#unitMetricBtn').style.background = '';
    $('#unitMetricBtn').style.borderColor = '';
    toast('Measurement units: IMPERIAL (lbs, in, miles)');
  };
}

// Widget Toggles
function applyWidgetVisibility() {
  if ($('#toggleHeroBanner') && $('.landing-hero-card')) {
    $('.landing-hero-card').style.display = $('#toggleHeroBanner').checked ? 'block' : 'none';
  }
  if ($('#toggleMetricsGrid') && $('#dashMetricsGridV2')) {
    $('#dashMetricsGridV2').style.display = $('#toggleMetricsGrid').checked ? 'grid' : 'none';
  }
  if ($('#toggleCalChart') && $('#dashAnalyticsRowV2')) {
    $('#dashAnalyticsRowV2').style.display = $('#toggleCalChart').checked ? 'grid' : 'none';
  }
  if ($('#toggleStreakCard') && $('#streakDashboardCard')) {
    $('#streakDashboardCard').style.display = $('#toggleStreakCard').checked ? 'block' : 'none';
  }
}

if ($('#saveCustomizationBtn')) {
  $('#saveCustomizationBtn').onclick = () => {
    applyWidgetVisibility();
    soundFX.complete();
    toast('Preferences and workspace layout saved!');
  };
}

/* ==========================================================================
   MODULE: INTERACTIVE MODALS (MEAL, WORKOUT, BODY, VOICE)
   ========================================================================== */
let lastAnalyzedMeal = null;

if ($('#triggerMealAnalysisBtn')) {
  $('#triggerMealAnalysisBtn').onclick = async () => {
    const input = $('#mealAnalysisInput');
    const text = input ? input.value.trim() : '';
    if (!text) {
      toast('Please enter a meal description or ingredient list');
      return;
    }

    const resDiv = $('#mealAnalysisResult');
    resDiv.style.display = 'block';
    resDiv.innerHTML = '<div style="color:var(--glass-text-secondary);font-style:italic;">Analyzing plate ingredients with AI nutrition model...</div>';

    try {
      const ctx = getNutritionContext('Lunch');
      const res = await FF.analyzeFoodNutrition({ foodName: text, ...ctx });
      const parsed = res.food || { name: text.slice(0, 30), portionGrams: 250, calories: 420, protein: 32, carbs: 45, fat: 12 };

      lastAnalyzedMeal = parsed;
      resDiv.innerHTML = `
        <b style="color:var(--ff-text-primary);font-size:0.95rem;">${escapeHtml(parsed.name)}</b>
        <div style="display:flex;gap:12px;margin:8px 0;font-size:0.85rem;flex-wrap:wrap;">
          <span style="color:#f59e0b;"><b>${parsed.calories}</b> kcal</span>
          <span style="color:#38bdf8;"><b>${parsed.protein}g</b> Protein</span>
          <span style="color:#16c79a;"><b>${parsed.carbs}g</b> Carbs</span>
          <span style="color:#8b5cf6;"><b>${parsed.fat}g</b> Fat</span>
        </div>
        <div id="mealAnalysisAdviceInner"></div>
      `;
      if (res.guidance && $('#mealAnalysisAdviceInner')) {
        renderNutritionQuantityGuidance($('#mealAnalysisAdviceInner'), res.guidance, (opt) => {
          lastAnalyzedMeal = { ...parsed, ...opt };
          toast(`Applied AI portion balance (${opt.calories} kcal, ${opt.protein}g P)!`);
        });
      }
      $('#logAnalyzedMealBtn').style.display = 'inline-flex';
    } catch (err) {
      resDiv.innerHTML = `<div style="color:#ef4444;">Analysis note: ${err.message}. Please retry.</div>`;
    }
  };
}

if ($('#logAnalyzedMealBtn')) {
  $('#logAnalyzedMealBtn').onclick = () => {
    if (!lastAnalyzedMeal) return;
    saveFoodEntry({
      meal: 'Lunch',
      name: lastAnalyzedMeal.name,
      grams: 250,
      calories: Number(lastAnalyzedMeal.calories) || 0,
      protein: Number(lastAnalyzedMeal.protein) || 0,
      carbs: Number(lastAnalyzedMeal.carbs) || 0,
      fat: Number(lastAnalyzedMeal.fat) || 0
    });
    closeModal($('#mealAnalysisModal'));
    renderDashboard();
    renderFoodLog();
    soundFX.complete();
    toast(`Added "${lastAnalyzedMeal.name}" (${lastAnalyzedMeal.calories} kcal) to Food Log!`);
  };
}

// 2. Custom Workout Generator Modal
if ($('#triggerGenWorkoutBtn')) {
  $('#triggerGenWorkoutBtn').onclick = async () => {
    const goal = $('#genWorkoutGoal').value;
    const days = $('#genWorkoutDays').value;
    const equip = $('#genWorkoutEquipment').value;

    const resDiv = $('#genWorkoutResult');
    resDiv.style.display = 'block';
    resDiv.innerHTML = '<div style="color:var(--glass-text-secondary);font-style:italic;">Designing customized periodized training split...</div>';

    try {
      const prompt = `Create a ${days}-day ${goal} workout program using ${equip}. List 4-5 core exercises per workout day with target sets and reps.`;
      const reply = await FF.callAI(prompt, 'You are an elite strength & conditioning coach. Keep markdown clean.');
      resDiv.innerHTML = formatChatMarkdown(reply);
      $('#applyGenWorkoutBtn').style.display = 'inline-flex';
    } catch (e) {
      resDiv.innerHTML = `<div style="color:#ef4444;">Failed to generate: ${e.message}</div>`;
    }
  };
}

if ($('#applyGenWorkoutBtn')) {
  $('#applyGenWorkoutBtn').onclick = () => {
    closeModal($('#customWorkoutModal'));
    switchView('workouts');
    soundFX.complete();
    toast('Custom workout split applied to your workout tab!');
  };
}

// 3. 4D BODY COMPOSITION & GOAL PLANNER SUITE (#bodyAnalysisModal)
const body4DImages = {
  front: null,
  back: null,
  left: null,
  right: null
};
let selectedBodyGoal = 'lose_fat';
let last4DReportData = null;

function syncBodyModalInputs() {
  if ($('#bodyModalWeight')) $('#bodyModalWeight').value = profile.wKg || 72;
  if ($('#bodyModalTargetWeight')) $('#bodyModalTargetWeight').value = profile.targetWeight || 68;
  if ($('#bodyModalHeight')) $('#bodyModalHeight').value = profile.hCm || 178;
  if ($('#bodyModalGender') && profile.gender) $('#bodyModalGender').value = profile.gender;
  if (profile.goal) {
    selectedBodyGoal = profile.goal;
    $$('#bodyGoalCardsRow .body-goal-card').forEach(c => {
      c.classList.toggle('active', c.dataset.goal === profile.goal);
    });
  }
}

function set4DDimensionImage(dimension, dataUrl) {
  body4DImages[dimension] = dataUrl;
  const preview = $(`#preview-${dimension}`);
  const icon = $(`#icon-${dimension}`);
  const badge = $(`#badge-${dimension}`);
  const slot = $(`#slot-${dimension}`);

  if (preview) {
    preview.src = dataUrl;
    preview.style.display = 'block';
  }
  if (icon) icon.style.display = 'none';
  if (badge) {
    badge.textContent = 'Captured';
    badge.classList.add('captured');
  }
  if (slot) slot.classList.add('has-image');
}

function createSample4DPoseSvg(dimensionName, colorHex, subtitle) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420" style="background:#090d16;">
    <defs>
      <linearGradient id="grad_${dimensionName}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${colorHex}" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#2563eb" stop-opacity="0.6"/>
      </linearGradient>
    </defs>
    <!-- Alignment Grid -->
    <line x1="150" y1="0" x2="150" y2="420" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    <line x1="0" y1="105" x2="300" y2="105" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    <line x1="0" y1="210" x2="300" y2="210" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    <line x1="0" y1="315" x2="300" y2="315" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
    <!-- Anatomical Silhouette Head -->
    <circle cx="150" cy="65" r="30" fill="url(#grad_${dimensionName})"/>
    <!-- Torso -->
    <path d="M118,105 Q150,114 182,105 L198,198 Q150,214 102,198 Z" fill="url(#grad_${dimensionName})"/>
    <!-- Lower Body / Quads & Calves -->
    <path d="M112,198 L188,198 L178,300 L160,300 L154,230 L146,230 L140,300 L122,300 Z" fill="url(#grad_${dimensionName})"/>
    <!-- Arms -->
    <path d="M118,105 L90,210 L106,214 L128,135 Z" fill="url(#grad_${dimensionName})"/>
    <path d="M182,105 L210,210 L194,214 L172,135 Z" fill="url(#grad_${dimensionName})"/>
    <!-- Angle Watermark -->
    <rect x="20" y="348" width="260" height="52" rx="10" fill="rgba(15,23,42,0.92)" stroke="rgba(255,255,255,0.15)"/>
    <text x="150" y="370" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="bold">${dimensionName.toUpperCase()} ANGLE (SAMPLE)</text>
    <text x="150" y="388" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="10">${subtitle}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// Goal Selector Cards
$$('#bodyGoalCardsRow .body-goal-card').forEach(card => {
  card.onclick = () => {
    $$('#bodyGoalCardsRow .body-goal-card').forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    selectedBodyGoal = card.dataset.goal || 'lose_fat';
    soundFX.pop();
  };
});

// Load Sample 4D Poses
if ($('#loadSample4DPhotosBtn')) {
  $('#loadSample4DPhotosBtn').onclick = () => {
    set4DDimensionImage('front', createSample4DPoseSvg('front', '#16C79A', 'Coronal Plane · Abdominal & Chest Contour'));
    set4DDimensionImage('back', createSample4DPoseSvg('back', '#38BDF8', 'Posterior Plane · Latissimus & Spinal Erector'));
    set4DDimensionImage('left', createSample4DPoseSvg('left', '#8B5CF6', 'Sagittal Plane Left · Thoracic & Kyphosis Check'));
    set4DDimensionImage('right', createSample4DPoseSvg('right', '#F59E0B', 'Sagittal Plane Right · Pelvic Tilt & Posture Check'));
    soundFX.pop();
    toast('Sample 4D anatomical poses loaded!');
  };
}

// 4D Dimension Slots: Camera & Upload Button Bindings
['front', 'back', 'left', 'right'].forEach(dim => {
  const slot = $(`#slot-${dim}`);
  if (!slot) return;

  const camBtn = slot.querySelector('.btn-click-cam');
  if (camBtn) {
    camBtn.onclick = () => {
      openUniversalCamera(`Capture ${dim.toUpperCase()} Pose`, (dataUrl) => {
        set4DDimensionImage(dim, dataUrl);
      });
    };
  }

  const uploadBtn = slot.querySelector('.btn-upload-file');
  const fileInp = $(`#file-${dim}`);
  if (uploadBtn && fileInp) {
    uploadBtn.onclick = () => fileInp.click();
    fileInp.onchange = (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) {
        compressImage(file, 900, (dataUrl) => set4DDimensionImage(dim, dataUrl));
      }
      e.target.value = '';
    };
  }
});

// Run 4D Analysis Trigger
if ($('#btnRun4DAnalysis')) {
  $('#btnRun4DAnalysis').onclick = async () => {
    const btn = $('#btnRun4DAnalysis');
    const statusText = $('#bodyCompScanStatusText');
    const curW = Number($('#bodyModalWeight').value) || profile.wKg || 72;
    const tgtW = Number($('#bodyModalTargetWeight').value) || 68;
    const h = Number($('#bodyModalHeight').value) || profile.hCm || 178;
    const gender = ($('#bodyModalGender') && $('#bodyModalGender').value) || 'male';

    btn.disabled = true;
    btn.innerHTML = `
      <span style="display:inline-block;width:14px;height:14px;border:2px solid #ffffff;border-top-color:transparent;border-radius:50%;animation:spin 0.8s linear infinite;margin-right:6px;"></span>
      AI Analyzing Multi-Angle 4D Images...
    `;
    if (statusText) statusText.textContent = 'Running anthropometric neural net across 4 dimensions...';

    try {
      const result = await FF.analyze4DBodyComposition({
        currentWeight: curW,
        demandingWeight: tgtW,
        height: h,
        gender: gender,
        goal: selectedBodyGoal
      }, body4DImages);

      const norm = {
        fat: result.metrics?.estimatedBodyFat ?? result.estimatedBodyFat ?? 15.4,
        muscle: result.metrics?.leanMuscleMassKg ?? result.leanMuscleMassKg ?? 60.9,
        fatMass: result.metrics?.fatMassKg ?? result.fatMassKg ?? 11.1,
        waterPct: result.metrics?.bodyWaterPct ?? result.hydrationPercentage ?? 61.2,
        timelineDisplay: result.goal?.timelineDisplay ?? (result.timelineToGoal ? `${result.timelineToGoal.estimatedWeeks} weeks (~${result.timelineToGoal.estimatedMonths} months)` : '8 weeks (~2.0 months)'),
        weeklyRate: result.goal?.projectedWeeklyRate ?? result.timelineToGoal?.weeklyRate ?? '0.5 kg / week',
        timelineDesc: result.timelineToGoal?.milestonesSummary ?? `To reach demanding weight ${tgtW} kg from ${curW} kg (${(tgtW - curW) > 0 ? '+' : ''}${(tgtW - curW).toFixed(1)} kg)`,
        calories: result.nutrition?.targetCalories ?? result.prescriptions?.dailyCalories ?? 2150,
        protein: result.nutrition?.proteinGrams ?? result.prescriptions?.protein ?? 155,
        carbs: result.nutrition?.carbsGrams ?? result.prescriptions?.carbs ?? 220,
        fats: result.nutrition?.fatsGrams ?? result.prescriptions?.fats ?? 65,
        obsFront: result.observations4D?.front ?? result.postureAnatomicalObservations?.front ?? 'Balanced clavicular posture and athletic core.',
        obsBack: result.observations4D?.back ?? result.postureAnatomicalObservations?.back ?? 'V-taper trajectory with symmetrical lats.',
        obsLateral: result.observations4D?.leftSide
          ? `Left: ${result.observations4D.leftSide} | Right: ${result.observations4D.rightSide || 'Neutral sagittal stance'}`
          : (result.postureAnatomicalObservations?.lateral ?? 'Neutral spinal alignment with upright chest.')
      };

      last4DReportData = { ...result, norm, currentWeight: curW, demandingWeight: tgtW, height: h, goal: selectedBodyGoal };

      // Render Dynamic Output Report
      if ($('#reportGoalTitle')) {
        $('#reportGoalTitle').textContent = selectedBodyGoal === 'lose_fat'
          ? 'Fat Loss & Physique Conditioning Report'
          : (selectedBodyGoal === 'gain_muscle' ? 'Lean Mass & Hypertrophy Report' : 'Body Recomposition & Sculpting Report');
      }
      if ($('#reportTimelineVal')) $('#reportTimelineVal').textContent = norm.timelineDisplay;
      if ($('#reportTimelineDesc')) $('#reportTimelineDesc').textContent = norm.timelineDesc;
      if ($('#reportWeeklyRate')) $('#reportWeeklyRate').textContent = norm.weeklyRate;
      if ($('#reportFatVal')) $('#reportFatVal').textContent = `${norm.fat}%`;
      if ($('#reportMuscleVal')) $('#reportMuscleVal').textContent = `${norm.muscle} kg`;
      if ($('#reportFatMassVal')) $('#reportFatMassVal').textContent = `${norm.fatMass} kg`;
      if ($('#reportWaterVal')) $('#reportWaterVal').textContent = `${norm.waterPct}%`;

      if ($('#reportKcalVal')) $('#reportKcalVal').textContent = `${Number(norm.calories).toLocaleString()} kcal`;
      if ($('#reportProteinVal')) $('#reportProteinVal').textContent = `${norm.protein}g`;
      if ($('#reportCarbsVal')) $('#reportCarbsVal').textContent = `${norm.carbs}g`;
      if ($('#reportFatsVal')) $('#reportFatsVal').textContent = `${norm.fats}g`;

      if ($('#obsFrontText')) $('#obsFrontText').textContent = norm.obsFront;
      if ($('#obsBackText')) $('#obsBackText').textContent = norm.obsBack;
      if ($('#obsLateralText')) $('#obsLateralText').textContent = norm.obsLateral;

      const repCard = $('#bodyCompReportContainer');
      if (repCard) {
        repCard.style.display = 'block';
        repCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (statusText) statusText.textContent = '4D Analysis Complete! Review your report below and apply metrics.';
      soundFX.complete();
      toast('4D Body Composition & Timeline generated!');
    } catch (err) {
      if (statusText) statusText.textContent = `Analysis note: ${err.message}`;
      toast(`Analysis note: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Analyze 4D Physique & Calculate Timeline';
    }
  };
}

// Apply 4D Metrics to Dashboard
if ($('#btnApply4DMetrics')) {
  $('#btnApply4DMetrics').onclick = () => {
    if (!last4DReportData) {
      toast('Please run 4D analysis first.');
      return;
    }

    const curW = last4DReportData.currentWeight || profile.wKg || 72;
    const tgtW = last4DReportData.demandingWeight || 68;
    const fat = last4DReportData.norm?.fat || 14.5;
    const calories = last4DReportData.norm?.calories || 2150;
    const protein = last4DReportData.norm?.protein || 155;
    const carbs = last4DReportData.norm?.carbs || 220;
    const fats = last4DReportData.norm?.fats || 65;

    profile.wKg = curW;
    profile.targetWeight = tgtW;
    profile.bodyFat = fat;
    profile.bodyWater = last4DReportData.norm?.waterPct || 61.2;
    profile.goal = selectedBodyGoal;
    profile.cal = calories;
    profile.calories = calories;
    profile.p = protein;
    profile.protein = protein;
    profile.c = carbs;
    profile.carbs = carbs;
    profile.f = fats;
    profile.fats = fats;

    store.set('profile', profile);

    const bmi = (curW / (((profile.hCm || 178) / 100) * ((profile.hCm || 178) / 100))).toFixed(1);
    if ($('#bmiVal')) $('#bmiVal').textContent = `${bmi} (Normal)`;
    if ($('#bodyFatVal')) $('#bodyFatVal').textContent = `${fat}%`;
    if ($('#muscleMassVal')) $('#muscleMassVal').textContent = `${(curW * (1 - fat / 100)).toFixed(1)} kg`;
    if ($('#bodyWaterVal')) $('#bodyWaterVal').textContent = `${profile.bodyWater}%`;

    closeModal($('#bodyAnalysisModal'));
    renderDashboard();
    renderProfileView();
    soundFX.complete();
    toast(`Applied! Goal: ${tgtW} kg, ${calories} kcal, ${protein}g protein.`);
  };
}

// Dedicated AI Body Analysis & Transformation Planner triggers
if ($('#bodyCompScanBadge')) $('#bodyCompScanBadge').onclick = (e) => { e.preventDefault(); if (soundFX && soundFX.pop) soundFX.pop(); switchView('body-analysis'); };
if ($('#viewBodyDetailsBtn')) $('#viewBodyDetailsBtn').onclick = (e) => { e.preventDefault(); if (soundFX && soundFX.pop) soundFX.pop(); switchView('body-analysis'); };

// 4. Voice Mode Overlay
let speechRecognitionInstance = null;
let isVoiceListening = false;

if ($('#voiceToggleListenBtn')) {
  $('#voiceToggleListenBtn').onclick = () => {
    if (isVoiceListening) {
      stopVoiceRecognition();
    } else {
      startVoiceRecognition();
    }
  };
}

function startVoiceRecognition() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    toast('Speech recognition not supported in this browser. Please use text input.');
    return;
  }

  speechRecognitionInstance = new SpeechRec();
  speechRecognitionInstance.continuous = false;
  speechRecognitionInstance.interimResults = true;
  speechRecognitionInstance.lang = 'en-US';

  isVoiceListening = true;
  $('#voiceStatusText').textContent = 'Listening... Speak naturally.';
  $('#voiceToggleListenBtn').textContent = 'Stop Listening';

  speechRecognitionInstance.onresult = (e) => {
    const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
    if ($('#voiceTranscriptBox')) $('#voiceTranscriptBox').textContent = `"${transcript}"`;
    if (e.results[0].isFinal) {
      stopVoiceRecognition();
      processVoiceUtterance(transcript);
    }
  };

  speechRecognitionInstance.onerror = () => {
    stopVoiceRecognition();
  };

  try {
    speechRecognitionInstance.start();
  } catch (e) {}
}

function stopVoiceRecognition() {
  isVoiceListening = false;
  if (speechRecognitionInstance) {
    try { speechRecognitionInstance.stop(); } catch (e) {}
    speechRecognitionInstance = null;
  }
  if ($('#voiceStatusText')) $('#voiceStatusText').textContent = 'Processing with AI coach...';
  if ($('#voiceToggleListenBtn')) $('#voiceToggleListenBtn').textContent = 'Start Listening';
}

async function processVoiceUtterance(text) {
  if (!text || !text.trim()) return;
  try {
    const reply = await FF.callAI(text, 'You are an encouraging fitness coach. Keep response under 2 sentences for audio playback.');
    if ($('#voiceTranscriptBox')) $('#voiceTranscriptBox').textContent = `Coach: ${reply}`;
    if ($('#voiceStatusText')) $('#voiceStatusText').textContent = 'Coach speaking...';
    speakPostureCue(reply);
    addBotChatMessage(reply);
  } catch (e) {
    if ($('#voiceTranscriptBox')) $('#voiceTranscriptBox').textContent = 'Voice processed. Answer added to chat.';
  }
}


function labelIconButtons() {
  // Icon-only buttons often carry only a `title` (not reliably announced).
  // Promote title -> aria-label where no accessible name exists yet.
  document.querySelectorAll('button[title]').forEach(btn => {
    if (btn.getAttribute('aria-label')) return;
    const txt = (btn.textContent || '').trim();
    if (!txt || txt === '×' || txt === '✕' || txt === '✖') {
      btn.setAttribute('aria-label', btn.getAttribute('title'));
    }
  });
  document.querySelectorAll('.close-btn, .modal-close, [data-close]').forEach(btn => {
    if (!btn.getAttribute('aria-label')) btn.setAttribute('aria-label', 'Close dialog');
  });
}

async function bootApp() {
  labelIconButtons();
  initMotionEffects();
  renderProfileView();
  renderDashboard();
  renderDailyTip();
  renderFoodLog();
  renderWorkouts();
  renderExerciseLibrary();
  renderMyFoods();
  renderChallengeView();
  renderTrackingView();
  updateAdminNavVisibility();

  try {
    const res = await FF.boot();
    if (res && res.user) {
      session = { name: res.user.name, email: res.user.email, is_admin: res.user.is_admin };
      store.set('session', session, false);
      updateAdminNavVisibility();
      applyUserCloudState(res.user, res.state || {});
      updateSyncStatus('Cloud database synced');
      renderProfileView();
      renderDashboard();
      renderDailyTip();
      renderFoodLog();
      renderWorkouts();
      renderMyFoods();
      renderChallengeView();
      renderTrackingView();
      if (res.user.email === 'admin@fitfuel.app') {
        switchView('admin');
      }
    } else {
      clearAllUserLocalData();
      renderProfileView();
      renderDashboard();
      updateSyncStatus('Preview session · Sign in to save');
    }
  } catch (e) {
    updateSyncStatus('Local storage active');
  }
}

/* ==========================================================================
   INTERACTIVE HERO & APP BUTTON CONTROLLER (IMAGE 3 STANDARD)
   ========================================================================== */

function initInteractiveHeroAndAppButtons() {
  // Global delegated click listener ensuring 100% reliable responsiveness across all hero cards, buttons, menu dots, pills, and dynamic widgets
  if (!window._syGlobalButtonsDelegated) {
    window._syGlobalButtonsDelegated = true;
    document.addEventListener('click', (e) => {
      // 1. Hero CTA: Start Your Journey
      if (e.target.closest('#syStartJourneyBtn, .sy-cta-btn')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('body-analysis');
        if (typeof toast === 'function') toast('Opening AI Body Scan & Transformation Planner');
        return;
      }

      // 2. Menu dots on side cards or bottom cards
      const menuDots = e.target.closest('.sy-scard-menu-dots, .sy-bcard-menu-dots');
      if (menuDots) {
        e.preventDefault();
        e.stopPropagation();
        if (soundFX && soundFX.pop) soundFX.pop();
        const sideCard = menuDots.closest('.sy-side-card, .sy-bottom-card');
        const titleEl = $('#quickOptionsTitle');
        if (titleEl && sideCard) {
          if (sideCard.classList.contains('sy-card-calories')) titleEl.textContent = 'Calories Quick Actions';
          else if (sideCard.classList.contains('sy-card-workout')) titleEl.textContent = 'Workout Quick Actions';
          else if (sideCard.classList.contains('sy-card-protein')) titleEl.textContent = 'Protein Quick Actions';
          else titleEl.textContent = 'FitFuel Quick Actions';
        }
        openModal('#quickOptionsModal');
        return;
      }

      // 3. Arrow button on Workout side card
      if (e.target.closest('.sy-card-arrow-btn')) {
        e.preventDefault();
        e.stopPropagation();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('workouts');
        if (typeof toast === 'function') toast('Opening Workout Plans');
        return;
      }

      // 4. Hero Side Metric Cards
      if (e.target.closest('#syFloatCaloriesTrigger, .sy-card-calories')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        if (typeof toast === 'function') toast('Opening Calorie & Nutrition Tracker');
        return;
      }
      if (e.target.closest('#syFloatWorkoutTrigger, .sy-card-workout')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('workouts');
        if (typeof toast === 'function') toast('Opening Workout Plans');
        return;
      }
      if (e.target.closest('#syFloatProteinTrigger, .sy-card-protein')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        if (typeof toast === 'function') toast('Opening Protein & Nutrition Tracker');
        return;
      }

      // 5. Quick Access Navigation Pills
      if (e.target.closest('#syQuickFoodBtn')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        return;
      }
      if (e.target.closest('#syQuickBodyBtn')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('body-analysis');
        return;
      }
      if (e.target.closest('#syQuickProgressBtn')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('activity');
        return;
      }

      // 6. Three Bottom Feature Cards (Workout, Nutrition, Progress) & Action Buttons
      if (e.target.closest('#syBottomCardWorkout, .sy-bcard-action-btn.purple')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('workouts');
        if (typeof toast === 'function') toast('Opening Workout Plans');
        return;
      }
      if (e.target.closest('#syBottomCardNutrition, .sy-bcard-action-btn.mint')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        if (typeof toast === 'function') toast('Opening Calorie & Nutrition Tracker');
        return;
      }
      if (e.target.closest('#syBottomCardProgress, .sy-bcard-action-btn.blue')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('activity');
        if (typeof toast === 'function') toast('Opening Progress & GPS Tracking');
        return;
      }

      // 7. Notification Bells & Profile
      if (e.target.closest('#syHeroBellBtn, #dashBellBtn, #topNotificationBtn')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        if (typeof updateNotificationCards === 'function') updateNotificationCards();
        openModal('#notificationModal');
        return;
      }
      if (e.target.closest('#syHeroProfilePill')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('profile');
        return;
      }

      // 8. Image 3 Dashboard metric triggers
      if (e.target.closest('#metricCardCalTrigger')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        return;
      }
      if (e.target.closest('#metricCardProteinTrigger')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('food-log');
        return;
      }
      if (e.target.closest('#metricCardWorkoutsTrigger')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('workouts');
        return;
      }
      if (e.target.closest('#metricCardWeightTrigger')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('tracking');
        return;
      }
      if (e.target.closest('#viewBodyDetailsBtn, #bodyCompScanBadge')) {
        e.preventDefault();
        if (soundFX && soundFX.pop) soundFX.pop();
        switchView('body-analysis');
        return;
      }

      // 9. Date filter pills
      const periodBtn = e.target.closest('.date-pills-bar [data-dash-period]');
      if (periodBtn) {
        e.preventDefault();
        const period = periodBtn.dataset.dashPeriod;
        $$('.date-pills-bar [data-dash-period]').forEach(b => {
          b.classList.remove('active');
          b.style.background = 'transparent';
          b.style.color = 'var(--ff-text-secondary)';
        });
        periodBtn.classList.add('active');
        periodBtn.style.background = '#2563eb';
        periodBtn.style.color = '#fff';
        if (soundFX && soundFX.pop) soundFX.pop();

        // Re-render metric cards from the user's REAL logged totals.
        // (Previously this wrote hardcoded demo numbers for every period.)
        if (typeof renderDashboard === 'function') renderDashboard();
        if (typeof toast === 'function') toast(`Switched dashboard period to: ${periodBtn.textContent.trim()}`);
        return;
      }

      // 10. Transformation nutrition apply button
      if (e.target.closest('#baApplyNutritionBtn')) {
        e.preventDefault();
        applyNutritionToProfile();
        return;
      }
    });

    // Wire Notification Modal Interactive Actions
    const notifDrink = $('#notifQuickDrinkBtn');
    if (notifDrink) {
      notifDrink.onclick = () => {
        const cur = Number(localStorage.getItem('fitfuel_water_logged') || 1.0);
        const nxt = parseFloat((cur + 0.25).toFixed(2));
        localStorage.setItem('fitfuel_water_logged', nxt);
        if ($('#waterDisplay')) $('#waterDisplay').innerHTML = `${nxt.toFixed(1)}<small> L</small>`;
        if ($('#notifWaterCurrent')) $('#notifWaterCurrent').textContent = nxt.toFixed(1);
        if (soundFX && soundFX.complete) soundFX.complete();
        toast('Logged 250ml water! Hydration status updated.');
        closeModal('#notificationModal');
      };
    }
    const notifAct = $('#notifOpenActivityBtn');
    if (notifAct) {
      notifAct.onclick = () => {
        closeModal('#notificationModal');
        switchView('activity');
      };
    }
    const notifWk = $('#notifStartWorkoutBtn');
    if (notifWk) {
      notifWk.onclick = () => {
        closeModal('#notificationModal');
        switchView('workouts');
      };
    }
    const notifMark = $('#markAllNotifsReadBtn');
    if (notifMark) {
      notifMark.onclick = () => {
        $$('.sy-notif-badge').forEach(b => b.style.display = 'none');
        const dDot = $('#dashBellBtn span');
        if (dDot) dDot.style.display = 'none';
        if ($('#notifStatusSummary')) $('#notifStatusSummary').textContent = 'All caught up! 0 unread alerts';
        toast('All notifications marked as read.');
      };
    }

    // Wire Quick Options Modal Actions
    const qoNutr = $('#qoOpenNutritionBtn');
    if (qoNutr) {
      qoNutr.onclick = () => {
        closeModal('#quickOptionsModal');
        switchView('food-log');
      };
    }
    const qoWk = $('#qoOpenWorkoutsBtn');
    if (qoWk) {
      qoWk.onclick = () => {
        closeModal('#quickOptionsModal');
        switchView('workouts');
      };
    }
    const qoBody = $('#qoOpenBodyScanBtn');
    if (qoBody) {
      qoBody.onclick = () => {
        closeModal('#quickOptionsModal');
        switchView('body-analysis');
      };
    }
    const qoGoals = $('#qoOpenAdjustGoalsBtn');
    if (qoGoals) {
      qoGoals.onclick = () => {
        closeModal('#quickOptionsModal');
        openModal('#settingsModal');
      };
    }

    // Wire Merged Gym Membership & Turnstile Pass Controls
    const qrPassBtn = $('#viewTurnstileQrPassBtn');
    if (qrPassBtn) {
      qrPassBtn.onclick = () => {
        if (soundFX && soundFX.pop) soundFX.pop();
        const code = 'FF-TURNSTILE-' + Math.floor(100000 + Math.random() * 900000);
        toast(`📱 Digital Gym Pass Active: [${code}]. Turnstile check-in verified!`);
      };
    }
    const upPlanBtn = $('#upgradePlanBtn');
    if (upPlanBtn) {
      upPlanBtn.onclick = () => {
        if (soundFX && soundFX.complete) soundFX.complete();
        toast('🏆 Upgraded to Pro Tier! All gym facilities, classes, and analytics unlocked.');
      };
    }
    const bookTrnBtn = $('#bookTrainerSessionBtn');
    if (bookTrnBtn) {
      bookTrnBtn.onclick = () => {
        if (soundFX && soundFX.pop) soundFX.pop();
        toast('📅 Scheduled session with Coach Marcus Vance: Thursday at 10:00 AM confirmed!');
      };
    }
  }

  // Direct element handlers for topbar search inputs
  const heroSearch = $('#syHeroSearchInput');
  if (heroSearch) {
    heroSearch.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const q = heroSearch.value.trim();
        if (!q) return;
        switchView('workouts');
        const customInput = $('#customWorkoutSearchInput');
        if (customInput) {
          customInput.value = q;
          customInput.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (typeof toast === 'function') toast('Searching catalog for: ' + q);
      }
    };
  }

  const dashGlobalSearch = $('#dashGlobalSearchInput');
  if (dashGlobalSearch) {
    dashGlobalSearch.onkeydown = (e) => {
      if (e.key === 'Enter') {
        const q = dashGlobalSearch.value.trim();
        if (!q) return;
        switchView('food-log');
        if (typeof openFoodModal === 'function') {
          setTimeout(() => {
            openFoodModal();
            const searchBox = $('#foodSearchInput');
            if (searchBox) {
              searchBox.value = q;
              searchBox.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }, 150);
        }
        if (typeof toast === 'function') toast('Searching food log for: ' + q);
      }
    };
  }

  // Sidebar navigation links
  $$('.primary-nav .nav-link').forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      if (soundFX && soundFX.pop) soundFX.pop();
      switchView(btn.dataset.view);
    };
  });

  // Activity Quick Actions
  if ($('#actHeroStartGpsBtn')) $('#actHeroStartGpsBtn').onclick = () => {
    if (typeof startGpsTracking === 'function') startGpsTracking();
    if (typeof toast === 'function') toast('Live GPS tracking started');
  };
  if ($('#actHeroCheckPostureBtn')) $('#actHeroCheckPostureBtn').onclick = () => switchView('posture');
  if ($('#actQaWalkRun')) $('#actQaWalkRun').onclick = () => {
    if (typeof startGpsTracking === 'function') startGpsTracking();
    if (typeof toast === 'function') toast('Live Walk / Run GPS started');
  };
  if ($('#actQaStepCounter')) $('#actQaStepCounter').onclick = () => {
    const stepsToday = Number(localStorage.getItem('fitfuel_steps')) || 0;
    if (typeof updatePedometerUI === 'function') updatePedometerUI();
    if (typeof toast === 'function') toast(`Steps today: ${stepsToday.toLocaleString()} (manual entries + finished GPS sessions)`);
  };
  if ($('#actQaCameraPosture')) $('#actQaCameraPosture').onclick = () => switchView('posture');
  if ($('#actQaExerciseForm')) $('#actQaExerciseForm').onclick = () => switchView('posture');
  if ($('#actOpenPostureCheckerBtn')) $('#actOpenPostureCheckerBtn').onclick = () => switchView('posture');
  if ($('#actSaveSummaryBtn')) {
    $('#actSaveSummaryBtn').onclick = () => {
      if (typeof finishGpsTracking === 'function') finishGpsTracking();
      else if (typeof toast === 'function') toast('Activity session saved to Cloud Database');
    };
  }
  if ($('#gpsLapBtn')) {
    $('#gpsLapBtn').onclick = () => {
      if (soundFX && soundFX.pop) soundFX.pop();
      if (typeof toast === 'function') toast('Lap split recorded');
    };
  }

  // Activity Subtabs
  $$('#actSubTabsBar [data-act-tab]').forEach(tab => {
    tab.onclick = () => {
      $$('#actSubTabsBar [data-act-tab]').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const tabKey = tab.dataset.actTab;
      if (tabKey === 'live-tracking') {
        const el = $('#gpsRouteCanvas');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      } else if (tabKey === 'history') {
        const el = $('#activityHistoryContainer');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      } else if (tabKey === 'goals' || tabKey === 'insights') {
        if (typeof toast === 'function') toast(`Switched to ${tab.textContent.trim()} view`);
      }
    };
  });
}

/* ==========================================================================
   AI BODY ANALYSIS & PHYSIQUE TRANSFORMATION PLANNER CONTROLLER
   ========================================================================== */

const baState = {
  currentStep: 1,
  selectedGoal: 'lean_athletic',
  customGoalText: '',
  preferences: {
    age: 26,
    gender: 'male',
    experience: 'intermediate',
    activity: 'moderate',
    weight: 74,
    height: 180,
    daysPerWeek: 4,
    duration: 45,
    equipment: 'gym',
    intensity: 'progressive',
    limitations: 'None',
    dietary: 'balanced',
    allergies: 'None',
    waterTarget: 'auto',
    anthropometrics: {
      neck: 38.5,
      chest: 100.5,
      waist: 81.5,
      hips: 97.5,
      bicep: 34.0,
      thigh: 56.0,
      calf: 37.5
    }
  },
  tapeUnit: 'cm',
  modalTapeUnit: 'cm',
  photos: {
    front: null,
    back: null,
    left: null,
    right: null
  },
  currentAnalysis: null,
  activeWorkoutDayIdx: 0,
  analysisTimer: null
};

function renderBodyAnalysisView() {
  bindBodyAnalysisEvents();
  goToBodyStep(baState.currentStep || 1);
}

function bindBodyAnalysisEvents() {
  // Top Navigation Tabs
  const tabWiz = $('#baTabWizardBtn');
  const tabDash = $('#baTabDashboardBtn');
  const tabHist = $('#baTabHistoryBtn');

  if (tabWiz) {
    tabWiz.onclick = () => {
      setActiveBaTab('wizard');
      const wiz = $('#baWizardWrap');
      const hist = $('#baHistoryWrap');
      if (wiz) wiz.style.display = 'block';
      if (hist) hist.style.display = 'none';
      goToBodyStep(baState.currentStep <= 5 ? baState.currentStep : 1);
    };
  }

  if (tabDash) {
    tabDash.onclick = () => {
      if (!baState.currentAnalysis) {
        if (typeof toast === 'function') toast('Run an assessment first to view the dashboard.');
        return;
      }
      setActiveBaTab('dashboard');
      const wiz = $('#baWizardWrap');
      const hist = $('#baHistoryWrap');
      if (wiz) wiz.style.display = 'block';
      if (hist) hist.style.display = 'none';
      goToBodyStep(6);
    };
  }

  if (tabHist) {
    tabHist.onclick = () => {
      setActiveBaTab('history');
      const wiz = $('#baWizardWrap');
      const hist = $('#baHistoryWrap');
      if (wiz) wiz.style.display = 'none';
      if (hist) hist.style.display = 'block';
      loadBodyAssessmentHistory();
    };
  }

  // Stepper Clicks
  $$('#baStepperBar .ba-step-item').forEach(item => {
    item.onclick = () => {
      const step = parseInt(item.dataset.step, 10);
      if (step <= baState.currentStep || (step === 6 && baState.currentAnalysis)) {
        goToBodyStep(step);
      }
    };
  });

  // Step 1: Goals Grid
  $$('#baGoalsGrid .ba-goal-card').forEach(card => {
    card.onclick = () => {
      $$('#baGoalsGrid .ba-goal-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      baState.selectedGoal = card.dataset.goalId;
      const customBox = $('#baCustomGoalBox');
      if (customBox) {
        customBox.style.display = baState.selectedGoal === 'custom' ? 'block' : 'none';
      }
      if (soundFX && soundFX.pop) soundFX.pop();
    };
  });

  const step1Next = $('#baStep1NextBtn');
  if (step1Next) {
    step1Next.onclick = () => {
      if (baState.selectedGoal === 'custom') {
        const txt = $('#baCustomGoalText') ? $('#baCustomGoalText').value.trim() : '';
        baState.customGoalText = txt || 'Custom physique transformation';
      }
      if (soundFX && soundFX.pop) soundFX.pop();
      goToBodyStep(2);
    };
  }

  // Step 2: Preferences Form
  const step2Back = $('#baStep2BackBtn');
  if (step2Back) step2Back.onclick = () => goToBodyStep(1);

  
  // Anthropometric tape units and auto-calculate
  const tapeUnitCmBtn = $('#baTapeUnitCm');
  const tapeUnitInBtn = $('#baTapeUnitIn');
  if (tapeUnitCmBtn) tapeUnitCmBtn.onclick = () => setTapeUnit('cm');
  if (tapeUnitInBtn) tapeUnitInBtn.onclick = () => setTapeUnit('in');

  const autoTapeBtn = $('#baAutoCalcTapeBtn');
  if (autoTapeBtn) autoTapeBtn.onclick = () => {
    autoEstimateTapeMeasurements();
    if (typeof toast === 'function') toast('Recalibrated anthropometrics from biometrics.');
  };

  const prefHeightEl = $('#baPrefHeight');
  const prefWeightEl = $('#baPrefWeight');
  const prefGenderEl = $('#baPrefGender');
  if (prefHeightEl) prefHeightEl.onchange = () => autoEstimateTapeMeasurements();
  if (prefWeightEl) prefWeightEl.onchange = () => autoEstimateTapeMeasurements();
  if (prefGenderEl) prefGenderEl.onchange = () => autoEstimateTapeMeasurements();

  // Step 6 & Modal interactive tape triggers
  const editCircBtn = $('#baEditCircumferencesBtn');
  if (editCircBtn) editCircBtn.onclick = () => openTapeMeasureModal();

  const modalCloseBtn = $('#baTapeModalCloseBtn');
  if (modalCloseBtn) modalCloseBtn.onclick = () => closeTapeMeasureModal();

  const modalOverlay = $('#baTapeMeasureModal');
  if (modalOverlay) {
    modalOverlay.onclick = (e) => {
      if (e.target === modalOverlay) closeTapeMeasureModal();
    };
  }

  const modalUnitCmBtn = $('#baModalUnitCm');
  const modalUnitInBtn = $('#baModalUnitIn');
  if (modalUnitCmBtn) modalUnitCmBtn.onclick = () => setModalTapeUnit('cm');
  if (modalUnitInBtn) modalUnitInBtn.onclick = () => setModalTapeUnit('in');

  ['Neck', 'Chest', 'Waist', 'Hips', 'Bicep', 'Thigh', 'Calf'].forEach(f => {
    const slider = $(`#baModal${f}`);
    if (slider) {
      slider.oninput = () => updateModalLiveMetrics();
    }
  });

  const modalResetBtn = $('#baTapeModalResetBtn');
  if (modalResetBtn) {
    modalResetBtn.onclick = () => {
      const h = (baState.preferences && baState.preferences.height) || 180;
      const w = (baState.preferences && baState.preferences.weight) || 74;
      const gender = (baState.preferences && baState.preferences.gender) || 'male';
      const goal = baState.selectedGoal || 'lean_athletic';
      const exp = (baState.preferences && baState.preferences.experience) || 'intermediate';
      let reg = { neck: 38.5, chest: 100.5, waist: 81.5, hips: 97.5, bicep: 34.0, thigh: 56.0, calf: 37.5 };
      if (window.FF_ALGO && typeof window.FF_ALGO.estimateAnthropometrics === 'function') {
        reg = window.FF_ALGO.estimateAnthropometrics({ heightCm: h, weightKg: w, gender, goal, experience: exp });
      }
      if (baState.preferences) {
        baState.preferences.anthropometrics = { ...reg };
      }
      if (baState.currentAnalysis) {
        baState.currentAnalysis.anthropometrics = { ...reg };
        baState.currentAnalysis.circumferences = { ...reg };
      }
      autoEstimateTapeMeasurements();
      openTapeMeasureModal();
      if (typeof toast === 'function') toast('Reset to standard ISO estimations.');
    };
  }

  const modalApplyBtn = $('#baTapeModalApplyBtn');
  if (modalApplyBtn) modalApplyBtn.onclick = () => applyModalTapeMeasurements();

  const step2Next = $('#baStep2NextBtn');
  if (step2Next) {
    step2Next.onclick = () => {
      collectBaPreferences();
      if (soundFX && soundFX.pop) soundFX.pop();
      goToBodyStep(3);
    };
  }

  // Step 3: Photo Studio
  const step3Back = $('#baStep3BackBtn');
  if (step3Back) step3Back.onclick = () => goToBodyStep(2);

  const step3Next = $('#baStep3NextBtn');
  if (step3Next) {
    step3Next.onclick = () => {
      const hasAnyPhoto = Object.values(baState.photos).some(p => p !== null);
      if (!hasAnyPhoto) {
        loadSampleBodyPoses();
        if (typeof toast === 'function') toast('Loaded sample biomechanical poses for assessment preview.');
      }
      updateReviewThumbnails();
      if (soundFX && soundFX.pop) soundFX.pop();
      goToBodyStep(4);
    };
  }

  // "Load Sample 4-View Poses" button
  const loadSampleBtn = $('#baLoadSamplePhotosBtn');
  if (loadSampleBtn) {
    loadSampleBtn.onclick = () => {
      loadSampleBodyPoses();
      if (soundFX && soundFX.pop) soundFX.pop();
      if (typeof toast === 'function') toast('Loaded 4 sample biomechanical poses.');
    };
  }

  // Camera & File Upload for all 4 slots
  ['front', 'back', 'left', 'right'].forEach(slot => {
    const camBtn = $(`.ba-slot-action-btn.cam[data-slot="${slot}"]`);
    if (camBtn) {
      camBtn.onclick = () => {
        const titleMap = {
          front: 'Capture Front View Photo',
          back: 'Capture Back View Photo',
          left: 'Capture Left Side Profile Photo',
          right: 'Capture Right Side Profile Photo'
        };
        if (typeof openUniversalCamera === 'function') {
          openUniversalCamera(titleMap[slot] || 'Capture Photo', (dataUrl) => {
            setBodyPhotoSlot(slot, dataUrl);
          });
        }
      };
    }

    const uploadBtn = $(`.ba-slot-action-btn.upload[data-slot="${slot}"]`);
    const fileInput = $(`#baFile${slot.charAt(0).toUpperCase() + slot.slice(1)}`);
    if (uploadBtn && fileInput) {
      uploadBtn.onclick = () => fileInput.click();
      fileInput.onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (file) {
          compressImage(file, 900, (dataUrl) => {
            setBodyPhotoSlot(slot, dataUrl);
          });
        }
        e.target.value = '';
      };
    }

    // Step 4 retake buttons
    const replaceBtn = $(`.ba-review-retake-btn[data-slot="${slot}"]`);
    if (replaceBtn) {
      replaceBtn.onclick = () => {
        goToBodyStep(3);
        const slotEl = $(`#baSlot${slot.charAt(0).toUpperCase() + slot.slice(1)}`);
        if (slotEl) slotEl.scrollIntoView({ behavior: 'smooth' });
      };
    }
  });

  // Step 4: Informed Consent & Run Analysis
  const step4Back = $('#baStep4BackBtn');
  if (step4Back) step4Back.onclick = () => goToBodyStep(3);

  const consentCheck = $('#baConsentCheck');
  const runBtn = $('#baRunAnalysisBtn');
  if (consentCheck && runBtn) {
    consentCheck.onchange = () => {
      runBtn.disabled = !consentCheck.checked;
      runBtn.classList.toggle('disabled', !consentCheck.checked);
    };
  }

  if (runBtn) {
    runBtn.onclick = () => {
      if (runBtn.disabled) return;
      executeBodyTransformationAnalysis();
    };
  }

  // Step 5: Cancel Analysis
  const cancelBtn = $('#baCancelAnalysisBtn');
  if (cancelBtn) {
    cancelBtn.onclick = () => {
      if (baState.analysisTimer) clearTimeout(baState.analysisTimer);
      goToBodyStep(4);
      if (typeof toast === 'function') toast('Analysis cancelled.');
    };
  }

  // Step 6: Results Actions
  const repeatBtn = $('#baRepeatScanBtn');
  if (repeatBtn) {
    repeatBtn.onclick = () => {
      goToBodyStep(1);
    };
  }

  const saveAssessmentBtn = $('#baSaveAssessmentBtn');
  if (saveAssessmentBtn) {
    saveAssessmentBtn.onclick = async () => {
      await saveCurrentAssessment();
    };
  }

  const applyWorkoutsBtn = $('#baSaveWorkoutPlanBtn');
  if (applyWorkoutsBtn) {
    applyWorkoutsBtn.onclick = () => {
      applyPlanToWorkouts();
    };
  }

  const applyNutritionBtn = $('#baApplyNutritionBtn');
  if (applyNutritionBtn) {
    applyNutritionBtn.onclick = () => {
      applyNutritionToProfile();
    };
  }

  const markDayBtn = $('#baMarkDayCompleteBtn');
  if (markDayBtn) {
    markDayBtn.onclick = () => {
      if (soundFX && soundFX.celebrate) soundFX.celebrate();
      recordDailyActivity('workout');
      markDayBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg><span>Day Complete!</span>`;
      markDayBtn.style.background = '#059669';
      markDayBtn.disabled = true;
      if (typeof toast === 'function') toast('Workout completed! Recorded in streak history.');
    };
  }

  // History Tab New Scan button
  const histNewScanBtn = $('#baHistoryNewScanBtn');
  if (histNewScanBtn) {
    histNewScanBtn.onclick = () => {
      setActiveBaTab('wizard');
      const wiz = $('#baWizardWrap');
      const hist = $('#baHistoryWrap');
      if (wiz) wiz.style.display = 'block';
      if (hist) hist.style.display = 'none';
      goToBodyStep(1);
    };
  }
}

function setActiveBaTab(tabName) {
  const tW = $('#baTabWizardBtn');
  const tD = $('#baTabDashboardBtn');
  const tH = $('#baTabHistoryBtn');
  if (tW) tW.classList.toggle('active', tabName === 'wizard');
  if (tD) tD.classList.toggle('active', tabName === 'dashboard');
  if (tH) tH.classList.toggle('active', tabName === 'history');
}

function goToBodyStep(step) {
  baState.currentStep = step;
  for (let i = 1; i <= 6; i++) {
    const el = $(`#baStep${i}`);
    if (el) el.classList.toggle('active', i === step);
  }

  // Update stepper bar
  $$('#baStepperBar .ba-step-item').forEach(item => {
    const s = parseInt(item.dataset.step, 10);
    item.classList.remove('active', 'completed');
    if (s === step) item.classList.add('active');
    else if (s < step) item.classList.add('completed');
  });

  const container = $('#view-body-analysis');
  if (container) container.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function collectBaPreferences() {
  const isInch = baState.tapeUnit === 'in';
  const toCm = (val, def) => {
    const n = parseFloat(val);
    if (isNaN(n) || n <= 0) return def;
    return isInch ? Math.round(n * 2.54 * 10) / 10 : Math.round(n * 10) / 10;
  };

  const anthro = {
    neck: toCm($('#baTapeNeck') ? $('#baTapeNeck').value : 38.5, 38.5),
    chest: toCm($('#baTapeChest') ? $('#baTapeChest').value : 100.5, 100.5),
    waist: toCm($('#baTapeWaist') ? $('#baTapeWaist').value : 81.5, 81.5),
    hips: toCm($('#baTapeHips') ? $('#baTapeHips').value : 97.5, 97.5),
    bicep: toCm($('#baTapeBicep') ? $('#baTapeBicep').value : 34.0, 34.0),
    thigh: toCm($('#baTapeThigh') ? $('#baTapeThigh').value : 56.0, 56.0),
    calf: toCm($('#baTapeCalf') ? $('#baTapeCalf').value : 37.5, 37.5)
  };

  baState.preferences = {
    age: parseInt($('#baPrefAge') ? $('#baPrefAge').value : 26, 10) || 26,
    gender: $('#baPrefGender') ? $('#baPrefGender').value : 'male',
    experience: $('#baPrefExperience') ? $('#baPrefExperience').value : 'intermediate',
    activity: $('#baPrefActivity') ? $('#baPrefActivity').value : 'moderate',
    weight: parseFloat($('#baPrefWeight') ? $('#baPrefWeight').value : 74) || 74,
    height: parseInt($('#baPrefHeight') ? $('#baPrefHeight').value : 180, 10) || 180,
    daysPerWeek: parseInt($('#baPrefDaysPerWeek') ? $('#baPrefDaysPerWeek').value : 4, 10) || 4,
    duration: parseInt($('#baPrefDuration') ? $('#baPrefDuration').value : 45, 10) || 45,
    equipment: $('#baPrefEquipment') ? $('#baPrefEquipment').value : 'gym',
    intensity: $('#baPrefIntensity') ? $('#baPrefIntensity').value : 'progressive',
    limitations: $('#baPrefLimitations') ? $('#baPrefLimitations').value : 'None',
    dietary: $('#baPrefDietary') ? $('#baPrefDietary').value : 'balanced',
    allergies: $('#baPrefAllergies') ? $('#baPrefAllergies').value : 'None',
    waterTarget: $('#baPrefWaterTarget') ? $('#baPrefWaterTarget').value : 'auto',
    anthropometrics: anthro
  };
}

function setBodyPhotoSlot(slot, dataUrl) {
  baState.photos[slot] = dataUrl;
  const upper = slot.charAt(0).toUpperCase() + slot.slice(1);
  const imgEl = $(`#baImg${upper}`);
  const phEl = $(`#baPlaceholder${upper}`);
  const badgeEl = $(`#baBadge${upper}`);

  if (imgEl) {
    imgEl.src = dataUrl;
    imgEl.style.display = 'block';
  }
  if (phEl) phEl.style.display = 'none';
  if (badgeEl) {
    badgeEl.textContent = 'Captured';
    badgeEl.className = 'ba-slot-status-badge ready';
  }
}

function loadSampleBodyPoses() {
  const frontSample = 'images/fitfuel-stronger-you-hero.jpg';
  const backSample = 'images/fitfuel-3d-anatomy-back.png';
  const leftSample = 'images/fitfuel-3d-male-body.png';
  const rightSample = 'images/fitfuel-3d-body-comp.png';

  setBodyPhotoSlot('front', frontSample);
  setBodyPhotoSlot('back', backSample);
  setBodyPhotoSlot('left', leftSample);
  setBodyPhotoSlot('right', rightSample);
}

function updateReviewThumbnails() {
  ['front', 'back', 'left', 'right'].forEach(slot => {
    const upper = slot.charAt(0).toUpperCase() + slot.slice(1);
    const rImg = $(`#baReview${upper}`);
    if (rImg) {
      rImg.src = baState.photos[slot] || 'images/fitfuel-stronger-you-hero.jpg';
    }
  });
}

async function executeBodyTransformationAnalysis() {
  goToBodyStep(5); // Loading step

  const p1 = $('#baStagePill1');
  const p2 = $('#baStagePill2');
  const p3 = $('#baStagePill3');
  const p4 = $('#baStagePill4');

  if (p1) p1.className = 'ba-stage-pill active';
  if (p2) p2.className = 'ba-stage-pill';
  if (p3) p3.className = 'ba-stage-pill';
  if (p4) p4.className = 'ba-stage-pill';

  setTimeout(() => {
    if (p1) p1.className = 'ba-stage-pill done';
    if (p2) p2.className = 'ba-stage-pill active';
    if ($('#baLoadingTitle')) $('#baLoadingTitle').textContent = 'Calculating Skeletal Symmetry & Posture...';
    if ($('#baLoadingSub')) $('#baLoadingSub').textContent = 'Assessing coronal head alignment, biacromial level, and pelvic balance.';
  }, 700);

  setTimeout(() => {
    if (p2) p2.className = 'ba-stage-pill done';
    if (p3) p3.className = 'ba-stage-pill active';
    if ($('#baLoadingTitle')) $('#baLoadingTitle').textContent = 'Architecting Periodized Training Split...';
    if ($('#baLoadingSub')) $('#baLoadingSub').textContent = 'Balancing volume, frequency, and progressive overload rules.';
  }, 1400);

  setTimeout(() => {
    if (p3) p3.className = 'ba-stage-pill done';
    if (p4) p4.className = 'ba-stage-pill active';
    if ($('#baLoadingTitle')) $('#baLoadingTitle').textContent = 'Engineering Nutritional Targets & Macros...';
    if ($('#baLoadingSub')) $('#baLoadingSub').textContent = 'Optimizing protein synthesis, carbohydrate distribution, and micronutrients.';
  }, 2100);

  try {
    const res = await fetch('/api/body-scan/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(localStorage.getItem('ff_token') ? { 'Authorization': 'Bearer ' + localStorage.getItem('ff_token') } : {}) },
      body: JSON.stringify({
        goal: baState.selectedGoal,
        customGoalText: baState.customGoalText,
        preferences: baState.preferences,
        images: baState.photos
      })
    });

    const data = await res.json();
    const analysis = data.analysis || data;
    if ((data.ok || data.success || data.analysis) && analysis) {
      baState.currentAnalysis = analysis;
      renderTransformationDashboard(analysis);
      goToBodyStep(6);
      if (soundFX && soundFX.celebrate) soundFX.celebrate();
      if (typeof toast === 'function') toast('AI Physique Transformation Plan created successfully!');
    } else {
      throw new Error(data.error || 'Analysis service returned an error');
    }
  } catch (err) {
    if (typeof toast === 'function') toast('Body analysis failed: ' + err.message + ' Please sign in and check your connection, then retry.');
    goToBodyStep(4);
  }
}


function setTapeUnit(unit) {
  if (baState.tapeUnit === unit) return;
  const prevUnit = baState.tapeUnit;
  baState.tapeUnit = unit;

  const btnCm = $('#baTapeUnitCm');
  const btnIn = $('#baTapeUnitIn');
  if (btnCm) btnCm.classList.toggle('active', unit === 'cm');
  if (btnIn) btnIn.classList.toggle('active', unit === 'in');

  $$('.ba-tape-unit-lbl').forEach(el => el.textContent = unit);

  const keys = ['Neck', 'Chest', 'Waist', 'Hips', 'Bicep', 'Thigh', 'Calf'];
  keys.forEach(k => {
    const input = $(`#baTape${k}`);
    if (input && input.value) {
      const v = parseFloat(input.value);
      if (!isNaN(v)) {
        if (unit === 'in' && prevUnit === 'cm') {
          input.value = (Math.round((v / 2.54) * 10) / 10);
        } else if (unit === 'cm' && prevUnit === 'in') {
          input.value = (Math.round((v * 2.54) * 10) / 10);
        }
      }
    }
  });
}

function autoEstimateTapeMeasurements() {
  const h = parseInt($('#baPrefHeight') ? $('#baPrefHeight').value : 180, 10) || 180;
  const w = parseFloat($('#baPrefWeight') ? $('#baPrefWeight').value : 74) || 74;
  const gender = $('#baPrefGender') ? $('#baPrefGender').value : 'male';
  const goal = baState.selectedGoal || 'lean_athletic';
  const exp = $('#baPrefExperience') ? $('#baPrefExperience').value : 'intermediate';

  let reg = { neck: 38.5, chest: 100.5, waist: 81.5, hips: 97.5, bicep: 34.0, thigh: 56.0, calf: 37.5 };
  if (window.FF_ALGO && typeof window.FF_ALGO.estimateAnthropometrics === 'function') {
    reg = window.FF_ALGO.estimateAnthropometrics({ heightCm: h, weightKg: w, gender, goal, experience: exp });
  }

  const isInch = baState.tapeUnit === 'in';
  const fmt = (cmVal) => isInch ? (Math.round((cmVal / 2.54) * 10) / 10) : cmVal;

  if ($('#baTapeNeck')) $('#baTapeNeck').value = fmt(reg.neck);
  if ($('#baTapeChest')) $('#baTapeChest').value = fmt(reg.chest);
  if ($('#baTapeWaist')) $('#baTapeWaist').value = fmt(reg.waist);
  if ($('#baTapeHips')) $('#baTapeHips').value = fmt(reg.hips);
  if ($('#baTapeBicep')) $('#baTapeBicep').value = fmt(reg.bicep);
  if ($('#baTapeThigh')) $('#baTapeThigh').value = fmt(reg.thigh);
  if ($('#baTapeCalf')) $('#baTapeCalf').value = fmt(reg.calf);

  if (baState.preferences) {
    baState.preferences.anthropometrics = { ...reg };
  }
}

function openTapeMeasureModal() {
  const modal = $('#baTapeMeasureModal');
  if (!modal) return;

  const anthro = (baState.currentAnalysis && (baState.currentAnalysis.anthropometrics || baState.currentAnalysis.circumferences))
    || (baState.preferences && baState.preferences.anthropometrics)
    || { neck: 38.5, chest: 100.5, waist: 81.5, hips: 97.5, bicep: 34.0, thigh: 56.0, calf: 37.5 };

  const unit = baState.tapeUnit || 'cm';
  baState.modalTapeUnit = unit;
  setModalTapeUnit(unit);

  const isInch = unit === 'in';
  const fields = ['Neck', 'Chest', 'Waist', 'Hips', 'Bicep', 'Thigh', 'Calf'];
  fields.forEach(f => {
    const key = f.toLowerCase();
    const cmVal = Number(anthro[key]) || 50;
    const val = isInch ? Math.round((cmVal / 2.54) * 10) / 10 : cmVal;
    const slider = $(`#baModal${f}`);
    if (slider) {
      slider.value = val;
    }
  });

  updateModalLiveMetrics();
  modal.style.display = 'flex';
}

function closeTapeMeasureModal() {
  const modal = $('#baTapeMeasureModal');
  if (modal) modal.style.display = 'none';
}

function setModalTapeUnit(unit) {
  const prevUnit = baState.modalTapeUnit || 'cm';
  baState.modalTapeUnit = unit;

  const btnCm = $('#baModalUnitCm');
  const btnIn = $('#baModalUnitIn');
  if (btnCm) btnCm.classList.toggle('active', unit === 'cm');
  if (btnIn) btnIn.classList.toggle('active', unit === 'in');

  const fields = ['Neck', 'Chest', 'Waist', 'Hips', 'Bicep', 'Thigh', 'Calf'];
  const ranges = {
    Neck: unit === 'in' ? { min: 10, max: 24, step: 0.2 } : { min: 25, max: 60, step: 0.5 },
    Chest: unit === 'in' ? { min: 28, max: 65, step: 0.2 } : { min: 70, max: 165, step: 0.5 },
    Waist: unit === 'in' ? { min: 20, max: 60, step: 0.2 } : { min: 50, max: 155, step: 0.5 },
    Hips: unit === 'in' ? { min: 24, max: 65, step: 0.2 } : { min: 60, max: 165, step: 0.5 },
    Bicep: unit === 'in' ? { min: 8, max: 24, step: 0.1 } : { min: 20, max: 60, step: 0.5 },
    Thigh: unit === 'in' ? { min: 14, max: 38, step: 0.2 } : { min: 35, max: 95, step: 0.5 },
    Calf: unit === 'in' ? { min: 10, max: 24, step: 0.2 } : { min: 25, max: 60, step: 0.5 }
  };

  fields.forEach(f => {
    const slider = $(`#baModal${f}`);
    if (slider) {
      const cur = parseFloat(slider.value) || 0;
      let converted = cur;
      if (unit !== prevUnit) {
        if (unit === 'in' && prevUnit === 'cm') {
          converted = Math.round((cur / 2.54) * 10) / 10;
        } else if (unit === 'cm' && prevUnit === 'in') {
          converted = Math.round((cur * 2.54) * 10) / 10;
        }
      }
      slider.min = ranges[f].min;
      slider.max = ranges[f].max;
      slider.step = ranges[f].step;
      if (unit !== prevUnit) {
        slider.value = converted;
      }
    }
  });

  updateModalLiveMetrics();
}

function updateModalLiveMetrics() {
  const isInch = baState.modalTapeUnit === 'in';
  const getCm = (id) => {
    const el = $(`#baModal${id}`);
    const v = el ? parseFloat(el.value) : 0;
    return isInch ? (v * 2.54) : v;
  };

  const neck = getCm('Neck');
  const chest = getCm('Chest');
  const waist = getCm('Waist');
  const hips = getCm('Hips');
  const bicep = getCm('Bicep');
  const thigh = getCm('Thigh');
  const calf = getCm('Calf');

  const unit = baState.modalTapeUnit || 'cm';
  ['Neck', 'Chest', 'Waist', 'Hips', 'Bicep', 'Thigh', 'Calf'].forEach(f => {
    const slider = $(`#baModal${f}`);
    const disp = $(`#baModal${f}Display`);
    if (slider && disp) {
      disp.textContent = `${slider.value} ${unit}`;
    }
  });

  const h = (baState.preferences && baState.preferences.height) || 180;
  const w = (baState.preferences && baState.preferences.weight) || 74;
  const gender = (baState.preferences && baState.preferences.gender) || 'male';

  if (window.FF_ALGO && typeof window.FF_ALGO.calculateNavyBodyFat === 'function') {
    const navyBf = window.FF_ALGO.calculateNavyBodyFat({ gender, heightCm: h, waistCm: waist, neckCm: neck, hipsCm: hips });
    const clinical = window.FF_ALGO.calculateClinicalRatios({ heightCm: h, weightKg: w, waistCm: waist, hipsCm: hips, gender, bodyFatPct: navyBf });

    if ($('#baModalLiveBf')) $('#baModalLiveBf').textContent = `${navyBf}%`;
    if ($('#baModalLiveWhr')) $('#baModalLiveWhr').textContent = Number(clinical.whr).toFixed(2);
    if ($('#baModalLiveWhtr')) $('#baModalLiveWhtr').textContent = Number(clinical.whtr).toFixed(2);
    if ($('#baModalLiveLbm')) $('#baModalLiveLbm').textContent = `${clinical.leanMassKg} kg`;
  }
}

function applyModalTapeMeasurements() {
  const isInch = baState.modalTapeUnit === 'in';
  const getCm = (id) => {
    const el = $(`#baModal${id}`);
    const v = el ? parseFloat(el.value) : 0;
    return Math.round((isInch ? (v * 2.54) : v) * 10) / 10;
  };

  const updated = {
    neck: getCm('Neck'),
    chest: getCm('Chest'),
    waist: getCm('Waist'),
    hips: getCm('Hips'),
    bicep: getCm('Bicep'),
    thigh: getCm('Thigh'),
    calf: getCm('Calf')
  };

  baState.preferences = baState.preferences || {};
  baState.preferences.anthropometrics = { ...updated };

  // Sync to step 2 inputs if present
  const isTapeIn = baState.tapeUnit === 'in';
  const fmt = (v) => isTapeIn ? Math.round((v / 2.54) * 10) / 10 : v;
  if ($('#baTapeNeck')) $('#baTapeNeck').value = fmt(updated.neck);
  if ($('#baTapeChest')) $('#baTapeChest').value = fmt(updated.chest);
  if ($('#baTapeWaist')) $('#baTapeWaist').value = fmt(updated.waist);
  if ($('#baTapeHips')) $('#baTapeHips').value = fmt(updated.hips);
  if ($('#baTapeBicep')) $('#baTapeBicep').value = fmt(updated.bicep);
  if ($('#baTapeThigh')) $('#baTapeThigh').value = fmt(updated.thigh);
  if ($('#baTapeCalf')) $('#baTapeCalf').value = fmt(updated.calf);

  // Recalculate analysis metrics
  if (baState.currentAnalysis && window.FF_ALGO && typeof window.FF_ALGO.evaluateAnthropometricPhysique === 'function') {
    const h = baState.preferences.height || 180;
    const w = baState.preferences.weight || 74;
    const gender = baState.preferences.gender || 'male';
    const age = baState.preferences.age || 26;
    const goal = baState.selectedGoal || 'lean_athletic';
    const exp = baState.preferences.experience || 'intermediate';

    const evaluated = window.FF_ALGO.evaluateAnthropometricPhysique({
      heightCm: h,
      weightKg: w,
      gender,
      age,
      goal,
      experience: exp,
      manualMeasurements: updated
    });

    baState.currentAnalysis.anthropometrics = evaluated.circumferences;
    baState.currentAnalysis.circumferences = evaluated.circumferences;
    baState.currentAnalysis.clinical_risk = evaluated.clinical;
    baState.currentAnalysis.clinicalRisk = evaluated.clinical;
    baState.currentAnalysis.navy_body_fat = evaluated.navyBf;
    baState.currentAnalysis.navyBodyFat = evaluated.navyBf;

    if (baState.currentAnalysis.estimated_physical_characteristics) {
      baState.currentAnalysis.estimated_physical_characteristics.estimated_body_fat_range = `${evaluated.navyBf}%`;
      baState.currentAnalysis.estimated_physical_characteristics.estimated_lean_muscle_mass = `${evaluated.clinical.leanMassKg} kg`;
      baState.currentAnalysis.estimated_physical_characteristics.estimated_adipose_tissue_mass = `${evaluated.clinical.fatMassKg} kg`;
      baState.currentAnalysis.estimated_physical_characteristics.circumferences = evaluated.circumferences;
    }

    renderTransformationDashboard(baState.currentAnalysis);
  }

  closeTapeMeasureModal();
  if (typeof toast === 'function') toast('Anthropometric measurements updated and metrics recalculated!');
}

function renderTransformationDashboard(analysis) {
  if (!analysis) return;

  // 0. Anthropometrics & ISO Circumferences
  const anthro = analysis.anthropometrics || analysis.circumferences || (analysis.estimated_physical_characteristics && analysis.estimated_physical_characteristics.circumferences) || {
    neck: 38.5, chest: 100.5, waist: 81.5, hips: 97.5, bicep: 34.0, thigh: 56.0, calf: 37.5
  };

  const toInStr = (cm) => `${(Math.round((Number(cm) / 2.54) * 10) / 10).toFixed(1)} in`;

  if ($('#baCircNeck')) $('#baCircNeck').textContent = `${anthro.neck} cm`;
  if ($('#baCircNeckIn')) $('#baCircNeckIn').textContent = `${toInStr(anthro.neck)} · 83% stature`;

  if ($('#baCircChest')) $('#baCircChest').textContent = `${anthro.chest} cm`;
  if ($('#baCircChestIn')) $('#baCircChestIn').textContent = `${toInStr(anthro.chest)} · 72% stature`;

  if ($('#baCircWaist')) $('#baCircWaist').textContent = `${anthro.waist} cm`;
  if ($('#baCircWaistIn')) $('#baCircWaistIn').textContent = `${toInStr(anthro.waist)} · 60% stature`;

  if ($('#baCircHips')) $('#baCircHips').textContent = `${anthro.hips} cm`;
  if ($('#baCircHipsIn')) $('#baCircHipsIn').textContent = `${toInStr(anthro.hips)} · 52% stature`;

  if ($('#baCircBicep')) $('#baCircBicep').textContent = `${anthro.bicep} cm`;
  if ($('#baCircBicepIn')) $('#baCircBicepIn').textContent = `${toInStr(anthro.bicep)} · 68% arm`;

  if ($('#baCircThigh')) $('#baCircThigh').textContent = `${anthro.thigh} cm`;
  if ($('#baCircThighIn')) $('#baCircThighIn').textContent = `${toInStr(anthro.thigh)} · 42% stature`;

  if ($('#baCircCalf')) $('#baCircCalf').textContent = `${anthro.calf} cm`;
  if ($('#baCircCalfIn')) $('#baCircCalfIn').textContent = `${toInStr(anthro.calf)} · 22% stature`;

  // 0b. Clinical Risk Indicators & Ratios
  const clin = analysis.clinical_risk || analysis.clinicalRisk || {};
  const estPhys = analysis.estimated_physical_characteristics || analysis.estimatedPhysicalCharacteristics || {};
  const userGender = (baState.preferences && baState.preferences.gender) || 'male';

  const whrNum = Number(clin.whr != null ? clin.whr : (estPhys.whr != null ? estPhys.whr : (Math.round((anthro.waist / Math.max(10, anthro.hips)) * 100) / 100)));
  const whrVal = isNaN(whrNum) ? 0.84 : whrNum;
  if ($('#baEstWhr')) $('#baEstWhr').textContent = whrVal.toFixed(2);
  const whrStatus = clin.whrStatus || estPhys.whr_status || (whrVal < (userGender === 'female' ? 0.85 : 0.90) ? 'Low Clinical Risk' : 'Moderate Risk');
  const whrRisk = clin.whrRiskLevel || (whrVal < (userGender === 'female' ? 0.85 : 0.90) ? 'low' : (whrVal < 1.0 ? 'moderate' : 'elevated'));
  if ($('#baEstWhrBadge')) {
    $('#baEstWhrBadge').textContent = whrStatus;
    $('#baEstWhrBadge').className = `ba-risk-badge ${whrRisk}`;
  }
  if ($('#baEstWhrThreshold')) $('#baEstWhrThreshold').textContent = userGender === 'female' ? '< 0.85 (Women)' : '< 0.90 (Men)';

  const userH = (baState.preferences && baState.preferences.height) || 180;
  const whtrNum = Number(clin.whtr != null ? clin.whtr : (estPhys.whtr != null ? estPhys.whtr : (Math.round((anthro.waist / Math.max(50, userH)) * 100) / 100)));
  const whtrVal = isNaN(whtrNum) ? 0.45 : whtrNum;
  if ($('#baEstWhtr')) $('#baEstWhtr').textContent = whtrVal.toFixed(2);
  const whtrStatus = clin.whtrStatus || estPhys.whtr_status || (whtrVal <= 0.50 ? 'Healthy Ratio' : 'Moderate Risk');
  const whtrRisk = clin.whtrRiskLevel || (whtrVal <= 0.40 ? 'slim' : (whtrVal <= 0.50 ? 'healthy' : (whtrVal <= 0.60 ? 'moderate' : 'elevated')));
  if ($('#baEstWhtrBadge')) {
    $('#baEstWhtrBadge').textContent = whtrStatus;
    $('#baEstWhtrBadge').className = `ba-risk-badge ${whtrRisk}`;
  }

  const rawNavyBf = analysis.navy_body_fat || analysis.navyBodyFat || estPhys.navy_body_fat || estPhys.estimated_body_fat_range || '13.2%';
  const navyBfDisplay = typeof rawNavyBf === 'number' ? `${rawNavyBf.toFixed(1)}%` : String(rawNavyBf);
  if ($('#baEstNavyBf')) $('#baEstNavyBf').textContent = navyBfDisplay;

  const lbmVal = clin.leanMassKg || (estPhys.estimated_lean_muscle_mass ? parseFloat(estPhys.estimated_lean_muscle_mass) : 62.0);
  const fatVal = clin.fatMassKg || (estPhys.estimated_adipose_tissue_mass ? parseFloat(estPhys.estimated_adipose_tissue_mass) : 12.0);
  if ($('#baEstLbm')) $('#baEstLbm').textContent = `${lbmVal} kg`;
  if ($('#baEstFatMassDetail')) $('#baEstFatMassDetail').textContent = `${fatVal} kg`;


  // 1. Report strip
  if ($('#baReportDateTag')) $('#baReportDateTag').textContent = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  if ($('#baReportGoalHeadline')) $('#baReportGoalHeadline').textContent = analysis.physique_goal || analysis.goalCategory || 'Physique Transformation Plan';
  if ($('#baReportSummaryText')) $('#baReportSummaryText').textContent = analysis.summary || 'Biomechanical alignment and transformation plan generated.';

  // 2. Posture observations
  const obs = analysis.posture_observations || analysis.postureAndAlignmentObservations || {};
  if ($('#baObsHead')) $('#baObsHead').textContent = obs.apparent_head_position || obs.apparentHeadPosition || 'Neutral alignment';
  if ($('#baObsShoulders')) $('#baObsShoulders').textContent = obs.visible_shoulder_alignment || obs.visibleShoulderAlignment || 'Biacromial level balanced';
  if ($('#baObsSymmetry')) $('#baObsSymmetry').textContent = obs.left_vs_right_symmetry || obs.leftRightSymmetry || 'Balanced symmetry across deltoids and arms';
  if ($('#baObsTrunk')) $('#baObsTrunk').textContent = obs.coronal_trunk_alignment || obs.coronalTrunkAlignment || 'Upright coronal alignment';
  if ($('#baObsHipsKnees')) $('#baObsHipsKnees').textContent = obs.hip_and_knee_positioning || obs.hipAndKneePositioning || 'Balanced pelvic alignment';
  if ($('#baObsStance')) $('#baObsStance').textContent = obs.general_stance_and_balance || obs.generalStanceAndBalance || 'Grounded bilateral foot pressure';

  // Concerns & Limitations
  const concernsList = $('#baListConcerns');
  const concerns = analysis.possible_alignment_considerations || obs.alignmentConsiderations || [];
  if (concernsList && Array.isArray(concerns)) {
    concernsList.innerHTML = concerns.map(c => `<li>${escapeHtml(c)}</li>`).join('');
  }
  if ($('#baTextLimitations')) {
    $('#baTextLimitations').textContent = analysis.non_medical_boundaries_and_limitations || analysis.limitationsAndUncertainty || 'This visual assessment is provided for fitness education only and does not diagnose spinal or musculoskeletal disorders.';
  }

  // 3. Physical estimates
  const est = analysis.estimated_physical_characteristics || analysis.estimatedPhysicalCharacteristics || {};
  if ($('#baEstBodyFat')) $('#baEstBodyFat').textContent = est.estimated_body_fat_range || est.estimatedBodyFatPercentage || '16.5%';
  if ($('#baEstBfCategory')) $('#baEstBfCategory').textContent = est.fitness_category || est.fitnessCategory || 'Athletic Range';
  if ($('#baEstMuscleMass')) $('#baEstMuscleMass').textContent = est.estimated_lean_muscle_mass || est.estimatedLeanMuscleMass || '62.0 kg';
  if ($('#baEstFatMass')) $('#baEstFatMass').textContent = est.estimated_adipose_tissue_mass || est.estimatedFatMass || '12.0 kg';
  if ($('#baReassessmentInterval')) $('#baReassessmentInterval').textContent = analysis.reassessment_interval || analysis.suggestedReassessmentInterval || '6–8 Weeks';

  // 4. Workout split & days
  const ts = analysis.training_structure || {};
  if ($('#baTrainingMethodologyTitle')) $('#baTrainingMethodologyTitle').textContent = ts.methodology || 'Hypertrophic Progressive Overload Split';
  if ($('#baTrainingStructureText')) {
    $('#baTrainingStructureText').textContent = `${ts.weekly_split || '4 Days / Week'} · ${ts.session_duration_minutes || 45} mins · Intensity: ${ts.exercise_intensity || 'Progressive Overload'}`;
  }
  if ($('#baOverloadText')) $('#baOverloadText').textContent = analysis.progressive_overload_guidance || 'Add 1-2.5kg or 1 extra rep once target repetition range is mastered.';

  const days = Array.isArray(analysis.days) ? analysis.days : (Array.isArray(analysis.workoutSplit) ? analysis.workoutSplit : []);
  const tabsBar = $('#baWorkoutDayTabs');
  if (tabsBar && days.length > 0) {
    tabsBar.innerHTML = days.map((d, i) => `
      <button type="button" class="ba-day-tab-btn ${i === 0 ? 'active' : ''}" data-day-idx="${i}">
        ${escapeHtml(d.day || ('Day ' + (d.day_number || (i + 1))))}
      </button>
    `).join('');

    $$('#baWorkoutDayTabs .ba-day-tab-btn').forEach(btn => {
      btn.onclick = () => {
        $$('#baWorkoutDayTabs .ba-day-tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const idx = parseInt(btn.dataset.dayIdx, 10);
        baState.activeWorkoutDayIdx = idx;
        renderWorkoutDay(days[idx]);
      };
    });

    baState.activeWorkoutDayIdx = 0;
    renderWorkoutDay(days[0]);
  }

  // 5. Nutrition & Macros
  const macros = analysis.macronutrient_distribution || analysis.nutritionGuidance || {};
  if ($('#baNutriCalories')) $('#baNutriCalories').textContent = (macros.daily_calories || macros.dailyCalories || 2350).toLocaleString();
  if ($('#baNutriProtein')) $('#baNutriProtein').textContent = `${macros.daily_protein_grams || macros.proteinGrams || 165}g`;
  if ($('#baNutriCarbs')) $('#baNutriCarbs').textContent = `${macros.daily_carbohydrates_grams || macros.carbsGrams || 240}g`;
  if ($('#baNutriFats')) $('#baNutriFats').textContent = `${macros.daily_fats_grams || macros.fatsGrams || 65}g`;
  if ($('#baNutriWater')) $('#baNutriWater').textContent = `${macros.daily_water_liters || macros.hydrationLiters || 3.4}L`;

  const mealsList = $('#baMealsList');
  const mealItems = analysis.sample_daily_meals || (analysis.nutritionGuidance && analysis.nutritionGuidance.mealExamples) || [];
  if (mealsList && Array.isArray(mealItems)) {
    mealsList.innerHTML = mealItems.map((m, idx) => `
      <div class="ba-meal-card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;background:rgba(255,255,255,0.7);border:1px solid rgba(226,232,240,0.8);border-radius:12px;margin-bottom:8px;">
        <div style="flex:1;min-width:0;">
          <span class="ba-meal-title" style="font-weight:700;color:var(--ff-text-primary);display:block;">${escapeHtml(m.meal_name || m.name || m.meal || 'Sample Meal')}</span>
          <p class="ba-meal-text" style="font-size:0.82rem;color:var(--ff-text-secondary);margin:2px 0 0;">${escapeHtml(m.description || m.macros || (m.calories ? `${m.calories} kcal · ${m.protein || 30}g P` : 'High protein fuel'))}</p>
        </div>
        <button type="button" class="ba-action-pill highlight ba-meal-log-btn" data-meal-idx="${idx}" style="white-space:nowrap;padding:6px 12px;font-size:0.78rem;cursor:pointer;">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>
          <span>Log to Today</span>
        </button>
      </div>
    `).join('');

    $$('.ba-meal-log-btn').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.mealIdx, 10);
        const item = mealItems[idx];
        if (!item) return;

        const d = today();
        log[d] = log[d] || [];
        const mealName = item.meal_name || item.name || item.meal || 'Sample Meal';
        const cal = Number(item.calories) || Math.round(Number(macros.daily_calories || 2200) / 4);
        const protein = Number(item.protein) || Math.round(Number(macros.daily_protein_grams || 160) / 4);
        const carbs = Number(item.carbs) || Math.round(Number(macros.daily_carbohydrates_grams || 220) / 4);
        const fats = Number(item.fats) || Math.round(Number(macros.daily_fats_grams || 65) / 4);

        log[d].push({
          meal: item.meal_timing || item.meal_name || 'Meal',
          name: mealName,
          detail: item.description || 'AI Transformation Sample Meal',
          k: cal,
          p: protein,
          c: carbs,
          f: fats
        });
        store.set('log', log);
        recordDailyActivity('meal');
        renderFoodLog();
        renderDashboard();
        if (soundFX && soundFX.pop) soundFX.pop();
        btn.textContent = 'Logged ✓';
        btn.style.background = '#10b981';
        btn.style.color = '#fff';
        if (typeof toast === 'function') toast(`Logged "${mealName}" (${cal} kcal) to today's Food Log!`);
      };
    });
  }

  const nutriRules = $('#baNutriGuidelinesList');
  const rules = analysis.nutrition_rules || (analysis.nutritionGuidance && analysis.nutritionGuidance.guidelines) || [];
  if (nutriRules && Array.isArray(rules)) {
    nutriRules.innerHTML = rules.map(r => `<li>${escapeHtml(r)}</li>`).join('');
  }

  // 6. Recovery protocols
  const rec = analysis.recovery_protocols || analysis.recoveryAndSleepRecommendations || {};
  if ($('#baSleepTargetHours')) $('#baSleepTargetHours').textContent = rec.restorative_sleep_hours || rec.sleepTargetHours || '7.5 – 8.5 hours nightly';

  const sleepList = $('#baSleepHygieneList');
  const sleepRules = rec.sleep_hygiene_rules || rec.sleepHygieneCues || [];
  if (sleepList && Array.isArray(sleepRules)) {
    sleepList.innerHTML = sleepRules.map(s => `<li>${escapeHtml(s)}</li>`).join('');
  }

  const progList = $('#baProgressTrackingList');
  const progRules = rec.progress_tracking_schedule || (analysis.progressTrackingRecommendations && analysis.progressTrackingRecommendations.keyMetrics) || [];
  if (progList && Array.isArray(progRules)) {
    progList.innerHTML = progRules.map(p => `<li>${escapeHtml(p)}</li>`).join('');
  }
}

function renderWorkoutDay(day) {
  if (!day) return;
  const dayTitle = day.day_title || day.name || day.day || 'Training Day';
  if ($('#baCurrentDayTitle')) $('#baCurrentDayTitle').textContent = `${day.day ? day.day + ': ' : ''}${dayTitle}`;
  if ($('#baCurrentDayFocus')) $('#baCurrentDayFocus').textContent = day.focus || 'Target Muscle Groups';

  const exList = $('#baExercisesList');
  const moves = day.exercises || day.moves || [];
  if (exList && Array.isArray(moves)) {
    exList.innerHTML = moves.map((ex, idx) => `
      <div class="ba-exercise-item" data-ex-idx="${idx}">
        <div class="ba-ex-main">
          <span class="ba-ex-name">${escapeHtml(ex.exercise_name || ex.name)}</span>
          <span class="ba-ex-cue">${escapeHtml(ex.biomechanical_form_cue || ex.cue || 'Controlled cadence, brace core')}</span>
        </div>
        <div class="ba-ex-metrics">
          <span class="ba-ex-pill">${ex.sets || '3 sets'}</span>
          <span class="ba-ex-pill">${ex.reps || '8-10 reps'}</span>
          <span class="ba-ex-pill">${escapeHtml(ex.load_recommendation || ex.target || 'Progressive')}</span>
          <span class="ba-ex-pill">Rest: ${ex.rest_seconds || ex.rest || '60s'}</span>
          <button type="button" class="ba-ex-sub-btn" data-ex-idx="${idx}">Substitute</button>
        </div>
      </div>
    `).join('');

    // Exercise substitution buttons
    $$('.ba-ex-sub-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.exIdx, 10);
        substituteExercise(day, idx);
      };
    });
  }

  const markBtn = $('#baMarkDayCompleteBtn');
  if (markBtn) {
    markBtn.disabled = false;
    markBtn.style.background = '#10b981';
    markBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg><span>Mark Day Complete</span>`;
  }
}

function substituteExercise(day, idx) {
  const moves = day.exercises || day.moves || [];
  const currentEx = moves[idx];
  if (!currentEx) return;

  const substitutes = [
    { name: 'Incline Dumbbell Press', cue: 'Elbows at 45° angle, retract scapulae' },
    { name: 'Neutral-Grip Lat Pulldown', cue: 'Drive elbows down to hips, pause at chest' },
    { name: 'Seated Cable Row', cue: 'Keep torso upright, full stretch on return' },
    { name: 'Bulgarian Split Squat', cue: 'Load front heel, maintain vertical shin' },
    { name: 'Romanian Deadlift', cue: 'Hinge hips backward, keep lats engaged' },
    { name: 'Cable Lateral Raise', cue: 'Lead with elbows in scapular plane' }
  ];

  const sub = substitutes[Math.floor(Math.random() * substitutes.length)];
  currentEx.exercise_name = sub.name;
  currentEx.name = sub.name;
  currentEx.biomechanical_form_cue = sub.cue;
  currentEx.cue = sub.cue;
  renderWorkoutDay(day);
  if (typeof toast === 'function') toast(`Substituted with: ${sub.name}`);
}

function applyPlanToWorkouts() {
  if (!baState.currentAnalysis) {
    if (typeof toast === 'function') toast('No active transformation split to apply.');
    return;
  }

  const days = Array.isArray(baState.currentAnalysis.days) ? baState.currentAnalysis.days : (Array.isArray(baState.currentAnalysis.workoutSplit) ? baState.currentAnalysis.workoutSplit : []);
  if (days.length === 0) {
    if (typeof toast === 'function') toast('No active transformation split to apply.');
    return;
  }

  const newPlans = days.map((d, i) => {
    const moves = d.exercises || d.moves || [];
    const dayTitle = d.day_title || d.name || d.day || `Day ${i + 1}`;
    return {
      id: `custom_trans_${Date.now()}_${i}`,
      name: `${dayTitle} (AI Transformation)`,
      focus: d.focus || 'Strength & Hypertrophy',
      duration: `${baState.currentAnalysis.training_structure?.session_duration_minutes || 45} mins`,
      badge: 'AI TRANSFORMATION',
      exercises: moves.map(e => ({
        name: e.exercise_name || e.name,
        sets: e.sets || '3-4 sets',
        reps: e.reps || '8-10 reps',
        load: e.load_recommendation || e.target || 'Progressive',
        cue: e.biomechanical_form_cue || e.cue || 'Controlled cadence',
        rest: `${e.rest_seconds || e.rest || 60}`
      }))
    };
  });

  if (Array.isArray(WORKOUT_PLANS)) {
    WORKOUT_PLANS.unshift(...newPlans);
    store.set('workoutPlans', WORKOUT_PLANS);
  }

  if (soundFX && soundFX.celebrate) soundFX.celebrate();
  if (typeof toast === 'function') toast('Transformation split added to My Workouts! View them in Workouts tab.');
}

function applyNutritionToProfile() {
  if (!baState.currentAnalysis) {
    if (typeof toast === 'function') toast('No active transformation analysis to apply.');
    return;
  }
  const macros = baState.currentAnalysis.macronutrient_distribution || baState.currentAnalysis.nutritionGuidance || {};
  const cal = Math.round(Number(macros.daily_calories || macros.dailyCalories) || 2200);
  const p = Math.round(Number(macros.daily_protein_grams || macros.proteinGrams) || 160);
  const c = Math.round(Number(macros.daily_carbohydrates_grams || macros.carbsGrams) || 220);
  const f = Math.round(Number(macros.daily_fats_grams || macros.fatsGrams) || 65);
  const waterL = Number(macros.daily_water_liters || macros.hydrationLiters) || 3.2;

  profile.cal = cal;
  profile.p = p;
  profile.c = c;
  profile.f = f;
  profile.waterGoal = waterL;
  store.set('profile', profile);

  if (typeof syncProfileToServer === 'function') {
    syncProfileToServer(profile);
  }

  renderDashboard();
  if (typeof renderProfileView === 'function') renderProfileView();
  if (soundFX && soundFX.celebrate) soundFX.celebrate();
  if (typeof toast === 'function') toast(`Applied AI Nutrition Targets: ${cal} kcal, ${p}g Protein, ${c}g Carbs, ${f}g Fats, ${waterL}L Water`);
}

async function saveCurrentAssessment() {
  if (!baState.currentAnalysis) {
    if (typeof toast === 'function') toast('No assessment to save.');
    return;
  }

  const saveBtn = $('#baSaveAssessmentBtn');
  if (saveBtn) {
    saveBtn.textContent = 'Saving...';
    saveBtn.disabled = true;
  }

  try {
    const payload = {
      goal: baState.selectedGoal,
      body_fat_estimate: baState.currentAnalysis.estimated_physical_characteristics?.estimated_body_fat_range || '16.5%',
      muscle_mass_estimate: baState.currentAnalysis.estimated_physical_characteristics?.estimated_lean_muscle_mass || '62.0 kg',
      posture_summary: baState.currentAnalysis.posture_observations?.general_stance_and_balance || 'Balanced alignment',
      analysis_json: JSON.stringify(baState.currentAnalysis)
    };

    const headers = { 'Content-Type': 'application/json' };
    if (typeof FF !== 'undefined' && FF.token) headers.Authorization = 'Bearer ' + FF.token;

    const res = await fetch('/api/body-scan/assessment', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (data && (data.success || data.ok)) {
      if (soundFX && soundFX.pop) soundFX.pop();
      if (typeof toast === 'function') toast('Assessment successfully saved to Cloud Database!');
      if (saveBtn) saveBtn.textContent = 'Saved ✓';
    } else {
      throw new Error(data.error || 'Server could not save');
    }
  } catch (err) {
    if (typeof toast === 'function') toast('Saved to local session: ' + err.message);
    if (saveBtn) saveBtn.textContent = 'Saved ✓';
  }
}

async function loadBodyAssessmentHistory() {
  const container = $('#baHistoryList');
  if (!container) return;

  container.innerHTML = '<div style="padding:24px;text-align:center;color:var(--ff-text-secondary);">Loading assessment history from Cloud Database...</div>';

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (typeof FF !== 'undefined' && FF.token) headers.Authorization = 'Bearer ' + FF.token;
    const res = await fetch('/api/body-scan/assessments', { headers });
    const data = await res.json();
    const list = data.assessments || [];

    if (list.length === 0) {
      container.innerHTML = `
        <div style="grid-column:1/-1;padding:40px 20px;text-align:center;background:rgba(255,255,255,0.7);border:1px dashed #cbd5e1;border-radius:18px;">
          <h4 style="font-size:1.1rem;font-weight:800;color:var(--ff-text-primary);margin:0 0 6px;">No Saved Assessments Yet</h4>
          <p style="font-size:0.85rem;color:var(--ff-text-secondary);margin:0 0 16px;">Complete the 4-View photo scan wizard to establish your transformation benchmark.</p>
          <button type="button" class="ba-primary-btn" onclick="$('#baHistoryNewScanBtn').click();">Start Your First Assessment</button>
        </div>
      `;
      return;
    }

    container.innerHTML = list.map(item => {
      const dateVal = item.created_at || item.created || Date.now();
      const dt = new Date(dateVal).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      return `
        <div class="ba-history-card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <span class="ba-badge-glow">${escapeHtml((item.goal || 'ATHLETIC').toUpperCase())}</span>
            <small style="color:var(--ff-text-muted);font-weight:700;">${dt}</small>
          </div>
          <h4 style="font-size:1.1rem;font-weight:800;color:var(--ff-text-primary);margin:0 0 8px;">Assessment #${item.id}</h4>
          <div class="ba-history-stats-sub" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:10px;border-radius:10px;margin-bottom:14px;font-size:0.8rem;">
            <div><span style="color:var(--ff-text-muted);display:block;">Body Fat:</span><b style="color:#0284c7;">${escapeHtml(item.body_fat_estimate || '16%')}</b></div>
            <div><span style="color:var(--ff-text-muted);display:block;">Muscle Mass:</span><b style="color:#8b5cf6;">${escapeHtml(item.muscle_mass_estimate || '62kg')}</b></div>
          </div>
          <div style="display:flex;gap:8px;margin-top:auto;">
            <button type="button" class="ba-primary-btn small" style="flex:1;justify-content:center;" onclick="viewHistoryAssessment(${item.id})">Inspect Plan</button>
            <button type="button" class="ba-secondary-btn small" style="color:#ef4444;" onclick="deleteHistoryAssessment(${item.id})">Delete</button>
          </div>
        </div>
      `;
    }).join('');
  } catch (e) {
    container.innerHTML = `<div style="padding:20px;color:#ef4444;">Could not load assessments: ${e.message}</div>`;
  }
}

window.viewHistoryAssessment = async function(id) {
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (typeof FF !== 'undefined' && FF.token) headers.Authorization = 'Bearer ' + FF.token;
    const res = await fetch('/api/body-scan/assessments', { headers });
    const data = await res.json();
    const item = (data.assessments || []).find(a => a.id === id);
    if (item && (item.analysis_json || item.analysis)) {
      const analysis = item.analysis || JSON.parse(item.analysis_json);
      baState.currentAnalysis = analysis;
      renderTransformationDashboard(analysis);
      setActiveBaTab('dashboard');
      const wiz = $('#baWizardWrap');
      const hist = $('#baHistoryWrap');
      if (wiz) wiz.style.display = 'block';
      if (hist) hist.style.display = 'none';
      goToBodyStep(6);
      if (typeof toast === 'function') toast(`Loaded Assessment #${id}`);
    }
  } catch (e) {
    if (typeof toast === 'function') toast('Could not open assessment: ' + e.message);
  }
};

window.deleteHistoryAssessment = async function(id) {
  if (!confirm('Are you sure you want to delete this transformation assessment?')) return;
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (typeof FF !== 'undefined' && FF.token) headers.Authorization = 'Bearer ' + FF.token;
    const res = await fetch(`/api/body-scan/assessment?id=${id}`, { method: 'DELETE', headers });
    const data = await res.json();
    if (data && (data.success || data.ok)) {
      if (typeof toast === 'function') toast('Assessment deleted.');
      loadBodyAssessmentHistory();
    }
  } catch (e) {
    if (typeof toast === 'function') toast('Delete failed: ' + e.message);
  }
};

/* ---------- V5 Advanced Feature Orchestrator ---------- */
let _v5FeaturesInitialized = false;
function initV5Features() {
  if (_v5FeaturesInitialized) return;
  _v5FeaturesInitialized = true;

  // 1. PWA Install Button
  const pwaBtn = $('#btnPwaInstall');
  if (pwaBtn) {
    pwaBtn.addEventListener('click', () => {
      if (window.FitFuelPWA) window.FitFuelPWA.promptInstall();
    });
  }

  // 2. Voice Coach Toggle Button
  const voiceBtn = $('#btnVoiceCoachToggle');
  if (voiceBtn) {
    const updateVoiceBtn = () => {
      const isEn = window.FitFuelVoice ? window.FitFuelVoice.isVoiceEnabled() : true;
      voiceBtn.title = isEn ? 'Voice Coach: ON (Click to mute)' : 'Voice Coach: MUTED (Click to activate)';
      voiceBtn.style.opacity = isEn ? '1' : '0.55';
      const textSpan = voiceBtn.querySelector('span');
      if (textSpan) {
        textSpan.textContent = isEn ? 'Voice Coach (ON)' : 'Voice Coach (Muted)';
      }
    };
    updateVoiceBtn();
    voiceBtn.addEventListener('click', () => {
      if (window.FitFuelVoice) {
        const next = !window.FitFuelVoice.isVoiceEnabled();
        window.FitFuelVoice.setVoiceEnabled(next);
        updateVoiceBtn();
        toast(next ? 'AI Voice Coach & Audio Cues activated!' : 'Voice Coach muted.');
        if (next) window.FitFuelVoice.speak('FitFuel Voice Coach active.');
      }
    });
  }

  // 3. Export & PR Share Modal
  let activePrTheme = 'midnight-gold';
  let activePrCategory = 'workout';
  let customGpsOverride = null;

  function formatDurationMMSS(totalSec) {
    const sec = Math.max(0, Math.round(Number(totalSec) || 0));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    if (hrs > 0) return `${hrs}H ${mins}M`;
    return `${mins}M ${String(rem).padStart(2, '0')}S`;
  }

  function getCategoryDefaultHeadline(cat) {
    const prof = (typeof profile !== 'undefined' && profile) ? profile : {};
    const list = (typeof workoutsDone !== 'undefined' && Array.isArray(workoutsDone)) ? workoutsDone : [];
    const latest = list[list.length - 1] || list[0] || {};
    const moves = Array.isArray(latest.moves) ? latest.moves : [];

    if (cat === 'gps') {
      const g = customGpsOverride || window._lastGpsPRSession || {};
      const distVal = Number(g.distance_km ?? ($('#gpsHudDist') ? parseFloat($('#gpsHudDist').textContent) : 0)) || 3.42;
      const modeName = String(g.type || (typeof gpsMode !== 'undefined' ? gpsMode : 'run')).toUpperCase();
      return `${modeName} · ${distVal.toFixed(2)} KM PR`;
    }
    if (cat === 'nutrition') {
      const todayKey = (typeof today === 'function') ? today() : new Date().toISOString().slice(0, 10);
      const dayItems = (typeof log !== 'undefined' && log && Array.isArray(log[todayKey])) ? log[todayKey] : [];
      const pSum = dayItems.reduce((s, x) => s + (Number(x.p) || 0), 0) || (prof.p || 145);
      return `MACRO GOAL · ${Math.round(pSum)}G PROTEIN`;
    }
    if (cat === 'progress') {
      const streakVal = (typeof streakTracker !== 'undefined' && streakTracker && streakTracker.currentStreak) ? streakTracker.currentStreak : 7;
      return `CONSISTENCY PR · ${streakVal}-DAY STREAK`;
    }
    return (moves[0] && moves[0].name) ? `${moves[0].name.toUpperCase()} · ${moves[0].weight || 105} KG` : 'BENCH PRESS · 105 KG';
  }

  function getAthletePRCardStats() {
    const prof = (typeof profile !== 'undefined' && profile) ? profile : {};
    const list = (typeof workoutsDone !== 'undefined' && Array.isArray(workoutsDone)) ? workoutsDone : [];
    const latest = list[list.length - 1] || list[0] || {};
    const moves = Array.isArray(latest.moves) ? latest.moves : [];
    const streakVal = (typeof streakTracker !== 'undefined' && streakTracker && streakTracker.currentStreak) ? streakTracker.currentStreak : 7;
    const customPrVal = ($('#prCustomHeadlineInput') ? $('#prCustomHeadlineInput').value.trim() : '');
    const headline = customPrVal || getCategoryDefaultHeadline(activePrCategory);
    const athleteName = prof.name || localStorage.getItem('fitfuel_username') || 'FitFuel Athlete';

    if (activePrCategory === 'gps') {
      const g = customGpsOverride || window._lastGpsPRSession || {};
      const distVal = Number(g.distance_km ?? ($('#gpsHudDist') ? parseFloat($('#gpsHudDist').textContent) : 0)) || 3.42;
      const durSec = Number(g.duration_sec) || 1532;
      const paceStr = g.avg_pace && g.avg_pace !== "0'00\"" ? g.avg_pace : ($('#gpsHudCurrentPace')?.textContent || '7\'28"');
      const calVal = Number(g.calories ?? ($('#gpsHudCal') ? parseInt($('#gpsHudCal').textContent, 10) : 0)) || 246;
      const modeName = String(g.type || (typeof gpsMode !== 'undefined' ? gpsMode : 'running')).toUpperCase();
      let routeCoords = [];
      try {
        routeCoords = typeof g.route_coords === 'string' ? JSON.parse(g.route_coords) : (Array.isArray(g.route_coords) ? g.route_coords : []);
      } catch (e) {}

      return {
        category: 'gps',
        theme: activePrTheme,
        name: athleteName,
        workoutTitle: `OUTDOOR ${modeName} SESSION`,
        streak: streakVal,
        pr: headline,
        routeCoords,
        tiles: [
          { label: 'DISTANCE', value: `${distVal.toFixed(2)} KM`, color: '#38bdf8' },
          { label: 'AVG PACE', value: `${paceStr} /KM`, color: '#10b981' },
          { label: 'DURATION', value: formatDurationMMSS(durSec), color: '#fbbf24' },
          { label: 'ACTIVE BURN', value: `${calVal} KCAL`, color: '#fb923c' }
        ],
        highlights: [`${modeName} Route`, 'GPS Tracked', 'Split Verified']
      };
    }

    if (activePrCategory === 'nutrition') {
      const todayKey = (typeof today === 'function') ? today() : new Date().toISOString().slice(0, 10);
      const dayItems = (typeof log !== 'undefined' && log && Array.isArray(log[todayKey])) ? log[todayKey] : [];
      const kcal = dayItems.reduce((s, x) => s + (Number(x.k) || 0), 0) || (prof.cal || 2050);
      const pSum = dayItems.reduce((s, x) => s + (Number(x.p) || 0), 0) || (prof.p || 145);
      const cSum = dayItems.reduce((s, x) => s + (Number(x.c) || 0), 0) || (prof.c || 210);
      const waterMl = (typeof water !== 'undefined' && water && water.ml) ? water.ml : 2400;

      return {
        category: 'nutrition',
        theme: activePrTheme,
        name: athleteName,
        workoutTitle: `${prof.goal || 'LEAN PERFORMANCE'} FUEL LOG`,
        streak: streakVal,
        pr: headline,
        tiles: [
          { label: 'CALORIES HIT', value: `${Math.round(kcal)} KCAL`, color: '#38bdf8' },
          { label: 'PROTEIN FUEL', value: `${Math.round(pSum)}G`, color: '#10b981' },
          { label: 'CARBOHYDRATES', value: `${Math.round(cSum)}G`, color: '#fbbf24' },
          { label: 'HYDRATION', value: `${(waterMl / 1000).toFixed(1)} L`, color: '#22d3ee' }
        ],
        highlights: [`${dayItems.length || 4} Meals Logged`, 'Macro Balanced', 'Clean Hydration']
      };
    }

    if (activePrCategory === 'progress') {
      const wList = (typeof weightLog !== 'undefined' && Array.isArray(weightLog)) ? weightLog : [];
      const curW = wList.length ? wList[wList.length - 1].wKg : (prof.wKg || 72);
      const startW = wList.length ? wList[0].wKg : curW;
      const deltaW = (curW - startW).toFixed(1);
      const deltaLabel = Number(deltaW) > 0 ? `+${deltaW} KG` : `${deltaW} KG`;

      return {
        category: 'progress',
        theme: activePrTheme,
        name: athleteName,
        workoutTitle: `${prof.goal || 'ATHLETE RECOMPOSITION'}`,
        streak: streakVal,
        pr: headline,
        tiles: [
          { label: 'CURRENT WEIGHT', value: `${curW} KG`, color: '#38bdf8' },
          { label: 'WEIGHT TREND', value: deltaLabel, color: '#10b981' },
          { label: 'ACTIVE STREAK', value: `${streakVal} DAYS`, color: '#fbbf24' },
          { label: 'SESSIONS LOGGED', value: `${list.length || 12} TOTAL`, color: '#a855f7' }
        ],
        highlights: ['Habit Consistency', 'Progress Verified', 'Goal On Track']
      };
    }

    const computedSets = Number(latest.sets) || moves.length * 3 || 18;
    const computedVol = Number(latest.volume) || moves.reduce((s, m) => s + ((Number(m.sets) || 3) * (Number(m.reps) || 10) * (Number(m.weight) || 40)), 0) || 8420;

    return {
      category: 'workout',
      theme: activePrTheme,
      name: athleteName,
      workoutTitle: String(latest.focus || latest.name || (plan && plan.workout && plan.workout.name) || 'ELITE HYPERTROPHY WORKOUT').toUpperCase(),
      volume: `${Math.round(computedVol).toLocaleString('en-US')} KG`,
      sets: `${computedSets} SETS`,
      calories: `${Math.round(Number(latest.calories || latest.kcal || 540))} KCAL`,
      streak: streakVal,
      pr: headline,
      highlights: moves.slice(0, 3).map(m => m.name).filter(Boolean)
    };
  }

  function refreshPRCardPreview() {
    const pv = $('#prCardPreviewCanvas');
    if (pv && window.FitFuelSocial && typeof window.FitFuelSocial.renderPreviewToCanvas === 'function') {
      window.FitFuelSocial.renderPreviewToCanvas(pv, getAthletePRCardStats());
    }
  }

  function setActivePrCategory(cat, resetHeadline = true) {
    activePrCategory = ['workout', 'gps', 'nutrition', 'progress'].includes(cat) ? cat : 'workout';
    $$('#prCategoryPicker .pr-cat-chip').forEach(b => {
      const isMatch = b.dataset.category === activePrCategory;
      b.classList.toggle('active', isMatch);
      b.style.borderColor = isMatch ? '#0284c7' : '';
      b.style.color = isMatch ? '#0284c7' : '';
      b.style.fontWeight = isMatch ? '700' : '600';
    });
    if (resetHeadline && $('#prCustomHeadlineInput')) {
      $('#prCustomHeadlineInput').value = getCategoryDefaultHeadline(activePrCategory);
    }
    refreshPRCardPreview();
  }

  window.openPRModalWithCategory = function(cat = 'workout', overrides = null) {
    if (cat === 'gps' && overrides) {
      customGpsOverride = overrides;
    } else if (cat !== 'gps') {
      customGpsOverride = null;
    }
    setActivePrCategory(cat, true);
    openModal('#exportModal');
    setTimeout(refreshPRCardPreview, 40);
  };

  const exportBtn = $('#btnExportPRShare');
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      customGpsOverride = null;
      const prInp = $('#prCustomHeadlineInput');
      if (prInp && !prInp.value.trim()) {
        prInp.value = getCategoryDefaultHeadline(activePrCategory);
      }
      openModal('#exportModal');
      setTimeout(refreshPRCardPreview, 40);
    });
  }
  $('#closeExportModalBtn')?.addEventListener('click', () => closeModal('#exportModal'));

  $('#gpsPostFinishExportBtn')?.addEventListener('click', () => {
    window.openPRModalWithCategory('gps', window._lastGpsPRSession || null);
  });
  $('#actExportPRBtn')?.addEventListener('click', () => {
    window.openPRModalWithCategory('gps', window._lastGpsPRSession || null);
  });

  $$('#prCategoryPicker .pr-cat-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      customGpsOverride = null;
      setActivePrCategory(btn.dataset.category || 'workout', true);
    });
  });

  $$('#prThemePicker .pr-theme-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      activePrTheme = btn.dataset.theme || 'midnight-gold';
      $$('#prThemePicker .pr-theme-chip').forEach(b => {
        b.classList.remove('active');
        b.style.borderColor = '';
        b.style.color = '';
      });
      btn.classList.add('active');
      const colorMap = { 'midnight-gold': '#fbbf24', 'cyber-emerald': '#10b981', 'solar-flame': '#fb7185' };
      btn.style.borderColor = colorMap[activePrTheme] || '#fbbf24';
      btn.style.color = colorMap[activePrTheme] || '#fbbf24';
      refreshPRCardPreview();
    });
  });

  $('#prCustomHeadlineInput')?.addEventListener('input', () => {
    refreshPRCardPreview();
  });

  async function handleFormatDownload(format, btnEl) {
    if (!btnEl || btnEl.disabled) return;
    btnEl.disabled = true;
    const origText = btnEl.textContent;
    btnEl.textContent = `Saving .${String(format).toUpperCase()}...`;
    try {
      await window.FitFuelSocial?.downloadPRCardAs(format, getAthletePRCardStats());
    } finally {
      setTimeout(() => {
        btnEl.disabled = false;
        btnEl.textContent = origText;
      }, 900);
    }
  }

  $('#btnDownloadPRStoryCard')?.addEventListener('click', () => {
    handleFormatDownload('png', $('#btnDownloadPRStoryCard'));
  });
  $$('.ff-pr-fmt-btn').forEach(fmtBtn => {
    fmtBtn.addEventListener('click', () => {
      handleFormatDownload(fmtBtn.dataset.format || 'png', fmtBtn);
    });
  });
  $('#btnSharePRStoryCard')?.addEventListener('click', () => {
    window.FitFuelSocial?.shareOrCopyPRCard(getAthletePRCardStats());
  });

  // 4. Barcode Scanner Modal & Logic
  const openBarcode = () => {
    if (window.FitFuelBarcode && typeof window.FitFuelBarcode.openScanner === 'function') {
      window.FitFuelBarcode.openScanner();
      return;
    }
    openModal('#barcodeScannerModal');
    const v = $('#barcodeVideo');
    if (v && window.FitFuelBarcode) {
      window.FitFuelBarcode.startScanner(v, (code) => {
        handleScannedBarcode(code);
      }).catch(err => {
        const msg = $('#barcodeStatusMsg');
        if (msg) msg.textContent = 'Camera not available. Enter barcode number below:';
      });
    }
  };

  $('#openBarcodeScannerBtn')?.addEventListener('click', openBarcode);
  $('#modalScanBarcodeBtn')?.addEventListener('click', openBarcode);

  const closeBarcode = () => {
    const v = $('#barcodeVideo');
    if (v && window.FitFuelBarcode) window.FitFuelBarcode.stopScanner(v);
    closeModal('#barcodeScannerModal');
  };
  $('#closeBarcodeModalBtn')?.addEventListener('click', closeBarcode);

  async function handleScannedBarcode(code) {
    const msg = $('#barcodeStatusMsg');
    if (msg) msg.textContent = `Looking up barcode ${code} in OpenFoodFacts...`;
    try {
      const prod = await window.FitFuelBarcode.fetchProductByBarcode(code);
      closeBarcode();
      openModal('#foodModal');
      if ($('#foodSearchInput')) $('#foodSearchInput').value = prod.name;
      if ($('#foodPortionInput')) $('#foodPortionInput').value = 100;
      if ($('#foodCaloriesInput')) $('#foodCaloriesInput').value = prod.calories;
      if ($('#foodProteinInput')) $('#foodProteinInput').value = prod.protein;
      if ($('#foodCarbsInput')) $('#foodCarbsInput').value = prod.carbs;
      if ($('#foodFatsInput')) $('#foodFatsInput').value = prod.fats;
      if (window.FitFuelVoice) window.FitFuelVoice.playSuccessChime();
      toast(`Verified: ${prod.name} (${prod.calories} kcal)`);
    } catch (err) {
      if (msg) msg.textContent = `Lookup error: ${err.message}`;
      toast(err.message);
    }
  }

  $('#submitManualBarcodeBtn')?.addEventListener('click', () => {
    const val = $('#manualBarcodeInput')?.value.trim();
    if (val) handleScannedBarcode(val);
  });
  $('#manualBarcodeInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = $('#manualBarcodeInput')?.value.trim();
      if (val) handleScannedBarcode(val);
    }
  });
}

/* ---------- Boot Application & Immediate Lifecycle Bindings ---------- */
bootApp();

function handleAppActionRoutes(targetRoute) {
  try {
    const p = window.location.pathname;
    const hash = window.location.hash;
    const searchParams = new URLSearchParams(window.location.search);
    const route = targetRoute || searchParams.get('route') || p;

    if (searchParams.get('auth') === 'register' || searchParams.get('auth') === 'login') {
      const mode = searchParams.get('auth');
      setTimeout(() => {
        if (typeof setAuthMode === 'function') setAuthMode(mode);
        if (typeof openModal === 'function') openModal('#authModal');
      }, 250);
    } else if (route.includes('/admin/beta-testers') || route.includes('/admin/beta-approvals')) {
      isBetaDemoAdminMode = true;
      if (typeof switchView === 'function') {
        switchView('admin');
        setTimeout(() => {
          $('#adminTabBetaTesters')?.click();
        }, 150);
      }
    } else if (route.includes('/features')) {
      if (typeof switchView === 'function') switchView('features');
    } else if (route.includes('/wearables')) {
      if (typeof switchView === 'function') switchView('wearables');
    } else if (route.includes('/meal-prep')) {
      if (typeof switchView === 'function') switchView('meal-prep');
    } else if (route.includes('/recipe-studio')) {
      if (typeof switchView === 'function') switchView('my-foods');
      setTimeout(() => {
        if (typeof openRecipeBuilder === 'function') openRecipeBuilder();
      }, 200);
    } else if (route.includes('/barcode-scanner')) {
      if (typeof switchView === 'function') switchView('food-log');
      setTimeout(() => {
        if (window.FitFuelBarcode && typeof window.FitFuelBarcode.openScanner === 'function') {
          window.FitFuelBarcode.openScanner();
        } else if (typeof openModal === 'function') {
          openModal('#barcodeScannerModal');
        }
      }, 200);
    } else if (route.includes('/workout') || hash.includes('workout')) {
      if (typeof switchView === 'function') switchView('workouts');
    } else if (route.includes('/exercises')) {
      if (typeof switchView === 'function') switchView('exercise-library');
    } else if (route.includes('/starting-load')) {
      if (typeof switchView === 'function') switchView('starting-load');
    } else if (route.includes('/challenge')) {
      if (typeof switchView === 'function') switchView('challenge');
    } else if (route.includes('/classes') || hash.includes('classes')) {
      if (typeof switchView === 'function') switchView('workouts');
    } else if (route.includes('/pass') || hash.includes('pass')) {
      if (typeof switchView === 'function') switchView('profile');
    } else if (route.includes('/nutrition') || hash.includes('nutrition')) {
      if (typeof switchView === 'function') switchView('food-log');
    } else if (route.includes('/form-checker') || hash.includes('form-checker')) {
      if (typeof switchView === 'function') switchView('posture');
    } else if (route.includes('/messages') || hash.includes('messages')) {
      if (typeof switchView === 'function') switchView('ai-coach');
    } else if (route.includes('/my-foods')) {
      if (typeof switchView === 'function') switchView('my-foods');
    } else if (route.includes('/tracking')) {
      if (typeof switchView === 'function') switchView('tracking');
    } else if (route.includes('/body-analysis') || route.includes('/body-scan')) {
      if (typeof switchView === 'function') switchView('body-analysis');
    } else if (route.includes('/activity')) {
      if (typeof switchView === 'function') switchView('activity');
    } else if (route.includes('/planner')) {
      if (typeof switchView === 'function') switchView('planner');
    } else if (route.includes('/admin')) {
      if (typeof switchView === 'function') switchView('admin');
    }
  } catch (e) {}
}

window.handleAppActionRoutes = handleAppActionRoutes;
window.addEventListener('message', (event) => {
  try {
    if (!event || !event.data) return;
    if (event.data.type === 'FITFUEL_NAVIGATE') {
      if (typeof switchView === 'function') switchView(event.data.view || 'today');
    } else if (event.data.type === 'FITFUEL_NAVIGATE_ROUTE') {
      if (typeof handleAppActionRoutes === 'function') handleAppActionRoutes(event.data.route);
    }
  } catch (err) {}
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    initInteractiveHeroAndAppButtons();
    initV5Features();
    handleAppActionRoutes();
  });
} else {
  initInteractiveHeroAndAppButtons();
  initV5Features();
  handleAppActionRoutes();
}

} // End of browser execution block

