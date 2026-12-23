// nuvem.js — projetos do Estúdio 3D salvos na conta Google do dono (servidor próprio no Cloudflare).
// Login: Google Identity Services (token OAuth de ~1 h, só no navegador). O servidor confere o token.
// O e-mail autorizado não aparece no código: só o hash SHA-256 com sal.
// As funções puras (sem rede nem DOM) ficam no topo e são testadas em tests/nuvem.test.mjs.

export const API_PADRAO = 'https://estudio-api.artur123452010.workers.dev';
export const CLIENT_ID = '52135680165-osm3mvv6adf2id28e67u5s67rs1kf6js.apps.googleusercontent.com';
export const ESCOPO = 'openid email profile';
export const SAL_AUTH = 'dieta-auth-v1:';
export const HASH_AUTORIZADO = '8da5de73979aaf963331499e86f5f2d6bac40cd119791c38e0a59302a42ad676';
export const INTERVALO_VERSAO_MS = 20000;
export const ESPERA_SUBIDA_MS = 3000;
export const NOME_SCAN = 'scan.json';
export const LIMITE_SCAN = 24 * 1024 * 1024;

const CHAVE_SESSAO = 'estudio3d_nuvem_sessao';
const CHAVE_TOKEN = 'estudio3d_nuvem_token';
const CHAVE_ULTIMO = 'estudio3d_nuvem_ultimo';
const DURACAO_TOKEN_MS = 55 * 60000; // o Google dá ~1 h; guardamos um pouco menos

// ---------- Puras ----------

/** Junta a base do servidor com partes do caminho, cada uma codificada (nome de arquivo com espaço etc.). */
export function montarUrl(base, ...partes) {
  const b = String(base || '').replace(/\/+$/, '');
  return [b, ...partes.map((p) => encodeURIComponent(String(p)))].join('/');
}

/** Content-Type pelo nome do arquivo. */
export function tipoArquivo(nome) {
  const n = String(nome).toLowerCase();
  if (n.endsWith('.json')) return 'application/json';
  if (/\.jpe?g$/.test(n)) return 'image/jpeg';
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.glb')) return 'model/gltf-binary';
  return 'application/octet-stream';
}

/** Normaliza a resposta de GET /projetos; descarta itens sem id. Projetos mais recentes primeiro. */
export function parseProjetos(json) {
  const obj = json && typeof json === 'object' ? json : {};
  const lista = Array.isArray(obj.projetos) ? obj.projetos : [];
  const projetos = lista
    .filter((p) => p && typeof p === 'object' && p.id)
    .map((p) => ({
      id: String(p.id),
      nome: String(p.nome || p.id),
      tipo: String(p.tipo || ''),
      em: Number(p.em) || Date.parse(p.em) || 0,
      arquivos: (Array.isArray(p.arquivos) ? p.arquivos : [])
        .filter((a) => a && a.nome)
        .map((a) => ({
          nome: String(a.nome),
          tamanho: Number(a.tamanho) || 0,
          tipo: String(a.tipo || tipoArquivo(a.nome)),
          em: Number(a.em) || Date.parse(a.em) || 0,
          sha: String(a.sha || ''),
        })),
    }))
    .sort((a, b) => b.em - a.em);
  return { v: obj.v ?? null, projetos };
}

/**
 * Quais arquivos baixar: os remotos cujo sha difere do guardado no aparelho.
 * locais: { nome: sha }; remotos: [{ nome, sha }]; nomes (opcional): só estes interessam.
 */
export function arquivosMudados(locais, remotos, nomes = null) {
  const loc = locais || {};
  return (remotos || [])
    .filter((a) => (!nomes || nomes.includes(a.nome)) && (!a.sha || loc[a.nome] !== a.sha))
    .map((a) => a.nome);
}

/** Projeto de sítio a abrir sozinho: o último aberto (se ainda existe), senão o do tipo sítio. Tipo planta não é sítio. */
export function escolherProjeto(projetos, ultimoId = null) {
  const lista = (projetos || []).filter((p) => p.tipo !== 'planta');
  return lista.find((p) => p.id === ultimoId) || lista.find((p) => p.tipo === 'sitio') || null;
}

