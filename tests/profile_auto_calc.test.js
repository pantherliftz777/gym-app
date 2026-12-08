const assert = require('assert');
const puppeteer = require('puppeteer');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');

const BASE_URL = 'http://127.0.0.1:3000';

async function runTests() {
  console.log('=== STARTING PROFILE BIOMETRICS, TARGET WEIGHT & CALCULATE TESTS ===\n');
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

    // 1. Verify kcal input & AI/TDEE jargon are removed, centered Calculate button exists
    const uiCheck = await page.evaluate(() => {
      const cardText = document.getElementById('pfAutoMetabolicCard')?.textContent || '';
      const hasKcalInput = !!document.getElementById('pfCalorieInput');
      const hasCalcBtn = !!document.getElementById('pfCalculateBtn');
      const hasTargetWeight = !!document.getElementById('pfTargetWeightInput');
      return {
        hasKcalInput,
        hasCalcBtn,
        hasTargetWeight,
        hasAiWord: /\bAI\b/.test(cardText),
        hasTdeeWord: /\bTDEE\b/.test(cardText),
        cardText
      };
    });
    assert.strictEqual(uiCheck.hasKcalInput, false, 'Manual kcal input box (#pfCalorieInput) must be removed');
    assert.strictEqual(uiCheck.hasCalcBtn, true, 'Calculate button (#pfCalculateBtn) must exist');
    assert.strictEqual(uiCheck.hasTargetWeight, true, 'Target Weight input (#pfTargetWeightInput) must exist');
    assert.strictEqual(uiCheck.hasAiWord, false, 'Metabolic summary card must not contain "AI" wording');
    assert.strictEqual(uiCheck.hasTdeeWord, false, 'Metabolic summary card must use "Maintenance Calories" instead of "TDEE"');
    console.log('  [PASS] UI clean: #pfCalorieInput removed, #pfTargetWeightInput & #pfCalculateBtn added, friendly labels verified');

    // 2. Test user's exact scenario: Age 20, Male, 178 cm, 100 kg -> Target Weight 75 kg, Fat loss -> realistic Protein!
    await page.$eval('#pfAgeInput', el => { el.value = '20'; });
    await page.$eval('#pfGenderSelect', el => { el.value = 'male'; });
    await page.$eval('#pfHeightInput', el => { el.value = '178'; });
    await page.$eval('#pfWeightInput', el => { el.value = '100'; });
    await page.$eval('#pfTargetWeightInput', el => { el.value = '75'; });
    await page.$eval('#pfGoalSelect', el => { el.value = 'Fat loss'; });
    await page.$eval('#pfDaysSelect', el => { el.value = '6'; });
    await page.$eval('#pfCreatineGramsInput', el => { el.value = '5'; });

    await page.click('#pfCalculateBtn');
    await new Promise(r => setTimeout(r, 250));

    const calcState = await page.evaluate(() => {
      const macroText = document.getElementById('pfAutoMacroSplitText')?.textContent.trim() || '';
      const protMatch = macroText.match(/(\d+)g Protein/);
      return {
        bmi: Number(document.getElementById('pfBmiVal')?.textContent.trim()),
        bmr: document.getElementById('pfBmrVal')?.textContent.trim(),
        maint: document.getElementById('pfTdeeVal')?.textContent.trim(),
        cal: Number((document.getElementById('pfAutoCalVal')?.textContent || '').replace(/,/g, '')),
        protein: protMatch ? Number(protMatch[1]) : 0,
        macroText,
        note: document.getElementById('pfTargetWeightNote')?.textContent.trim()
      };
    });
    assert(calcState.bmi > 30, `BMI for 100kg/178cm should be >30, got ${calcState.bmi}`);
    assert(calcState.protein > 100 && calcState.protein <= 175, `Protein target for 100kg->75kg cut should be realistic (~135-165g), not 268g; got ${calcState.protein}g`);
    assert(calcState.note.includes('75 kg'), `Target weight note should display target 75 kg, got: ${calcState.note}`);
    console.log(`  [PASS] Calculate updated BMI=${calcState.bmi}, BMR=${calcState.bmr}, Maint=${calcState.maint}, Goal=${calcState.cal} kcal (${calcState.macroText})`);

    // 3. Test Imperial conversion (178 cm -> 5 ft 10 in, 100 kg -> 220 lbs, Target 75 kg -> 165 lbs, cm hidden!)
    await page.click('#unitSwitch [data-unit="Imperial"]');
    await new Promise(r => setTimeout(r, 150));
    const impState = await page.evaluate(() => ({
      ft: document.getElementById('pfHeightFtInput')?.value,
      inc: document.getElementById('pfHeightInInput')?.value,
      weight: document.getElementById('pfWeightInput')?.value,
      targetWeight: document.getElementById('pfTargetWeightInput')?.value,
      weightUnit: document.getElementById('pfWeightUnit')?.textContent.trim(),
      impVisible: window.getComputedStyle(document.getElementById('pfHeightImperialWrap')).display !== 'none',
      metricHidden: window.getComputedStyle(document.getElementById('pfHeightMetricWrap')).display === 'none'
    }));
    assert(impState.impVisible && impState.metricHidden, 'cm box must be completely hidden and ft/in box visible in Imperial mode');
    assert(impState.ft === '5' && impState.inc === '10', `Expected 178cm -> 5 ft 10 in, got ${impState.ft}ft ${impState.inc}in`);
    assert.strictEqual(impState.weightUnit, 'lbs', 'Weight unit switches to lbs');
    console.log(`  [PASS] Imperial toggle hides cm & converts to ${impState.ft}ft ${impState.inc}in, ${impState.weight}lbs (target ${impState.targetWeight}lbs)`);

    // 4. Switch back & Save Profile
    await page.click('#unitSwitch [data-unit="Metric"]');
    await new Promise(r => setTimeout(r, 150));
    await page.click('#saveProfileBtn');
    await new Promise(r => setTimeout(r, 250));
    const savedProf = await page.evaluate(() => JSON.parse(localStorage.getItem('ff_profile') || '{}'));
    assert(savedProf.targetWKg >= 74.5 && savedProf.targetWKg <= 75.5, `Target weight (~75kg) persisted in ff_profile, got ${savedProf.targetWKg}`);
    assert.strictEqual(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
    console.log('  [PASS] Profile saved cleanly with 0 runtime errors');

    console.log('\n======================================================');
    console.log('✅ ALL PROFILE BIOMETRICS, TARGET WEIGHT & CALCULATE TESTS PASSED!');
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
