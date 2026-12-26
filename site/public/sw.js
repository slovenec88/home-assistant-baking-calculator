// Install HTML and scripts as a single version. An open bake keeps its current
// worker until the last tab closes, including when a new release is available.
const CACHE = "bake-v29";
const SHELL = [
  "/", "/privacy/", "/app.js", "/languages.js", "/qr.js", "/recipes.js", "/method.js", "/method/fold.mp4", "/method/poke.mp4", "/method/stretch.mp4", "/manifest.webmanifest",
  "/fonts/atkinson-hyperlegible-next-latin.woff2", "/fonts/atkinson-hyperlegible-next-latin-ext.woff2",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"
];

self.addEventListener("install", e => {
  const requests=SHELL.map(path=>new Request(path,{cache:"reload"}));
  e.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(requests)));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>/^bake-v[0-9]+$/.test(key) && key!==CACHE)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req=e.request, url=new URL(req.url);
  if(req.method!=="GET" || url.origin!==self.location.origin || !SHELL.includes(url.pathname))return;
  // Language and shared-recipe parameters are interpreted by the client.
  e.respondWith(caches.open(CACHE).then(cache=>cache.match(url.pathname)).then(hit=>hit || fetch(req)));
});
