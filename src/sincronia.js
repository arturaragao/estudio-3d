// sincronia.js — o apartamento (planta, móveis, cenários, medidas, ângulos, ajustes e cópias) salvo na conta.
// Usa o mesmo servidor de src/nuvem.js, sem mudar nada nele: o servidor não tem gravação condicional, então
// cada aparelho grava só o PRÓPRIO arquivo (ap-<aparelho>.json) e nenhum sobrescreve o do outro.
// Cada arquivo leva um vetor de versão { aparelho: n }: é ele que diz quem é mais novo ou se os dois mudaram.
// As cópias de segurança não mudam depois de criadas: copia-<quando>-<hash>.json; a conta fica com as 10 mais novas.
import { ESPERA_SUBIDA_MS, INTERVALO_VERSAO_MS, criarNuvem, esperaReenvio } from './nuvem.js?v=0.18.0';
import { AJUSTE, gravarAjustes, guardarCopia, lerAjustes, listarCopias } from './copias.js?v=0.18.0';

export const PROJETO = 'estudio-estado';
export const TIPO_PROJETO = 'estado';
export const CHAVE_PROJETO = 'estudio3d_projeto_v1';
export const CHAVE_META = 'estudio3d_sync_v1';
export const CHAVE_SOMBRA = 'estudio3d_sync_ultimo'; // o que o Estúdio 0.16.1+ gravou por último
export const CHAVE_FABRICA = 'estudio3d_sync_fabrica'; // assinatura do estado logo após abrir, sem edição
export const COPIAS_NA_CONTA = 10;
const COPIAS_AUTOMATICAS = 3;
const REENVIO_MS = 90000;
const FORMATO = 1;
const DO_PROJETO = new Set(['schema', 'version', 'savedAt', 'sceneName', 'city', 'sunMonth', 'sunHour', 'wallFinish',
  'floorFinish', 'measurements', 'clipBoxes', 'furniture', 'bookmarks', 'plateau', 'plan', 'splat']);
const DO_ARQUIVO = new Set(['versao', 'vv', 'em', 'projeto', 'ajustes']);

