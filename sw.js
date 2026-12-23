// Abre o Estúdio sem internet. Com internet, tudo do site vem sempre da rede, conferido com o servidor.
// Cada versão tem a própria cópia, que só vale depois de completa: sem internet abre a mais nova completa e nunca
// mistura o index de uma versão com os módulos de outra. A conta e o Google nunca passam por aqui.
// Emergência: "sw": "desligar" no version.json apaga as cópias e desinstala este arquivo.
const PREFIXO = 'estudio3d-copia-'; // o domínio tem outros apps: só se mexe no que começa assim
const BIBLIOTECAS = `${PREFIXO}libs`;
const MOVEIS = `${PREFIXO}moveis`; // modelos .glb: guardados um a um, conforme o uso (todos juntos são 22 MB)
const RAIZ = registration.scope;
const PRONTA = `${RAIZ}__copia-pronta`;
const nomeDa = (versao) => `${PREFIXO}v${versao}`;
const daCopia = new Map(); // abas abertas sem internet -> cópia de onde vieram: os módulos saem da mesma
let desligado = false;
let montando = Promise.resolve();

const daBiblioteca = (u) => u.origin === 'https://esm.sh';
const doSite = (u) => u.origin === location.origin && u.href.startsWith(RAIZ) && !u.searchParams.has('t') && !/\/(api|data|scans)\//.test(u.pathname);
const ehMovel = (u) => u.pathname.endsWith('.glb');
const ehIndex = (u) => [RAIZ, `${RAIZ}index.html`].includes(u.origin + u.pathname);
const daRede = (pedido) => fetch(pedido, { cache: 'no-cache' });

/** Guardar é sempre um extra: cota cheia ou defeito no cache nunca estraga a resposta que veio da rede. */
async function guardar(nome, chave, resposta) {
  try {
    await (await caches.open(nome)).put(chave, resposta);
    return true;
  } catch {
    return false;
  }
}
async function procurar(nome, chave) {
  try {
    return await (await caches.open(nome)).match(chave);
  } catch {
    return undefined;
  }
}

/** Cópias completas, da mais nova para a mais antiga. */
async function completas() {
  const nomes = (await caches.keys().catch(() => [])).filter((n) => n.startsWith(`${PREFIXO}v`));
  const boas = [];
  for (const n of nomes) if (await procurar(n, PRONTA)) boas.push(n);
  return boas.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
}

