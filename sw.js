// Service worker: deixa o app instalável e abre o "casco" mesmo com internet ruim.
// Nunca guarda chamadas ao Supabase nem dados de usuários: só arquivos estáticos do próprio site.
const CACHE = 'rpgtable-shell-v1';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/app.js', 'js/auth.js', 'js/config.js', 'js/navigation.js',
  'js/supabase.js', 'js/table.js', 'js/ui.js', 'js/util.js',
  'manifest.webmanifest',
  'assets/icons/favicon.svg', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Rede primeiro (sempre a versão mais nova); se falhar, usa o que está guardado.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});
