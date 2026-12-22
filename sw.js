// Appli disponible hors connexion + vérification des nouveaux événements en arrière-plan (quand Android le permet)
const CACHE = 'tdb-v3';
const FICHIERS = ['./', 'index.html', 'recettes.js', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'tdb-conf').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return; // l'API Google passe toujours par le réseau
  e.respondWith(fetch(e.request).then(r => {
    const copie = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copie)); return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

// Vérification périodique : nouvelles propositions d'événements → notification
self.addEventListener('periodicsync', e => { if (e.tag === 'maj') e.waitUntil(verifier()); });
async function verifier() {
  const c = await caches.open('tdb-conf');
  const r = await c.match('conf'); if (!r) return;
  const conf = await r.json(); if (!conf.url || !conf.cle) return;
  const rep = await fetch(conf.url + (conf.url.includes('?') ? '&' : '?') + 'cle=' + encodeURIComponent(conf.cle));
  const data = await rep.json(); if (data.erreur) return;
  const vus = new Set(conf.vus || []);
  const nouvelles = (data.propositions || []).filter(p => !vus.has(p.id));
  if (!nouvelles.length) return;
  await c.put('conf', new Response(JSON.stringify({ ...conf, vus: [...vus, ...nouvelles.map(p => p.id)] })));
  await self.registration.showNotification(nouvelles.length === 1 ? 'Ajouter à ton agenda ?' : nouvelles.length + ' événements à ajouter', {
    body: nouvelles.slice(0, 3).map(p => '• ' + p.titre).join('\n'), icon: 'icon-192.png', badge: 'icon-192.png', tag: 'props'
  });
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
