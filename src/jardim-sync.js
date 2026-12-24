// jardim-sync.js — caderno do jardim guardado na conta, pelo mesmo servidor e pela mesma fila de gravação de nuvem.js.
// O servidor não tem gravação condicional. Por isso cada aparelho grava só o PRÓPRIO arquivo (jd-<aparelho>.json) com
// tudo o que conhece, e juntar é a união das anotações: nenhum aparelho apaga o que outro escreveu, e o que uma gravação
// simultânea derrubar do índice volta na busca seguinte. As fotos são arquivos à parte (ft-<código>.jpg).
// No aparelho, tudo fica em chaves da conta que gravou: outra conta, ou ninguém, não abre.
import { esperaReenvio } from './nuvem.js?v=0.21.0';
import { FORMATO, LIMITES, TIPO_JARDIM, contem, diaDe, juntar, lerArquivoJardim, lugarParaFoto, montarEstado, novaAnotacao } from './jardim-dados.js?v=0.21.0';

const REENVIO_MS = 90000; // o índice do servidor pode demorar a mostrar o que acabou de subir
export const TEXTOS_JARDIM = {
  salvo: 'Salvo na conta', enviando: 'Enviando', local: 'Só neste aparelho', semRede: 'Sem internet: envio depois',
  semEspaco: 'Sem espaço no aparelho', amanha: 'Limite de envio de hoje: o resto das fotos sobe amanhã', erro: 'O envio falhou; tento de novo sozinho',
};
export const projetoDoJardim = (sitio) => `jardim-${sitio}`.slice(0, 64);
const nomeFoto = (id) => `ft-${id}.jpg`;

/** Banco do aparelho: mudar() lê e grava na mesma transação, então duas abas não se atropelam. */
export function criarBanco(nome = 'estudio3d_jardim') {
  let aberto = null;
  const abrir = () => (aberto ||= new Promise((ok, erro) => {
    const r = indexedDB.open(nome, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('fotos'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); aberto = null; }; ok(r.result); };
    r.onerror = () => { aberto = null; erro(r.error); };
  }));
  const pedir = async (loja, modo, fn) => {
    const tx = (await abrir()).transaction(loja, modo);
    return new Promise((ok, erro) => {
      let valor;
      fn(tx.objectStore(loja), (v) => { valor = v; });
      tx.oncomplete = () => ok(valor);
      tx.onerror = tx.onabort = () => erro(tx.error || new Error('gravação interrompida'));
    });
  };
  return {
    ler: (loja, k) => pedir(loja, 'readonly', (s, da) => { s.get(k).onsuccess = (e) => da(e.target.result ?? null); }),
    mudar: (loja, k, fn) => pedir(loja, 'readwrite', (s, da) => { s.get(k).onsuccess = (e) => { const v = fn(e.target.result ?? null); da(v); if (v !== null) s.put(v, k); }; }),
    apagar: (loja, k) => pedir(loja, 'readwrite', (s) => { s.delete(k); }),
    chaves: (loja) => pedir(loja, 'readonly', (s, da) => { s.getAllKeys().onsuccess = (e) => da(e.target.result.map(String)); }),
  };
}

