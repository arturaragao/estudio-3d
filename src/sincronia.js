// sincronia.js — o apartamento (planta, móveis, cenários, medidas, ângulos, ajustes e cópias) salvo na conta.
// Usa o mesmo servidor de src/nuvem.js, sem mudar nada nele: o servidor não tem gravação condicional, então
// cada aparelho grava só o PRÓPRIO arquivo (ap-<aparelho>.json) e nenhum sobrescreve o do outro.
// Cada arquivo leva um vetor de versão { aparelho: n }: é ele que diz quem é mais novo ou se os dois mudaram.
// As cópias de segurança não mudam depois de criadas: copia-<hash>.json, somadas dos dois lados.
import { ESPERA_SUBIDA_MS, INTERVALO_VERSAO_MS, criarNuvem } from './nuvem.js?v=0.16.1';
import { guardarCopia, listarCopias } from './copias.js?v=0.16.1';
import { PLAN_PRESETS } from './plan-presets.js?v=0.16.1';
import { sanitizePlan } from './floorplan.js?v=0.16.1';

export const PROJETO = 'estudio-estado';
export const TIPO_PROJETO = 'estado';
export const CHAVE_PROJETO = 'estudio3d_projeto_v1';
export const CHAVE_META = 'estudio3d_sync_v1';
const FORMATO = 1;
/** Ajustes guardados fora do projeto, mas que fazem parte dele. */
const AJUSTE = /^estudio3d_(encaixe:|custo)/;
const DO_PROJETO = new Set(['schema', 'version', 'savedAt', 'sceneName', 'city', 'sunMonth', 'sunHour', 'wallFinish',
  'floorFinish', 'measurements', 'clipBoxes', 'furniture', 'bookmarks', 'plateau', 'plan', 'splat']);
const DO_ARQUIVO = new Set(['versao', 'vv', 'em', 'projeto', 'ajustes']);

export const TEXTOS = {
  salvo: 'Salvo na conta',
  enviando: 'Enviando',
  local: 'Só neste aparelho',
  semRede: 'Sem internet, envio depois',
  conflito: 'Duas versões: escolha uma',
};

// ---------- Puras ----------

