// Offline cache for RT Sniper. The app always opens from this cache. A new
// version arrives as a new sw.js: it downloads every file fresh (past the
// browser's and GitHub's caches), checks the page really is the new one,
// and only then takes over. If anything is missing it keeps the old version
// and tries again next time.
const VER = '473af74da3';
const V = 'rt-sniper-' + VER;
const FONTS = 'rt-sniper-fonts';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap';
const FILES = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.png'];
const fresh = u => fetch(u + '?v=' + VER, { cache: 'reload' }).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return r; });

// Save the two Google fonts (Latin set only) so the app looks the same with no signal.
async function cacheFonts() {
  try {
    const c = await caches.open(FONTS);
    if (await c.match(FONT_CSS, { ignoreVary: true })) return;
    const res = await fetch(FONT_CSS);
    if (!res.ok) return;
    const css = await res.clone().text();
    const urls = css.split('/* ').filter(b => b.startsWith('latin */'))
      .map(b => (b.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/) || [])[1]).filter(Boolean);
    await Promise.all(urls.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok ? c.put(u, r) : null).catch(() => {})));
    await c.put(FONT_CSS, res);
  } catch (e) {}
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    const page = await fresh('index.html');
    if (!(await page.clone().text()).includes(VER)) throw new Error('page not updated yet');
    await c.put('index.html', page);
    await Promise.all(FILES.map(async u => c.put(u, await fresh(u))));
    await cacheFonts();
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== V && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    const key = r.mode === 'navigate' ? 'index.html' : r;
    e.respondWith(caches.open(V).then(c => c.match(key, { ignoreSearch: true })).then(hit => hit || fetch(r)));
    return;
  }
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(r.url, { ignoreVary: true }).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r.url, res.clone()); return res; }))));
  }
});