/** Nomes dos 3 arquivos do sítio dentro do projeto (usa os nomes citados no terreno.json se existirem). */
export function arquivosDoSitio(arquivos, meta = null) {
  const nomes = (arquivos || []).map((a) => a.nome);
  const tem = (n) => (n && nomes.includes(n) ? n : null);
  return {
    terreno: tem('terreno.json'),
    orto: tem(meta?.orto?.arquivo) || tem('orto.jpg') || nomes.find((n) => /\.(jpe?g|png)$/i.test(n)) || null,
    planta: tem(meta?.planta?.arquivo) || tem('casa.json'),
  };
}

/** Versões da planta do sítio no mesmo projeto: versao-<id>.json. */
export const ehVersao = (nome) => /^versao-[a-z0-9-]{1,40}\.json$/i.test(nome);

/** Nome curto da versão para o botão: `curto` ou o começo do nome da planta; senão o id do arquivo. */
export function nomeVersao(texto, arquivo) {
  const id = arquivo.replace(/^versao-|\.json$/gi, '');
  try {
    const d = JSON.parse(texto);
    const nome = String(d.curto || d.name || '').split(/\s*[·—:(|]\s*|\s+-\s+/)[0].trim();
    return nome && nome.length <= 24 ? nome : id;
  } catch {
    return id;
  }
}

/** Lê o scan.json ({ versao: 1, nome, arquivo, encaixe }); devolve null se não servir. */
export function validarScan(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (d?.versao !== 1 || !/^[^/\\]+\.(spz|ply|splat|ksplat|sog)$/i.test(d.arquivo || '')) return null;
  const n = (v, padrao) => (Number.isFinite(v) ? v : padrao);
  const e = d.encaixe || {};
  return {
    nome: String(d.nome || 'Casa'),
    arquivo: d.arquivo,
    encaixe: { x: n(e.x, 0), y: n(e.y, 0), z: n(e.z, 0), rot: n(e.rot, 0), scale: e.scale > 0 ? n(e.scale, 1) : 1 },
  };
}

/**
 * O que fazer com o scan do projeto. remotos: [{ nome, sha }]; guardado: { shaJson, arquivo, sha } | null.
 * 'baixar' (novo ou mudou), 'manter' (o guardado serve), 'apagar' (saiu do projeto) ou 'nada'.
 */
export function decidirScan(remotos, guardado) {
  const sha = (nome) => (remotos || []).find((a) => a.nome === nome)?.sha;
  if (sha(NOME_SCAN) === undefined) return guardado ? 'apagar' : 'nada';
  const igual = guardado && guardado.shaJson && guardado.shaJson === sha(NOME_SCAN) && guardado.sha === sha(guardado.arquivo);
  return igual ? 'manter' : 'baixar';
}

/** Token guardado ainda serve (com 1 min de folga)? */
export function tokenValido(tok, agora = Date.now()) {
  return Boolean(tok && tok.t && Number(tok.exp) > agora + 60000);
}

/** "agora", "há 5 min", "há 3 h", "ontem" ou a data. */
export function quandoFoi(em, agora = Date.now()) {
  if (!em) return '—';
  const s = Math.max(0, (agora - em) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 172800) return 'ontem';
  return new Date(em).toLocaleDateString('pt-BR');
}

/** SHA-256 hexadecimal de (sal + e-mail minúsculo). */
export async function hashEmail(email, subtle = globalThis.crypto?.subtle) {
  const norm = String(email || '').trim().toLowerCase();
  if (!norm) return '';
  const buf = await subtle.digest('SHA-256', new TextEncoder().encode(SAL_AUTH + norm));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Erro com código: 'rede' (servidor fora/CORS), 'auth' (token recusado), 'servidor' (HTTP de erro). */
export class ErroNuvem extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.codigo = codigo;
  }
}

// ---------- Google Identity Services (só no navegador) ----------

let gisCarregando = null;
/** Carrega o script do Google antes do toque (o popup só abre se o pedido sair dentro do toque). */
export function prepararLogin() {
  return carregarGIS();
}
function carregarGIS() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve();
  return (gisCarregando ||= new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = ok;
    s.onerror = () => {
      gisCarregando = null;
      erro(new ErroNuvem('rede', 'Não foi possível carregar o login do Google (sem internet?).'));
    };
    document.head.appendChild(s);
  }));
}

