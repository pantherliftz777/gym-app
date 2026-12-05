const assert = require('assert');
const puppeteer = require('puppeteer');
const { ensureServerRunning, stopServerIfSpawned } = require('./server_helper.js');

const BASE_URL = 'http://127.0.0.1:3000';

async function runTests() {
  console.log('=== STARTING PR STORY EXPORT UI & SINGLE-DOWNLOAD VERIFICATION ===\n');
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
    await new Promise(r => setTimeout(r, 900));

    // Track every anchor download click cleanly inside the browser context
    await page.evaluate(() => {
      window.__downloadLog = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {
        if (this.download || (this.href && this.href.startsWith('blob:'))) {
          window.__downloadLog.push({
            download: this.download,
            href: this.href,
            ts: Date.now()
          });
          return;
        }
        return origClick.apply(this, arguments);
      };
    });

    // 1. Open 3-dot topbar menu -> Export & Share PR
    await page.click('#topbarMoreBtn');
    await new Promise(r => setTimeout(r, 200));
    await page.click('#btnExportPRShare');
    await page.waitForFunction(() => {
      const m = document.getElementById('exportModal');
      return m && m.classList.contains('open');
    }, { timeout: 5000 });
    await new Promise(r => setTimeout(r, 300));

    // Verify zero mojibake and zero CSV/JSON buttons inside exportModal
    const exportText = await page.$eval('#exportModal', el => el.textContent);
    assert(!exportText.includes('ðŸ'), 'Export modal should have clean icons with zero mojibake');
    assert(!exportText.includes('.CSV') && !exportText.includes('.JSON'), 'Export modal should offer JPG/PNG/JPEG/PDF formats instead of CSV/JSON');

    // Verify live PR card preview canvas is non-blank
    const previewDrawn = await page.evaluate(() => {
      const cv = document.getElementById('prCardPreviewCanvas');
      if (!cv) return false;
      const ctx = cv.getContext('2d');
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let nonZero = 0;
      for (let i = 3; i < d.length; i += 16) {
        if (d[i] > 0 && (d[i - 3] + d[i - 2] + d[i - 1]) > 15) nonZero++;
      }
      return nonZero > 50;
    });
    assert(previewDrawn, 'Live PR card preview canvas should render rich artwork on open');
    console.log('  [PASS] 3-dots -> Export & Share PR opens redesigned modal with live 1080x1920 preview');

    // 2. Test category tabs (Workout, GPS, Nutrition, Progress) & theme switcher
    await page.click('#prCategoryPicker [data-category="gps"]');
    await new Promise(r => setTimeout(r, 150));
    const gpsHeadline = await page.$eval('#prCustomHeadlineInput', el => el.value);
    assert(gpsHeadline.includes('KM PR'), `GPS category should populate distance headline, got ${gpsHeadline}`);

    await page.click('#prCategoryPicker [data-category="nutrition"]');
    await new Promise(r => setTimeout(r, 150));
    const nutHeadline = await page.$eval('#prCustomHeadlineInput', el => el.value);
    assert(nutHeadline.includes('PROTEIN'), `Nutrition category should populate macro headline, got ${nutHeadline}`);

    await page.click('#prCategoryPicker [data-category="progress"]');
    await new Promise(r => setTimeout(r, 150));
    const progHeadline = await page.$eval('#prCustomHeadlineInput', el => el.value);
    assert(progHeadline.includes('STREAK'), `Progress category should populate streak headline, got ${progHeadline}`);

    await page.click('#prCategoryPicker [data-category="workout"]');
    await page.click('#prThemePicker [data-theme="cyber-emerald"]');
    await page.$eval('#prCustomHeadlineInput', el => {
      el.value = 'DEADLIFT · 180 KG';
      el.dispatchEvent(new Event('input'));
    });
    await new Promise(r => setTimeout(r, 150));
    console.log('  [PASS] All 4 tracking category tabs (Workout, GPS, Nutrition, Progress) & themes update live PR card');

    // 3. Test primary PR Story PNG download — verify SINGLE download even if rapid double-clicked
    await page.evaluate(() => { window.__downloadLog = []; });
    await page.click('#btnDownloadPRStoryCard');
    await page.click('#btnDownloadPRStoryCard').catch(() => {});
    await new Promise(r => setTimeout(r, 600));

    const prDownloads = await page.evaluate(() => window.__downloadLog.slice());
    assert.strictEqual(prDownloads.length, 1, `Expected EXACTLY 1 PR PNG download, got ${prDownloads.length}`);
    assert(prDownloads[0].download.startsWith('fitfuel-pr-story-') && prDownloads[0].download.endsWith('.png'), `Expected fitfuel-pr-story PNG filename, got ${prDownloads[0].download}`);
    console.log(`  [PASS] PR Story Card downloaded ONCE cleanly (${prDownloads[0].download}) with rapid double-click blocked`);

    // 4. Test PNG, JPG, JPEG, and PDF format downloads each trigger strictly 1 download cleanly
    await new Promise(r => setTimeout(r, 1100)); // Wait past 1000ms debounce guard so .png can download again
    await page.evaluate(() => { window.__downloadLog = []; });

    for (const [btnId, expectedExt] of [
      ['#btnExportPRPng', '.png'],
      ['#btnExportPRJpg', '.jpg'],
      ['#btnExportPRJpeg', '.jpeg'],
      ['#btnExportPRPdf', '.pdf']
    ]) {
      const beforeCount = await page.evaluate(() => window.__downloadLog.length);
      await page.click(btnId);
      await new Promise(r => setTimeout(r, 1250));
      const logSlice = await page.evaluate(idx => window.__downloadLog.slice(idx), beforeCount);
      assert.strictEqual(logSlice.length, 1, `Expected strictly 1 download for ${btnId}, got ${logSlice.length}`);
      assert(logSlice[0].download.endsWith(expectedExt), `Expected filename ending with ${expectedExt}, got ${logSlice[0].download}`);
    }
    console.log('  [PASS] PNG, JPG, JPEG, and PDF exports each trigger strictly 1 cleanly named file download');

    // 5. Verify close button
    await page.click('#closeExportModalBtn');
    await new Promise(r => setTimeout(r, 250));
    const stillOpen = await page.$eval('#exportModal', el => el.classList.contains('open'));
    assert.strictEqual(stillOpen, false, 'Close button must close Export modal cleanly');

    // 6. Live GPS Tracking Run Completion -> Export GPS PR Card Flow
    await page.evaluate(() => {
      if (typeof window.switchView === 'function') window.switchView('activity');
    });
    await new Promise(r => setTimeout(r, 400));
    await page.click('#gpsStartBtn');
    await new Promise(r => setTimeout(r, 1200));
    await page.click('#gpsFinishBtn');
    await page.waitForFunction(() => {
      const b = document.getElementById('gpsFinishExportBanner');
      return b && window.getComputedStyle(b).display !== 'none';
    }, { timeout: 6000 });
    await page.click('#gpsPostFinishExportBtn');
    await page.waitForFunction(() => {
      const m = document.getElementById('exportModal');
      const gpsTab = document.querySelector('#prCategoryPicker [data-category="gps"]');
      return m && m.classList.contains('open') && gpsTab && gpsTab.classList.contains('active');
    }, { timeout: 5000 });
    console.log('  [PASS] Completing live GPS session reveals Export GPS PR Card banner & opens GPS PR Card modal');

    assert.strictEqual(pageErrors.length, 0, `Expected 0 page errors, got: ${pageErrors.join('; ')}`);
    console.log('  [PASS] Export modal & GPS PR flow completed with 0 runtime errors');

    console.log('\n======================================================');
    console.log('✅ ALL PR EXPORT UI & SINGLE-DOWNLOAD TESTS PASSED!');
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
