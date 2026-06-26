const CACHE_NAME = 'fieldtrack-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/script.js',
  '/manifest.json',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/lucide@latest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(names => {
      return Promise.all(
        names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) {
        // Update cache in background
        fetch(event.request).then(response => {
          if (response.ok) {
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, response));
          }
        }).catch(() => {});
        return cached;
      }
      
      return fetch(event.request).then(response => {
        if (!response || response.status !== 200) return response;
        
        const responseClone = response.clone();
        caches.open(CACHE_NAME).then(cache => {
          if (event.request.url.includes('tile.openstreetmap') || 
              event.request.url.includes('unpkg.com') ||
              event.request.url.includes('cdn.tailwindcss.com') ||
              event.request.url.includes('fonts.googleapis') ||
              event.request.url.includes('fonts.gstatic')) {
            cache.put(event.request, responseClone);
          }
        });
        
        return response;
      }).catch(() => {
        // Return cached tile if offline (for maps)
        return caches.match(event.request).then(c => c || new Response('Offline', { status: 503 }));
      });
    })
  );
});