/** Marca de emergência no version.json, lida sempre direto do servidor. */
async function conferirDesligar() {
  try {
    const r = await fetch(`${RAIZ}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok || (await r.json()).sw !== 'desligar') return;
  } catch {
    return; // sem internet: segue como está
  }
  desligado = true;
  for (const n of await caches.keys()) if (n.startsWith(PREFIXO)) await caches.delete(n);
  await registration.unregister();
}

async function abrirPagina(e, u) {
  try {
    const r = await daRede(u.origin + u.pathname); // sem a query: uma página só, seja qual for o endereço usado
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
  } catch {
    const [nome] = await completas();
    const r = nome && await procurar(nome, RAIZ);
    if (!r) return Response.error();
    if (e.resultingClientId) daCopia.set(e.resultingClientId, nome);
    return new Response(r.body, { status: 200, headers: r.headers });
  }
}

async function abrirArquivo(e, u) {
  const daAba = daCopia.get(e.clientId);
  const guardado = daAba && await procurar(daAba, e.request.url);
  if (guardado) return guardado;
  try {
    return await daRede(e.request);
  } catch {
    const boas = await completas();
    const v = u.searchParams.get('v');
    const nome = daAba || (v ? boas.find((n) => n === nomeDa(v)) : boas[0]);
    return (nome && await procurar(nome, e.request.url)) || Response.error();
  }
}

async function abrirMovel(e) {
  try {
    const r = await daRede(e.request);
    if (r.status === 200) e.waitUntil(guardar(MOVEIS, e.request.url, r.clone()));
    return r;
  } catch {
    return (await procurar(MOVEIS, e.request.url)) || Response.error();
  }
}

async function abrirBiblioteca(e) {
  const g = await procurar(BIBLIOTECAS, e.request.url);
  if (g) return g;
  const r = await fetch(e.request);
  if (r.ok && r.type !== 'opaque') e.waitUntil(guardar(BIBLIOTECAS, e.request.url, r.clone()));
  return r;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  await clients.claim();
  await conferirDesligar();
})()));

self.addEventListener('fetch', (e) => {
  if (desligado || e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (daBiblioteca(u)) e.respondWith(abrirBiblioteca(e));
  else if (e.request.mode === 'navigate') {
    if (!ehIndex(u)) return;
    e.respondWith(abrirPagina(e, u));
    e.waitUntil(conferirDesligar());
  } else if (doSite(u)) e.respondWith(ehMovel(u) ? abrirMovel(e) : abrirArquivo(e, u));
});

/** Monta a cópia inteira de uma versão. Qualquer falha deixa a cópia anterior valendo. */
async function montar(versao, usados) {
  const nome = nomeDa(versao);
  const pronta = await procurar(nome, PRONTA);
  if (!pronta) await caches.delete(nome);
  try {
    const c = await caches.open(nome);
    const fila = usados.filter((x) => URL.canParse(x));
    if (!pronta) {
      const r = await daRede(RAIZ);
      const html = r.ok ? await r.clone().text() : '';
      if (!html.includes(`src/app.js?v=${versao}"`)) throw new Error('o site já está em outra versão');
      await c.put(RAIZ, r);
      for (const [, x] of html.matchAll(/(?:src|href)="([^"#]+)"/g)) fila.push(new URL(x, RAIZ).href);
    }
    const vistos = new Set();
    const levar = async (url) => {
      const u = new URL(url);
      if (vistos.has(url) || (doSite(u) && ehIndex(u))) return;
      vistos.add(url);
      if (daBiblioteca(u)) {
        if (await procurar(BIBLIOTECAS, url)) return;
        const r = await fetch(url);
        if (!r.ok || !await guardar(BIBLIOTECAS, url, r)) throw new Error(`faltou ${url}`);
        return;
      }
      if (doSite(u) && ehMovel(u)) { // usado antes de este arquivo assumir a página; se falhar, a cópia do site vale igual
        if (await procurar(MOVEIS, url)) return;
        const r = await daRede(url).catch(() => null);
        if (r?.ok) await guardar(MOVEIS, url, r);
        return;
      }
      const v = u.searchParams.get('v');
      if (!doSite(u) || (v && v !== versao)) return;
      let r = await c.match(url);
      if (!r) {
        r = await daRede(url);
        if (!r.ok) throw new Error(`faltou ${url}`);
        await c.put(url, r.clone());
      }
      // Os módulos que este importa também entram, mesmo que a página ainda não os tenha usado.
      if (u.pathname.endsWith('.js')) {
        await Promise.all([...(await r.text()).matchAll(/['"](\.{1,2}\/[^'"\s]+\.js\?v=[^'"\s]+)['"]/g)].map(([, x]) => levar(new URL(x, url).href)));
      }
      // As fontes do CSS entram mesmo que o texto que as usa ainda não tenha aparecido.
      if (u.pathname.endsWith('.css')) {
        await Promise.all([...(await r.text()).matchAll(/url\(['"]?([^'")\s]+\.(?:ttf|woff2?))['"]?\)/g)].map(([, x]) => levar(new URL(x, url).href)));
      }
    };
    await Promise.all(fila.map(levar));
    // Se o site mudou no meio do caminho, a cópia pode ter arquivos das duas versões: não vale.
    const agora = await (await fetch(`${RAIZ}version.json?t=${Date.now()}`, { cache: 'no-store' })).json();
    if (agora.version !== versao) throw new Error('o site mudou durante a cópia');
    if (!pronta) await c.put(PRONTA, new Response(versao));
    for (const n of await caches.keys()) if (n.startsWith(PREFIXO) && ![nome, BIBLIOTECAS, MOVEIS].includes(n)) await caches.delete(n);
  } catch {
    if (!pronta) await caches.delete(nome).catch(() => {});
  }
}

// A página manda a versão aberta e a lista do que usou, depois de carregar.
self.addEventListener('message', (e) => {
  const { versao, guardar: usados } = e.data || {};
  if (desligado || !/^\d+\.\d+\.\d+$/.test(versao || '') || !Array.isArray(usados)) return;
  montando = montando.then(() => montar(versao, usados)).catch(() => {});
  e.waitUntil(montando);
});