/** Pede um token ao Google. prompt '' = sem janela de escolha (renovação); precisa de um toque. */
async function tokenGoogle({ prompt, hint }) {
  await carregarGIS();
  return new Promise((resolve, reject) => {
    const cli = globalThis.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: ESCOPO,
      ...(hint ? { hint } : {}),
      callback: (r) => {
        if (r?.error || !r?.access_token) reject(new ErroNuvem('auth', r?.error_description || 'Login cancelado.'));
        else resolve({ t: r.access_token, exp: Date.now() + Math.min(DURACAO_TOKEN_MS, (Number(r.expires_in) || 3600) * 1000 - 60000) });
      },
      error_callback: () => reject(new ErroNuvem('auth', 'Login do Google cancelado ou bloqueado.')),
    });
    cli.requestAccessToken({ prompt });
  });
}

/** Espera antes de tentar de novo um envio que falhou `falhas` vezes: 30 s, 1, 2 e 5 min. */
export const esperaReenvio = (falhas) => [30000, 60000, 120000, 300000][Math.min(Math.max(falhas, 1), 4) - 1];
/** Prazo de uma gravação conforme o tamanho (conta internet a partir de 20 KB/s), para não abortar envio lento. */
export const limiteEnvio = (corpo) => 120000 + Math.ceil((corpo?.size ?? corpo?.length ?? 0) / 20);

// ---------- Fila de gravação ----------
// O servidor reescreve um índice único a cada gravação: neste aparelho, Sítio e apartamento gravam um de cada vez.

let filaGravacao = Promise.resolve();
function emFilaDeGravacao(fn) {
  const rodar = () => (globalThis.navigator?.locks ? globalThis.navigator.locks.request('estudio3d_gravacao', fn) : fn());
  const r = filaGravacao.then(rodar, rodar);
  filaGravacao = r.catch(() => {});
  return r;
}

// ---------- Cliente ----------

/**
 * Cliente da nuvem. Tudo injetável para teste: fetch, armazenamento (tipo localStorage),
 * pedirToken({prompt, hint}) → {t, exp} e agora().
 */
