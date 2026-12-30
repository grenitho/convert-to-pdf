const CACHE_NAME = 'convert-to-pdf-v12';
const SHARE_CACHE = 'convert-to-pdf-share-v1';

const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/style.css',
    '/manifest.json',
    '/js/app.js',
    '/js/ui.js',
    '/js/history.js',
    '/js/tools.js',
    '/js/organizer.js',
    '/js/security.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME && key !== SHARE_CACHE) {
                        return caches.delete(key);
                    }
                })
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Tangani PWA Share Target POST dari menu Share HP
    if (event.request.method === 'POST' && url.pathname === '/share-target') {
        event.respondWith((async () => {
            try {
                const formData = await event.request.formData();
                const files = formData.getAll('shared_files');
                if (files && files.length > 0) {
                    const cache = await caches.open(SHARE_CACHE);
                    const meta = [];
                    for (let i = 0; i < files.length; i++) {
                        const f = files[i];
                        const key = `/__shared_file_${i}`;
                        await cache.put(key, new Response(f, {
                            headers: {
                                'Content-Type': f.type || 'application/octet-stream',
                                'X-File-Name': encodeURIComponent(f.name || `shared-${i + 1}`)
                            }
                        }));
                        meta.push({ key, name: f.name || `shared-${i + 1}`, type: f.type });
                    }
                    await cache.put('/__shared_meta', new Response(JSON.stringify(meta), {
                        headers: { 'Content-Type': 'application/json' }
                    }));
                }
            } catch (err) {
                console.error('[SW Share Error]:', err);
            }
            return Response.redirect('/?shared=1', 303);
        })());
        return;
    }

    // Lewati endpoint API agar selalu langsung ke server
    if (url.pathname.startsWith('/api/')) {
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then((networkRes) => {
                // Jika server mengembalikan 502/503/504, fallback ke cache jika tersedia
                if (networkRes && networkRes.status >= 500) {
                    return caches.match(event.request).then((cached) => cached || networkRes);
                }
                if (event.request.method === 'GET' && networkRes && networkRes.status === 200 && url.origin === self.location.origin) {
                    const clone = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
                }
                return networkRes;
            })
            .catch(() => caches.match(event.request))
    );
});
