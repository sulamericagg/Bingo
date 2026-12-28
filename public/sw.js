// Jogar offline na versão web (PWA) + avisos de convite (docs/CONTA.md)
const CACHE = 'bloop-orbit-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      // versões antigas guardavam respostas da API (amigos, correio): dado de jogador não fica em cache
      const c = await caches.open(CACHE);
      for (const r of await c.keys()) if (new URL(r.url).pathname.startsWith('/api/')) await c.delete(r);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.searchParams.has('ligar')) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      try {
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      } catch {
        return (await c.match(req)) || Response.error();
      }
    }),
  );
});

// o servidor só manda frase pronta + apelido; aqui só mostramos
self.addEventListener('push', (e) => {
  let d = {};
  try {
    d = e.data.json();
  } catch {
    /* vazio */
  }
  e.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window' });
      // jogo aberto na frente: o sininho de dentro já avisa (o Safari exige mostrar sempre)
      const safari = !('Chrome' in self) && /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
      if (!safari && wins.some((w) => w.focused && w.visibilityState === 'visible')) return;
      await self.registration.showNotification(String(d.t || 'Bloop World'), { body: String(d.b || ''), icon: './icon.png', badge: './icon.png', tag: 'convite', renotify: true, data: { u: String(d.u || './') } });
    })(),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const u = new URL((e.notification.data && e.notification.data.u) || './', self.registration.scope);
  if (u.origin !== location.origin) return;
  e.waitUntil(
    (async () => {
      const w = (await self.clients.matchAll({ type: 'window' }))[0];
      if (!w) return self.clients.openWindow(u.href);
      await w.focus();
      if (u.search) await w.navigate(u.href).catch(() => {});
    })(),
  );
});
