/* const CACHE_NAME = 'product-admin-v1';
const urlsToCache = [
    '/',
    '/index.html',
    '/index.css',
    "https://unpkg.com/@supabase/supabase-js@2",
    '/index.js',
    '/manifest.json'
];

// Install event
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                return cache.addAll(urlsToCache);
            })
    );
});

// Fetch event
self.addEventListener('fetch', event => {
    event.respondWith(
        caches.match(event.request)
            .then(response => {
                // Return cached version or fetch from network
                return response || fetch(event.request);
            }
        )
    );
});

// Activate event
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
}); */

const CACHE_NAME = 'product-admin-v2';
const urlsToCache = [
    '/',
    '/index.html',
    '/index.css',
    "https://unpkg.com/@supabase/supabase-js@2",
    '/index.js',
    '/manifest.json'
];

// Install event
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => {
                return cache.addAll(urlsToCache);
            })
    );
});

// Fetch event with network-first strategy for API calls, cache-first for static assets
self.addEventListener('fetch', event => {
    // Skip non-GET requests
    if (event.request.method !== 'GET') return;

    // Check if this is an API request to Supabase
    if (event.request.url.includes('supabase.co')) {
        // Network-first strategy for API calls
        event.respondWith(
            fetch(event.request)
                .then(response => {
                    // If the request succeeds, return it
                    return response;
                })
                .catch(error => {
                    // If network fails, the app will handle offline functionality
                    // We don't cache API responses as the app handles offline data
                    return new Response(JSON.stringify({ 
                        error: 'Network error', 
                        offline: true 
                    }), {
                        status: 408,
                        headers: { 'Content-Type': 'application/json' }
                    });
                })
        );
    } else {
        // Cache-first strategy for static assets
        event.respondWith(
            caches.match(event.request)
                .then(response => {
                    // Return cached version or fetch from network
                    return response || fetch(event.request);
                })
        );
    }
});

// Activate event
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});

// Background sync for offline actions (if supported)
self.addEventListener('sync', event => {
    if (event.tag === 'background-sync') {
        event.waitUntil(
            // This would trigger when the browser detects network connectivity
            // console.log('Background sync triggered - app will handle synchronization')
        );
    }
});