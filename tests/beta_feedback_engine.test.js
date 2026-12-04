/**
 * Deep Verification Test for FitFuel Structured Beta Feedback Engine
 * Tests:
 * 1. POST /api/beta/feedback with Pros, Cons, and 1-5 Star Ratings
 * 2. GET /api/admin/beta/feedback and GET /api/beta/feedback
 * 3. Browser E2E submission of feedback via modal and rendering in Admin Portal
 */

const assert = require('assert');
const http = require('http');
const puppeteer = require('puppeteer');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');

const PORT = 3000;

function makeRequest(urlPath, method = 'GET', body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const postData = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (postData) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(postData);
    }
    const req = http.request(
      `http://127.0.0.1:${PORT}${urlPath}`,
      { method, headers: reqHeaders },
      (res) => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : {} });
          } catch (e) {
            resolve({ status: res.statusCode, data: { raw } });
          }
        });
      }
    );
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runFeedbackTests() {
  await ensureServerRunning(PORT);
  console.log('=== STARTING STRUCTURED BETA FEEDBACK ENGINE TEST SUITE ===\n');

  try {
    // ----------------------------------------------------
    // TEST 1: API Direct POST /api/beta/feedback
    // ----------------------------------------------------
    console.log('[TEST 1] Testing POST /api/beta/feedback API with Pros, Cons, and Rating...');
    const testFeature = 'formCorrectionAi';
    const testUser = `tester_${Date.now()}@fitfuel.test`;
    const testPros = 'Real-time barbell bar path tracking is exceptionally accurate and smooth!';
    const testCons = 'Needs higher contrast on skeleton joints under direct overhead gym gym lights.';
    const testRating = 5;

    const postRes = await makeRequest('/api/beta/feedback', 'POST', {
      feature_key: testFeature,
      rating: testRating,
      pros: testPros,
      cons: testCons,
      userId: testUser
    });

    assert.strictEqual(postRes.status, 200, `Expected 200 status, got ${postRes.status}`);
    assert.strictEqual(postRes.data.ok, true, 'Response ok should be true');
    assert(postRes.data.feedback, 'Feedback object should be returned');
    assert.strictEqual(postRes.data.feedback.feature_key, testFeature);
    assert.strictEqual(postRes.data.feedback.rating, testRating);
    assert.strictEqual(postRes.data.feedback.pros, testPros);
    assert.strictEqual(postRes.data.feedback.cons, testCons);
    console.log('  [PASS] Structured review successfully saved to beta_feedback database.');

    // Boundary & stress tests for rating
    const b1 = await makeRequest('/api/beta/feedback', 'POST', { featureId: 'workoutTracking', rating: 0, pros: 'Good', cons: 'None' });
    assert.strictEqual(b1.data.feedback.rating, 1, 'Rating 0 should be clamped to 1');
    const b2 = await makeRequest('/api/beta/feedback', 'POST', { feature_key: 'wearableSync', rating: 6, pros: 'Good', cons: 'None' });
    assert.strictEqual(b2.data.feedback.rating, 5, 'Rating 6 should be clamped to 5');
    const b3 = await makeRequest('/api/beta/feedback', 'POST', { feature: 'gymPlanner', rating: 3.5, pros: 'Good', cons: 'None' });
    assert.strictEqual(b3.data.feedback.rating, 4, 'Rating 3.5 should round to 4');
    const b4 = await makeRequest('/api/beta/feedback', 'POST', { featureId: 'customFoods', rating: -2, pros: 'Good', cons: 'None' });
    assert.strictEqual(b4.data.feedback.rating, 1, 'Rating -2 should clamp to 1');
    console.log('  [PASS] Rating boundary & float clamping (0->1, 6->5, 3.5->4, -2->1) verified.');

    // ----------------------------------------------------
    // TEST 2: API Retrieval via GET /api/admin/beta/feedback
    // ----------------------------------------------------
    console.log('\n[TEST 2] Testing GET /api/admin/beta/feedback...');
    const getRes = await makeRequest('/api/admin/beta/feedback?demo=1', 'GET', null, {
      'x-demo-admin': '1',
      'x-admin-role': 'admin'
    });

    assert.strictEqual(getRes.status, 200);
    assert.strictEqual(getRes.data.ok, true);
    assert(Array.isArray(getRes.data.feedback), 'feedback array returned');

    const matching = getRes.data.feedback.find(f => f.user_id === testUser);
    assert(matching, 'Newly created feedback found in admin list');
    assert.strictEqual(matching.pros, testPros);
    assert.strictEqual(matching.cons, testCons);
    assert.strictEqual(matching.rating, testRating);
    console.log('  [PASS] GET /api/admin/beta/feedback retrieves structured feedback successfully.');

    // ----------------------------------------------------
    // TEST 3: Browser E2E Feedback Modal & Admin Portal Pane
    // ----------------------------------------------------
    console.log('\n[TEST 3] Testing Browser E2E Modal & Admin Portal Rendering...');
    const browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 900 });

      // Navigate to main dashboard
      await page.goto('http://localhost:3000/dashboard.html', { waitUntil: 'domcontentloaded' });
      await new Promise(r => setTimeout(r, 600));

      // Open Feedback Modal programmatically
      await page.evaluate(() => {
        window.openBetaFeedbackModal('voiceRecipeStudio');
      });
      await new Promise(r => setTimeout(r, 300));

      const isModalVisible = await page.$eval('#betaFeedbackModal', el =>
        el.style.display !== 'none' || el.classList.contains('open')
      );
      assert.strictEqual(isModalVisible, true, 'Beta Feedback Modal opens');

      // Verify all 33 features are represented in select options
      const optionValues = await page.$$eval('#betaFeedbackFeatureSelect option', opts => opts.map(o => o.value));
      assert(optionValues.includes('formCorrectionAi'), 'Contains formCorrectionAi');
      assert(optionValues.includes('workoutTracking'), 'Contains workoutTracking');
      assert(optionValues.includes('wearableSync'), 'Contains wearableSync');
      assert(optionValues.includes('gymPlanner'), 'Contains gymPlanner');
      assert(optionValues.length >= 33, `Expected at least 33 feature options, got ${optionValues.length}`);

      // Select 4-star rating
      await page.click('#betaFeedbackStarPicker .star-btn[data-star="4"]');
      const selectedRating = await page.$eval('#betaFeedbackRating', el => el.value);
      assert.strictEqual(selectedRating, '4', 'Star rating set to 4');

      // Fill in Pros and Cons
      const browserPros = 'Hands-free voice recognition parses gram quantities flawlessly.';
      const browserCons = 'Microphone button could be larger on small screens.';
      await page.type('#betaFeedbackProsInput', browserPros);
      await page.type('#betaFeedbackConsInput', browserCons);

      // Submit feedback
      await page.click('#betaFeedbackSubmitBtn');
      await new Promise(r => setTimeout(r, 800));

      const isModalClosed = await page.$eval('#betaFeedbackModal', el =>
        el.style.display === 'none' || !el.classList.contains('open')
      );
      assert.strictEqual(isModalClosed, true, 'Modal closed after successful submission');
      console.log('  [PASS] Browser feedback modal submission succeeded.');

      // Switch to Admin Portal and verify Feedback tab
      await page.evaluate(() => {
        localStorage.setItem('fitfuel_beta_demo_admin', 'true');
        window.isBetaDemoAdminMode = true;
        window.switchView('admin');
      });
      await new Promise(r => setTimeout(r, 600));

      // Click "Tester Feedback & Reviews (Pros/Cons)" subtab
      const feedbackTabBtn = await page.$('#adminTabBetaFeedback');
      assert(feedbackTabBtn !== null, 'Admin tab for Tester Feedback exists');
      await feedbackTabBtn.click();
      await new Promise(r => setTimeout(r, 800));

      // Check feedback pane is visible
      const paneDisplay = await page.$eval('#adminBetaFeedbackViewPane', el => el.style.display);
      assert.strictEqual(paneDisplay, 'block', 'adminBetaFeedbackViewPane is visible');

      // Check that cards contain the submitted review
      const cardsHtml = await page.$eval('#adminBetaFeedbackCardsGrid', el => el.innerHTML);
      assert(cardsHtml.includes('voiceRecipeStudio') || cardsHtml.includes('Voice-Dictated'), 'Feature review rendered in Admin pane');
      assert(cardsHtml.includes(browserPros), 'Pros text rendered in Admin pane');
      assert(cardsHtml.includes(browserCons), 'Cons text rendered in Admin pane');
      console.log('  [PASS] Tester Feedback & Reviews (Pros/Cons) card rendered in Admin Portal.');

      // Switch back to Today dashboard and test Closed Beta Hub Share Feedback button
      await page.evaluate(() => {
        window.switchView('today');
      });
      await new Promise(r => setTimeout(r, 600));
      const hubBtn = await page.$('#closedBetaShareFeedbackBtn');
      assert(hubBtn !== null, 'Closed Beta Hub Share Feedback button exists on dashboard');
      await hubBtn.click();
      await new Promise(r => setTimeout(r, 400));
      const hubModalOpen = await page.$eval('#betaFeedbackModal', el =>
        el.style.display !== 'none' || el.classList.contains('open')
      );
      assert.strictEqual(hubModalOpen, true, 'Clicking Closed Beta Hub feedback button opens feedback modal');
      await page.click('#betaFeedbackModalCloseBtn');
      console.log('  [PASS] Closed Beta Hub feedback trigger button verified.');

    } finally {
      await browser.close();
    }

    console.log('\n======================================================');
    console.log('🎉 ALL STRUCTURED BETA FEEDBACK TESTS PASSED (0 FAILURES)!');
    console.log('======================================================\n');
  } catch (err) {
    console.error('TEST FAILED:', err);
    throw err;
  } finally {
    stopServerIfSpawned();
  }
}

runFeedbackTests();
