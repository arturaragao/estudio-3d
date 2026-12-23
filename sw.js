// Abre o Estúdio sem internet. Arquivos do site: sempre a versão da rede; a cópia só entra quando ela falha.
// Bibliotecas do esm.sh têm a versão no endereço, então a cópia guardada vale. A conta e o Google nunca passam por aqui.
const COPIA = 'estudio3d-copia-1';
const daBiblioteca = (u) => u.origin === 'https://esm.sh';
const doSite = (u) => u.origin === location.origin && u.href.startsWith(registration.scope) && !u.searchParams.has('t') && !/\/(api|data|scans)\//.test(u.pathname);

async function guardar(pedido, resposta) {
  if (resposta.ok && resposta.type !== 'opaque') await (await caches.open(COPIA)).put(pedido, resposta.clone());
  return resposta;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('estudio3d-copia-') && k !== COPIA) await caches.delete(k);
  await clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (daBiblioteca(u)) {
    e.respondWith(caches.match(e.request).then((c) => c || fetch(e.request).then((r) => guardar(e.request, r))));
  } else if (doSite(u)) {
    const navega = e.request.mode === 'navigate';
    e.respondWith(fetch(e.request).then((r) => guardar(e.request, r)).catch(async () => (await caches.match(e.request, { ignoreSearch: navega })) || Response.error()));
  }
});

// A primeira visita carrega tudo antes de este arquivo valer: a página manda a lista do que já usou.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.guardar)) return;
  e.waitUntil((async () => {
    const c = await caches.open(COPIA);
    for (const url of e.data.guardar) {
      const u = new URL(url);
      if ((daBiblioteca(u) || doSite(u)) && !(await c.match(url))) await fetch(url).then((r) => guardar(url, r)).catch(() => {});
    }
    // versões antigas do próprio site (?v=) saem quando a nova entra
    const v = e.data.versao;
    for (const p of await c.keys()) { const q = new URL(p.url).searchParams.get('v'); if (v && q && q !== v && p.url.startsWith(registration.scope)) await c.delete(p); }
  })());
});