/** JSON com as chaves em ordem, para comparar conteúdo. */
export function estavel(v) {
  if (Array.isArray(v)) return `[${v.map((x) => estavel(x) ?? 'null').join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${estavel(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

/** O que conta como mudança: o horário e a versão de quem gravou ficam de fora. */
export function conteudo(projeto, ajustes) {
  const { savedAt, version, ...resto } = projeto || {};
  return estavel({ projeto: resto, ajustes: ajustes || {} });
}

/** 'igual', 'maior' (a inclui b), 'menor' (b inclui a) ou 'paralelo' (os dois mudaram). */
export function compararVetores(a = {}, b = {}) {
  let mais = false;
  let menos = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[k] || 0) > (b[k] || 0)) mais = true;
    if ((a[k] || 0) < (b[k] || 0)) menos = true;
  }
  if (mais && menos) return 'paralelo';
  return mais ? 'maior' : menos ? 'menor' : 'igual';
}

export function juntarVetores(a = {}, b = {}) {
  const r = { ...a };
  for (const [k, n] of Object.entries(b)) r[k] = Math.max(r[k] || 0, n);
  return r;
}

/** Lê o arquivo de um aparelho. null = não serve (ignorado, nunca aplicado); 'novo' = de um Estúdio mais novo. */
export function lerArquivo(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (!d || typeof d !== 'object') return null;
  if (d.versao > FORMATO) return 'novo';
  if (d.versao !== FORMATO || !d.vv || typeof d.vv !== 'object' || d.projeto?.schema !== 'estudio-3d/v1') return null;
  return d;
}

const tem = (fabrica, atual) => (fabrica && typeof fabrica === 'object'
  ? Boolean(atual) && typeof atual === 'object' && Object.keys(fabrica).every((k) => tem(fabrica[k], atual[k]))
  // a tela arredonda ângulos e ajusta até ~5 cm a peça que passa do cômodo
  : fabrica === atual || (typeof fabrica === 'number' && Math.abs(fabrica - atual) < 0.06));

/** Projeto que ninguém mexeu (sala de exemplo ou planta pronta como veio): não precisa subir nem perguntar. */
export function deFabrica(projeto, ajustes = {}) {
  const p = projeto || {};
  if (Object.keys(ajustes).length || p.measurements?.length || p.bookmarks?.length || p.clipBoxes?.length || p.splat) return false;
  if (!p.plan) return p.sceneName === 'Sala Exemplo';
  const preset = PLAN_PRESETS[p.plan.id];
  if (!preset) return false;
  const moveis = preset.furniture || [];
  return (p.furniture || []).length === moveis.length
    && moveis.every((m, i) => tem(m, p.furniture[i]))
    && tem(sanitizePlan(structuredClone(preset)).rooms, p.plan.rooms)
    && !p.plan.cenarios?.some((c) => !preset.cenarios?.some((o) => o.id === c.id));
}

async function resumo(texto) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

const novoAparelho = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');

// ---------- Sincronia (sem DOM: testada em tests/sincronia.test.mjs) ----------

/**
 * aplicar(textoDoProjeto): mostra na tela o projeto vindo da conta e grava no aparelho.
 * aoEstado(estado, detalhe) e aoConflito(info | null): o que mostrar.
 */
export function criarSincronia({
  nuvem = criarNuvem(),
  armazenamento = globalThis.localStorage,
  aplicar,
  aoEstado = () => {},
  aoConflito = () => {},
  agora = () => Date.now(),
  espera = ESPERA_SUBIDA_MS,
  travar = (fn) => (globalThis.navigator?.locks ? globalThis.navigator.locks.request(CHAVE_META, fn) : fn()),
} = {}) {
  const baixados = new Map(); // nome -> { sha, texto }
  let conflito = null; // o outro arquivo, enquanto a pessoa não escolhe
  let fila = Promise.resolve();
  let timer = null;
  let estado = '';
  let recusado = ''; // conteúdo que o servidor não aceitou por tamanho

  const dizer = (e, detalhe = '') => {
    estado = e;
    aoEstado(e, detalhe);
  };
  const lerMeta = () => {
    let m;
    try { m = JSON.parse(armazenamento.getItem(CHAVE_META) || 'null'); } catch { m = null; }
    return m?.aparelho ? m : { aparelho: novoAparelho(), vv: {}, hash: '' };
  };
  const gravarMeta = (m) => {
    try { armazenamento.setItem(CHAVE_META, JSON.stringify(m)); } catch { /* sem espaço: recalcula na próxima */ }
  };

  const lerAjustes = () => {
    const r = {};
    for (let i = 0; i < armazenamento.length; i++) {
      const k = armazenamento.key(i);
      if (k && AJUSTE.test(k)) r[k] = armazenamento.getItem(k);
    }
    return r;
  };

  /** O que está gravado no aparelho agora (com os campos desconhecidos que vieram da conta). */
  async function lerLocal(meta) {
    const texto = armazenamento.getItem(CHAVE_PROJETO);
    let projeto = null;
    try { projeto = JSON.parse(texto || 'null'); } catch { /* estragado: não sobe */ }
    if (projeto?.schema !== 'estudio-3d/v1') return { texto, projeto: null, ajustes: {}, hash: '' };
    projeto = { ...(meta.extrasProjeto || {}), ...projeto };
    const ajustes = lerAjustes();
    return { texto, projeto, ajustes, hash: await resumo(conteudo(projeto, ajustes)) };
  }

  /** Anota no vetor uma mudança feita neste aparelho. Grava antes de qualquer rede (aba fechada no meio). */
  async function anotar(meta) {
    const local = await lerLocal(meta);
    if (local.projeto && local.hash !== meta.hash && (meta.hash || !deFabrica(local.projeto, local.ajustes))) {
      meta.vv = { ...meta.vv, [meta.aparelho]: (meta.vv[meta.aparelho] || 0) + 1 };
      meta.hash = local.hash;
      meta.em = agora();
    }
    gravarMeta(meta);
    return local;
  }

  async function arquivosDaConta(remotos) {
    const docs = [];
    let novo = false;
    for (const a of remotos.filter((x) => /^ap-.+\.json$/.test(x.nome))) {
      let c = baixados.get(a.nome);
      if (!c || !a.sha || c.sha !== a.sha) {
        try {
          c = { sha: a.sha, texto: await (await nuvem.baixar(PROJETO, a.nome)).blob.text() };
        } catch (e) {
          // Índice do servidor apontando para bytes que sumiram (dois envios juntos): quem é dono reenvia.
          if (/ (404|503)$/.test(e?.message)) continue;
          throw e;
        }
        baixados.set(a.nome, c);
      }
      const d = lerArquivo(c.texto);
      if (d === 'novo') novo = true;
      else if (d) docs.push({ ...d, nome: a.nome });
    }
    return { docs, novo };
  }

  function guardarSeHouver(local) {
    if (!local.projeto) return true;
    return Boolean(guardarCopia(armazenamento, local.texto, agora()));
  }

  /** Troca o que está no aparelho pelo arquivo da conta. */
  async function adotar(meta, doc) {
    meta.extrasProjeto = Object.fromEntries(Object.entries(doc.projeto).filter(([k]) => !DO_PROJETO.has(k)));
    meta.extras = Object.fromEntries(Object.entries(doc).filter(([k]) => !DO_ARQUIVO.has(k) && k !== 'nome'));
    for (const k of Object.keys(lerAjustes())) if (!(k in (doc.ajustes || {}))) armazenamento.removeItem(k);
    for (const [k, v] of Object.entries(doc.ajustes || {})) if (AJUSTE.test(k)) armazenamento.setItem(k, v);
    const texto = JSON.stringify(doc.projeto, null, 2);
    armazenamento.setItem(CHAVE_PROJETO, texto);
    await aplicar(texto);
    meta.vv = { ...doc.vv };
    meta.em = doc.em;
    meta.hash = (await lerLocal(meta)).hash; // a tela pode regravar com pequenas diferenças: não é mudança da pessoa
    gravarMeta(meta);
  }

  async function enviar(meta, local) {
    const nome = `ap-${meta.aparelho}.json`;
    const corpo = JSON.stringify({ ...(meta.extras || {}), versao: FORMATO, vv: meta.vv, em: meta.em, projeto: local.projeto, ajustes: local.ajustes });
    dizer('enviando');
    const { sha } = await nuvem.subir(PROJETO, nome, corpo, 'application/json');
    if (sha) baixados.set(nome, { sha, texto: corpo });
  }

  async function somarCopias(remotos) {
    const daConta = new Set(remotos.map((a) => a.nome));
    const daqui = new Set();
    for (const { chave, quando } of listarCopias(armazenamento)) {
      const texto = armazenamento.getItem(chave);
      const nome = `copia-${await resumo(texto.replace(/"savedAt":\s*"[^"]*",?/, ''))}.json`;
      daqui.add(nome);
      if (!daConta.has(nome)) await nuvem.subir(PROJETO, nome, JSON.stringify({ quando, texto }), 'application/json');
    }
    for (const nome of daConta) {
      if (!/^copia-.+\.json$/.test(nome) || daqui.has(nome)) continue;
      let c;
      try { c = JSON.parse(await (await nuvem.baixar(PROJETO, nome)).blob.text()); } catch (e) { if (e?.codigo) throw e; continue; }
      if (typeof c?.texto === 'string') guardarCopia(armazenamento, c.texto, Number(c.quando) || agora());
    }
  }

  async function passo(tentativa = 0) {
    const sessao = nuvem.sessao();
    if (!sessao) { conflito = null; aoConflito(null); return dizer('local'); }
    const meta = lerMeta();
    // O projeto deste aparelho já é de outra conta: não mistura.
    if (meta.conta && meta.conta !== sessao.hash) return dizer('local', 'O projeto deste aparelho é de outra conta.');
    let local = await anotar(meta);
    if (!nuvem.token()) return dizer('local', 'Sessão vencida. Toque para reconectar.');

    const { projetos } = await nuvem.listar();
    const remoto = projetos.find((p) => p.id === PROJETO);
    const remotos = remoto?.arquivos || [];
    const { docs, novo } = await arquivosDaConta(remotos);
    if (novo) return dizer('local', 'A conta tem um projeto de um Estúdio mais novo. Recarregue a página.');
    if (!remoto) await nuvem.salvarProjeto(PROJETO, { nome: 'Apartamento', tipo: TIPO_PROJETO });
    meta.conta = sessao.hash;

    // A pessoa pode ter mexido enquanto baixava.
    local = await anotar(meta);
    const depois = docs.filter((d) => compararVetores(d.vv, meta.vv) === 'maior').sort((a, b) => b.em - a.em);
    let outro = null;
    for (const d of docs) {
      const rel = compararVetores(d.vv, meta.vv);
      if (rel === 'menor' || rel === 'igual') continue;
      if (local.projeto && conteudo(d.projeto, d.ajustes) === conteudo(local.projeto, local.ajustes)) {
        meta.vv = juntarVetores(meta.vv, d.vv);
        meta.hash = local.hash;
      } else if (rel === 'paralelo' && Object.keys(meta.vv).length) {
        if (!outro || d.em > outro.em) outro = d;
      }
    }
    gravarMeta(meta);

    const adiante = depois.find((d) => compararVetores(d.vv, meta.vv) === 'maior');
    // Sem mudança própria (vetor vazio): a conta vale. Cópia antes se havia algo aqui.
    if (adiante) {
      if ((await lerLocal(meta)).hash !== local.hash && tentativa < 3) return passo(tentativa + 1);
      const trocaPlanta = local.projeto && local.projeto.plan?.id !== adiante.projeto.plan?.id;
      // Nada foi conferido por "fábrica" aqui: na dúvida, sempre fica a cópia.
      if ((!Object.keys(meta.vv).length || trocaPlanta) && !guardarSeHouver(local)) {
        return dizer('local', 'Sem espaço para guardar uma cópia; não troquei o projeto.');
      }
      await adotar(meta, adiante);
      return passo(tentativa + 1);
    }

    // Envia se nenhum arquivo da conta já traz tudo o que este aparelho tem (inclui envio perdido ou em conflito).
    local = await lerLocal(meta);
    const coberto = !Object.keys(meta.vv).length || docs.some((d) => ['maior', 'igual'].includes(compararVetores(d.vv, meta.vv)));
    if (!coberto && local.projeto) {
      if (local.hash === recusado) return dizer('local', 'Projeto grande demais para a conta.');
      try {
        await enviar(meta, local);
      } catch (e) {
        if (String(e?.message).includes('413')) recusado = local.hash;
        throw e;
      }
    }

    await somarCopias(remotos);
    conflito = outro;
    aoConflito(outro ? { aqui: meta.em, conta: outro.em } : null);
    return dizer(outro ? 'conflito' : 'salvo');
  }

  async function rodar(fn) {
    try {
      await travar(fn);
    } catch (e) {
      if (e?.codigo === 'rede') dizer('semRede');
      else dizer('local', e?.codigo === 'auth' ? 'Sessão vencida. Toque para reconectar.' : `Não consegui enviar (${e?.message || e}). Tento de novo sozinho.`);
    }
  }
  const emFila = (fn) => (fila = fila.then(() => rodar(fn)));
  const sincronizar = () => emFila(passo);

  return {
    sincronizar,
    /** Algo foi gravado no aparelho: envia daqui a pouco. */
    mudou() {
      clearTimeout(timer);
      if (!nuvem.sessao()) return dizer('local');
      timer = setTimeout(sincronizar, espera);
      lerLocal(lerMeta()).then((l) => { if (l.hash && l.hash !== lerMeta().hash && estado === 'salvo') dizer('enviando'); });
    },
    /** 'aqui' ou 'conta'. A versão não escolhida vai para as cópias. */
    escolher(qual) {
      return emFila(async () => {
        if (!conflito) return;
        const doc = conflito;
        const meta = lerMeta();
        const local = await anotar(meta);
        const perdida = qual === 'aqui' ? JSON.stringify(doc.projeto, null, 2) : local.texto;
        if (!guardarCopia(armazenamento, perdida, agora())) return dizer('conflito', 'Sem espaço para guardar a outra versão.');
        const vv = juntarVetores(meta.vv, doc.vv);
        vv[meta.aparelho] = (vv[meta.aparelho] || 0) + 1;
        if (qual === 'conta') await adotar(meta, doc);
        meta.vv = vv;
        meta.em = agora();
        gravarMeta(meta);
        conflito = null;
        aoConflito(null);
        await passo();
      });
    },
    get estado() { return estado; },
  };
}

