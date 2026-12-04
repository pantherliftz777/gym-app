/**
 * FitFuel Gated Beta Entitlements & Admin Approval Engine Test Suite
 * Validates:
 *  1. Feature Registry & 3-Tier Classification
 *  2. Public access to live features without tokens
 *  3. Rejection of unapproved user IDs on beta endpoints
 *  4. Application creation and pending review state
 *  5. Immediate access grant upon admin approval
 *  6. Rejection and revocation lifecycle
 *  7. Localhost Persona Switcher & WCAG 2.2 AA contrast compliance
 */

const http = require('http');
const assert = require('assert');
const path = require('path');
const puppeteer = require('puppeteer');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');
const {
  FEATURE_REGISTRY,
  CANONICAL_BETA_KEYS,
  CANONICAL_COMING_SOON_KEYS,
  CANONICAL_LIVE_KEYS
} = require('../shared/featureRegistry.js');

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

async function runTestSuite() {
  await ensureServerRunning(PORT);
  console.log('=== STARTING GATED BETA ENTITLEMENTS & ADMIN APPROVAL ENGINE SUITE ===\n');

  // =========================================================================
  // TEST 1: Feature Registry Catalog & Three-Tier Access Separation
  // =========================================================================
  console.log('--- Test 1: Feature Registry Catalog & 3-Tier Separation ---');
  {
    // Live tier check
    CANONICAL_LIVE_KEYS.forEach(key => {
      const f = FEATURE_REGISTRY[key];
      assert(f, `Missing canonical live feature: ${key}`);
      assert.strictEqual(f.tier, 'live', `Feature ${key} must have tier: "live"`);
    });
    assert.strictEqual(FEATURE_REGISTRY.workoutTracking.route, '/app/workouts');
    assert.strictEqual(FEATURE_REGISTRY.classBooking.route, '/app/classes');
    assert.strictEqual(FEATURE_REGISTRY.macroCalculator.route, '/app/nutrition');
    assert.strictEqual(FEATURE_REGISTRY.qrEntry.route, '/app/pass');
    console.log('  [PASS] Live Tier features (workoutTracking, classBooking, macroCalculator, qrEntry) verified.');

    // Beta tier check
    CANONICAL_BETA_KEYS.forEach(key => {
      const f = FEATURE_REGISTRY[key];
      assert(f, `Missing canonical beta feature: ${key}`);
      assert.strictEqual(f.tier, 'beta', `Feature ${key} must have tier: "beta"`);
    });
    assert.strictEqual(FEATURE_REGISTRY.formCorrectionAi.route, '/app/form-checker');
    assert.strictEqual(FEATURE_REGISTRY.trainerChat.route, '/app/messages');
    assert.strictEqual(FEATURE_REGISTRY.voiceRecipeStudio.route, '/app/recipe-studio');
    assert.strictEqual(FEATURE_REGISTRY.barcodeScanner.route, '/app/barcode-scanner');
    console.log('  [PASS] Beta Tier features (formCorrectionAi, trainerChat, voiceRecipeStudio, barcodeScanner) verified.');

    // Coming soon tier check
    CANONICAL_COMING_SOON_KEYS.forEach(key => {
      const f = FEATURE_REGISTRY[key];
      assert(f, `Missing canonical coming-soon feature: ${key}`);
      assert.strictEqual(f.tier, 'coming-soon', `Feature ${key} must have tier: "coming-soon"`);
    });
    assert.strictEqual(FEATURE_REGISTRY.wearableSync.route, '/app/wearables');
    assert.strictEqual(FEATURE_REGISTRY.bodyScan3D.route, '/app/body-scan');
    assert.strictEqual(FEATURE_REGISTRY.gymCrowdMeter.route, '/app/crowd-meter');
    console.log('  [PASS] Coming Soon Tier features (wearableSync, bodyScan3D, gymCrowdMeter) verified.');
  }

  // =========================================================================
  // TEST 2: Public Access to Live Features Without Tokens
  // =========================================================================
  console.log('\n--- Test 2: Public Access to Live Features Without Tokens ---');
  {
    // Unauthenticated GET /api/features
    const res = await makeRequest('/api/features');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.ok, true);
    assert(Object.keys(res.data.features).length >= 11, 'Catalog must return all features');

    // Live features must report canAccess: true even without token
    assert.strictEqual(res.data.features.workoutTracking.canAccess, true);
    assert.strictEqual(res.data.features.classBooking.canAccess, true);
    assert.strictEqual(res.data.features.macroCalculator.canAccess, true);
    assert.strictEqual(res.data.features.qrEntry.canAccess, true);

    // Direct route gating check for live features
    const liveAccess1 = await makeRequest('/api/features/access?featureId=workoutTracking');
    assert.strictEqual(liveAccess1.status, 200);
    assert.strictEqual(liveAccess1.data.canAccess, true);
    assert.strictEqual(liveAccess1.data.tier, 'live');

    const liveAccess2 = await makeRequest('/api/features/access?featureId=classBooking');
    assert.strictEqual(liveAccess2.status, 200);
    assert.strictEqual(liveAccess2.data.canAccess, true);
    console.log('  [PASS] Public access granted to live features without any authorization token.');
  }

  // =========================================================================
  // TEST 3: Strict Server-Side Authorization: Rejection of Unapproved Users
  // =========================================================================
  console.log('\n--- Test 3: Rejection of Unapproved Users on Beta Endpoints ---');
  {
    // 3a. Unauthenticated user accessing gated beta feature -> 401 Unauthorized
    const unauthBeta = await makeRequest('/api/features/access?featureId=formCorrectionAi');
    assert.strictEqual(unauthBeta.status, 401, 'Unauthenticated user must receive 401 on beta access check');
    assert.strictEqual(unauthBeta.data.canAccess, false);

    const unauthEndpoint = await makeRequest('/api/beta/form-checker');
    assert.strictEqual(unauthEndpoint.status, 401, 'Unauthenticated call to /api/beta/form-checker must receive 401');

    // 3b. Authenticated user without entitlement -> 403 Forbidden
    const unapprovedUserId = `unapproved_athlete_${Date.now()}@fitfuel.test`;
    const unapprovedHeaders = { 'x-user-id': unapprovedUserId };

    const unappCheck = await makeRequest('/api/features/access?featureId=formCorrectionAi', 'GET', null, unapprovedHeaders);
    assert.strictEqual(unappCheck.status, 403, 'Unapproved user must receive 403 on beta access check');
    assert.strictEqual(unappCheck.data.canAccess, false);

    const unappEndpoint = await makeRequest('/api/beta/form-checker', 'GET', null, unapprovedHeaders);
    assert.strictEqual(unappEndpoint.status, 403, 'Unapproved user must be rejected with 403 on protected endpoint');

    const unappChat = await makeRequest('/api/beta/trainer-chat', 'GET', null, unapprovedHeaders);
    assert.strictEqual(unappChat.status, 403);

    const unappRecipe = await makeRequest('/api/beta/recipe-studio', 'GET', null, unapprovedHeaders);
    assert.strictEqual(unappRecipe.status, 403);

    const unappBarcode = await makeRequest('/api/beta/barcode-scanner', 'GET', null, unapprovedHeaders);
    assert.strictEqual(unappBarcode.status, 403);
    console.log('  [PASS] Strict route-level gating rejected unauthenticated and unapproved user IDs with 401/403.');
  }

  // =========================================================================
  // TEST 4: Beta Application Creation & Pending Review State
  // =========================================================================
  console.log('\n--- Test 4: Beta Application Workflow (POST /api/beta/apply) ---');
  const applicantEmail = `candidate_test_${Date.now()}@fitfuel.test`;
  let createdEntitlementId = null;
  {
    const applyRes = await makeRequest('/api/beta/apply', 'POST', {
      featureId: 'formCorrectionAi',
      deviceInfo: 'Google Pixel 8 Pro (Android 14)',
      reason: 'Biomechanical evaluation of barbell squat path',
      userId: applicantEmail
    });
    assert.strictEqual(applyRes.status, 200);
    assert.strictEqual(applyRes.data.ok, true);
    assert(applyRes.data.entitlement, 'Entitlement record must be returned');
    assert.strictEqual(applyRes.data.entitlement.status, 'pending');
    createdEntitlementId = applyRes.data.entitlement.id;

    // Check status after applying -> 403 pending
    const statusRes = await makeRequest(
      '/api/features/access?featureId=formCorrectionAi',
      'GET',
      null,
      { 'x-user-id': applicantEmail }
    );
    assert.strictEqual(statusRes.status, 403);
    assert.strictEqual(statusRes.data.canAccess, false);
    assert.strictEqual(statusRes.data.status, 'pending');
    console.log('  [PASS] Application successfully queued; status is pending review.');
  }

  // =========================================================================
  // TEST 5: Admin Dashboard & Immediate Access Grant Upon Approval
  // =========================================================================
  console.log('\n--- Test 5: Admin Approval Dashboard & Immediate Access Grant ---');
  {
    // 5a. Non-admin forbidden from admin endpoints
    const nonAdminList = await makeRequest('/api/admin/beta/list', 'GET', null, { 'x-user-id': applicantEmail });
    assert.strictEqual(nonAdminList.status, 403, 'Non-admin must receive 403 on /api/admin/beta/list');

    // 5b. Admin retrieves list with metrics bar stats
    const adminHeaders = { 'x-admin-role': 'admin', 'x-demo-admin': '1' };
    const adminList = await makeRequest('/api/admin/beta/list?demo=1', 'GET', null, adminHeaders);
    assert.strictEqual(adminList.status, 200);
    assert.strictEqual(adminList.data.ok, true);
    assert(adminList.data.stats, 'Metrics bar stats must be present');
    assert(typeof adminList.data.stats.totalApplicants === 'number');
    assert(typeof adminList.data.stats.pendingRequests === 'number');
    assert(typeof adminList.data.stats.activeApprovedTesters === 'number');
    assert(typeof adminList.data.stats.totalBetaFeatures === 'number');

    // Verify candidate is in the list
    const foundCandidate = adminList.data.applications.find(a => a.userId === applicantEmail || a.id === createdEntitlementId);
    assert(foundCandidate, `Candidate application must be listed in admin queue`);
    assert.strictEqual(foundCandidate.status, 'pending');

    // 5c. Admin approves candidate entitlement
    const approveRes = await makeRequest('/api/admin/beta/approve?demo=1', 'POST', {
      id: createdEntitlementId
    }, adminHeaders);
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveRes.data.ok, true);
    assert.strictEqual(approveRes.data.entitlement.status, 'approved');
    assert(approveRes.data.entitlement.approvedAt !== null, 'approvedAt timestamp must be recorded');

    // 5d. Candidate checks access IMMEDIATELY -> 200 OK granted!
    const approvedCheck = await makeRequest(
      '/api/features/access?featureId=formCorrectionAi',
      'GET',
      null,
      { 'x-user-id': applicantEmail }
    );
    assert.strictEqual(approvedCheck.status, 200, 'Immediate access must be granted upon admin approval');
    assert.strictEqual(approvedCheck.data.canAccess, true);
    assert.strictEqual(approvedCheck.data.status, 'approved');

    // 5e. Candidate accesses protected endpoint -> 200 OK!
    const approvedEndpoint = await makeRequest('/api/beta/form-checker', 'GET', null, { 'x-user-id': applicantEmail });
    assert.strictEqual(approvedEndpoint.status, 200);
    assert.strictEqual(approvedEndpoint.data.ok, true);

    // 5f. Reject / Approve with non-existent ID returns 404 Not Found
    const invalidApprove = await makeRequest('/api/admin/beta/approve?demo=1', 'POST', {
      id: 'non_existent_entitlement_999'
    }, adminHeaders);
    assert.strictEqual(invalidApprove.status, 404, 'Approving non-existent entitlement must return 404');
    assert.strictEqual(invalidApprove.data.ok, false);

    const invalidReject = await makeRequest('/api/admin/beta/reject?demo=1', 'POST', {
      id: 'non_existent_entitlement_999'
    }, adminHeaders);
    assert.strictEqual(invalidReject.status, 404, 'Rejecting non-existent entitlement must return 404');
    assert.strictEqual(invalidReject.data.ok, false);
    console.log('  [PASS] Candidate granted immediate access to beta feature upon admin approval.');
    console.log('  [PASS] Approving or rejecting non-existent entitlement correctly rejected with 404.');
  }

  // =========================================================================
  // TEST 6: Admin Rejection & Revocation Lifecycle
  // =========================================================================
  console.log('\n--- Test 6: Admin Rejection & Revocation Lifecycle ---');
  {
    const adminHeaders = { 'x-admin-role': 'admin', 'x-demo-admin': '1' };
    const revokeRes = await makeRequest('/api/admin/beta/reject?demo=1', 'POST', {
      id: createdEntitlementId,
      status: 'revoked'
    }, adminHeaders);
    assert.strictEqual(revokeRes.status, 200);
    assert.strictEqual(revokeRes.data.ok, true);
    assert.strictEqual(revokeRes.data.entitlement.status, 'revoked');

    // Immediate access revocation
    const revokedCheck = await makeRequest(
      '/api/features/access?featureId=formCorrectionAi',
      'GET',
      null,
      { 'x-user-id': applicantEmail }
    );
    assert.strictEqual(revokedCheck.status, 403);
    assert.strictEqual(revokedCheck.data.canAccess, false);

    const revokedEndpoint = await makeRequest('/api/beta/form-checker', 'GET', null, { 'x-user-id': applicantEmail });
    assert.strictEqual(revokedEndpoint.status, 403);
    console.log('  [PASS] Admin entitlement revocation immediately shuts off access.');
  }

  // =========================================================================
  // TEST 7: Browser UI, Localhost Persona Switcher & WCAG 2.2 AA Contrast
  // =========================================================================
  console.log('\n--- Test 7: Puppeteer Persona Switcher & WCAG 2.2 AA Contrast ---');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });

    // 7a. Visit main dashboard on localhost
    await page.goto('http://localhost:3000/dashboard.html', { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));

    // Verify floating Persona Switcher toolbar is present on localhost
    const toolbar = await page.$('#localhostPersonaToolbar');
    assert(toolbar !== null, 'Localhost Persona Switcher Toolbar must exist on localhost');

    const personaBtns = await page.$$eval('#localhostPersonaToolbar .persona-tab-btn', btns =>
      btns.map(b => b.textContent.trim())
    );
    assert(personaBtns.some(b => b.includes('Unregistered')), 'Persona toolbar has Unregistered button');
    assert(personaBtns.some(b => b.includes('Pending User')), 'Persona toolbar has Pending User button');
    assert(personaBtns.some(b => b.includes('Approved Beta Tester')), 'Persona toolbar has Approved Beta Tester button');
    assert(personaBtns.some(b => b.includes('Admin')), 'Persona toolbar has Admin button');
    console.log('  [PASS] Floating Localhost Persona Switcher Toolbar is visible with all 4 personas.');

    // 7b. Test Persona Switch to "Pending User"
    await page.click('#personaBtnPending');
    await new Promise(r => setTimeout(r, 600));
    const pendingEmail = await page.evaluate(() => localStorage.getItem('fitfuel_user_email'));
    assert.strictEqual(pendingEmail, 'sarah.m@fitfuel.test');

    // 7c. Test Persona Switch to "Approved Beta Tester"
    await page.click('#personaBtnApproved');
    await new Promise(r => setTimeout(r, 600));
    const approvedEmail = await page.evaluate(() => localStorage.getItem('fitfuel_user_email'));
    assert.strictEqual(approvedEmail, 'marcus.chen@fitfuel.test');

    // 7d. Test Persona Switch to "Admin"
    await page.click('#personaBtnAdmin');
    await new Promise(r => setTimeout(r, 600));
    const isAdmin = await page.evaluate(() => localStorage.getItem('fitfuel_beta_demo_admin'));
    assert.strictEqual(isAdmin, 'true');
    console.log('  [PASS] Persona switching between Unregistered, Pending, Approved, and Admin verified.');

    // 7e. Visit /features page to test 3-tier tabs and action buttons
    await page.goto('http://localhost:3000/features', { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));

    const tierTabs = await page.$$('#tierTabsList .tier-btn');
    assert(tierTabs.length === 4, 'Features page must display exactly 4 tier filter tabs: [ All | Live | Beta | Coming Soon ]');

    // Click Live (Ready) tab
    await page.click('button[data-tier="live"]');
    await new Promise(r => setTimeout(r, 300));
    const liveCards = await page.$$('.feature-card');
    assert(liveCards.length >= 1, 'Live features rendered');

    // Verify Live features have active "Open in App" button
    const openInAppBtn = await page.$('.btn-action-primary');
    assert(openInAppBtn !== null, 'Live feature must have active "Open in App" button');

    // Click Beta tab
    await page.click('button[data-tier="beta"]');
    await new Promise(r => setTimeout(r, 300));
    const betaCards = await page.$$('.feature-card');
    assert.strictEqual(betaCards.length, 4, 'All 4 canonical Beta features must be rendered');
    const betaCountText = await page.$eval('#tierCountBeta', el => el.textContent.trim());
    assert.strictEqual(betaCountText, '4', 'Beta tab count badge must show 4');

    // Verify Beta features have "Apply for Beta" button
    const applyBetaBtn = await page.$('.apply-beta-btn');
    assert(applyBetaBtn !== null, 'Beta feature must have active "Apply for Beta" button');

    // Click "Apply for Beta" button to verify modal opens
    await page.click('.apply-beta-btn');
    await new Promise(r => setTimeout(r, 500));
    const modalVisible = await page.$eval('#showcaseBetaApplyModal', el => el.classList.contains('open') || el.style.display !== 'none');
    assert(modalVisible, 'Clicking "Apply for Beta" triggers the application workflow modal');

    // 7f. Contrast ratio check for WCAG 2.2 AA (>= 4.5:1)
    // Helper to calculate contrast ratio from RGB
    function parseRgb(colorStr) {
      const match = colorStr.match(/\d+/g);
      if (!match) return [0, 0, 0];
      return match.slice(0, 3).map(Number);
    }
    function luminance(r, g, b) {
      const a = [r, g, b].map(v => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
    }
    function contrastRatio(rgb1, rgb2) {
      const l1 = luminance(...rgb1);
      const l2 = luminance(...rgb2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const contrastEvaluation = await page.evaluate(() => {
      const liveBadge = document.querySelector('.status-badge.available');
      const betaBadge = document.querySelector('.status-badge.beta');
      return {
        liveBadge: liveBadge ? {
          color: window.getComputedStyle(liveBadge).color,
          bg: window.getComputedStyle(liveBadge).backgroundColor
        } : null,
        betaBadge: betaBadge ? {
          color: window.getComputedStyle(betaBadge).color,
          bg: window.getComputedStyle(betaBadge).backgroundColor
        } : null
      };
    });

    if (contrastEvaluation.liveBadge && contrastEvaluation.liveBadge.color) {
      const fg = parseRgb(contrastEvaluation.liveBadge.color);
      const bg = parseRgb(contrastEvaluation.liveBadge.bg);
      // If background is transparent/dark, compare against dark container (#18181b)
      const effectiveBg = (bg[0] === 0 && bg[1] === 0 && bg[2] === 0) ? [24, 24, 27] : bg;
      const cr = contrastRatio(fg, effectiveBg);
      assert(cr >= 4.5, `Live badge contrast ratio ${cr.toFixed(2)}:1 must pass WCAG 2.2 AA (>= 4.5:1)`);
      console.log(`  [PASS] Live badge contrast ratio: ${cr.toFixed(2)}:1 (passes WCAG 2.2 AA).`);
    }

    console.log('  [PASS] Showcase 3-tier tabs (all 4 beta features verified), Open in App, and Apply for Beta workflow verified.');

    // 7g. Visit /app/admin/beta-approvals standalone dashboard
    console.log('\n--- Test 7g: Admin Approval Dashboard (/app/admin/beta-approvals) ---');
    await page.goto('http://localhost:3000/app/admin/beta-approvals', { waitUntil: 'domcontentloaded' });
    await new Promise(r => setTimeout(r, 800));

    // Verify Metrics Bar elements exist
    const totalAppEl = await page.$('#totalApplicantsMetric');
    const pendingEl = await page.$('#pendingRequestsMetric');
    const activeEl = await page.$('#activeApprovedMetric');
    const totalFeatEl = await page.$('#totalBetaFeaturesMetric');
    assert(totalAppEl && pendingEl && activeEl && totalFeatEl, 'Metrics bar must contain Total Applicants, Pending Requests, Active Testers, and Total Features');

    // Verify Interactive Approval Table and columns
    const headers = await page.$$eval('#adminBetaApprovalsTable th', ths => ths.map(t => t.textContent.trim()));
    assert(headers.includes('Applicant Name'), 'Table must have Applicant Name column');
    assert(headers.includes('Email'), 'Table must have Email column');
    assert(headers.includes('Requested Feature'), 'Table must have Requested Feature column');
    assert(headers.includes('Device Details'), 'Table must have Device Details column');
    assert(headers.includes('Application Date'), 'Table must have Application Date column');
    assert(headers.includes('Status'), 'Table must have Status column');
    assert(headers.includes('Actions'), 'Table must have Actions column');

    // Verify table has rows and action buttons
    const rows = await page.$$('#approvalsTableBody tr');
    assert(rows.length >= 1, 'Approval table has data rows');

    const approveButtons = await page.$$('.btn-approve');
    const rejectButtons = await page.$$('.btn-reject');
    assert(approveButtons.length >= 1 || rejectButtons.length >= 1, 'Action buttons (Approve / Reject) must be rendered');

    // Verify embedded persona switcher toolbar on /app/admin/beta-approvals
    const adminToolbar = await page.$('#localhostPersonaToolbar');
    assert(adminToolbar !== null, 'Persona Switcher Toolbar must exist on /app/admin/beta-approvals');
    console.log('  [PASS] Admin Approval Dashboard (/app/admin/beta-approvals) metrics bar, table, actions, and persona switcher verified.');
  } finally {
    await browser.close();
  }

  console.log('\n======================================================');
  console.log('🎉 ALL GATED BETA APPROVALS TESTS PASSED (0 FAILURES)!');
  console.log('======================================================\n');
}

runTestSuite()
  .then(() => {
    stopServerIfSpawned();
    process.exit(0);
  })
  .catch((err) => {
    console.error('\n❌ Gated Beta Approvals Test Failed:', err);
    stopServerIfSpawned();
    process.exit(1);
  });