export function criarNuvem({
  base = API_PADRAO,
  fetch: f = globalThis.fetch?.bind(globalThis),
  armazenamento = globalThis.localStorage,
  pedirToken = tokenGoogle,
  agora = () => Date.now(),
} = {}) {
  const ler = (k) => {
    try { return JSON.parse(armazenamento?.getItem(k) || 'null'); } catch { return null; }
  };
  const gravar = (k, v) => {
    try {
      if (v == null) armazenamento?.removeItem(k);
      else armazenamento?.setItem(k, JSON.stringify(v));
    } catch { /* cota cheia ou modo privado */ }
  };
  let ultimaVersao = null;

  const sessao = () => {
    const s = ler(CHAVE_SESSAO);
    return s && s.hash === HASH_AUTORIZADO ? s : null;
  };
  const token = () => {
    const t = ler(CHAVE_TOKEN);
    return tokenValido(t, agora()) ? t.t : null;
  };

  /** Login com escolha de conta (precisa de um toque). Recusa qualquer conta que não seja a autorizada. */
  async function entrar() {
    const tok = await pedirToken({ prompt: 'select_account' });
    let info;
    try {
      const r = await f('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${tok.t}` } });
      if (!r.ok) throw new Error(String(r.status));
      info = await r.json();
    } catch {
      throw new ErroNuvem('auth', 'Não foi possível conferir sua conta Google.');
    }
    const email = String(info?.email || '').trim().toLowerCase();
    if (!info?.email_verified || !email) throw new ErroNuvem('auth', 'E-mail Google não verificado.');
    const hash = await hashEmail(email);
    if (hash !== HASH_AUTORIZADO) throw new ErroNuvem('auth', 'Esta conta Google não tem acesso ao Estúdio.');
    const s = {
      hash,
      dica: email, // só neste aparelho; ajuda o Google a renovar sem perguntar a conta
      nome: String(info.given_name || info.name || 'Conta').slice(0, 60),
      foto: typeof info.picture === 'string' && info.picture.startsWith('https://') ? info.picture : '',
      em: agora(),
    };
    gravar(CHAVE_SESSAO, s);
    gravar(CHAVE_TOKEN, tok);
    return s;
  }

  function sair() {
    gravar(CHAVE_SESSAO, null);
    gravar(CHAVE_TOKEN, null);
    ultimaVersao = null;
  }

  /** Renova o token sem janela de conta. Chamar dentro de um toque (o Google abre e fecha um popup). */
  async function renovar() {
    const s = sessao();
    if (!s) throw new ErroNuvem('auth', 'Entre com o Google primeiro.');
    const tok = await pedirToken({ prompt: '', hint: s.dica });
    gravar(CHAVE_TOKEN, tok);
    return tok.t;
  }

  async function pedir(caminho, { metodo = 'GET', corpo, tipo, autenticar = true } = {}) {
    const headers = {};
    if (autenticar) {
      const t = token();
      if (!t) throw new ErroNuvem('auth', 'Sessão vencida. Toque para reconectar.');
      headers.Authorization = `Bearer ${t}`;
    }
    if (tipo) headers['Content-Type'] = tipo;
    let r;
    // logo após uma gravação o servidor pode responder 503 "propagando" por ~1 min: leituras tentam de novo
    for (let tentativa = 0; ; tentativa++) {
      try {
        // gravação presa não pode segurar a fila para sempre
        const signal = metodo === 'GET' ? undefined : globalThis.AbortSignal?.timeout?.(limiteEnvio(corpo));
        r = await f(montarUrl(base, ...caminho), { method: metodo, headers, body: corpo, signal });
      } catch {
        throw new ErroNuvem('rede', 'Nuvem indisponível agora');
      }
      if (r.status !== 503 || metodo !== 'GET' || tentativa >= 6) break;
      await new Promise((ok) => setTimeout(ok, 10000));
    }
    if (r.status === 401 || r.status === 403) {
      gravar(CHAVE_TOKEN, null);
      throw new ErroNuvem('auth', 'Sessão vencida. Toque para reconectar.');
    }
    if (!r.ok) throw new ErroNuvem('servidor', `Nuvem respondeu ${r.status}`);
    return r;
  }
  const json = async (r) => {
    try { return await r.json(); } catch { throw new ErroNuvem('servidor', 'Resposta inválida da nuvem'); }
  };

  async function listar() {
    const res = parseProjetos(await json(await pedir(['projetos'])));
    if (res.v != null) ultimaVersao = res.v;
    return res;
  }

  /** Baixa um arquivo; devolve { nome, sha, blob }. */
  async function baixar(id, nome) {
    const r = await pedir(['projetos', id, 'arquivos', nome]);
    return { nome, sha: String(r.headers?.get?.('ETag') || '').replace(/^W\/|"/g, ''), blob: await r.blob() };
  }

  /** Sobe um arquivo (texto ou Blob); devolve o sha novo e anota a versão para o vigia não baixar de volta. */
  async function subir(id, nome, corpo, tipo = null) {
    const t = tipo || (typeof corpo !== 'string' && corpo?.type) || tipoArquivo(nome);
    const res = await emFilaDeGravacao(async () => json(await pedir(['projetos', id, 'arquivos', nome], { metodo: 'PUT', corpo, tipo: t })));
    if (res.v != null) ultimaVersao = res.v;
    return { sha: String(res.sha || ''), v: res.v ?? null };
  }

  async function salvarProjeto(id, { nome, tipo }) {
    return emFilaDeGravacao(async () => json(await pedir(['projetos', id], { metodo: 'PUT', corpo: JSON.stringify({ nome, tipo }), tipo: 'application/json' })));
  }

  async function apagar(id, nome) {
    await emFilaDeGravacao(() => pedir(['projetos', id, 'arquivos', nome], { metodo: 'DELETE' }));
  }

  /** Consulta /versao; diz se mudou desde a última vista (a primeira consulta só anota). */
  async function checarVersao() {
    const res = await json(await pedir(['versao']));
    const v = res?.v ?? null;
    const mudou = ultimaVersao != null && v != null && v !== ultimaVersao;
    if (v != null) ultimaVersao = v;
    return { mudou, v };
  }

  return {
    sessao,
    token,
    entrar,
    sair,
    renovar,
    listar,
    baixar,
    subir,
    salvarProjeto,
    apagar,
    checarVersao,
    get ultimaVersao() { return ultimaVersao; },
    set ultimaVersao(v) { ultimaVersao = v; },
    ultimoProjeto: () => ler(CHAVE_ULTIMO),
    lembrarProjeto: (id) => gravar(CHAVE_ULTIMO, id),
  };
}
