const assert = require('assert');
const puppeteer = require('puppeteer');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');

const BASE_URL = 'http://127.0.0.1:3000';

async function runTests() {
  console.log('=== STARTING PROFILE BMI / BMR / TDEE & MACRO AUTO-CALCULATION TESTS ===\n');
  await ensureServerRunning();

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const pageErrors = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', err => pageErrors.push(err.message));

    await page.goto(`${BASE_URL}/dashboard.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));

    await page.evaluate(() => {
      if (typeof window.switchView === 'function') window.switchView('profile');
    });
    await new Promise(r => setTimeout(r, 400));

    // 1. Verify initial auto-calculated metrics are visible
    const initMetrics = await page.evaluate(() => ({
      bmi: document.getElementById('pfBmiVal')?.textContent.trim(),
      bmr: document.getElementById('pfBmrVal')?.textContent.trim(),
      tdee: document.getElementById('pfTdeeVal')?.textContent.trim(),
      cal: Number(document.getElementById('pfCalorieInput')?.value || 0),
      badge: document.getElementById('pfAutoCalBadge')?.textContent.trim(),
      macroText: document.getElementById('pfAutoMacroSplitText')?.textContent.trim()
    }));
    assert(Number(initMetrics.bmi) > 10, `Initial BMI should be computed, got ${initMetrics.bmi}`);
    assert(initMetrics.cal >= 1200, `Initial calories should be auto-computed >= 1200, got ${initMetrics.cal}`);
    assert.strictEqual(initMetrics.badge, 'AI AUTO', 'Badge starts in AI AUTO mode');
    console.log(`  [PASS] Profile displays live BMI=${initMetrics.bmi}, BMR=${initMetrics.bmr}, TDEE=${initMetrics.tdee}, Target=${initMetrics.cal} kcal (${initMetrics.macroText})`);

    // 2. Change Weight (70 -> 85 kg) and Goal -> Fat loss; verify BMI, TDEE, Calories & Macros auto-update immediately
    await page.$eval('#pfWeightInput', el => {
      el.value = '85';
      el.dispatchEvent(new Event('input'));
    });
    await page.$eval('#pfGoalSelect', el => {
      el.value = 'Fat loss';
      el.dispatchEvent(new Event('change'));
    });
    await new Promise(r => setTimeout(r, 200));

    const fatLossMetrics = await page.evaluate(() => ({
      bmi: Number(document.getElementById('pfBmiVal')?.textContent.trim()),
      cal: Number(document.getElementById('pfCalorieInput')?.value || 0),
      tdee: Number((document.getElementById('pfTdeeVal')?.textContent || '').replace(/,/g, '')),
      macroText: document.getElementById('pfAutoMacroSplitText')?.textContent.trim()
    }));
    assert(fatLossMetrics.bmi > Number(initMetrics.bmi), `BMI should increase at 85kg (was ${initMetrics.bmi}, now ${fatLossMetrics.bmi})`);
    assert(fatLossMetrics.cal < fatLossMetrics.tdee, `Fat loss calories (${fatLossMetrics.cal}) must be below TDEE (${fatLossMetrics.tdee})`);
    console.log(`  [PASS] Changing Weight->85kg & Goal->Fat loss auto-updated BMI=${fatLossMetrics.bmi}, TDEE=${fatLossMetrics.tdee}, Calories=${fatLossMetrics.cal} (${fatLossMetrics.macroText})`);

    // 3. Change Gender to female -> BMR & TDEE should decrease automatically (Mifflin-St Jeor -161 offset)
    await page.$eval('#pfGenderSelect', el => {
      el.value = 'female';
      el.dispatchEvent(new Event('change'));
    });
    await new Promise(r => setTimeout(r, 150));
    const femaleCal = await page.$eval('#pfCalorieInput', el => Number(el.value));
    assert(femaleCal < fatLossMetrics.cal, `Female BMR/calorie target (${femaleCal}) should auto-adjust below male (${fatLossMetrics.cal})`);
    console.log(`  [PASS] Switching Gender->female auto-adjusted calorie target from ${fatLossMetrics.cal} to ${femaleCal} kcal`);

    // 4. Test manual override + Reset to AI Auto-Calc
    await page.$eval('#pfCalorieInput', el => {
      el.value = '1950';
      el.dispatchEvent(new Event('input'));
    });
    const overrideBadge = await page.$eval('#pfAutoCalBadge', el => el.textContent.trim());
    assert.strictEqual(overrideBadge, 'MANUAL OVERRIDE', 'Manual edit flips badge to MANUAL OVERRIDE');

    await page.click('#pfResetAutoMacrosBtn');
    await new Promise(r => setTimeout(r, 150));
    const resetState = await page.evaluate(() => ({
      badge: document.getElementById('pfAutoCalBadge')?.textContent.trim(),
      cal: Number(document.getElementById('pfCalorieInput')?.value || 0)
    }));
    assert.strictEqual(resetState.badge, 'AI AUTO', 'Reset button restores AI AUTO mode');
    assert.strictEqual(resetState.cal, femaleCal, 'Reset restores exact AI-calculated calories');
    console.log('  [PASS] Manual calorie override and 1-click Reset to AI Auto-Calc work cleanly');

    // 5. Test Imperial conversion (175 cm -> 5 ft 9 in, Weight -> lbs) and Metric roundtrip
    await page.click('#unitSwitch [data-unit="Metric"]');
    await page.$eval('#pfHeightInput', el => { el.value = '175'; el.dispatchEvent(new Event('input')); });
    await page.click('#unitSwitch [data-unit="Imperial"]');
    await new Promise(r => setTimeout(r, 150));
    const impState = await page.evaluate(() => ({
      ft: document.getElementById('pfHeightFtInput')?.value,
      inc: document.getElementById('pfHeightInInput')?.value,
      weightUnit: document.getElementById('pfWeightUnit')?.textContent.trim(),
      impVisible: window.getComputedStyle(document.getElementById('pfHeightImperialWrap')).display !== 'none',
      metricHidden: window.getComputedStyle(document.getElementById('pfHeightMetricWrap')).display === 'none'
    }));
    assert(impState.impVisible && impState.metricHidden && impState.ft === '5' && impState.inc === '9', `Expected 175cm -> 5 ft 9 in (and metric wrap hidden), got ${JSON.stringify(impState)}`);
    assert.strictEqual(impState.weightUnit, 'lbs', 'Weight unit switches to lbs in Imperial');
    await page.click('#unitSwitch [data-unit="Metric"]');
    await new Promise(r => setTimeout(r, 150));
    console.log(`  [PASS] Metric (175cm) <-> Imperial (${impState.ft}ft ${impState.inc}in, ${impState.weightUnit}) conversion verified`);

    // 6. Verify redundant #pfActivitySelect is removed & manual Creatine input works
    const hasActivityDuplicate = await page.evaluate(() => !!document.getElementById('pfActivitySelect'));
    assert.strictEqual(hasActivityDuplicate, false, 'Redundant pfActivitySelect should be consolidated into pfDaysSelect');
    await page.$eval('#pfCreatineGramsInput', el => {
      el.value = '8';
      el.dispatchEvent(new Event('input'));
    });

    // 7. Save Profile and confirm persisted BMI/BMR/TDEE/Age/Gender/Creatine in localStorage
    await page.click('#saveProfileBtn');
    await new Promise(r => setTimeout(r, 250));
    const savedProf = await page.evaluate(() => JSON.parse(localStorage.getItem('ff_profile') || '{}'));
    assert.strictEqual(savedProf.gender, 'female', 'Gender persisted in ff_profile');
    assert.strictEqual(savedProf.creatineGrams, 8, 'Manual creatine grams (8g) persisted cleanly');
    assert(savedProf.bmi > 20 && savedProf.bmr > 900 && savedProf.tdee > 1200, 'BMI, BMR, and TDEE persisted in ff_profile');
    assert.strictEqual(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
    console.log('  [PASS] Consolidated activity selector, manual creatine quantity (8g), BMI, BMR, TDEE, and AI macros saved cleanly');

    console.log('\n======================================================');
    console.log('✅ ALL PROFILE AUTO-CALCULATION TESTS PASSED!');
    console.log('======================================================\n');
  } finally {
    await browser.close();
    stopServerIfSpawned();
  }
}

runTests().catch(err => {
  console.error('❌ Test Failed:', err);
  stopServerIfSpawned();
  process.exit(1);
});
