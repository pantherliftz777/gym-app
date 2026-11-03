/* ==========================================================================
   DAILY GYM PLANNER MODULE (Training Module Component)
   Single-Day Hypertrophy Architect & Active Tracking Engine
   ========================================================================== */

(function (window, document) {
  'use strict';

  // Major body parts and dynamic sub-muscle taxonomy
  const MAJOR_MUSCLE_GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

  const SUB_MUSCLE_MAP = {
    'Chest': ['Upper', 'Mid/Flat', 'Lower'],
    'Back': ['Lats (Width)', 'Upper Traps & Rhomboids', 'Lower Back'],
    'Legs': ['Quads', 'Hamstrings', 'Glutes', 'Calves'],
    'Shoulders': ['Front', 'Lateral', 'Rear'],
    'Arms': ['Biceps', 'Triceps', 'Forearms'],
    'Core': ['Abs', 'Obliques']
  };

  // MET values based on muscle mass volume & biomechanical load
  // Legs and Back have higher metabolic demand than Arms & Core
  const MET_MAP = {
    'Legs': 6.5,
    'Back': 6.0,
    'Chest': 5.5,
    'Shoulders': 5.0,
    'Arms': 4.0,
    'Core': 4.0
  };

  // High-fidelity curated exercise registry ensuring varied routines
  const CURATED_EXERCISES = {
    'Chest': {
      'Upper': [
        { name: 'Incline Dumbbell Bench Press', sub: 'Upper', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'Incline Barbell Bench Press', sub: 'Upper', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'Low-to-High Cable Fly', sub: 'Upper', major: 'Chest', defaultSets: 3, defaultReps: 30 },
        { name: 'Incline Push-Up', sub: 'Upper', major: 'Chest', defaultSets: 3, defaultReps: 36 }
      ],
      'Mid/Flat': [
        { name: 'Flat Barbell Bench Press', sub: 'Mid/Flat', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'Flat Dumbbell Press', sub: 'Mid/Flat', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'Dumbbell Floor Press', sub: 'Mid/Flat', major: 'Chest', defaultSets: 3, defaultReps: 30 },
        { name: 'Cable Chest Fly', sub: 'Mid/Flat', major: 'Chest', defaultSets: 3, defaultReps: 36 }
      ],
      'Lower': [
        { name: 'Chest Dips', sub: 'Lower', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'Decline Dumbbell Press', sub: 'Lower', major: 'Chest', defaultSets: 3, defaultReps: 24 },
        { name: 'High-to-Low Cable Fly', sub: 'Lower', major: 'Chest', defaultSets: 3, defaultReps: 30 },
        { name: 'Decline Push-Up', sub: 'Lower', major: 'Chest', defaultSets: 3, defaultReps: 36 }
      ]
    },
    'Back': {
      'Lats (Width)': [
        { name: 'Wide-Grip Lat Pulldown', sub: 'Lats (Width)', major: 'Back', defaultSets: 3, defaultReps: 24 },
        { name: 'Pull-Up / Chin-Up', sub: 'Lats (Width)', major: 'Back', defaultSets: 3, defaultReps: 20 },
        { name: 'Single-Arm Dumbbell Row', sub: 'Lats (Width)', major: 'Back', defaultSets: 3, defaultReps: 24 },
        { name: 'Straight-Arm Cable Pulldown', sub: 'Lats (Width)', major: 'Back', defaultSets: 3, defaultReps: 30 }
      ],
      'Upper Traps & Rhomboids': [
        { name: 'Barbell Bent-Over Row', sub: 'Upper Traps & Rhomboids', major: 'Back', defaultSets: 3, defaultReps: 24 },
        { name: 'Seated Cable Row', sub: 'Upper Traps & Rhomboids', major: 'Back', defaultSets: 3, defaultReps: 30 },
        { name: 'Barbell Shrug', sub: 'Upper Traps & Rhomboids', major: 'Back', defaultSets: 3, defaultReps: 36 },
        { name: 'Face Pull', sub: 'Upper Traps & Rhomboids', major: 'Back', defaultSets: 3, defaultReps: 36 }
      ],
      'Lower Back': [
        { name: 'Conventional Deadlift', sub: 'Lower Back', major: 'Back', defaultSets: 3, defaultReps: 15 },
        { name: 'Romanian Deadlift (RDL)', sub: 'Lower Back', major: 'Back', defaultSets: 3, defaultReps: 24 },
        { name: 'Hyperextensions (Back Extensions)', sub: 'Lower Back', major: 'Back', defaultSets: 3, defaultReps: 36 },
        { name: 'Good Mornings', sub: 'Lower Back', major: 'Back', defaultSets: 3, defaultReps: 24 }
      ]
    },
    'Legs': {
      'Quads': [
        { name: 'Barbell Back Squat', sub: 'Quads', major: 'Legs', defaultSets: 3, defaultReps: 24 },
        { name: 'Leg Press', sub: 'Quads', major: 'Legs', defaultSets: 3, defaultReps: 30 },
        { name: 'Bulgarian Split Squat', sub: 'Quads', major: 'Legs', defaultSets: 3, defaultReps: 24 },
        { name: 'Leg Extension', sub: 'Quads', major: 'Legs', defaultSets: 3, defaultReps: 36 }
      ],
      'Hamstrings': [
        { name: 'Dumbbell Romanian Deadlift', sub: 'Hamstrings', major: 'Legs', defaultSets: 3, defaultReps: 24 },
        { name: 'Lying Leg Curl', sub: 'Hamstrings', major: 'Legs', defaultSets: 3, defaultReps: 30 },
        { name: 'Seated Leg Curl', sub: 'Hamstrings', major: 'Legs', defaultSets: 3, defaultReps: 30 },
        { name: 'Nordic Hamstring Curl', sub: 'Hamstrings', major: 'Legs', defaultSets: 3, defaultReps: 18 }
      ],
      'Glutes': [
        { name: 'Barbell Hip Thrust', sub: 'Glutes', major: 'Legs', defaultSets: 3, defaultReps: 30 },
        { name: 'Glute Cable Kickback', sub: 'Glutes', major: 'Legs', defaultSets: 3, defaultReps: 36 },
        { name: 'Walking Dumbbell Lunges', sub: 'Glutes', major: 'Legs', defaultSets: 3, defaultReps: 24 }
      ],
      'Calves': [
        { name: 'Standing Calf Raise', sub: 'Calves', major: 'Legs', defaultSets: 3, defaultReps: 45 },
        { name: 'Seated Calf Raise', sub: 'Calves', major: 'Legs', defaultSets: 3, defaultReps: 45 },
        { name: 'Donkey Calf Raise', sub: 'Calves', major: 'Legs', defaultSets: 3, defaultReps: 45 }
      ]
    },
    'Shoulders': {
      'Front': [
        { name: 'Overhead Barbell Military Press', sub: 'Front', major: 'Shoulders', defaultSets: 3, defaultReps: 24 },
        { name: 'Seated Dumbbell Shoulder Press', sub: 'Front', major: 'Shoulders', defaultSets: 3, defaultReps: 24 },
        { name: 'Dumbbell Front Raise', sub: 'Front', major: 'Shoulders', defaultSets: 3, defaultReps: 30 }
      ],
      'Lateral': [
        { name: 'Dumbbell Lateral Raise', sub: 'Lateral', major: 'Shoulders', defaultSets: 3, defaultReps: 36 },
        { name: 'Cable Lateral Raise', sub: 'Lateral', major: 'Shoulders', defaultSets: 3, defaultReps: 36 },
        { name: 'Machine Lateral Raise', sub: 'Lateral', major: 'Shoulders', defaultSets: 3, defaultReps: 36 }
      ],
      'Rear': [
        { name: 'Rear Delt Reverse Fly', sub: 'Rear', major: 'Shoulders', defaultSets: 3, defaultReps: 36 },
        { name: 'Face Pull with External Rotation', sub: 'Rear', major: 'Shoulders', defaultSets: 3, defaultReps: 36 },
        { name: 'Bent-Over Dumbbell Rear Delt Fly', sub: 'Rear', major: 'Shoulders', defaultSets: 3, defaultReps: 36 }
      ]
    },
    'Arms': {
      'Biceps': [
        { name: 'Barbell Bicep Curl', sub: 'Biceps', major: 'Arms', defaultSets: 3, defaultReps: 24 },
        { name: 'Incline Dumbbell Curl', sub: 'Biceps', major: 'Arms', defaultSets: 3, defaultReps: 24 },
        { name: 'Dumbbell Hammer Curl', sub: 'Biceps', major: 'Arms', defaultSets: 3, defaultReps: 30 }
      ],
      'Triceps': [
        { name: 'Tricep Rope Pushdown', sub: 'Triceps', major: 'Arms', defaultSets: 3, defaultReps: 36 },
        { name: 'Skull Crushers (Lying Tricep Ext)', sub: 'Triceps', major: 'Arms', defaultSets: 3, defaultReps: 24 },
        { name: 'Overhead Dumbbell Tricep Extension', sub: 'Triceps', major: 'Arms', defaultSets: 3, defaultReps: 30 }
      ],
      'Forearms': [
        { name: 'Barbell Wrist Curl', sub: 'Forearms', major: 'Arms', defaultSets: 3, defaultReps: 45 },
        { name: 'Reverse Barbell Curl', sub: 'Forearms', major: 'Arms', defaultSets: 3, defaultReps: 30 },
        { name: 'Farmer\'s Walk Grip Hold', sub: 'Forearms', major: 'Arms', defaultSets: 3, defaultReps: 15 }
      ]
    },
    'Core': {
      'Abs': [
        { name: 'Hanging Leg Raise', sub: 'Abs', major: 'Core', defaultSets: 3, defaultReps: 30 },
        { name: 'Cable Rope Crunch', sub: 'Abs', major: 'Core', defaultSets: 3, defaultReps: 36 },
        { name: 'Ab Wheel Rollout', sub: 'Abs', major: 'Core', defaultSets: 3, defaultReps: 24 }
      ],
      'Obliques': [
        { name: 'Russian Twist (Weighted)', sub: 'Obliques', major: 'Core', defaultSets: 3, defaultReps: 40 },
        { name: 'Cable Woodchopper', sub: 'Obliques', major: 'Core', defaultSets: 3, defaultReps: 30 },
        { name: 'Side Plank Hip Lift', sub: 'Obliques', major: 'Core', defaultSets: 3, defaultReps: 30 }
      ]
    }
  };

  // Helper: ISO Date Stamp (YYYY-MM-DD)
  function getTodayIsoDate() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // In-memory setup form draft state
  const draftState = {
    selectedMajors: [],
    selectedSubs: {}, // { 'Chest': ['Upper'], 'Arms': ['Triceps'] }
    workoutCount: 0
  };

  function resetDraftState() {
    draftState.selectedMajors = [];
    draftState.selectedSubs = {};
    draftState.workoutCount = 0;
  }

  // LocalStorage keys
  const STORAGE_KEY_PLAN = 'ff_daily_gym_plan';
  const STORAGE_KEY_HISTORY = 'ff_gym_planner_history';

  // Read stored plan enforcing single-day lifespan
  function getStoredPlan() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PLAN);
      if (!raw) return null;
      const plan = JSON.parse(raw);
      if (!plan || typeof plan !== 'object') return null;

      // Single-Day Lifespan Rule: If stored date !== today, reset to fresh planner
      if (plan.date !== getTodayIsoDate()) {
        localStorage.removeItem(STORAGE_KEY_PLAN);
        resetDraftState();
        return null;
      }
      return plan;
    } catch (e) {
      console.warn('[GymPlanner] Error parsing stored plan:', e);
      return null;
    }
  }

  function saveStoredPlan(plan) {
    try {
      localStorage.setItem(STORAGE_KEY_PLAN, JSON.stringify(plan));
    } catch (e) {
      console.error('[GymPlanner] Error saving plan:', e);
    }
  }

  function clearStoredPlan() {
    try {
      localStorage.removeItem(STORAGE_KEY_PLAN);
    } catch (e) {}
    resetDraftState();
  }

  // Escape HTML helper
  function escape(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Get user body weight (kg) from active session or fallback
  function getUserWeight() {
    if (window.session && window.session.weight && Number(window.session.weight) > 30) {
      return Number(window.session.weight);
    }
    if (window.FF && window.FF.user && window.FF.user.weight && Number(window.FF.user.weight) > 30) {
      return Number(window.FF.user.weight);
    }
    try {
      const profile = JSON.parse(localStorage.getItem('ff_profile') || '{}');
      if (profile.wKg && Number(profile.wKg) > 30) return Number(profile.wKg);
    } catch (e) {}
    return 75; // Benchmark athletic average
  }

  /* ==========================================================================
     EXERCISE GENERATION ALGORITHM (Stratified & Balanced Round-Robin)
     ========================================================================== */
  function matchesSubMuscle(targetSub, libSub, libName, majorCategory) {
    if (!targetSub) return false;
    const subStr = (libSub || '').toLowerCase().trim();
    const nameStr = (libName || '').toLowerCase().trim();
    const targetClean = targetSub.toLowerCase().replace(/[^a-z0-9]/g, '');
    const subClean = subStr.replace(/[^a-z0-9]/g, '');

    // Exact or direct clean match
    if (subClean.length > 0 && (subClean === targetClean || subClean === targetSub.toLowerCase())) {
      return true;
    }

    // Specific rules for Chest sub-muscles
    if (targetSub === 'Upper') {
      if (subStr.includes('upper') && !subStr.includes('back') && !subStr.includes('trap')) return true;
      if (subStr.includes('clavicular') || subStr.includes('incline')) return true;
      if (nameStr.includes('incline')) return true;
      return false;
    }
    if (targetSub === 'Mid/Flat') {
      if ((subStr.includes('mid') || subStr.includes('flat') || subStr.includes('sternal')) && !subStr.includes('lower') && !subStr.includes('upper')) return true;
      if (nameStr.includes('flat') || nameStr.includes('floor press')) return true;
      if (subClean === 'midchest' || subClean === 'flatchest' || subClean === 'mid') return true;
      return false;
    }
    if (targetSub === 'Lower') {
      if (subStr.includes('lower') && !subStr.includes('back')) return true;
      if (subStr.includes('costal') || subStr.includes('decline') || subStr.includes('dip')) return true;
      if (nameStr.includes('decline') || nameStr.includes('dip')) return true;
      return false;
    }

    // Specific rules for Back sub-muscles
    if (targetSub === 'Lats (Width)') {
      if (subStr.includes('lat') || subStr.includes('width') || subStr.includes('latissimus')) return true;
      if (nameStr.includes('pulldown') || nameStr.includes('pull-up') || nameStr.includes('pullup') || nameStr.includes('chin-up') || nameStr.includes('chinup')) return true;
      return false;
    }
    if (targetSub === 'Upper Traps & Rhomboids') {
      if (subStr.includes('trap') || subStr.includes('rhomboid') || subStr.includes('upperback') || subStr.includes('upper back')) return true;
      if (nameStr.includes('shrug') || nameStr.includes('face pull') || nameStr.includes('upright row')) return true;
      return false;
    }
    if (targetSub === 'Lower Back') {
      if (subStr.includes('lowerback') || subStr.includes('lower back') || subStr.includes('erector') || subStr.includes('lumbar') || subStr.includes('spine')) return true;
      if (nameStr.includes('hyperextension') || nameStr.includes('deadlift') || nameStr.includes('good morning')) return true;
      return false;
    }

    // Specific rules for Shoulders sub-muscles
    if (targetSub === 'Front') {
      if (subStr.includes('front') || subStr.includes('anterior')) return true;
      if (nameStr.includes('front raise') || nameStr.includes('military press') || nameStr.includes('overhead barbell') || nameStr.includes('arnold press')) return true;
      return false;
    }
    if (targetSub === 'Lateral') {
      if (subStr.includes('lateral') || subStr.includes('side') || subStr.includes('medial')) return true;
      if (nameStr.includes('lateral raise') || nameStr.includes('side raise')) return true;
      return false;
    }
    if (targetSub === 'Rear') {
      if (subStr.includes('rear') || subStr.includes('posterior')) return true;
      if (nameStr.includes('rear delt') || nameStr.includes('reverse fly') || nameStr.includes('face pull')) return true;
      return false;
    }

    // Specific rules for Arms sub-muscles
    if (targetSub === 'Biceps') {
      if (subStr.includes('bicep') || subStr.includes('brachii') || subStr.includes('brachialis')) return true;
      if (nameStr.includes('curl') && !nameStr.includes('wrist') && !nameStr.includes('leg curl')) return true;
      return false;
    }
    if (targetSub === 'Triceps') {
      if (subStr.includes('tricep')) return true;
      if (nameStr.includes('tricep') || nameStr.includes('skull crusher') || nameStr.includes('pushdown')) return true;
      return false;
    }
    if (targetSub === 'Forearms') {
      if (subStr.includes('forearm') || subStr.includes('wrist') || subStr.includes('grip')) return true;
      if (nameStr.includes('wrist curl') || nameStr.includes('reverse curl') || nameStr.includes('farmer')) return true;
      return false;
    }

    // Specific rules for Legs sub-muscles
    if (targetSub === 'Quads') {
      if (subStr.includes('quad')) return true;
      if (nameStr.includes('squat') || nameStr.includes('leg extension') || nameStr.includes('leg press') || nameStr.includes('lunge')) return true;
      return false;
    }
    if (targetSub === 'Hamstrings') {
      if (subStr.includes('hamstring') || subStr.includes('biceps femoris')) return true;
      if (nameStr.includes('leg curl') || nameStr.includes('romanian deadlift') || nameStr.includes('rdl') || nameStr.includes('nordic')) return true;
      return false;
    }
    if (targetSub === 'Glutes') {
      if (subStr.includes('glute')) return true;
      if (nameStr.includes('hip thrust') || nameStr.includes('glute') || nameStr.includes('kickback')) return true;
      return false;
    }
    if (targetSub === 'Calves') {
      if (subStr.includes('calf') || subStr.includes('calves') || subStr.includes('gastrocnemius') || subStr.includes('soleus')) return true;
      if (nameStr.includes('calf raise')) return true;
      return false;
    }

    // Specific rules for Core sub-muscles
    if (targetSub === 'Abs') {
      if ((subStr.includes('abs') || subStr.includes('rectus abdominis') || subStr === 'ab' || subStr === 'core') && !subStr.includes('abductor')) return true;
      if (nameStr.includes('crunch') || nameStr.includes('leg raise') || nameStr.includes('ab wheel') || nameStr.includes('plank')) return true;
      return false;
    }
    if (targetSub === 'Obliques') {
      if (subStr.includes('oblique')) return true;
      if (nameStr.includes('twist') || nameStr.includes('woodchopper') || nameStr.includes('side plank')) return true;
      return false;
    }

    // Fallback guarded substring matching
    if (subClean.length >= 3 && targetClean.length >= 3) {
      if (subClean.includes(targetClean) || targetClean.includes(subClean)) {
        return true;
      }
    }

    return false;
  }

  function generatePlanWorkouts(selectedMajors, selectedSubs, count) {
    const targetCount = parseInt(count, 10);
    if (isNaN(targetCount) || targetCount <= 0 || !Array.isArray(selectedMajors) || selectedMajors.length === 0) {
      return [];
    }

    // Deduplicate and sanitize selected majors
    const uniqueMajors = Array.from(new Set(
      selectedMajors
        .filter(m => typeof m === 'string' && m.trim().length > 0)
        .map(m => m.trim())
    ));

    if (uniqueMajors.length === 0) {
      return [];
    }

    const workouts = [];
    const chosenNames = new Set();
    const subsMap = selectedSubs || {};

    // 1. Build stratified pools: major -> sub -> list of exercise candidates
    const subPoolsByMajor = {};
    const targetSubsByMajor = {};

    uniqueMajors.forEach(major => {
      const canonicalSubs = SUB_MUSCLE_MAP[major] || [];
      const userPickedSubs = Array.isArray(subsMap[major]) ? subsMap[major] : [];

      // If user selected specific sub-muscles for this major, use them;
      // Otherwise, default to ALL canonical sub-muscles to balance the full muscle group.
      let rawTargetSubs = userPickedSubs.length > 0 ? userPickedSubs : canonicalSubs;
      let targetSubs = Array.from(new Set(
        rawTargetSubs.filter(s => typeof s === 'string' && s.trim().length > 0).map(s => s.trim())
      ));
      if (targetSubs.length === 0) {
        targetSubs = ['General'];
      }

      // Preserve canonical anatomical ordering if present
      if (canonicalSubs.length > 0) {
        targetSubs.sort((a, b) => {
          const idxA = canonicalSubs.indexOf(a);
          const idxB = canonicalSubs.indexOf(b);
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return a.localeCompare(b);
        });
      }

      targetSubsByMajor[major] = targetSubs;
      subPoolsByMajor[major] = {};

      const curatedForMajor = CURATED_EXERCISES[major] || {};

      targetSubs.forEach(subKey => {
        const pool = [];
        const curatedList = curatedForMajor[subKey] || [];

        curatedList.forEach(ex => {
          pool.push({
            name: ex.name,
            sub: ex.sub || subKey,
            major: ex.major || major,
            sets: ex.defaultSets || 3,
            reps: ex.defaultReps || 24,
            completed: false
          });
        });

        // Supplement with window.EXERCISES_LIBRARY if available in runtime
        if (typeof window !== 'undefined' && Array.isArray(window.EXERCISES_LIBRARY) && window.EXERCISES_LIBRARY.length > 0) {
          window.EXERCISES_LIBRARY.forEach(libEx => {
            if (libEx.category && libEx.category.toLowerCase() === major.toLowerCase()) {
              if (matchesSubMuscle(subKey, libEx.sub, libEx.name, major)) {
                if (!pool.some(e => e.name.toLowerCase() === libEx.name.toLowerCase())) {
                  pool.push({
                    name: libEx.name,
                    sub: subKey,
                    major: major,
                    sets: 3,
                    reps: 24,
                    completed: false
                  });
                }
              }
            }
          });
        }

        subPoolsByMajor[major][subKey] = pool;
      });
    });

    // 2. Stratified Round-Robin Allocation:
    // Tracks current sub-muscle pointer and usage counter per (major, sub)
    const subPointers = {};
    const subUsageCount = {};
    uniqueMajors.forEach(major => {
      subPointers[major] = 0;
      subUsageCount[major] = {};
      targetSubsByMajor[major].forEach(sub => {
        subUsageCount[major][sub] = 0;
      });
    });

    let majorPointer = 0;
    let guard = 0;
    const maxIterations = targetCount * 25 + 200;

    while (workouts.length < targetCount && guard < maxIterations) {
      guard++;
      const currentMajor = uniqueMajors[majorPointer % uniqueMajors.length];
      const targetSubs = targetSubsByMajor[currentMajor];

      // Determine the target sub-muscle for this major turn
      const currentSub = targetSubs[subPointers[currentMajor] % targetSubs.length];
      subPointers[currentMajor]++;

      const pool = (subPoolsByMajor[currentMajor] && subPoolsByMajor[currentMajor][currentSub]) || [];

      // Try finding an unpicked unique movement in this sub-muscle's pool
      let candidate = pool.find(e => !chosenNames.has(e.name.toLowerCase()));

      if (candidate) {
        chosenNames.add(candidate.name.toLowerCase());
        subUsageCount[currentMajor][currentSub] = (subUsageCount[currentMajor][currentSub] || 0) + 1;
        workouts.push({
          id: `gp_ex_${workouts.length + 1}_${Date.now()}_${workouts.length}`,
          name: candidate.name,
          sub: candidate.sub || currentSub,
          major: candidate.major || currentMajor,
          sets: candidate.sets || 3,
          reps: candidate.reps || 24,
          completed: false
        });
      } else if (pool.length > 0) {
        // Fallback: If unique movements in this sub-muscle are exhausted, cycle through with Set B, Set C variant
        const usedCount = subUsageCount[currentMajor][currentSub] || 0;
        subUsageCount[currentMajor][currentSub] = usedCount + 1;
        const fallback = pool[usedCount % pool.length];
        const setSuffix = Math.floor(usedCount / pool.length);
        const letter = String.fromCharCode(65 + Math.min(setSuffix, 25)); // Set B, Set C...
        workouts.push({
          id: `gp_ex_${workouts.length + 1}_${Date.now()}_${workouts.length}`,
          name: `${fallback.name} (Set ${letter})`,
          sub: fallback.sub || currentSub,
          major: fallback.major || currentMajor,
          sets: fallback.sets || 3,
          reps: fallback.reps || 24,
          completed: false
        });
      } else {
        // Safe general fallback if sub pool has 0 items
        const usedCount = subUsageCount[currentMajor][currentSub] || 0;
        subUsageCount[currentMajor][currentSub] = usedCount + 1;
        const nameSuffix = usedCount > 0 ? ` (Movement ${usedCount + 1})` : '';
        workouts.push({
          id: `gp_ex_${workouts.length + 1}_${Date.now()}_${workouts.length}`,
          name: `${currentMajor} Compound Movement${nameSuffix}`,
          sub: currentSub || 'General',
          major: currentMajor,
          sets: 3,
          reps: 24,
          completed: false
        });
      }

      majorPointer++;
    }

    return workouts;
  }

  /* ==========================================================================
     VIEW RENDERERS
     ========================================================================== */

  // Main Entry Point
  function renderGymPlannerView() {
    const container = document.getElementById('gymPlannerContainer');
    if (!container) return;

    const activePlan = getStoredPlan();
    if (activePlan && Array.isArray(activePlan.workouts) && activePlan.workouts.length > 0) {
      renderActivePlanScreen(activePlan);
    } else {
      renderPlannerSetupForm();
    }
  }

  /* ---------- Screen 1: Form & Selection Flow ---------- */
  function renderPlannerSetupForm() {
    const container = document.getElementById('gymPlannerContainer');
    if (!container) return;

    const isCreateDisabled = draftState.workoutCount <= 0 || draftState.selectedMajors.length === 0;

    let subMusclesHtml = '';
    if (draftState.selectedMajors.length === 0) {
      subMusclesHtml = `
        <div class="gp-empty-sub-notice">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
          <span>Select one or more major muscle groups above to reveal specific sub-muscle targets.</span>
        </div>
      `;
    } else {
      subMusclesHtml = draftState.selectedMajors.map(major => {
        const availableSubs = SUB_MUSCLE_MAP[major] || [];
        const activeSubsForMajor = draftState.selectedSubs[major] || [];
        return `
          <div class="gp-submuscle-group">
            <div class="gp-submuscle-group-title">
              <span class="gp-group-dot"></span>
              <strong>${escape(major)}</strong> targets:
            </div>
            <div class="gp-chips-flow">
              ${availableSubs.map(sub => {
                const isSelected = activeSubsForMajor.includes(sub);
                return `
                  <button type="button" 
                    class="gp-chip gp-sub-chip ${isSelected ? 'active' : ''}" 
                    data-major="${escape(major)}" 
                    data-sub="${escape(sub)}"
                    aria-pressed="${isSelected}">
                    ${isSelected ? '<span class="gp-chip-check">✓</span>' : ''}
                    ${escape(sub)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }).join('');
    }

    container.innerHTML = `
      <div class="panel gp-setup-card">
        <!-- Date Header Banner -->
        <div class="gp-card-header-row">
          <div class="gp-card-header-badge">
            <span class="gp-live-pulse"></span>
            <span>SINGLE-DAY PLANNER &bull; ${escape(getTodayIsoDate())}</span>
          </div>
          <div class="gp-header-instruction">
            1-Day lifespan: Resets automatically each morning for fresh periodization.
          </div>
        </div>

        <!-- Step A: Target Muscle Group Selection (Multi-Select) -->
        <div class="gp-form-section">
          <div class="gp-section-header">
            <div>
              <span class="gp-step-pill">STEP A</span>
              <h3 class="gp-section-title">Target Muscle Groups (Multi-Select)</h3>
              <p class="gp-section-desc">Select major body parts for today's routine (e.g. Chest + Arms for Push Day).</p>
            </div>
            <div class="gp-section-actions">
              <button type="button" class="gp-text-btn gp-select-all-btn" id="gpSelectAllMusclesBtn">
                ✓ Select All
              </button>
              <button type="button" class="gp-text-btn" id="gpDeselectAllMusclesBtn">
                ✕ Deselect All
              </button>
            </div>
          </div>

          <div class="gp-chips-flow" id="gpMajorMusclesContainer">
            ${MAJOR_MUSCLE_GROUPS.map(major => {
              const isSelected = draftState.selectedMajors.includes(major);
              return `
                <button type="button" 
                  class="gp-chip gp-major-chip ${isSelected ? 'active' : ''}" 
                  data-major="${escape(major)}"
                  aria-pressed="${isSelected}">
                  ${isSelected ? '<span class="gp-chip-check">✓</span>' : ''}
                  ${escape(major)}
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Step B: Sub-Muscle Groups (Dynamic Filter) -->
        <div class="gp-form-section" id="gpSubMuscleSection">
          <div class="gp-section-header">
            <div>
              <span class="gp-step-pill">STEP B</span>
              <h3 class="gp-section-title">Sub-Muscle Groups (Dynamic Filter)</h3>
              <p class="gp-section-desc">Fine-tune target heads and regions, or leave unselected to balance the full muscle group.</p>
            </div>
            ${draftState.selectedMajors.length > 0 ? `
              <div class="gp-section-actions">
                <button type="button" class="gp-text-btn gp-select-all-btn" id="gpSelectAllSubsBtn">
                  ✓ Select All
                </button>
                <button type="button" class="gp-text-btn" id="gpDeselectAllSubsBtn">
                  ✕ Select None
                </button>
              </div>
            ` : ''}
          </div>

          <div class="gp-submuscles-container" id="gpSubMusclesContainer">
            ${subMusclesHtml}
          </div>
        </div>

        <!-- Step C: Workout Count Input (Number Stepper) -->
        <div class="gp-form-section">
          <div class="gp-section-header">
            <div>
              <span class="gp-step-pill">STEP C</span>
              <h3 class="gp-section-title">Workout Count (Number Stepper)</h3>
              <p class="gp-section-desc">Choose between 0 and 10 exercises for today's workout.</p>
            </div>
          </div>

          <div class="gp-stepper-wrapper">
            <div class="gp-stepper-control">
              <input 
                type="number" 
                id="gpWorkoutCountInput" 
                class="gp-stepper-input" 
                min="0" 
                max="10" 
                value="${draftState.workoutCount}" 
                inputmode="numeric" 
                aria-label="Workout Count"
              />
              <div class="gp-stepper-btns">
                <button type="button" id="gpStepperUpBtn" class="gp-stepper-arrow-btn" aria-label="Increase workout count">
                  <span class="gp-stepper-symbol" aria-hidden="true">▲</span>
                </button>
                <button type="button" id="gpStepperDownBtn" class="gp-stepper-arrow-btn" aria-label="Decrease workout count">
                  <span class="gp-stepper-symbol" aria-hidden="true">▼</span>
                </button>
              </div>
            </div>
            <div class="gp-stepper-hint">
              ${draftState.workoutCount === 0 ? 'Set count to 1 or higher to generate plan' : `${draftState.workoutCount} exercises will be generated`}
            </div>
          </div>
        </div>

        <!-- Step D: Action CTA -->
        <div class="gp-cta-row">
          <button type="button" 
            class="solid-button full gp-create-plan-btn" 
            id="gpCreatePlanBtn" 
            ${isCreateDisabled ? 'disabled aria-disabled="true"' : ''}>
            ⚡ Create 1-Day Plan
          </button>
        </div>
      </div>
    `;

    bindSetupFormEvents();
  }

  function bindSetupFormEvents() {
    // Step A: Major Muscle Chips
    document.querySelectorAll('.gp-major-chip').forEach(chip => {
      chip.onclick = () => {
        const major = chip.dataset.major;
        const idx = draftState.selectedMajors.indexOf(major);
        if (idx > -1) {
          draftState.selectedMajors.splice(idx, 1);
          delete draftState.selectedSubs[major];
        } else {
          draftState.selectedMajors.push(major);
          draftState.selectedSubs[major] = [];
        }
        renderPlannerSetupForm();
      };
    });

    // Step A: Select All Muscles Button
    const selectAllMusclesBtn = document.getElementById('gpSelectAllMusclesBtn');
    if (selectAllMusclesBtn) {
      selectAllMusclesBtn.onclick = () => {
        draftState.selectedMajors = [...MAJOR_MUSCLE_GROUPS];
        draftState.selectedMajors.forEach(m => {
          draftState.selectedSubs[m] = [];
        });
        renderPlannerSetupForm();
      };
    }

    // Step A: Deselect All Muscles Button
    const deselectAllBtn = document.getElementById('gpDeselectAllMusclesBtn');
    if (deselectAllBtn) {
      deselectAllBtn.onclick = () => {
        draftState.selectedMajors = [];
        draftState.selectedSubs = {};
        renderPlannerSetupForm();
      };
    }

    // Step B: Sub-Muscle Chips
    document.querySelectorAll('.gp-sub-chip').forEach(chip => {
      chip.onclick = () => {
        const major = chip.dataset.major;
        const sub = chip.dataset.sub;
        if (!draftState.selectedSubs[major]) {
          draftState.selectedSubs[major] = [];
        }
        const sIdx = draftState.selectedSubs[major].indexOf(sub);
        if (sIdx > -1) {
          draftState.selectedSubs[major].splice(sIdx, 1);
        } else {
          draftState.selectedSubs[major].push(sub);
        }
        renderPlannerSetupForm();
      };
    });

    // Step B: Select All Sub-Muscles
    const selectAllSubsBtn = document.getElementById('gpSelectAllSubsBtn');
    if (selectAllSubsBtn) {
      selectAllSubsBtn.onclick = () => {
        draftState.selectedMajors.forEach(m => {
          draftState.selectedSubs[m] = [...(SUB_MUSCLE_MAP[m] || [])];
        });
        renderPlannerSetupForm();
      };
    }

    // Step B: Deselect All Sub-Muscles
    const deselectSubsBtn = document.getElementById('gpDeselectAllSubsBtn');
    if (deselectSubsBtn) {
      deselectSubsBtn.onclick = () => {
        draftState.selectedMajors.forEach(m => {
          draftState.selectedSubs[m] = [];
        });
        renderPlannerSetupForm();
      };
    }

    // Step C: Stepper Input and Stacked Arrows
    const countInput = document.getElementById('gpWorkoutCountInput');
    const upBtn = document.getElementById('gpStepperUpBtn');
    const downBtn = document.getElementById('gpStepperDownBtn');
    const createBtn = document.getElementById('gpCreatePlanBtn');

    const updateCount = (newVal, shouldSyncInput = true) => {
      let v = parseInt(newVal, 10);
      if (isNaN(v)) v = 0;
      if (v < 0) v = 0;
      if (v > 10) v = 10;
      draftState.workoutCount = v;
      if (shouldSyncInput && countInput) {
        countInput.value = v;
      }

      // Update CTA disabled state without losing focus
      const disabled = draftState.workoutCount <= 0 || draftState.selectedMajors.length === 0;
      if (createBtn) {
        if (disabled) {
          createBtn.setAttribute('disabled', 'disabled');
          createBtn.setAttribute('aria-disabled', 'true');
        } else {
          createBtn.removeAttribute('disabled');
          createBtn.removeAttribute('aria-disabled');
        }
      }
      const hint = document.querySelector('.gp-stepper-hint');
      if (hint) {
        hint.textContent = v === 0 ? 'Set count to 1 or higher to generate plan' : `${v} exercises will be generated`;
      }
    };

    if (countInput) {
      countInput.oninput = (e) => {
        const raw = e.target.value;
        if (raw === '') {
          draftState.workoutCount = 0;
          updateCount(0, false);
          return;
        }
        let v = parseInt(raw, 10);
        if (isNaN(v)) v = 0;
        if (v < 0) v = 0;
        if (v > 10) v = 10;
        e.target.value = v;
        updateCount(v, false);
      };
      countInput.onchange = (e) => {
        let v = parseInt(e.target.value, 10);
        if (isNaN(v) || v < 0) v = 0;
        if (v > 10) v = 10;
        countInput.value = v;
        updateCount(v, true);
      };
      countInput.onblur = (e) => {
        if (e.target.value === '' || isNaN(parseInt(e.target.value, 10))) {
          countInput.value = '0';
          updateCount(0, true);
        }
      };
      countInput.onkeydown = (e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          updateCount(draftState.workoutCount + 1, true);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          updateCount(draftState.workoutCount - 1, true);
        }
      };
    }

    if (upBtn) {
      upBtn.onclick = () => {
        updateCount(draftState.workoutCount + 1, true);
      };
    }

    if (downBtn) {
      downBtn.onclick = () => {
        updateCount(draftState.workoutCount - 1, true);
      };
    }

    // Step D: Create 1-Day Plan CTA
    if (createBtn) {
      createBtn.onclick = () => {
        if (draftState.workoutCount <= 0 || draftState.selectedMajors.length === 0) return;

        const workouts = generatePlanWorkouts(
          draftState.selectedMajors,
          draftState.selectedSubs,
          draftState.workoutCount
        );

        const newPlan = {
          date: getTodayIsoDate(),
          createdAt: new Date().toISOString(),
          muscles: [...draftState.selectedMajors],
          subMuscles: JSON.parse(JSON.stringify(draftState.selectedSubs)),
          count: draftState.workoutCount,
          workouts: workouts
        };

        saveStoredPlan(newPlan);
        renderActivePlanScreen(newPlan);
        if (window.showToast) window.showToast(`1-Day Plan created with ${workouts.length} exercises!`);
      };
    }
  }

  /* ---------- Screen 2: Generated 1-Day Plan & Active Tracking ---------- */
  function renderActivePlanScreen(plan) {
    const container = document.getElementById('gymPlannerContainer');
    if (!container) return;

    const completedCount = plan.workouts.filter(w => w.completed).length;
    const totalCount = plan.workouts.length;
    const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    container.innerHTML = `
      <div class="panel gp-active-plan-card">
        <!-- Plan Overview Banner -->
        <div class="gp-plan-header">
          <div>
            <div class="gp-live-date-tag">
              <span class="gp-live-pulse"></span>
              <span>ACTIVE SESSION &bull; ${escape(plan.date)}</span>
            </div>
            <h3 class="gp-plan-title">Today's Gym Session</h3>
            <div class="gp-tags-row">
              ${plan.muscles.map(m => `<span class="gp-badge gp-badge-major">${escape(m)}</span>`).join('')}
              <span class="gp-badge gp-badge-count">${totalCount} Exercises</span>
            </div>
          </div>
          <button type="button" class="gp-text-btn gp-reset-btn" id="gpResetPlanBtn" title="Abandon plan and configure a new one">
            ↺ Reset Planner
          </button>
        </div>

        <!-- Progress Bar -->
        <div class="gp-progress-section">
          <div class="gp-progress-labels">
            <span class="gp-progress-title">Session Progress</span>
            <span class="gp-progress-stat" id="gpProgressStat">${completedCount} of ${totalCount} Completed (${progressPercent}%)</span>
          </div>
          <div class="gp-progress-track">
            <div class="gp-progress-fill" id="gpProgressFill" style="width: ${progressPercent}%;"></div>
          </div>
        </div>

        <!-- Workout List with Inline Sets / Reps Inputs -->
        <div class="gp-workout-list" id="gpWorkoutList">
          ${plan.workouts.map((workout, idx) => `
            <div class="gp-workout-row ${workout.completed ? 'completed' : ''}" data-idx="${idx}" id="gpRow_${idx}">
              <div class="gp-row-left">
                <button type="button" 
                  class="gp-check-btn ${workout.completed ? 'checked' : ''}" 
                  data-idx="${idx}" 
                  aria-label="Mark ${escape(workout.name)} as ${workout.completed ? 'incomplete' : 'complete'}"
                  aria-pressed="${workout.completed}">
                  ${workout.completed ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg>' : ''}
                </button>
                <div class="gp-row-info">
                  <div class="gp-row-title">${escape(workout.name)}</div>
                  <div class="gp-row-meta">
                    <span class="gp-sub-tag">${escape(workout.sub)}</span>
                    <span class="gp-major-tag">${escape(workout.major)}</span>
                    ${workout.completed ? '<span class="gp-done-tag">✓ Done</span>' : ''}
                  </div>
                </div>
              </div>

              <!-- Inline Inputs: Sets and Total Reps -->
              <div class="gp-row-inputs">
                <label class="gp-input-col">
                  <span class="gp-input-label">Sets</span>
                  <input 
                    type="number" 
                    class="gp-inline-input gp-sets-input" 
                    data-idx="${idx}" 
                    value="${workout.sets}" 
                    min="1" 
                    max="20" 
                    inputmode="numeric" 
                    aria-label="Sets for ${escape(workout.name)}"
                  />
                </label>
                <label class="gp-input-col">
                  <span class="gp-input-label">Total Reps</span>
                  <input 
                    type="number" 
                    class="gp-inline-input gp-reps-input" 
                    data-idx="${idx}" 
                    value="${workout.reps}" 
                    min="1" 
                    max="250" 
                    inputmode="numeric" 
                    aria-label="Total Reps for ${escape(workout.name)}"
                  />
                </label>
              </div>
            </div>
          `).join('')}
        </div>

        <!-- Finish Workout & Calculation Action CTA -->
        <div class="gp-finish-row">
          <button type="button" class="solid-button full gp-finish-btn" id="gpFinishWorkoutBtn">
            🏆 Workout Complete
          </button>
        </div>
      </div>
    `;

    bindActivePlanEvents(plan);
  }

  function bindActivePlanEvents(plan) {
    // Reset plan button
    const resetBtn = document.getElementById('gpResetPlanBtn');
    if (resetBtn) {
      resetBtn.onclick = () => {
        if (confirm('Are you sure you want to discard today\'s workout plan and start a fresh setup?')) {
          clearStoredPlan();
          renderPlannerSetupForm();
        }
      };
    }

    // Inline Sets changes
    document.querySelectorAll('.gp-sets-input').forEach(input => {
      input.oninput = (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 1) val = 1;
        plan.workouts[idx].sets = val;
        saveStoredPlan(plan);
      };
      input.onblur = (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 1) {
          e.target.value = 1;
          plan.workouts[idx].sets = 1;
          saveStoredPlan(plan);
        }
      };
    });

    // Inline Reps changes
    document.querySelectorAll('.gp-reps-input').forEach(input => {
      input.oninput = (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 1) val = 1;
        plan.workouts[idx].reps = val;
        saveStoredPlan(plan);
      };
      input.onblur = (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 1) {
          e.target.value = 1;
          plan.workouts[idx].reps = 1;
          saveStoredPlan(plan);
        }
      };
    });

    // Completion Checkbox Toggles
    document.querySelectorAll('.gp-check-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const w = plan.workouts[idx];
        w.completed = !w.completed;
        saveStoredPlan(plan);
        renderActivePlanScreen(plan);
      };
    });

    // Workout Complete CTA
    const finishBtn = document.getElementById('gpFinishWorkoutBtn');
    if (finishBtn) {
      finishBtn.onclick = () => {
        executeFinishWorkout(plan);
      };
    }
  }

  /* ==========================================================================
     CALCULATION & CELEBRATION MODAL LOGIC
     ========================================================================== */
  function executeFinishWorkout(plan) {
    // If any are checked, calculate based on completed workouts.
    // If user clicked finish with none checked, count all workouts so effort isn't discarded.
    let completedWorkouts = plan.workouts.filter(w => w.completed);
    if (completedWorkouts.length === 0) {
      completedWorkouts = plan.workouts;
      plan.workouts.forEach(w => w.completed = true);
      saveStoredPlan(plan);
    }

    // 1. Total Sets & Reps
    let totalSets = 0;
    let totalReps = 0;
    completedWorkouts.forEach(w => {
      totalSets += (parseInt(w.sets, 10) || 3);
      totalReps += (parseInt(w.reps, 10) || 24);
    });

    // 2. Total Time Calculation: (totalSets * 45s exercise) + (totalSets * 75s rest)
    const totalTimeSeconds = (totalSets * 45) + (totalSets * 75);
    const mins = Math.floor(totalTimeSeconds / 60);
    const secs = totalTimeSeconds % 60;
    const timeFormatted = `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;

    // 3. Accurate MET Calorie Calculation
    // Cal = MET * weightKg * hours * repIntensityFactor
    const weightKg = getUserWeight();
    let totalCalories = 0;

    completedWorkouts.forEach(w => {
      const sets = parseInt(w.sets, 10) || 3;
      const reps = parseInt(w.reps, 10) || 24;
      const met = MET_MAP[w.major] || 5.0;

      // Exercise time in hours: sets * 120s / 3600
      const durationHours = (sets * 120) / 3600;

      // Rep intensity factor (benchmark ~10 reps/set)
      const repRatio = reps / (sets * 10);
      const repFactor = Math.min(3.5, Math.max(0.4, repRatio));

      const cal = met * weightKg * durationHours * repFactor;
      totalCalories += cal;
    });

    const roundedCalories = Math.round(totalCalories);

    // Present Celebration Modal
    openCelebrationModal({
      plan,
      completedWorkouts,
      totalSets,
      totalReps,
      totalTimeSeconds,
      timeFormatted,
      totalCalories: roundedCalories
    });
  }

  function openCelebrationModal(summary) {
    const modal = document.getElementById('gpCelebrationModal');
    if (!modal) return;

    if (document.getElementById('gpSummaryTotalTime')) {
      document.getElementById('gpSummaryTotalTime').textContent = summary.timeFormatted;
    }
    if (document.getElementById('gpSummaryCalories')) {
      document.getElementById('gpSummaryCalories').textContent = `${summary.totalCalories} kcal`;
    }
    if (document.getElementById('gpSummaryReps')) {
      document.getElementById('gpSummaryReps').textContent = `${summary.totalReps} reps`;
    }
    if (document.getElementById('gpSummarySets')) {
      document.getElementById('gpSummarySets').textContent = `${summary.totalSets} completed sets`;
    }

    const listEl = document.getElementById('gpCompletedExercisesList');
    if (listEl) {
      listEl.innerHTML = summary.completedWorkouts.map(w => `
        <div class="gp-summary-chip">
          <span class="gp-summary-chip-name">${escape(w.name)}</span>
          <span class="gp-summary-chip-meta">${w.sets} sets &bull; ${w.reps} reps (${escape(w.major)})</span>
        </div>
      `).join('');
    }

    modal.style.display = 'flex';
    modal.classList.add('open');

    // Web audio pop if enabled
    if (window.soundFX && typeof window.soundFX.pop === 'function') {
      window.soundFX.pop();
    }

    // Dismiss helper: archives session, clears plan, resets draft state, closes modal
    let dismissed = false;
    const handleDismiss = () => {
      if (dismissed) return;
      dismissed = true;
      archiveSession(summary);
      clearStoredPlan();
      modal.style.display = 'none';
      modal.classList.remove('open');
      renderGymPlannerView();
      if (window.showToast) {
        window.showToast('Workout archived to history! Great effort today.');
      }
      document.removeEventListener('keydown', handleKeydown);
    };

    const handleKeydown = (e) => {
      if (e.key === 'Escape' && modal.style.display !== 'none') {
        handleDismiss();
      }
    };
    document.addEventListener('keydown', handleKeydown);

    modal.onclick = (e) => {
      if (e.target === modal) {
        handleDismiss();
      }
    };

    // Dismiss Button Handler
    const dismissBtn = document.getElementById('gpDismissCelebrationBtn');
    if (dismissBtn) {
      dismissBtn.onclick = handleDismiss;
    }
  }

  function archiveSession(summary) {
    try {
      const history = JSON.parse(localStorage.getItem(STORAGE_KEY_HISTORY) || '[]');
      history.unshift({
        id: `gp_session_${Date.now()}`,
        date: summary.plan.date || getTodayIsoDate(),
        timestamp: new Date().toISOString(),
        totalSets: summary.totalSets,
        totalReps: summary.totalReps,
        totalTimeSeconds: summary.totalTimeSeconds,
        timeFormatted: summary.timeFormatted,
        calories: summary.totalCalories,
        muscles: summary.plan.muscles || [],
        exercises: summary.completedWorkouts.map(w => ({
          name: w.name,
          major: w.major,
          sub: w.sub,
          sets: w.sets,
          reps: w.reps
        }))
      });
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(history.slice(0, 50)));
    } catch (e) {
      console.warn('[GymPlanner] Failed archiving session:', e);
    }
  }

  // Expose to window / environment
  if (typeof window !== 'undefined') {
    window.DailyGymPlanner = {
      render: renderGymPlannerView,
      getStoredPlan: getStoredPlan,
      clearPlan: clearStoredPlan,
      resetDraft: resetDraftState,
      draftState: draftState,
      MAJOR_MUSCLE_GROUPS: MAJOR_MUSCLE_GROUPS,
      SUB_MUSCLE_MAP: SUB_MUSCLE_MAP,
      MET_MAP: MET_MAP,
      CURATED_EXERCISES: CURATED_EXERCISES,
      generatePlanWorkouts: generatePlanWorkouts,
      matchesSubMuscle: matchesSubMuscle
    };
    window.renderGymPlannerView = renderGymPlannerView;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      MAJOR_MUSCLE_GROUPS,
      SUB_MUSCLE_MAP,
      MET_MAP,
      CURATED_EXERCISES,
      generatePlanWorkouts,
      matchesSubMuscle,
      getStoredPlan,
      clearPlan: clearStoredPlan,
      resetDraft: resetDraftState,
      draftState
    };
  }

})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this), typeof document !== 'undefined' ? document : null);
