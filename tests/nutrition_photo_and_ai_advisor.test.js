const assert = require('assert');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');
const nutritionAdvisor = require('../shared/nutritionAdvisor.js');

const BASE_URL = 'http://127.0.0.1:3000';

function postJson(endpoint, payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(`${BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(body) }); }
        catch (e) { resolve({ status: res.statusCode, data: body }); }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('=== STARTING NUTRITION PHOTO SCAN, MANUAL MACRO & AI QUANTITY ADVISOR TESTS ===\n');

  // ── 1. UNIT TESTS ──
  console.log('--- Test Phase 1: Shared Nutrition Advisor Unit Logic ---');
  const parsedDish = nutritionAdvisor.parseFoodDescriptionToNutrition('2 roti, dal tadka, paneer');
  assert(parsedDish.calories > 300, `Parsed Indian meal calories should be >300, got ${parsedDish.calories}`);
  assert(parsedDish.protein >= 20, `Parsed Indian meal protein should be >=20g, got ${parsedDish.protein}`);
  assert(parsedDish.ingredients.length >= 2, 'Parsed multi-item meal should detect multiple ingredients');
  console.log(`  [PASS] Multi-item food parsing: ${parsedDish.name} (${parsedDish.calories} kcal, ${parsedDish.protein}g P)`);

  const adviceCut = nutritionAdvisor.computeIncreaseDecreaseGuidance(
    { name: 'Chole Bhature', portionGrams: 350, calories: 720, protein: 14, carbs: 85, fat: 34, ingredients: ['Chole', 'Refined Flour', 'Oil'] },
    { meal: 'Lunch', fitnessGoal: 'Lose fat', dailyTargets: { calories: 1900, protein: 150, carbs: 180, fat: 55 }, consumedToday: { calories: 500, protein: 35, carbs: 60, fat: 15 } }
  );
  assert(adviceCut.increase.some(i => i.item.toLowerCase().includes('protein') || i.item.toLowerCase().includes('paneer') || i.item.toLowerCase().includes('chicken') || i.item.toLowerCase().includes('soya')), 'Should suggest increasing protein');
  assert(adviceCut.decrease.some(d => d.item.toLowerCase().includes('oil') || d.item.toLowerCase().includes('fat') || d.item.toLowerCase().includes('carb')), 'Should suggest decreasing oil/fats or carbs');
  assert(adviceCut.optimizedFood.protein > 14, `Optimized protein (${adviceCut.optimizedFood.protein}g) should exceed original 14g`);
  assert(adviceCut.optimizedFood.fat < 34, `Optimized fat (${adviceCut.optimizedFood.fat}g) should be lower than original 34g`);
  console.log(`  [PASS] Increase/Decrease engine works for fat-loss/high-fat meal (Verdict: ${adviceCut.verdict})`);

  await ensureServerRunning();

  // ── 2. API ENDPOINT TESTS ──
  console.log('\n--- Test Phase 2: POST /api/nutrition/analyze-food API ---');
  const tinyPngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAP5FDvcfRYWgAAAAAElFTkSuQmCC';

  const photoApiRes = await postJson('/api/nutrition/analyze-food', {
    image: tinyPngBase64,
    description: '150g grilled chicken breast, white rice',
    meal: 'Lunch',
    fitnessGoal: 'Lose weight',
    dailyTargets: { calories: 2000, protein: 160, carbs: 200, fat: 60 },
    consumedToday: { calories: 400, protein: 30, carbs: 50, fat: 10 }
  });
  assert.strictEqual(photoApiRes.status, 200, 'Photo analyze API should return 200');
  assert(photoApiRes.data.ok === true, 'API ok=true');
  assert(photoApiRes.data.food && photoApiRes.data.food.calories > 0, 'API returns calculated food calories');
  assert(photoApiRes.data.guidance && Array.isArray(photoApiRes.data.guidance.increase) && photoApiRes.data.guidance.increase.length > 0, 'API returns Increase recommendations');
  assert(photoApiRes.data.guidance && Array.isArray(photoApiRes.data.guidance.decrease) && photoApiRes.data.guidance.decrease.length > 0, 'API returns Decrease recommendations');
  console.log(`  [PASS] Photo vision API calculated ${photoApiRes.data.food.calories} kcal + Increase/Decrease suggestions`);

  const manualApiRes = await postJson('/api/nutrition/analyze-food', {
    foodName: 'Paneer Paratha with Butter',
    portionGrams: 180,
    calories: 560,
    protein: 14,
    carbs: 62,
    fat: 28,
    manualOverride: true,
    meal: 'Breakfast',
    fitnessGoal: 'Lose weight',
    dailyTargets: { calories: 1900, protein: 150, carbs: 180, fat: 55 },
    consumedToday: { calories: 0, protein: 0, carbs: 0, fat: 0 }
  });
  assert.strictEqual(manualApiRes.status, 200, 'Manual analyze API should return 200');
  assert.strictEqual(manualApiRes.data.food.calories, 560, 'Manual override preserves exact user calories');
  assert.strictEqual(manualApiRes.data.food.protein, 14, 'Manual override preserves exact user protein');
  assert(manualApiRes.data.guidance.optimizedFood.protein > 14, 'Guidance recommends boosting protein above 14g');
  assert(manualApiRes.data.guidance.optimizedFood.fat < 28, 'Guidance recommends trimming fat below 28g');
  console.log(`  [PASS] Manual macro advice preserves exact values & suggests P ${14}->${manualApiRes.data.guidance.optimizedFood.protein}g, F ${28}->${manualApiRes.data.guidance.optimizedFood.fat}g`);

  // ── 3. PUPPETEER BROWSER E2E TESTS ──
  console.log('\n--- Test Phase 3: Puppeteer E2E (Photo Scan + Editable Manual + AI Suggestions) ---');
  const tmpPngPath = path.join(__dirname, '_tmp_food_photo.png');
  fs.writeFileSync(tmpPngPath, Buffer.from(tinyPngBase64.split(',')[1], 'base64'));

  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream'
    ]
  });

  const pageErrors = [];

  try {
    const page = await browser.newPage();
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(`${BASE_URL}/dashboard.html`, { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 900));

    // Switch to Food Log view as normal regular member
    await page.evaluate(() => {
      localStorage.setItem('fitfuel_beta_demo_admin', 'false');
      if (typeof window.switchView === 'function') window.switchView('food-log');
    });
    await new Promise(r => setTimeout(r, 500));

    // 3a. Verify Scan Food Photo button is visible (NOT hidden by beta gate)
    const camBtnVisible = await page.$eval('#openCameraBtn', el => window.getComputedStyle(el).display !== 'none');
    assert(camBtnVisible, '#openCameraBtn (Scan Food Photo) must be visible to regular users');
    console.log('  [PASS] "Scan Food Photo" button is visible in Nutrition section');

    // 3b. Click Scan Food Photo -> upload image + dish hint -> Analyze -> Verify nutrients & AI Increase/Decrease
    await page.click('#openCameraBtn');
    await new Promise(r => setTimeout(r, 300));
    const camFileInput = await page.$('#camFileInput');
    await camFileInput.uploadFile(tmpPngPath);
    await new Promise(r => setTimeout(r, 500));

    await page.type('#camFoodHintInput', '2 roti, paneer bhurji');
    await page.click('#startCamAnalyzeBtn');

    await page.waitForFunction(() => {
      const step3 = document.getElementById('camStep3');
      const box = document.getElementById('camQuantityAdvisorBox');
      return step3 && step3.style.display === 'block' && box && box.textContent.includes('Increase Quantity') && box.textContent.includes('Decrease Quantity');
    }, { timeout: 15000 });

    const camCalVal = await page.$eval('#camCalInput', el => Number(el.value));
    assert(camCalVal > 0, `Photo scan populated editable calories: ${camCalVal}`);
    console.log(`  [PASS] Photo scan calculated ${camCalVal} kcal & displayed Increase/Decrease advisor`);

    // Apply suggested quantities inside photo modal & add to food log
    await page.click('#camQuantityAdvisorBox .ff-apply-opt-btn');
    await new Promise(r => setTimeout(r, 200));
    await page.click('#camConfirmAddBtn');
    await new Promise(r => setTimeout(r, 400));

    const loggedAfterCam = await page.$eval('#foodLogMealsContainer', el => el.textContent);
    assert(loggedAfterCam.toLowerCase().includes('roti') || loggedAfterCam.toLowerCase().includes('paneer'), 'Photo-scanned meal added to Food Log');
    console.log('  [PASS] Photo-scanned meal with applied AI adjustments logged into Food Log');

    // 3c. Manual Flow: Open Log Food modal -> enter manual dish & macros -> Get AI Increase/Decrease Advice -> Apply -> Log
    await page.click('#foodLogAddBtn');
    await new Promise(r => setTimeout(r, 300));

    const areMacrosEditable = await page.evaluate(() => {
      return !document.getElementById('foodCalInput').readOnly &&
        !document.getElementById('foodPInput').readOnly &&
        !document.getElementById('foodCInput').readOnly &&
        !document.getElementById('foodFInput').readOnly;
    });
    assert(areMacrosEditable, 'Manual Calories, Protein, Carbs, and Fat fields must be editable (not readonly)');
    console.log('  [PASS] Manual macro input fields are unlocked and directly editable');

    await page.$eval('#foodSearchInput', el => el.value = 'Chole Bhature Manual');
    await page.$eval('#foodPortionInput', el => el.value = '350');
    await page.$eval('#foodCalInput', el => { el.value = '720'; el.dispatchEvent(new Event('input')); });
    await page.$eval('#foodPInput', el => { el.value = '14'; el.dispatchEvent(new Event('input')); });
    await page.$eval('#foodCInput', el => { el.value = '85'; el.dispatchEvent(new Event('input')); });
    await page.$eval('#foodFInput', el => { el.value = '34'; el.dispatchEvent(new Event('input')); });

    await page.click('#analyzeManualFoodAdviceBtn');
    await page.waitForFunction(() => {
      const box = document.getElementById('foodModalAdviceBox');
      return box && box.style.display === 'block' && box.textContent.includes('Increase Quantity') && box.textContent.includes('Decrease Quantity');
    }, { timeout: 8000 });

    const manualBoxText = await page.$eval('#foodModalAdviceBox', el => el.textContent);
    assert(manualBoxText.includes('Increase Quantity') && manualBoxText.includes('Decrease Quantity'), 'Manual advisor shows Increase and Decrease guidance');
    console.log('  [PASS] Manual entry rendered AI Increase/Decrease suggestions cleanly');

    // Apply optimization in manual modal & log
    await page.click('#foodModalAdviceBox .ff-apply-opt-btn');
    await new Promise(r => setTimeout(r, 200));
    const optPAfterClick = await page.$eval('#foodPInput', el => Number(el.value));
    assert(optPAfterClick > 14, `Apply Suggested updated protein from 14g to ${optPAfterClick}g`);
    await page.click('#confirmAddFoodBtn');
    await new Promise(r => setTimeout(r, 400));

    const loggedAfterManual = await page.$eval('#foodLogMealsContainer', el => el.textContent);
    assert(loggedAfterManual.includes('Chole Bhature Manual'), 'Manually entered food logged successfully');
    console.log(`  [PASS] Manual food with optimized protein (${optPAfterClick}g) logged into Food Log`);

    // 3d. Live WebRTC Universal Camera Capture Test (verifies no stack-overflow, no black image, clean upload)
    await page.click('#openCameraBtn');
    await new Promise(r => setTimeout(r, 300));
    await page.click('#camClickTakeBtn');
    await page.waitForFunction(() => {
      const m = document.getElementById('universalCameraModal');
      const v = document.getElementById('universalCameraVideo');
      return m && m.classList.contains('open') && v && v.readyState >= 2 && v.videoWidth > 0;
    }, { timeout: 8000 });
    await new Promise(r => setTimeout(r, 250));
    await page.click('#universalCameraSnapBtn');

    await page.waitForFunction(() => {
      const m = document.getElementById('universalCameraModal');
      const pv = document.getElementById('camImagePreview');
      const analyzeBtn = document.getElementById('startCamAnalyzeBtn');
      return m && !m.classList.contains('open') && pv && pv.style.display === 'block' && pv.src.startsWith('data:image') && analyzeBtn && analyzeBtn.style.display === 'block';
    }, { timeout: 6000 });

    const brightness = await page.evaluate(() => new Promise(resolve => {
      const img = document.getElementById('camImagePreview');
      const cv = document.createElement('canvas');
      cv.width = 40;
      cv.height = 40;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, 40, 40);
      const d = ctx.getImageData(0, 0, 40, 40).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      resolve(sum / (40 * 40));
    }));
    assert(brightness > 5, `Captured webcam image must NOT be solid black (avg RGB sum=${brightness.toFixed(1)})`);
    assert.strictEqual(pageErrors.length, 0, `Expected zero runtime page errors during camera capture, got: ${pageErrors.join('; ')}`);
    console.log(`  [PASS] Live Universal Camera snap closed cleanly & captured non-black photo (avg RGB=${brightness.toFixed(1)})`);

    // 3e. Verify Retake & Fallback Upload inside Universal Camera also work cleanly
    await page.click('#camRetakeBtn');
    await page.click('#camClickTakeBtn');
    await new Promise(r => setTimeout(r, 300));
    const altInput = await page.$('#universalCameraAltFileInput');
    await altInput.uploadFile(tmpPngPath);
    await page.waitForFunction(() => {
      const m = document.getElementById('universalCameraModal');
      const pv = document.getElementById('camImagePreview');
      return m && !m.classList.contains('open') && pv && pv.style.display === 'block' && pv.src.startsWith('data:image');
    }, { timeout: 6000 });
    assert.strictEqual(pageErrors.length, 0, `Expected zero page errors after alt upload, got: ${pageErrors.join('; ')}`);
    console.log('  [PASS] Universal Camera fallback upload & retake button work cleanly without errors');

    // 3f. Verify the X close button (#universalCameraCloseBtn) closes camera modal cleanly
    await page.click('#camRetakeBtn');
    await page.click('#camClickTakeBtn');
    await page.waitForFunction(() => {
      const m = document.getElementById('universalCameraModal');
      return m && m.classList.contains('open');
    }, { timeout: 6000 });
    await page.click('#universalCameraCloseBtn');
    await page.waitForFunction(() => {
      const m = document.getElementById('universalCameraModal');
      return m && !m.classList.contains('open');
    }, { timeout: 4000 });
    assert.strictEqual(pageErrors.length, 0, `Expected zero page errors after clicking X close btn, got: ${pageErrors.join('; ')}`);
    console.log('  [PASS] Universal Camera X close button (#universalCameraCloseBtn) closes popup cleanly');

    console.log('\n======================================================');
    console.log('✅ ALL NUTRITION PHOTO + MANUAL + AI ADVISOR TESTS PASSED (0 FAILURES)!');
    console.log('======================================================\n');
  } finally {
    await browser.close();
    if (fs.existsSync(tmpPngPath)) fs.unlinkSync(tmpPngPath);
    stopServerIfSpawned();
  }
}

runTests().catch(err => {
  console.error('❌ Test Failed:', err);
  stopServerIfSpawned();
  process.exit(1);
});