export function criarJardimSync({
  nuvem, banco, aoMudar = () => {}, aoEstado = () => {}, agora = () => Date.now(), espera = 3000,
  travar = (fn) => (globalThis.navigator?.locks ? globalThis.navigator.locks.request('estudio3d_jardim', fn) : fn()),
  avisarAbas = () => {},
}) {
  let onde = null; // { conta, sitio, chave }
  let ops = [];
  let est = new Map();
  let vez = 0; // sobe ao trocar ou sair: o que estava em andamento para
  let fila = Promise.resolve();
  let timer = null;
  let falhas = 0;
  let enviado = null; // { ops, em }: subiu há pouco e o índice pode não mostrar
  const baixados = new Map(); // nome -> { sha, ops }
  const subidas = new Map(); // foto -> quando subiu
  let remotas = new Map(); // ft-*.jpg na conta -> tamanho
  let estado = '';

  const dizer = (e, detalhe = '') => { estado = e; aoEstado(e, detalhe); };
  const trocar = (novas) => { if (novas !== ops) { ops = novas; est = montarEstado(ops); aoMudar(); } };
  const docVazio = () => ({ aparelho: novaAnotacao('', '', null).i.slice(0, 10), ops: [], pendente: false, dia: '', noDia: 0 });
  const chaveFoto = (id) => `${onde.conta}|${id}`;

  /** Fotos vigentes e removidas, de todas as plantas. */
  function fotos() {
    const vivas = new Map();
    const mortas = new Set();
    for (const [a, campos] of est) for (const [c, l] of campos) if (c.startsWith('foto:')) {
      const id = c.slice(5);
      if (l.some((o) => o.v === null)) mortas.add(id);
      else vivas.set(id, { a, ...l[0].v });
    }
    return { vivas, mortas };
  }

  async function guardar(novas) {
    const daqui = onde;
    const doc = await banco.mudar('docs', daqui.chave, (d) => {
      const x = d || docVazio();
      return { ...x, ops: juntar(x.ops, novas), pendente: true };
    });
    if (onde === daqui) trocar(juntar(ops, doc.ops));
    avisarAbas();
  }

  async function passo() {
    const daqui = onde;
    const minha = vez;
    const parar = () => minha !== vez;
    if (!daqui) return;
    let doc = await banco.mudar('docs', daqui.chave, (d) => d || docVazio());
    if (parar()) return;
    trocar(juntar(ops, doc.ops));
    if (daqui.sitio === 'url' || nuvem.sessao()?.hash !== daqui.conta) return dizer('local');
    if (!nuvem.token()) return dizer('local', 'Sessão vencida. Reconecte sua conta para enviar.');

    const id = projetoDoJardim(daqui.sitio);
    const { projetos } = await nuvem.listar();
    if (parar()) return;
    const remoto = projetos.find((p) => p.id === id);
    const arquivos = remoto?.arquivos || [];
    let naConta = [];
    for (const a of arquivos.filter((x) => /^jd-.+\.json$/.test(x.nome))) {
      let c = baixados.get(a.nome);
      if (!c || c.sha !== a.sha) {
        try {
          c = { sha: a.sha, ops: lerArquivoJardim(await (await nuvem.baixar(id, a.nome)).blob.text()) };
        } catch (e) {
          if (/ (404|503)$/.test(e?.message)) continue; // índice adiantado: quem tem as anotações reenvia
          throw e;
        }
        if (parar()) return;
        baixados.set(a.nome, c);
      }
      if (c.ops === 'novo') return dizer('local', 'A conta tem anotações de um Estúdio mais novo. Recarregue a página.');
      if (c.ops) naConta = juntar(naConta, c.ops);
    }
    if (!contem(doc.ops, naConta)) {
      doc = await banco.mudar('docs', daqui.chave, (d) => ({ ...(d || doc), ops: juntar((d || doc).ops, naConta) }));
      if (parar()) return;
      avisarAbas();
    }
    trocar(juntar(ops, doc.ops));

    let pendente = false;
    const mandar = ops;
    if (!contem(naConta, mandar)) {
      if (enviado && agora() - enviado.em < REENVIO_MS && contem(enviado.ops, mandar)) pendente = true;
      else {
        dizer('enviando');
        if (!remoto) await nuvem.salvarProjeto(id, { nome: 'Caderno do jardim', tipo: TIPO_JARDIM });
        if (parar()) return;
        const nome = `jd-${doc.aparelho}.json`;
        const { sha } = await nuvem.subir(id, nome, JSON.stringify({ versao: FORMATO, ops: mandar }), 'application/json');
        if (parar()) return;
        baixados.set(nome, { sha, ops: mandar });
        enviado = { ops: mandar, em: agora() };
        pendente = true; // só a listagem da conta confirma
      }
    }
    doc = await banco.mudar('docs', daqui.chave, (d) => ({ ...(d || doc), pendente: !contem(naConta, (d || doc).ops) }));
    if (parar()) return;

    // Fotos: as que só existem aqui sobem; as removidas saem da conta e do aparelho.
    remotas = new Map(arquivos.filter((a) => /^ft-/.test(a.nome)).map((a) => [a.nome.slice(3, -4), a.tamanho]));
    const { vivas, mortas } = fotos();
    let amanha = false;
    for (const k of await banco.chaves('fotos')) {
      if (parar()) return;
      const [conta, foto] = k.split('|');
      if (conta !== daqui.conta) continue;
      if (mortas.has(foto)) { await banco.apagar('fotos', k); continue; }
      if (!vivas.has(foto)) continue;
      if (remotas.has(foto)) {
        await banco.mudar('fotos', k, (f) => (f && !f.naConta ? { ...f, naConta: true } : null));
        continue;
      }
      if (agora() - (subidas.get(foto) ?? -Infinity) < REENVIO_MS) { pendente = true; continue; }
      const hoje = diaDe(new Date(agora()));
      if (doc.dia === hoje && doc.noDia >= LIMITES.porDia) { amanha = true; break; }
      const f = await banco.ler('fotos', k);
      if (!f || parar()) continue;
      dizer('enviando', 'Enviando fotos');
      await nuvem.subir(id, nomeFoto(foto), f.blob, 'image/jpeg');
      subidas.set(foto, agora());
      doc = await banco.mudar('docs', daqui.chave, (d) => ({ ...(d || doc), dia: hoje, noDia: ((d || doc).dia === hoje ? (d || doc).noDia : 0) + 1 }));
      if (parar()) return;
      pendente = true; // a cópia daqui só fica dispensável quando a conta listar a foto
    }
    for (const foto of mortas) if (remotas.has(foto)) {
      if (parar()) return;
      await nuvem.apagar(id, nomeFoto(foto)).catch((e) => { if (!/ 404$/.test(e?.message)) throw e; });
      remotas.delete(foto);
    }
    if (parar()) return;
    falhas = 0;
    if (ops !== mandar) { agendar(); return dizer('enviando'); }
    if (pendente) agendar(REENVIO_MS / 3);
    dizer(amanha ? 'amanha' : 'salvo');
  }

  function sincronizar() {
    clearTimeout(timer);
    return (fila = fila.then(async () => {
      const minha = vez;
      try {
        await travar(passo);
      } catch (e) {
        if (minha !== vez) return;
        if (e?.codigo === 'auth') return dizer('local', 'Sessão vencida. Reconecte sua conta para enviar.');
        dizer(e?.codigo === 'rede' ? 'semRede' : e?.name === 'QuotaExceededError' ? 'semEspaco' : 'erro', String(e?.message || e));
        agendar(esperaReenvio(++falhas));
      }
    }));
  }
  function agendar(ms = espera) {
    clearTimeout(timer);
    timer = setTimeout(sincronizar, ms);
    timer?.unref?.();
  }

  const jardim = {
    get estado() { return est; },
    get situacao() { return estado; },
    get aberto() { return Boolean(onde); },
    sincronizar,

    /** Abre o caderno de uma conta e de um sítio; sem um dos dois, fecha e some da memória. */
    async abrir(conta, sitio) {
      const chave = conta && sitio ? `${conta}|${sitio}` : null;
      if (chave === (onde?.chave || null)) return;
      const minha = ++vez;
      clearTimeout(timer);
      onde = chave ? { conta, sitio, chave } : null;
      ops = [];
      est = new Map();
      enviado = null;
      baixados.clear();
      subidas.clear();
      remotas = new Map();
      aoMudar();
      if (!onde) return dizer('');
      const doc = await banco.ler('docs', chave).catch(() => null);
      if (minha !== vez) return;
      if (doc) trocar(juntar(ops, doc.ops));
      dizer('local');
      await sincronizar();
    },

    /** Grava anotações: primeiro no aparelho, depois na conta. Falhou no aparelho: lança, e nada é dito como salvo. */
    async anotar(...novas) {
      if (!onde) throw new Error('Entre na sua conta primeiro.');
      await guardar(novas);
      if (estado !== 'semRede') dizer(nuvem.sessao() && nuvem.token() && onde?.sitio !== 'url' ? 'enviando' : 'local');
      agendar();
    },

    /** O que outra aba deste navegador gravou. */
    async reler() {
      const daqui = onde;
      const doc = daqui && await banco.ler('docs', daqui.chave).catch(() => null);
      if (doc && onde === daqui) trocar(juntar(ops, doc.ops));
    },

    uso() {
      const { vivas } = fotos();
      let bytes = 0;
      for (const [id, f] of vivas) bytes += remotas.get(id) || f.b || 0;
      return { fotos: vivas.size, bytes };
    },

    /** blob já reduzido e sem metadados. Guarda o arquivo antes da anotação: foto anotada sempre existe em algum lugar. */
    async porFoto(a, blob, { d, w, h }) {
      if (!onde) throw new Error('Entre na sua conta primeiro.');
      const lugar = lugarParaFoto(jardim.uso(), blob.size);
      if (!lugar.pode) throw new Error(lugar.motivo);
      const o = novaAnotacao(a, '', { d, w, h, b: blob.size }, [], agora());
      o.c = `foto:${o.i}`;
      const k = chaveFoto(o.i);
      const por = () => banco.mudar('fotos', k, () => ({ blob, naConta: false }));
      try {
        await por();
      } catch (e) {
        if (!(await jardim.liberar())) throw new Error('Sem espaço neste aparelho para guardar a foto.', { cause: e });
        await por().catch(() => { throw new Error('Sem espaço neste aparelho para guardar a foto.'); });
      }
      await jardim.anotar(o);
      return { id: o.i, perto: lugar.perto };
    },

    /** Blob da foto: do aparelho ou da conta (e fica guardada). null = ainda não chegou. */
    async lerFoto(id) {
      const daqui = onde;
      if (!daqui) return null;
      const k = chaveFoto(id);
      const f = await banco.ler('fotos', k).catch(() => null);
      if (f || onde !== daqui) return onde === daqui ? f.blob : null;
      if (daqui.sitio === 'url' || !nuvem.token() || !remotas.has(id)) return null;
      const { blob } = await nuvem.baixar(projetoDoJardim(daqui.sitio), nomeFoto(id));
      if (onde !== daqui) return null;
      await banco.mudar('fotos', k, () => ({ blob, naConta: true })).catch(() => {});
      return blob;
    },

    /** Apaga do aparelho as fotos que já estão na conta. Devolve quantas. */
    async liberar() {
      let n = 0;
      for (const k of await banco.chaves('fotos')) {
        if (!k.startsWith(`${onde?.conta}|`) || !(await banco.ler('fotos', k))?.naConta) continue;
        await banco.apagar('fotos', k);
        n++;
      }
      return n;
    },

    /** Quantas coisas da conta aberta ainda não subiram. */
    async pendentes() {
      if (!onde) return 0;
      let n = (await banco.ler('docs', onde.chave))?.pendente ? 1 : 0;
      const { vivas } = fotos();
      for (const id of vivas.keys()) { const f = await banco.ler('fotos', chaveFoto(id)); if (f && !f.naConta) n++; }
      return n;
    },

    /** Apaga deste aparelho o caderno da conta aberta. O da conta continua. */
    async esquecer() {
      if (!onde) return;
      const { conta } = onde;
      await jardim.abrir(null);
      await fila.catch(() => {});
      for (const loja of ['docs', 'fotos']) for (const k of await banco.chaves(loja)) if (k.startsWith(`${conta}|`)) await banco.apagar(loja, k);
    },
  };
  return jardim;
}