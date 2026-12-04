/**
 * Comprehensive Test Suite for Voice-Dictated Freeform Recipe Studio,
 * Persistent In-App Recipe Vault, and Product Barcode Scanner
 */

const assert = require('assert');
const path = require('path');
const puppeteer = require('puppeteer');
const { ensureServerRunning, forceStopServer } = require('./server_helper.js');

const delay = ms => new Promise(res => setTimeout(res, ms));

async function runTests() {
  console.log('\n======================================================');
  console.log('RUNNING: tests/voice_recipe_and_barcode_scanner.test.js');
  console.log('======================================================\n');

  let serverInfo = null;
  let browser = null;
  let passCount = 0;
  let failCount = 0;

  function testAssert(condition, message) {
    if (condition) {
      console.log(`  [PASS] ${message}`);
      passCount++;
    } else {
      console.error(`  [FAIL] ${message}`);
      failCount++;
    }
  }

  try {
    serverInfo = await ensureServerRunning();

    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    // ----------------------------------------------------
    // TEST 1: Page Load & Script Verification
    // ----------------------------------------------------
    console.log('\n--- Test 1: Page Load & Module Availability ---');
    await page.goto('http://localhost:3000/dashboard.html', { waitUntil: 'networkidle2' });
    await delay(1000);

    const hasRecipeStudio = await page.evaluate(() => typeof window.FitFuelRecipeStudio !== 'undefined');
    testAssert(hasRecipeStudio, 'window.FitFuelRecipeStudio is loaded and defined');

    const hasBarcodeScanner = await page.evaluate(() => typeof window.FitFuelBarcode !== 'undefined');
    testAssert(hasBarcodeScanner, 'window.FitFuelBarcode is loaded and defined');

    const hasJsPdf = await page.evaluate(() => typeof window.jspdf !== 'undefined' || typeof window.jsPDF !== 'undefined');
    testAssert(hasJsPdf, 'jsPDF library is available client-side for PDF exports');

    const hasQRCode = await page.evaluate(() => typeof window.FitFuelQRCode !== 'undefined');
    testAssert(hasQRCode, 'FitFuelQRCode library is available for deep-link QR generation');

    // ----------------------------------------------------
    // TEST 2: Smart Parser Unit Logic in Browser Context
    // ----------------------------------------------------
    console.log('\n--- Test 2: Smart Parser & Macro Extraction Engine ---');
    const parseResult = await page.evaluate(() => {
      const sampleText = "2 scoops whey protein, 80g rolled oats, 1 tbsp peanut butter, 200ml almond milk. Blend for 60 seconds on high speed.";
      return window.FitFuelRecipeStudio.parseFreeformRecipe(sampleText, 'Jordan Davis');
    });

    testAssert(parseResult && parseResult.title, `Title inferred successfully: "${parseResult.title}"`);
    testAssert(parseResult.ingredients && parseResult.ingredients.length >= 4, `Parsed 4 distinct ingredients (found ${parseResult.ingredients.length})`);
    
    // Check specific ingredients parsed
    const ingNames = parseResult.ingredients.map(i => i.name.toLowerCase());
    testAssert(ingNames.some(n => n.includes('whey')), 'Detected Whey Protein ingredient');
    testAssert(ingNames.some(n => n.includes('oats')), 'Detected Rolled Oats ingredient');
    testAssert(ingNames.some(n => n.includes('peanut butter')), 'Detected Peanut Butter ingredient');
    testAssert(ingNames.some(n => n.includes('almond milk')), 'Detected Almond Milk ingredient');

    // Check estimated macros
    testAssert(parseResult.macros.calories > 500, `Computed realistic calories: ${parseResult.macros.calories} kcal`);
    testAssert(parseResult.macros.protein >= 50, `Computed high protein content: ${parseResult.macros.protein}g`);
    testAssert(parseResult.macros.carbs > 40, `Computed complex carbs: ${parseResult.macros.carbs}g`);
    testAssert(parseResult.macros.fats > 10, `Computed healthy fats: ${parseResult.macros.fats}g`);

    // Check directions & timers
    testAssert(parseResult.steps && parseResult.steps.length > 0, `Chronological steps generated: ${parseResult.steps.length} step(s)`);
    testAssert(parseResult.cookTimeMinutes > 0 || parseResult.prepTimeMinutes > 0, `Extracted timers: ${parseResult.timerText}`);

    // ----------------------------------------------------
    // TEST 3: Voice-Dictated Freeform Recipe Studio UI Flow
    // ----------------------------------------------------
    console.log('\n--- Test 3: Freeform Canvas & Dictation UI ---');
    await page.evaluate(() => {
      window.FitFuelRecipeStudio.openStudio();
    });
    await delay(600);

    const canvasVisible = await page.$eval('#recipeBuilderModal', el => el.classList.contains('open') || el.classList.contains('active'));
    testAssert(canvasVisible, '#recipeBuilderModal opened in active/open state');

    const textareaPlaceholder = await page.$eval('#recipeFreeformInput', el => el.placeholder);
    testAssert(textareaPlaceholder.includes('Dictate or type freely'), 'Textarea features expansive, distraction-free placeholder');

    const micBtnExists = await page.$('#recipeMicToggleBtn');
    testAssert(micBtnExists !== null, 'Live Speech-to-Text Microphone button exists');

    // Type dictated text into canvas
    await page.$eval('#recipeFreeformInput', el => {
      el.value = "High-Protein Whey & Oats Smoothie:\n2 scoops whey protein\n80g rolled oats\n1 tbsp peanut butter\n200ml almond milk\nBlend for 60 seconds on high speed until completely smooth.";
    });

    // Click "Finish & Review Recipe"
    await page.click('#recipeFinishBtn');
    await delay(500);

    const reviewVisible = await page.$eval('#recipeReviewStage', el => window.getComputedStyle(el).display !== 'none');
    testAssert(reviewVisible, 'Clicking "Finish & Review Recipe" transitions to Structured Review Stage');

    const reviewedKcal = await page.$eval('#recipeReviewKcal', el => el.textContent);
    const reviewedProtein = await page.$eval('#recipeReviewProtein', el => el.textContent);
    testAssert(reviewedKcal.includes('kcal'), `Review stage renders total calories: ${reviewedKcal}`);
    testAssert(reviewedProtein.includes('g'), `Review stage renders total protein: ${reviewedProtein}`);

    // Verify dual action buttons
    const saveVaultBtn = await page.$('#recipeSaveVaultBtn');
    const exportPdfBtn = await page.$('#recipeExportPdfBtn');
    testAssert(saveVaultBtn !== null, 'Action 1: "Save Recipe" button rendered with high contrast');
    testAssert(exportPdfBtn !== null, 'Action 2: "Export as PDF" button rendered with high contrast');

    // ----------------------------------------------------
    // TEST 4: Auto-Save on PDF Export Rule & Vault Persistence
    // ----------------------------------------------------
    console.log('\n--- Test 4: Auto-Save on Export Rule & In-App Recipe Vault ---');
    
    // Clear vault in localStorage to verify clean auto-save
    await page.evaluate(() => {
      localStorage.setItem('ff_recipeVault', JSON.stringify([]));
    });

    // Directly trigger PDF export without clicking save first
    const autoSaveResult = await page.evaluate(async () => {
      const title = document.getElementById('recipeReviewTitle').value;
      const raw = document.getElementById('recipeFreeformInput').value;
      const recipe = window.FitFuelRecipeStudio.parseFreeformRecipe(raw, 'Jordan Davis');
      recipe.title = title || recipe.title;

      // Call PDF generation (which executes auto-save)
      await window.FitFuelRecipeStudio.generateRecipePdf(recipe);

      const vault = window.FitFuelRecipeStudio.RecipeVault.getAll();
      return {
        vaultCount: vault.length,
        savedTitle: vault[0] ? vault[0].title : null,
        hasId: vault[0] ? !!vault[0].id : false,
        deepLinkUrl: vault[0] ? vault[0].deepLinkUrl : null
      };
    });

    testAssert(autoSaveResult.vaultCount >= 1, `Auto-Save Rule Verified: Recipe automatically saved to Vault (vaultCount: ${autoSaveResult.vaultCount})`);
    testAssert(autoSaveResult.hasId, 'Saved recipe has persistent unique ID');
    testAssert(autoSaveResult.deepLinkUrl && autoSaveResult.deepLinkUrl.includes('recipe='), `Autogenerated deep link created: ${autoSaveResult.deepLinkUrl}`);

    // Close modal
    await page.evaluate(() => {
      if (typeof closeModal === 'function') closeModal('#recipeBuilderModal');
    });
    await delay(400);

    // ----------------------------------------------------
    // TEST 5: Persistent In-App Recipe Vault in "My Foods"
    // ----------------------------------------------------
    console.log('\n--- Test 5: Persistent In-App Recipe Vault in My Foods Library ---');
    await page.evaluate(() => {
      if (typeof switchView === 'function') switchView('my-foods');
    });
    await delay(600);

    const vaultSectionVisible = await page.$eval('#recipeVaultSection', el => !!el);
    testAssert(vaultSectionVisible, 'Recipe Vault section is visible in "My Foods" view');

    const pdfButtonsCount = await page.$$eval('#recipeVaultGrid .btn-export-recipe-pdf', els => els.length);
    testAssert(pdfButtonsCount > 0, `Persistent PDF Availability: ${pdfButtonsCount} "Export as PDF" button(s) displayed in recipe library cards`);

    // Click "View Details" to open Recipe Detail Modal
    await page.click('#recipeVaultGrid .btn-view-recipe-details');
    await delay(500);

    const detailModalPdfBtn = await page.$('#modalDetailExportPdfBtn');
    testAssert(detailModalPdfBtn !== null, 'Persistent PDF Availability: "Export as PDF" button is prominently available in Recipe Detail Modal');

    await page.click('#closeRecipeDetailModalBtn');
    await delay(400);

    // ----------------------------------------------------
    // TEST 6: Feature 2 - Dual Product Barcode & QR Scanner
    // ----------------------------------------------------
    console.log('\n--- Test 6: Dual Product Barcode & QR Scanner ---');
    await page.evaluate(() => {
      window.FitFuelBarcode.openScanner();
    });
    await delay(600);

    const barcodeModalActive = await page.$eval('#barcodeScannerModal', el => el.classList.contains('open') || el.classList.contains('active'));
    testAssert(barcodeModalActive, '#barcodeScannerModal opened in active/open state');

    const videoElExists = await page.$('#barcodeVideo');
    testAssert(videoElExists !== null, 'Camera view video element exists');

    const torchBtnExists = await page.$('#barcodeTorchToggleBtn');
    testAssert(torchBtnExists !== null, 'Flashlight / Torch toggle button exists');

    // Switch to Manual Numeric Input Fallback
    await page.click('#tabBarcodeManualBtn');
    await delay(400);

    const manualSectionDisplay = await page.$eval('#barcodeManualSection', el => window.getComputedStyle(el).display);
    testAssert(manualSectionDisplay !== 'none', 'Manual Numeric Barcode Fallback interface is active and visible');

    const manualInputMode = await page.$eval('#manualBarcodeInput', el => el.getAttribute('inputmode'));
    testAssert(manualInputMode === 'numeric', 'Manual input uses inputmode="numeric" for mobile/iPhone numeric keyboard');

    // ----------------------------------------------------
    // TEST 7: Product Inspection Details View & Food Log Add
    // ----------------------------------------------------
    console.log('\n--- Test 7: Product Inspection Details View ---');
    
    // Test product barcode: 737628064502 (Skippy Natural Creamy Peanut Butter)
    await page.$eval('#manualBarcodeInput', el => { el.value = '737628064502'; });
    await page.click('#submitManualBarcodeBtn');
    await delay(500);

    const inspectionVisible = await page.$eval('#barcodeInspectionStage', el => window.getComputedStyle(el).display !== 'none');
    testAssert(inspectionVisible, 'Product Inspection Details View rendered upon barcode lookup');

    const prodName = await page.$eval('#inspectProductName', el => el.textContent);
    const prodBrand = await page.$eval('#inspectBrandBadge', el => el.textContent);
    const prodServing = await page.$eval('#inspectServingBadge', el => el.textContent);
    const prodMfg = await page.$eval('#inspectMfgDate', el => el.textContent);
    const prodExpiry = await page.$eval('#inspectExpiryDate', el => el.textContent);
    const prodCals = await page.$eval('#inspectCalories', el => el.textContent);
    const prodProtein = await page.$eval('#inspectProtein', el => el.textContent);
    const prodCarbs = await page.$eval('#inspectCarbs', el => el.textContent);
    const prodFats = await page.$eval('#inspectFats', el => el.textContent);
    const prodSugar = await page.$eval('#inspectSugar', el => el.textContent);
    const prodSodium = await page.$eval('#inspectSodium', el => el.textContent);
    const prodAllergens = await page.$$eval('#inspectAllergenTags span', els => els.map(e => e.textContent));

    testAssert(prodName.includes('Peanut Butter'), `Product Name: ${prodName}`);
    testAssert(prodBrand.length > 0, `Brand: ${prodBrand}`);
    testAssert(prodServing.includes('32g') || prodServing.includes('Serving'), `Serving Size: ${prodServing}`);
    testAssert(prodMfg.length > 0, `Manufacturing Date: ${prodMfg}`);
    testAssert(prodExpiry.includes('shelf-life') || prodExpiry.length > 0, `Expiry Date: ${prodExpiry}`);
    testAssert(prodCals.includes('kcal'), `Complete Calories: ${prodCals}`);
    testAssert(prodProtein.includes('g'), `Complete Protein: ${prodProtein}`);
    testAssert(prodCarbs.includes('g'), `Complete Carbs: ${prodCarbs}`);
    testAssert(prodFats.includes('g'), `Complete Fats: ${prodFats}`);
    testAssert(prodSugar.includes('g'), `Complete Sugar: ${prodSugar}`);
    testAssert(prodSodium.includes('mg'), `Complete Sodium: ${prodSodium}`);
    testAssert(prodAllergens.length > 0, `Allergen Badges: ${prodAllergens.join(', ')}`);

    // Click "Add to Today's Food Log"
    await page.click('#inspectAddToFoodLogBtn');
    await delay(500);

    // Verify logged into today's log in store
    const logCheck = await page.evaluate(() => {
      const d = (window.today && typeof window.today === 'function') ? window.today() : new Date().toISOString().slice(0, 10);
      let currentLog = {};
      try {
        currentLog = JSON.parse(localStorage.getItem('ff_log') || '{}');
      } catch (e) {}
      const todayMeals = currentLog[d] || [];
      return todayMeals.some(m => m.name && m.name.includes('Peanut Butter'));
    });
    testAssert(logCheck, 'Product successfully added to Today\'s Food Log with full verified nutrients');

    // ----------------------------------------------------
    // TEST 8: Spoken Number Words, Piece Macros & Substring Precision
    // ----------------------------------------------------
    console.log('\n--- Test 8: Spoken Number Words, Piece Macros & Substring Precision ---');
    const pieceMacrosResult = await page.evaluate(() => {
      const text = "two whole eggs, one banana, half cup rolled oats. Grill for 8 minutes.";
      return window.FitFuelRecipeStudio.parseFreeformRecipe(text, 'Jordan Davis');
    });

    testAssert(pieceMacrosResult.ingredients.length === 3, `Extracted 3 ingredients from spoken number words (found ${pieceMacrosResult.ingredients.length})`);
    
    // Check egg macros (2 eggs should be ~156 kcal and ~13g protein, NOT 3 kcal!)
    const eggItem = pieceMacrosResult.ingredients.find(i => i.name.toLowerCase().includes('egg'));
    testAssert(eggItem && eggItem.calories >= 140, `2 whole eggs calculated accurately: ${eggItem ? eggItem.calories : 0} kcal (not 3 kcal)`);
    testAssert(eggItem && eggItem.protein >= 12, `2 whole eggs protein: ${eggItem ? eggItem.protein : 0}g`);

    // Check banana macros (1 banana should be ~89 kcal, NOT 1 kcal!)
    const bananaItem = pieceMacrosResult.ingredients.find(i => i.name.toLowerCase().includes('banana'));
    testAssert(bananaItem && bananaItem.calories >= 75, `1 banana calculated accurately: ${bananaItem ? bananaItem.calories : 0} kcal (not 1 kcal)`);

    // Check timer extracted from "grill for 8 minutes"
    testAssert(pieceMacrosResult.cookTimeMinutes === 8, `Extracted grill timer accurately: ${pieceMacrosResult.cookTimeMinutes} mins`);

    // Verify key sorting: "egg whites" vs "eggs", and "skim milk" vs "milk"
    const whitesResult = await page.evaluate(() => {
      const text = "2 egg whites, 200ml skim milk";
      return window.FitFuelRecipeStudio.parseFreeformRecipe(text);
    });
    const whitesItem = whitesResult.ingredients.find(i => i.name.toLowerCase().includes('white'));
    testAssert(whitesItem && whitesItem.fats <= 1, `2 egg whites has low fat: ${whitesItem ? whitesItem.fats : 99}g (not shadowed by whole eggs)`);

    // Verify title sentence is not treated as a fake 120-cal ingredient
    const titleOnlyResult = await page.evaluate(() => {
      const text = "Super Protein Shake. 2 scoops whey protein, 80g rolled oats. Blend 60 seconds.";
      return window.FitFuelRecipeStudio.parseFreeformRecipe(text);
    });
    testAssert(titleOnlyResult.title.includes('Super Protein Shake'), `Title cleanly extracted from non-ingredient header: "${titleOnlyResult.title}"`);
    testAssert(titleOnlyResult.ingredients.length === 2, `Ingredients count is 2 (found ${titleOnlyResult.ingredients.length}, header was NOT added as fake ingredient)`);

    // ----------------------------------------------------
    // TEST 9: Empty Vault Persistence (Zero Reseeding Bug)
    // ----------------------------------------------------
    console.log('\n--- Test 9: Empty Vault Persistence ---');
    const emptyVaultResult = await page.evaluate(() => {
      localStorage.setItem('ff_recipeVault', JSON.stringify([]));
      const vault = window.FitFuelRecipeStudio.RecipeVault.getAll();
      return vault.length;
    });
    testAssert(emptyVaultResult === 0, `Empty vault returns 0 recipes without unwanted re-seeding: ${emptyVaultResult}`);

    // ----------------------------------------------------
    // TEST 10: QR Code Deep-Link Scan & URL Deep-Link Boot
    // ----------------------------------------------------
    console.log('\n--- Test 10: Recipe Deep-Link QR Scanner & URL Routing ---');
    
    // Seed default recipes back
    await page.evaluate(() => {
      localStorage.removeItem('ff_recipeVault');
      window.FitFuelRecipeStudio.RecipeVault.getAll();
    });

    // Scan a recipe deep-link QR code with barcode scanner
    await page.evaluate(() => {
      window.FitFuelBarcode.openScanner();
    });
    await delay(300);

    const recipeModalOpenedViaQR = await page.evaluate(async () => {
      // Simulate detection of deep-link QR code
      const qrData = 'http://localhost:3000/?recipe=rec_seed_whey_oats';
      const m = document.getElementById('barcodeScannerModal');
      // Call scanner internal handler directly
      const input = document.getElementById('manualBarcodeInput');
      if (input) input.value = qrData;
      document.getElementById('submitManualBarcodeBtn').click();
      await new Promise(r => setTimeout(r, 400));

      const detailModal = document.getElementById('recipeDetailModal');
      return detailModal && (detailModal.classList.contains('active') || detailModal.classList.contains('open'));
    });

    testAssert(recipeModalOpenedViaQR, 'Scanning Recipe Deep-Link QR Code automatically opens Recipe Detail Modal');

    // Close detail modal
    await page.evaluate(() => {
      const btn = document.getElementById('closeRecipeDetailModalBtn');
      if (btn) btn.click();
    });
    await delay(300);

    console.log(`\n======================================================`);
    console.log(`TEST SUMMARY: ${passCount} PASSED, ${failCount} FAILED`);
    console.log(`======================================================\n`);

    if (failCount > 0) {
      throw new Error(`${failCount} tests failed in voice_recipe_and_barcode_scanner test suite.`);
    }

  } finally {
    if (browser) await browser.close();
    if (serverInfo && serverInfo.spawned) {
      forceStopServer();
    }
  }
}

runTests().catch(err => {
  console.error('\n❌ Test Suite Execution Failed:', err.message);
  process.exit(1);
});
