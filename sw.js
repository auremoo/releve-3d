/* Relevé 3D — service worker : rend l'appli utilisable hors ligne (GitHub Pages ou tout hébergement https).
   - Pages et fichiers du site : réseau d'abord (une mise en ligne est visible tout de suite), cache si le réseau
     est absent ou trop lent.
   - three.js sur jsDelivr : adresses versionnées, donc immuables → cache d'abord.
   - Polices Google : cache d'abord, rafraîchi en arrière-plan.
   Les projets et les photos ne passent pas par ici : ils sont dans IndexedDB.
   Changer CACHE vide l'ancien cache à l'activation (à faire si la liste CDN ci-dessous change). */
const CACHE = "releve3d-v1";
const SHELL = ["./", "index.html", "favicon.svg", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "manifest.webmanifest"];
const CDN = [
  "https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js",
  "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/exporters/GLTFExporter.js",
  "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/environments/RoomEnvironment.js"
];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const NET_TIMEOUT = 3500; // au-delà, on sert le cache : sur un chantier, le réseau est souvent présent mais inutilisable

const cachable = r => r && (r.ok || r.type === "opaque");
async function put(req, res){ if (cachable(res)) { const c = await caches.open(CACHE); await c.put(req, res.clone()); } return res; }

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Un fichier manquant ne doit pas empêcher l'installation : il sera mis en cache à sa première lecture.
    await Promise.allSettled([...SHELL.map(u => c.add(new Request(u, {cache:"reload"}))), ...CDN.map(u => c.add(new Request(u, {mode:"cors"})))]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(k => k.startsWith("releve3d-") && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function networkFirst(req){
  const cached = await caches.match(req, {ignoreSearch: req.mode === "navigate"});
  const net = fetch(req).then(r => put(req, r));
  if (!cached) return net;
  net.catch(() => {}); // la requête continue en arrière-plan pour rafraîchir le cache
  return Promise.race([net, new Promise(res => setTimeout(() => res(cached), NET_TIMEOUT))]).catch(() => cached);
}
async function cacheFirst(req, refresh){
  const cached = await caches.match(req);
  if (cached){ if (refresh) fetch(req).then(r => put(req, r)).catch(() => {}); return cached; }
  return put(req, await fetch(req));
}

// À la première installation, la page a déjà chargé ses polices sans passer par ici. Elle envoie l'adresse de sa
// feuille Google Fonts : on la met en cache, ainsi que les fichiers de police qu'elle désigne (alphabets latins
// seulement), pour que la typographie soit là dès la première ouverture sans réseau.
async function cacheFonts(cssUrl){
  if (new URL(cssUrl).hostname !== "fonts.googleapis.com") return;
  const c = await caches.open(CACHE), res = await fetch(new Request(cssUrl, {mode:"cors"}));
  if (!res.ok) return;
  const css = await res.clone().text(); await c.put(cssUrl, res);
  const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{[^}]*?url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)];
  const urls = blocks.length ? blocks.filter(m => /^latin/.test(m[1])).map(m => m[2]) : [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]);
  await Promise.allSettled([...new Set(urls)].map(u => c.add(new Request(u, {mode:"cors"}))));
}
self.addEventListener("message", e => {
  const d = e.data;
  if (d && d.type === "fonts" && typeof d.url === "string") e.waitUntil(cacheFonts(d.url).catch(() => {}));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return; // envoi DataSafe, etc. : jamais intercepté
  const url = new URL(req.url);
  if (url.origin === self.location.origin) e.respondWith(networkFirst(req));
  else if (url.hostname === "cdn.jsdelivr.net") e.respondWith(cacheFirst(req, false));
  else if (FONT_HOSTS.includes(url.hostname)) e.respondWith(cacheFirst(req, url.hostname === "fonts.googleapis.com"));
});