// ---------- Tela ----------

/** Liga a sincronia à página: aviso discreto, escolha entre duas versões e os momentos de buscar o mais novo. */
export function ligarSincronia({ aplicar, atual }) {
  const aviso = Object.assign(document.createElement('small'), { id: 'sync-aviso', className: 't-foot muted', textContent: TEXTOS.local });
  aviso.setAttribute('role', 'status');
  // Solto na página (não entra na barra do alto, que no celular não tem folga).
  aviso.classList.add('glass');
  aviso.style.cssText = 'position:fixed;left:16px;top:calc(env(safe-area-inset-top, 0px) + 68px);z-index:20;padding:3px 10px;border-radius:99px;font-size:11px;line-height:1.4;white-space:nowrap';
  document.body.appendChild(aviso);
  let cartao = null;
  const hora = (em) => new Date(em || Date.now()).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

  const s = criarSincronia({
    aplicar,
    aoEstado: (e, detalhe) => {
      aviso.textContent = TEXTOS[e] || '';
      aviso.title = detalhe;
      aviso.dataset.estado = e;
    },
    aoConflito: (info) => {
      cartao?.remove();
      cartao = null;
      if (!info) return;
      cartao = Object.assign(document.createElement('div'), { id: 'sync-conflito', className: 'glass' });
      cartao.setAttribute('role', 'alertdialog');
      cartao.style.cssText = 'position:fixed;left:50%;top:72px;transform:translateX(-50%);z-index:80;width:min(92vw,360px);padding:14px;border-radius:16px;display:flex;flex-direction:column;gap:8px';
      cartao.append(Object.assign(document.createElement('p'), {
        textContent: `O projeto mudou aqui (${hora(info.aqui)}) e em outro aparelho (${hora(info.conta)}). A que não for escolhida fica guardada em Explorar, Projeto guardado.`,
      }));
      for (const [qual, texto] of [['aqui', 'Ficar com a deste aparelho'], ['conta', 'Ficar com a do outro aparelho']]) {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn sm', textContent: texto });
        b.dataset.versao = qual;
        b.addEventListener('click', () => s.escolher(qual));
        cartao.append(b);
      }
      document.body.appendChild(cartao);
    },
  });

  // Outra aba deste navegador gravou: esta, parada, mostra o que está gravado em vez de regravar o antigo.
  let velha = false;
  const alcancar = () => {
    if (!velha) return;
    velha = false;
    const gravado = localStorage.getItem(CHAVE_PROJETO);
    try {
      if (gravado && conteudo(JSON.parse(gravado)) !== conteudo(JSON.parse(atual()))) aplicar(gravado, { gravar: false });
    } catch { /* texto estragado: fica como está */ }
  };
  window.addEventListener('storage', (e) => {
    if (e.key !== CHAVE_PROJETO) return;
    velha = true;
    if (!document.hasFocus()) alcancar();
  });
  const voltar = () => {
    if (document.hidden) return;
    alcancar();
    s.sincronizar();
  };
  document.addEventListener('visibilitychange', voltar);
  window.addEventListener('focus', voltar);
  window.addEventListener('online', voltar);
  window.addEventListener('offline', () => s.sincronizar());
  setInterval(() => { if (!document.hidden) s.sincronizar(); }, INTERVALO_VERSAO_MS);
  queueMicrotask(voltar);
  return s;
}
