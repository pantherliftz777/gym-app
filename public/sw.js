/* FitFuel Service Worker v8.1.0 — Offline Gym Mode with Cache-Busting & Immediate Invalidation */
const CACHE_NAME = 'fitfuel-cache-v9.0.0-production';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/styles.css',
  '/dashboard-styles.css',
  '/fitfuel.js',
  '/api.js',
  '/data.js',
  '/algo.js',
  '/motion.min.js',
  '/manifest.json',
  '/features.html',
  '/features.css',
  '/features.js',
  '/shared/featureStatus.js',
  '/shared/betaAccess.js',
  '/shared/nutritionAdvisor.js',
  '/images/fitfuel-ai-logo.svg',
  '/images/fitfuel-bot-round.png',
  '/images/fitfuel-coach-avatar.png',
  '/modules/exercise-equipment-engine.js',
  '/modules/beta-manager.js',
  '/modules/pwa-sync.js',
  '/modules/voice-coach.js',
  '/modules/gym-planner.js',
  '/modules/barcode-scanner.js',
  '/modules/jspdf.umd.min.js',
  '/modules/qrcode.min.js',
  '/modules/recipe-studio.js',
  '/modules/social-card.js',
  '/modules/mediapipe-posture.js',
  '/modules/hero-carousel.js',
  '/modules/persona-switcher.js',
  '/modules/landing-controller.js',
  '/assets/hero-carousel/hero-01.png',
  '/assets/hero-carousel/hero-02.png',
  '/assets/hero-carousel/hero-03.png',
  '/assets/hero-carousel/hero-04.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        console.warn('[FitFuel SW] Non-critical asset cache skip:', err);
      });
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.log('[FitFuel SW] Deleting obsolete cache:', k);
          return caches.delete(k);
        })
      );
    }).then(() => caches.open(CACHE_NAME)).then(cache => {
      return cache.keys().then(requests => Promise.all(
        requests
          .filter(r => r.url.includes('?v=8.') || r.url.includes('?v=9.2.') || r.url.includes('?v=9.3.') || r.url.includes('?v=9.4.') || r.url.includes('?v=9.5.') || r.url.includes('?v=9.6.') || r.url.includes('?v=9.7.') || r.url.includes('?v=9.8.') || r.url.includes('fitfuel.js') || r.url.includes('api.js') || r.url.includes('social-card.js'))
          .map(r => cache.delete(r))
      ));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.action === 'skipWaiting') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // Skip non-GET and chrome-extension/external API requests
  if (req.method !== 'GET') return;
  
  // For API endpoints, use network-first strategy
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req).catch(() => {
        return new Response(JSON.stringify({ offline: true, error: 'Offline mode active. Changes queued locally.' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  // For HTML documents and navigation requests: NETWORK-FIRST to guarantee immediate visibility of new updates
  const isDocumentReq = req.mode === 'navigate' || req.destination === 'document' || 
    (req.headers.get('accept') && req.headers.get('accept').includes('text/html'));

  if (isDocumentReq) {
    event.respondWith(
      fetch(req).then(networkResponse => {
        if (networkResponse && networkResponse.status === 200) {
          const resClone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
        }
        return networkResponse;
      }).catch(() => {
        return caches.match(req).then(cached => cached || caches.match('/index.html'));
      })
    );
    return;
  }

  // For versioned assets (?v=), always fetch network-first so hotfixes apply immediately
  if (url.searchParams.has('v')) {
    event.respondWith(
      fetch(req).then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const resClone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
        }
        return networkResponse;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // For unversioned static assets: stale-while-revalidate
  event.respondWith(
    caches.match(req).then(cached => {
      const fetchPromise = fetch(req).then(networkResponse => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const resClone = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, resClone));
        }
        return networkResponse;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
