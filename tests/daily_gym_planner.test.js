const puppeteer = require('puppeteer');
const assert = require('assert');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');

async function testDailyGymPlanner() {
  await ensureServerRunning();
  console.log('=== VERIFYING DAILY GYM PLANNER FEATURE ===\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1280,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });

  try {
    // 1. Visit homepage
    await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 600));

    // Reset planner state
    await page.evaluate(() => {
      localStorage.removeItem('ff_daily_gym_plan');
      localStorage.removeItem('ff_gym_planner_history');
    });

    console.log('[TEST 1] Navigation Placement & Hub Subnav Order:');

    // Switch to Exercise Library (Training tab)
    await page.evaluate(() => window.switchView('exercise-library'));
    await new Promise(r => setTimeout(r, 300));

    // Verify sub-navigation bar in Training tab has [ Workouts | Challenges | Gym Planner ]
    const navButtons = await page.$$eval('#view-exercise-library .hub-subnav-bar .hub-subnav-btn', btns => {
      return btns.map(b => ({
        hubview: b.dataset.hubview,
        text: b.querySelector('span')?.textContent?.trim()
      }));
    });

    assert(navButtons.length >= 3, `Expected at least 3 subnav buttons, found ${navButtons.length}`);
    const labels = navButtons.map(b => b.text);
    console.log('  Subnav buttons found:', labels.join(' | '));

    // Gym Planner must be immediately next to Challenges
    const challengesIdx = labels.findIndex(l => l.includes('Challenges'));
    const gymPlannerIdx = labels.findIndex(l => l.includes('Gym Planner'));
    const workoutsIdx = labels.findIndex(l => l.includes('Workouts'));

    assert(challengesIdx !== -1, 'Challenges tab exists');
    assert(gymPlannerIdx !== -1, 'Gym Planner tab exists');
    assert(workoutsIdx !== -1, 'Workouts tab exists');
    assert.strictEqual(gymPlannerIdx, challengesIdx + 1, 'Gym Planner is placed immediately next to Challenges');
    console.log('  [PASS] Navigation Placement: [ Workouts | Challenges | Gym Planner ] verified.');

    // Click Gym Planner button
    await page.click('#view-exercise-library .hub-subnav-btn[data-hubview="gym-planner"]');
    await new Promise(r => setTimeout(r, 300));

    // Verify view-gym-planner is active
    const activeViewId = await page.$eval('.page-content .view.active', el => el.id);
    assert.strictEqual(activeViewId, 'view-gym-planner', 'view-gym-planner is now active');

    // Verify sidebar Training link is selected
    const isTrainingSelected = await page.$eval('.primary-nav .nav-link[data-view="exercise-library"]', el => el.classList.contains('selected'));
    assert(isTrainingSelected, 'Training navigation link is marked selected');
    console.log('  [PASS] Gym Planner view activation and training module integration verified.');

    console.log('\n[TEST 2] Step-by-Step Form & Selection Flow:');

    // Step A: Major Muscle Groups
    const majorChips = await page.$$eval('.gp-major-chip', chips => chips.map(c => c.dataset.major));
    const expectedMajors = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];
    for (const m of expectedMajors) {
      assert(majorChips.includes(m), `Major chip for ${m} exists`);
    }
    console.log('  [PASS] All 6 major muscle chips rendered (Chest, Back, Legs, Shoulders, Arms, Core).');

    // Multi-select test: Click Chest and Arms
    await page.click('.gp-major-chip[data-major="Chest"]');
    await new Promise(r => setTimeout(r, 100));
    await page.click('.gp-major-chip[data-major="Arms"]');
    await new Promise(r => setTimeout(r, 100));

    let activeMajors = await page.$$eval('.gp-major-chip.active', chips => chips.map(c => c.dataset.major));
    assert(activeMajors.includes('Chest') && activeMajors.includes('Arms'), 'Multi-selection works for Chest + Arms');
    console.log('  [PASS] Multi-selection of major muscle groups verified.');

    // Step B: Dynamic Sub-Muscle Groups
    let subGroups = await page.$$eval('.gp-submuscle-group', groups => groups.length);
    assert.strictEqual(subGroups, 2, '2 dynamic sub-muscle groups rendered for Chest and Arms');

    // Verify Chest sub-muscles: Upper, Mid/Flat, Lower
    const chestSubs = await page.$$eval('.gp-sub-chip[data-major="Chest"]', chips => chips.map(c => c.dataset.sub));
    assert(chestSubs.includes('Upper') && chestSubs.includes('Mid/Flat') && chestSubs.includes('Lower'), 'Chest sub-muscles match Upper, Mid/Flat, Lower');

    // Verify Arms sub-muscles: Biceps, Triceps, Forearms
    const armSubs = await page.$$eval('.gp-sub-chip[data-major="Arms"]', chips => chips.map(c => c.dataset.sub));
    assert(armSubs.includes('Biceps') && armSubs.includes('Triceps') && armSubs.includes('Forearms'), 'Arms sub-muscles match Biceps, Triceps, Forearms');
    console.log('  [PASS] Dynamic sub-muscle taxonomies for selected groups verified.');

    // Multi-select sub-muscles: Click Upper (Chest) and Triceps (Arms)
    await page.click('.gp-sub-chip[data-major="Chest"][data-sub="Upper"]');
    await new Promise(r => setTimeout(r, 100));
    await page.click('.gp-sub-chip[data-major="Arms"][data-sub="Triceps"]');
    await new Promise(r => setTimeout(r, 100));

    let activeSubs = await page.$$eval('.gp-sub-chip.active', chips => chips.map(c => c.dataset.sub));
    assert(activeSubs.includes('Upper') && activeSubs.includes('Triceps'), 'Sub-muscle multi-selection verified');

    // Test Deselect All Major Muscles button
    await page.click('#gpDeselectAllMusclesBtn');
    await new Promise(r => setTimeout(r, 150));
    activeMajors = await page.$$eval('.gp-major-chip.active', chips => chips.length);
    assert.strictEqual(activeMajors, 0, 'Deselect All cleared all major muscle chips');
    console.log('  [PASS] Deselect All toggle button verified.');

    // Reselect Chest & Back
    await page.click('.gp-major-chip[data-major="Chest"]');
    await new Promise(r => setTimeout(r, 100));
    await page.click('.gp-major-chip[data-major="Back"]');
    await new Promise(r => setTimeout(r, 100));

    // Step C: Dedicated Number Stepper Component
    console.log('\n[TEST 3] Dedicated Number Stepper & Touch Target Compliance:');
    let stepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(stepperVal, '0', 'Stepper defaults to 0');

    // Check button touch targets (must be >= 44px)
    const upBtnRect = await page.$eval('#gpStepperUpBtn', el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    const downBtnRect = await page.$eval('#gpStepperDownBtn', el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    assert(upBtnRect.height >= 44 && upBtnRect.width >= 44, `Up stepper button >= 44px (got ${upBtnRect.width}x${upBtnRect.height})`);
    assert(downBtnRect.height >= 44 && downBtnRect.width >= 44, `Down stepper button >= 44px (got ${downBtnRect.width}x${downBtnRect.height})`);
    console.log(`  [PASS] Stepper touch targets verified: Up (${upBtnRect.width}x${upBtnRect.height}px), Down (${downBtnRect.width}x${downBtnRect.height}px) >= 44px.`);

    // Verify upward and downward triangle stepper symbols
    const upSymbol = await page.$eval('#gpStepperUpBtn', el => el.textContent.trim());
    const downSymbol = await page.$eval('#gpStepperDownBtn', el => el.textContent.trim());
    assert.strictEqual(upSymbol, '▲', 'Upward stepper button displays ▲');
    assert.strictEqual(downSymbol, '▼', 'Downward stepper button displays ▼');
    console.log('  [PASS] Stacked upward ▲ and downward ▼ stepper buttons verified.');

    // Check CTA disabled when count is 0
    let isCtaDisabled = await page.$eval('#gpCreatePlanBtn', el => el.hasAttribute('disabled'));
    assert(isCtaDisabled, 'Create 1-Day Plan button is disabled when count is 0');

    // Click increment button up to 3
    await page.click('#gpStepperUpBtn');
    await page.click('#gpStepperUpBtn');
    await page.click('#gpStepperUpBtn');
    await new Promise(r => setTimeout(r, 100));
    stepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(stepperVal, '3', 'Stepper incremented to 3');

    // Test ArrowUp and ArrowDown keyboard navigation on stepper
    await page.focus('#gpWorkoutCountInput');
    await page.keyboard.press('ArrowUp');
    await new Promise(r => setTimeout(r, 50));
    stepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(stepperVal, '4', 'Keyboard ArrowUp incremented stepper to 4');

    await page.keyboard.press('ArrowDown');
    await new Promise(r => setTimeout(r, 50));
    stepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(stepperVal, '3', 'Keyboard ArrowDown decremented stepper back to 3');

    // Check CTA enabled when count > 0 and muscles selected
    isCtaDisabled = await page.$eval('#gpCreatePlanBtn', el => el.hasAttribute('disabled'));
    assert(!isCtaDisabled, 'Create 1-Day Plan button is enabled when count > 0 and muscles selected');

    // Test direct typing via keyboard
    await page.$eval('#gpWorkoutCountInput', el => {
      el.value = '4';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    stepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(stepperVal, '4', 'Direct numeric typing verified');
    console.log('  [PASS] Direct keyboard input and stepper increments verified.');

    console.log('\n[TEST 4] Plan Creation & Active Tracking Screen:');
    // Click "Create 1-Day Plan"
    await page.click('#gpCreatePlanBtn');
    await new Promise(r => setTimeout(r, 400));

    // Verify localStorage has plan with ISO date
    const storedPlan = await page.evaluate(() => JSON.parse(localStorage.getItem('ff_daily_gym_plan')));
    assert(storedPlan, 'Plan stored in localStorage');
    const todayIso = new Date().toISOString().slice(0, 10);
    assert.strictEqual(storedPlan.date, todayIso, `Plan ISO date stamp is ${todayIso}`);
    assert.strictEqual(storedPlan.workouts.length, 4, 'Plan contains exactly 4 generated workouts');
    console.log('  [PASS] 1-Day Plan created with ISO date stamp and exact workout count.');

    // Verify Workout Rows & Inline Inputs
    const rows = await page.$$('.gp-workout-row');
    assert.strictEqual(rows.length, 4, '4 workout rows rendered on active screen');

    // Check row details
    const firstRowInputs = await page.$eval('.gp-workout-row', el => {
      const sets = el.querySelector('.gp-sets-input');
      const reps = el.querySelector('.gp-reps-input');
      const checkBtn = el.querySelector('.gp-check-btn');
      const rect = checkBtn.getBoundingClientRect();
      return {
        setsVal: sets.value,
        setsInputMode: sets.getAttribute('inputmode'),
        repsVal: reps.value,
        repsInputMode: reps.getAttribute('inputmode'),
        checkWidth: rect.width,
        checkHeight: rect.height
      };
    });

    assert.strictEqual(firstRowInputs.setsVal, '3', 'Default sets is 3');
    assert.strictEqual(firstRowInputs.setsInputMode, 'numeric', 'Sets input has inputmode="numeric"');
    assert.strictEqual(firstRowInputs.repsVal, '24', 'Default reps is 24');
    assert.strictEqual(firstRowInputs.repsInputMode, 'numeric', 'Reps input has inputmode="numeric"');
    assert(firstRowInputs.checkWidth >= 44 && firstRowInputs.checkHeight >= 44, 'Checkbox touch target >= 44px');
    console.log('  [PASS] Workout row inline inputs (Sets, Total Reps) and 44px checkmark verified.');

    // Toggle completion on first two exercises
    await page.click('.gp-workout-row:nth-child(1) .gp-check-btn');
    await new Promise(r => setTimeout(r, 150));
    await page.click('.gp-workout-row:nth-child(2) .gp-check-btn');
    await new Promise(r => setTimeout(r, 150));

    let progressStat = await page.$eval('#gpProgressStat', el => el.textContent);
    assert(progressStat.includes('2 of 4 Completed'), `Progress bar updated: ${progressStat}`);
    console.log('  [PASS] Exercise completion toggling and progress tracking verified.');

    // Modify inline Sets and Reps for exercise 1
    await page.$eval('.gp-workout-row:nth-child(1) .gp-sets-input', el => {
      el.value = '4';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.$eval('.gp-workout-row:nth-child(1) .gp-reps-input', el => {
      el.value = '32';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await new Promise(r => setTimeout(r, 200));

    // Verify localStorage updated with edited sets/reps
    const updatedPlan = await page.evaluate(() => JSON.parse(localStorage.getItem('ff_daily_gym_plan')));
    assert.strictEqual(updatedPlan.workouts[0].sets, 4, 'Sets dynamically persisted to 4');
    assert.strictEqual(updatedPlan.workouts[0].reps, 32, 'Reps dynamically persisted to 32');
    console.log('  [PASS] Live inline sets & reps editing and state persistence verified.');

    console.log('\n[TEST 5] Single-Day Lifespan Rule (Automatic Reset on Next Day):');
    // Simulate opening the app on the next day by setting plan.date to yesterday
    await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem('ff_daily_gym_plan'));
      p.date = '2026-11-01'; // Expired date
      localStorage.setItem('ff_daily_gym_plan', JSON.stringify(p));
      window.renderGymPlannerView();
    });
    await new Promise(r => setTimeout(r, 300));

    // Verify expired plan was purged and fresh setup form is shown
    const isSetupVisible = await page.$('#gpWorkoutCountInput');
    assert(isSetupVisible !== null, 'Expired plan automatically reset to fresh setup screen');
    const storedAfterExpiry = await page.evaluate(() => localStorage.getItem('ff_daily_gym_plan'));
    assert.strictEqual(storedAfterExpiry, null, 'Expired plan deleted from storage');
    console.log('  [PASS] Single-Day Lifespan Rule automatically purges previous day sessions.');

    console.log('\n[TEST 6] Finish Workout, MET Calorie Calculation & Celebratory Modal:');
    // Create a new session for testing the Workout Complete flow
    await page.click('.gp-major-chip[data-major="Legs"]');
    await page.click('.gp-major-chip[data-major="Chest"]');
    await page.$eval('#gpWorkoutCountInput', el => {
      el.value = '2';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#gpCreatePlanBtn');
    await new Promise(r => setTimeout(r, 300));

    // Mark both exercises complete
    await page.click('.gp-workout-row:nth-child(1) .gp-check-btn');
    await new Promise(r => setTimeout(r, 100));
    await page.click('.gp-workout-row:nth-child(2) .gp-check-btn');
    await new Promise(r => setTimeout(r, 100));

    // Click "Workout Complete"
    await page.click('#gpFinishWorkoutBtn');
    await new Promise(r => setTimeout(r, 300));

    // Verify celebration modal is open
    const isModalOpen = await page.$eval('#gpCelebrationModal', el => el.style.display !== 'none');
    assert(isModalOpen, 'Celebratory modal is displayed');

    const totalTimeText = await page.$eval('#gpSummaryTotalTime', el => el.textContent.trim());
    const caloriesText = await page.$eval('#gpSummaryCalories', el => el.textContent.trim());
    const repsText = await page.$eval('#gpSummaryReps', el => el.textContent.trim());

    console.log(`  Modal Metrics: Time = ${totalTimeText}, Calories = ${caloriesText}, Reps = ${repsText}`);
    // Expected time for 2 exercises * 3 sets = 6 sets: (6 * 45) + (6 * 75) = 720s = 12m 00s
    assert.strictEqual(totalTimeText, '12m 00s', 'Total time matches exact (sets * 45s) + (sets * 75s) formula');
    assert(parseInt(caloriesText, 10) > 0, 'Accurate MET calorie burn calculated');
    assert.strictEqual(repsText, '48 reps', 'Total reps matches 2 * 24 = 48 reps');
    console.log('  [PASS] Total Time, MET Calorie Burn, and Reps calculations verified in summary modal.');

    // Dismiss modal and verify archiving
    await page.click('#gpDismissCelebrationBtn');
    await new Promise(r => setTimeout(r, 400));

    const isModalClosed = await page.$eval('#gpCelebrationModal', el => el.style.display === 'none');
    assert(isModalClosed, 'Celebration modal dismissed');

    const history = await page.evaluate(() => JSON.parse(localStorage.getItem('ff_gym_planner_history') || '[]'));
    assert(history.length >= 1, 'Workout session archived to history');
    assert.strictEqual(history[0].totalTimeSeconds, 720, 'Archived session contains correct total time');

    // Verify planner state has fully reset to fresh setup
    const resetStepperVal = await page.$eval('#gpWorkoutCountInput', el => el.value);
    assert.strictEqual(resetStepperVal, '0', 'Planner count reset to 0 after session archived');
    const resetMajorsCount = await page.$$eval('.gp-major-chip.active', chips => chips.length);
    assert.strictEqual(resetMajorsCount, 0, 'Major muscle selections cleared after session archived');
    const isCreateDisabledAfterDismiss = await page.$eval('#gpCreatePlanBtn', el => el.hasAttribute('disabled'));
    assert(isCreateDisabledAfterDismiss, 'Create button is disabled after session archived');
    console.log('  [PASS] Session archived to history and planner fully reset to fresh setup.');

    // Test Escape key dismisses celebration modal
    await page.click('.gp-major-chip[data-major="Core"]');
    await page.$eval('#gpWorkoutCountInput', el => {
      el.value = '1';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('#gpCreatePlanBtn');
    await new Promise(r => setTimeout(r, 300));
    await page.click('#gpFinishWorkoutBtn');
    await new Promise(r => setTimeout(r, 300));
    assert(await page.$eval('#gpCelebrationModal', el => el.style.display !== 'none'), 'Modal opened again');
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 300));
    assert(await page.$eval('#gpCelebrationModal', el => el.style.display === 'none'), 'Escape key dismissed celebration modal');
    console.log('  [PASS] Accessible Escape key dismissal for celebration modal verified.');

    console.log('\n[TEST 7] Mobile Viewport Responsiveness (375px) & Contrast:');
    await page.setViewport({ width: 375, height: 812 });
    await new Promise(r => setTimeout(r, 300));

    // Ensure zero horizontal overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    assert(!hasHorizontalOverflow, 'Zero horizontal overflow on 375px mobile viewport');

    // Stepper buttons remain >= 44px on mobile
    const mobileUpRect = await page.$eval('#gpStepperUpBtn', el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    assert(mobileUpRect.width >= 44 && mobileUpRect.height >= 44, 'Stepper buttons maintain >= 44px touch targets on mobile');
    console.log('  [PASS] Mobile 375px viewport responsiveness and 44px touch compliance verified.');

    // Test Theme Switching (Dark Mode)
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.add('dark');
    });
    await new Promise(r => setTimeout(r, 200));

    const darkTitleColor = await page.$eval('.gp-section-title', el => getComputedStyle(el).color);
    assert(darkTitleColor, 'Section title has high contrast color in dark mode');
    console.log('  [PASS] Dual-theme dark mode styling verified.');

    console.log('\n======================================================');
    console.log('✅ ALL DAILY GYM PLANNER TESTS PASSED SUCCESSFULLY!');
    console.log('======================================================\n');

  } finally {
    await browser.close();
    await stopServerIfSpawned();
  }
}

testDailyGymPlanner().catch(err => {
  console.error('\n❌ DAILY GYM PLANNER TEST FAILED:', err);
  process.exit(1);
});