export const TEXTOS = {
  salvo: 'Salvo na conta',
  enviando: 'Enviando',
  local: 'Só neste aparelho',
  semEspaco: 'Só neste aparelho: sem espaço, não feche a página',
  soConta: 'Sem espaço no aparelho: salvo só na conta',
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
  const { savedAt, version, ajustes: daCopia, ...resto } = projeto || {};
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

﻿/** Assinatura curta de um texto (não é segurança: só para comparar). */
function resumo(texto) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

const lerProjeto = (texto) => {
  try {
    const p = JSON.parse(texto || 'null');
    return p?.schema === 'estudio-3d/v1' ? p : null;
  } catch {
    return null;
  }
};
const difere = (a, b) => {
  const x = lerProjeto(a);
  const y = lerProjeto(b);
  return Boolean(x && y) && conteudo(x) !== conteudo(y);
};

/** Sala sem nada: nunca vence um projeto que existe. */
export function vazio(p) {
  return !p?.plan && !p?.furniture?.length && !p?.measurements?.length && !p?.bookmarks?.length && !p?.clipBoxes?.length;
}

/** Guarda a assinatura do que o app acabou de abrir sozinho (planta pronta ou sala de exemplo). */
export function marcarFabrica(armazenamento) {
  const p = lerProjeto(armazenamento.getItem(CHAVE_PROJETO));
  if (!p) return;
  try { armazenamento.setItem(CHAVE_FABRICA, resumo(conteudo(p))); } catch { /* sem a marca, conta como edição */ }
}

/** Ninguém mexeu: o conteúdo inteiro é o mesmo de logo após abrir. */
export function deFabrica(projeto, ajustes = {}, marca = null) {
  return Boolean(marca) && !Object.keys(ajustes).length && resumo(conteudo(projeto)) === marca;
}

const gravarSombra = (armazenamento, texto) => {
  try {
    armazenamento.setItem(CHAVE_SOMBRA, texto);
  } catch {
    try { armazenamento.removeItem(CHAVE_SOMBRA); } catch { /* bloqueado */ }
  }
};

/** Algo de fora (Estúdio antigo, por exemplo) regravou o projeto? A versão nova vai para as cópias. false = não coube. */
function protegerSombra(armazenamento, agora) {
  const sombra = armazenamento.getItem(CHAVE_SOMBRA);
  const gravado = armazenamento.getItem(CHAVE_PROJETO);
  if (sombra === gravado) return true;
  // Apagaram o projeto daqui ("Recarregar limpo"): o que vier depois não é continuação dele. Com identidade nova,
  // o que for feito antes de consultar a conta vira conflito em vez de passar por cima.
  if (gravado === null) {
    if (lerProjeto(sombra) && !guardarCopia(armazenamento, sombra, agora)) return false;
    armazenamento.removeItem(CHAVE_META);
    armazenamento.removeItem(CHAVE_SOMBRA);
    return true;
  }
  if (difere(sombra, gravado) && !guardarCopia(armazenamento, sombra, agora)) return false;
  if (lerProjeto(gravado)) gravarSombra(armazenamento, gravado);
  return true;
}

/** Porta única de gravação de uma janela: o que outra janela gravou e esta não viu vai para as cópias antes. */
export function criarGuarda(armazenamento, agora = () => Date.now()) {
  let visto = armazenamento.getItem(CHAVE_PROJETO);
  return {
    gravar(texto) {
      try {
        const gravado = armazenamento.getItem(CHAVE_PROJETO);
        if (!protegerSombra(armazenamento, agora())) return false;
        if (gravado !== visto && difere(gravado, texto) && !guardarCopia(armazenamento, gravado, agora())) return false;
        armazenamento.setItem(CHAVE_PROJETO, texto);
      } catch {
        return false;
      }
      gravarSombra(armazenamento, texto);
      visto = texto;
      return true;
    },
    viu() { visto = armazenamento.getItem(CHAVE_PROJETO); },
    /** O que outra janela gravou desde a última olhada, ou null. */
    novidade() {
      const gravado = armazenamento.getItem(CHAVE_PROJETO);
      if (gravado === visto) return null;
      const mudou = difere(visto, gravado) || !visto;
      visto = gravado;
      return mudou ? gravado : null;
    },
  };
}

const novoAparelho = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0');
const semHora = (t) => t.replace(/"savedAt":\s*"[^"]*",?/, '');
const quandoDaCopia = (nome) => Number(/^copia-(\d+)-/.exec(nome)?.[1]) || 0;
const hashDaCopia = (nome) => /^copia-\d+-([0-9a-f]+)\.json$/.exec(nome)?.[1];

// ---------- Sincronia (sem DOM: testada em tests/sincronia.test.mjs) ----------

/**
 * aplicar(textoDoProjeto): mostra na tela o projeto vindo da conta e grava no aparelho.
 * aoEstado(estado, detalhe) e aoConflito(info | null): o que mostrar.
 */
export function criarSincronia({
  nuvem = criarNuvem(),
  armazenamento = globalThis.localStorage,
  guarda = null,
  aplicar,
  aoEstado = () => {},
  aoConflito = () => {},
  agora = () => Date.now(),
  espera = ESPERA_SUBIDA_MS,
  travar = (fn) => (globalThis.navigator?.locks ? globalThis.navigator.locks.request(CHAVE_META, fn) : fn()),
} = {}) {
  const baixados = new Map(); // nome -> { sha, texto }
  const copiasEnviadas = new Map(); // nome -> quando
  let conflito = null; // o outro arquivo, enquanto a pessoa não escolhe
  let memoria = null; // projeto que não coube no aparelho
  let metaSolta = null; // meta que não coube no aparelho
  let daMemoria = null; // { vv, hash } do que subiu da memória; nunca vai para o meta gravado
  let falha = { hash: '', vezes: 0, ate: 0 }; // envio que falhou: tenta cada vez mais espaçado
  let fila = Promise.resolve();
  let timer = null;
  let estado = '';
  let recusado = ''; // conteúdo que o servidor não aceitou por tamanho
  let antigas = []; // cópias da conta ainda não baixadas

  const dizer = (e, detalhe = '') => {
    estado = e;
    aoEstado(e, detalhe);
  };
  const metaGravada = () => {
    try { return JSON.parse(armazenamento.getItem(CHAVE_META) || 'null'); } catch { return null; }
  };
  const lerMeta = () => {
    const m = metaSolta || metaGravada();
    return m?.aparelho ? structuredClone(m) : { aparelho: novoAparelho(), vv: {}, hash: '' };
  };
  const gravarMeta = (m) => {
    try {
      armazenamento.setItem(CHAVE_META, JSON.stringify(m));
      metaSolta = null;
    } catch {
      metaSolta = structuredClone(m);
    }
  };

  /** O projeto deste aparelho agora (com os campos desconhecidos que vieram da conta). */
  function lerLocal(meta) {
    const texto = memoria ?? armazenamento.getItem(CHAVE_PROJETO);
    let projeto = lerProjeto(texto);
    if (!projeto) return { texto, projeto: null, ajustes: {}, hash: '' };
    projeto = { ...(meta.extrasProjeto || {}), ...projeto };
    const ajustes = lerAjustes(armazenamento);
    return { texto, projeto, ajustes, hash: resumo(conteudo(projeto, ajustes)) };
  }

  const editado = (meta, local) => Boolean(local.projeto) && !vazio(local.projeto) && local.hash !== meta.hash
    && (Boolean(meta.hash) || !deFabrica(local.projeto, local.ajustes, armazenamento.getItem(CHAVE_FABRICA)));

  /** Anota no vetor uma mudança feita neste aparelho. Grava antes de qualquer rede (aba fechada no meio). */
  function anotar(meta) {
    const local = lerLocal(meta);
    const voltouAGravar = daMemoria && !memoria && local.projeto;
    if (voltouAGravar) meta.vv = juntarVetores(meta.vv, daMemoria.vv);
    if (voltouAGravar || editado(meta, local)) {
      meta.vv = { ...meta.vv, [meta.aparelho]: (meta.vv[meta.aparelho] || 0) + 1 };
      meta.hash = local.hash;
      meta.em = agora();
    }
    if (voltouAGravar) daMemoria = null;
    gravarMeta(meta);
    return local;
  }

  /**
   * O que não coube no aparelho sobe num arquivo à parte, sem anotar nada no meta: ao reabrir, o disco antigo não
   * conta como edição e a conta vence.
   */
  async function enviarDaMemoria(meta) {
    const local = lerLocal(meta);
    if (!local.projeto || vazio(local.projeto) || (!daMemoria && local.hash === meta.hash)) return dizer('semEspaco');
    if (daMemoria?.hash !== local.hash) {
      const { projetos } = await nuvem.listar();
      if (!projetos.some((p) => p.id === PROJETO)) await nuvem.salvarProjeto(PROJETO, { nome: 'Apartamento', tipo: TIPO_PROJETO });
      const vv = { ...meta.vv, [`${meta.aparelho}~m`]: agora() };
      const corpo = JSON.stringify({ ...(meta.extras || {}), versao: FORMATO, vv, em: agora(), projeto: local.projeto, ajustes: local.ajustes });
      await nuvem.subir(PROJETO, `ap-${meta.aparelho}-m.json`, corpo, 'application/json');
      daMemoria = { vv, hash: local.hash };
    }
    return dizer('soConta');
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

  /** Troca o que está no aparelho pelo arquivo da conta. */
  async function adotar(meta, doc) {
    meta.extrasProjeto = Object.fromEntries(Object.entries(doc.projeto).filter(([k]) => !DO_PROJETO.has(k)));
    meta.extras = Object.fromEntries(Object.entries(doc).filter(([k]) => !DO_ARQUIVO.has(k) && k !== 'nome'));
    const texto = JSON.stringify(doc.projeto, null, 2);
    armazenamento.setItem(CHAVE_PROJETO, texto); // primeiro o projeto: se não couber, nada mais muda
    gravarSombra(armazenamento, texto);
    guarda?.viu();
    for (const k of Object.keys(lerAjustes(armazenamento))) if (!(k in (doc.ajustes || {}))) armazenamento.removeItem(k);
    gravarAjustes(armazenamento, doc.ajustes);
    await aplicar(texto);
    meta.vv = juntarVetores(meta.vv, doc.vv);
    meta.em = doc.em;
    meta.hash = lerLocal(meta).hash; // a tela pode regravar com pequenas diferenças: não é mudança da pessoa
    gravarMeta(meta);
  }

  async function enviar(meta, local) {
    const nome = `ap-${meta.aparelho}.json`;
    const corpo = JSON.stringify({ ...(meta.extras || {}), versao: FORMATO, vv: meta.vv, em: meta.em, projeto: local.projeto, ajustes: local.ajustes });
    dizer('enviando');
    const { sha } = await nuvem.subir(PROJETO, nome, corpo, 'application/json');
    if (sha) baixados.set(nome, { sha, texto: corpo });
  }

  async function baixarCopia(nome) {
    let c;
    try { c = JSON.parse(await (await nuvem.baixar(PROJETO, nome)).blob.text()); } catch (e) { if (e?.codigo) throw e; return; }
    if (typeof c?.texto === 'string') guardarCopia(armazenamento, c.texto, Number(c.quando) || agora(), { comoVeio: true });
  }

  /** Soma as cópias dos dois lados. A conta fica com as mais novas; no aparelho nada é apagado. */
  async function somarCopias(remotos, podeApagar) {
    const daConta = new Map(remotos.filter((a) => hashDaCopia(a.nome)).map((a) => [hashDaCopia(a.nome), a.nome]));
    const daqui = new Map();
    for (const { chave, quando } of listarCopias(armazenamento)) {
      const texto = armazenamento.getItem(chave);
      const h = resumo(semHora(texto));
      daqui.set(h, { nome: `copia-${quando}-${h}.json`, quando, texto });
    }
    const todas = new Map([...daqui].map(([h, c]) => [h, c.nome]));
    for (const [h, nome] of daConta) todas.set(h, nome);
    const novas = [...todas].sort((a, b) => quandoDaCopia(b[1]) - quandoDaCopia(a[1])).slice(0, COPIAS_NA_CONTA);
    for (const [h, nome] of novas) {
      if (daConta.has(h) || agora() - (copiasEnviadas.get(nome) ?? -Infinity) < REENVIO_MS) continue;
      const { quando, texto } = daqui.get(h);
      await nuvem.subir(PROJETO, nome, JSON.stringify({ quando, texto }), 'application/json');
      copiasEnviadas.set(nome, agora());
    }
    const ficam = new Set(novas.map(([h]) => h));
    if (podeApagar) for (const [h, nome] of daConta) if (!ficam.has(h)) await nuvem.apagar(PROJETO, nome);
    const faltam = novas.filter(([h]) => daConta.has(h) && !daqui.has(h)).map(([, nome]) => nome);
    const jaTem = novas.slice(0, COPIAS_AUTOMATICAS).filter(([h]) => daqui.has(h)).length;
    antigas = faltam.slice(Math.max(0, COPIAS_AUTOMATICAS - jaTem));
    for (const nome of faltam.slice(0, faltam.length - antigas.length)) await baixarCopia(nome);
  }

  async function passo(tentativa = 0) {
    const sessao = nuvem.sessao();
    if (!sessao) { conflito = null; aoConflito(null); return dizer(memoria ? 'semEspaco' : 'local'); }
    if (!memoria && !protegerSombra(armazenamento, agora())) return dizer('semEspaco', 'Sem espaço para guardar uma cópia.');
    const meta = lerMeta();
    // O projeto deste aparelho já é de outra conta: não mistura.
    if (meta.conta && meta.conta !== sessao.hash) return dizer('local', 'O projeto deste aparelho é de outra conta.');
    // Sem identidade gravada e relida, cada busca seria um "aparelho" novo: não envia.
    if (metaGravada()?.aparelho !== meta.aparelho) {
      gravarMeta(meta);
      if (metaGravada()?.aparelho !== meta.aparelho) return dizer('semEspaco', 'Sem espaço neste navegador.');
    }
    if (memoria) return nuvem.token() ? enviarDaMemoria(meta) : dizer('semEspaco', 'Sessão vencida. Toque para reconectar.');
    let local = anotar(meta);
    if (!nuvem.token()) return dizer('local', 'Sessão vencida. Toque para reconectar.');

    const { projetos } = await nuvem.listar();
    const remoto = projetos.find((p) => p.id === PROJETO);
    const remotos = remoto?.arquivos || [];
    const { docs, novo } = await arquivosDaConta(remotos);
    if (novo) return dizer('local', 'A conta tem um projeto de um Estúdio mais novo. Recarregue a página.');
    if (!remoto) await nuvem.salvarProjeto(PROJETO, { nome: 'Apartamento', tipo: TIPO_PROJETO });
    meta.conta = sessao.hash;

    // A pessoa pode ter mexido enquanto baixava.
    local = anotar(meta);
    const comConteudo = docs.filter((d) => !vazio(d.projeto));
    // Sem projeto aqui (ou só a sala vazia): a conta devolve o mais novo.
    if ((!local.projeto || vazio(local.projeto)) && comConteudo.length) {
      const maximos = comConteudo.filter((d) => !comConteudo.some((o) => compararVetores(o.vv, d.vv) === 'maior'));
      await adotar(meta, maximos.sort((a, b) => b.em - a.em)[0]);
      return passo(tentativa + 1);
    }

    let outro = null;
    for (const d of comConteudo) {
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

    // Sem mudança própria (vetor vazio): a conta vale. Cópia antes se havia algo aqui.
    const adiante = comConteudo.filter((d) => compararVetores(d.vv, meta.vv) === 'maior').sort((a, b) => b.em - a.em)[0];
    if (adiante) {
      if (lerLocal(meta).hash !== local.hash && tentativa < 3) return passo(tentativa + 1);
      const trocaPlanta = local.projeto && local.projeto.plan?.id !== adiante.projeto.plan?.id;
      if ((!Object.keys(meta.vv).length || trocaPlanta) && local.projeto && !guardarCopia(armazenamento, local.texto, agora())) {
        return dizer('semEspaco', 'Sem espaço para guardar uma cópia; não troquei o projeto.');
      }
      await adotar(meta, adiante);
      return passo(tentativa + 1);
    }

    // Envia se nenhum arquivo da conta já traz tudo o que este aparelho tem (inclui envio perdido ou em conflito).
    local = lerLocal(meta);
    const temMudanca = Object.keys(meta.vv).length > 0 && Boolean(local.projeto) && !vazio(local.projeto);
    const coberto = docs.some((d) => ['maior', 'igual'].includes(compararVetores(d.vv, meta.vv)));
    let pendente = false; // enviado há pouco, o índice ainda não mostra
    if (temMudanca && !coberto) {
      if (local.hash === recusado) return dizer('local', 'Projeto grande demais para a conta.');
      const chave = `${local.hash}|${estavel(meta.vv)}`;
      if (meta.enviado?.chave === chave && agora() - meta.enviado.em < REENVIO_MS) pendente = true;
      else if (falha.hash === local.hash && agora() < falha.ate) {
        return dizer('local', 'O envio falhou. Tento de novo daqui a pouco.');
      } else {
        try {
          await enviar(meta, local);
        } catch (e) {
          if (String(e?.message).includes('413')) recusado = local.hash;
          else if (e?.codigo !== 'auth') {
            const vezes = falha.hash === local.hash ? falha.vezes + 1 : 1;
            falha = { hash: local.hash, vezes, ate: agora() + esperaReenvio(vezes) };
          }
          throw e;
        }
        falha = { hash: '', vezes: 0, ate: 0 };
        meta.enviado = { chave, em: agora() };
        gravarMeta(meta);
      }
    }

    await somarCopias(remotos, !outro);
    conflito = outro;
    aoConflito(outro ? { aqui: meta.em, conta: outro.em } : null);
    if (outro) return dizer('conflito');
    // Se nem a anotação coube, o aparelho não está gravando: não diz "salvo".
    if (metaSolta) return dizer('semEspaco');
    if (pendente) return dizer('enviando');
    // Só diz "salvo" do que está mesmo na conta.
    if (!temMudanca && !comConteudo.length) return dizer('local', 'Nada mudado ainda.');
    return dizer('salvo');
  }

  async function rodar(fn) {
    try {
      await travar(fn);
    } catch (e) {
      if (memoria) dizer('semEspaco');
      else if (e?.codigo === 'rede') dizer('semRede');
      else dizer('local', e?.codigo === 'auth' ? 'Sessão vencida. Toque para reconectar.' : `Não consegui enviar (${e?.message || e}). Tento de novo sozinho.`);
    }
  }
  const emFila = (fn) => (fila = fila.then(() => rodar(fn)));
  const sincronizar = () => emFila(passo);
  const agendar = () => {
    clearTimeout(timer);
    timer = setTimeout(sincronizar, espera);
  };

  return {
    sincronizar,
    /** Algo foi gravado no aparelho: envia daqui a pouco. */
    mudou() {
      memoria = null;
      if (!nuvem.sessao()) return dizer('local');
      agendar();
      const meta = lerMeta();
      if (estado === 'salvo' && editado(meta, lerLocal(meta))) dizer('enviando');
    },
    /** Não coube no aparelho: avisa, não deixa a conta passar por cima e tenta enviar da memória. */
    naoGravou(texto) {
      memoria = texto;
      dizer('semEspaco', 'O navegador está sem espaço para guardar o projeto.');
      if (nuvem.sessao()) agendar();
    },
    /** 'aqui' ou 'conta'. A versão não escolhida vai para as cópias. */
    escolher(qual) {
      return emFila(async () => {
        if (!conflito || memoria) return;
        const doc = conflito;
        const meta = lerMeta();
        const local = anotar(meta);
        const perdida = qual === 'aqui'
          ? JSON.stringify(Object.keys(doc.ajustes || {}).length ? { ...doc.projeto, ajustes: doc.ajustes } : doc.projeto, null, 2)
          : local.texto;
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
    buscarCopias() {
      return emFila(async () => {
        for (const nome of antigas) await baixarCopia(nome);
        antigas = [];
      });
    },
    get copiasAntigas() { return antigas.length; },
    get estado() { return estado; },
  };
}

// ---------- Tela ----------

/** Liga a sincronia à página: aviso discreto, escolha entre duas versões e os momentos de buscar o mais novo. */
export function ligarSincronia({ aplicar, guarda = criarGuarda(localStorage) }) {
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
    guarda,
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

  // Outra janela deste navegador gravou: esta mostra o que está gravado, na hora, com ou sem foco.
  const alcancar = () => {
    const gravado = guarda.novidade();
    if (!gravado) return;
    try { aplicar(gravado, { gravar: false }); } catch { /* texto estragado: fica como está */ }
  };
  window.addEventListener('storage', (e) => { if (e.key === CHAVE_PROJETO) alcancar(); });
  const voltar = () => {
    if (document.hidden) return;
    alcancar();
    s.sincronizar();
  };
  document.addEventListener('visibilitychange', voltar);
  window.addEventListener('focus', voltar);
  window.addEventListener('online', voltar);
  window.addEventListener('offline', () => s.sincronizar());
  setInterval(() => { alcancar(); if (!document.hidden) s.sincronizar(); }, INTERVALO_VERSAO_MS);
  queueMicrotask(voltar);
  return s;
}
