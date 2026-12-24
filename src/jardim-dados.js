// jardim-dados.js — regras do caderno do jardim, sem tela nem rede (testadas em tests/jardim.test.mjs):
// anotações que nunca se perdem entre aparelhos, tarefas do mês, crescimento, limites e limpeza das fotos.
//
// Cada mudança é uma anotação { i, a, c, v, em, s }: i = código único; a = planta (ou "grama:<id>"); c = campo;
// v = valor (null = removido); em = quando; s = códigos das anotações que ela substitui (as que a pessoa estava vendo).
// Juntar dois aparelhos é a união das listas. O valor de um campo é a anotação que nenhuma outra substitui; se sobram
// duas, os dois aparelhos mudaram sem se ver: a tela mostra a mais nova e oferece a outra.
import { ESPECIES, FONTES, GRAMAS } from './jardim-catalogo.js?v=0.22.2';

export const FORMATO = 1;
export const TIPO_JARDIM = 'jardim';
export const LIMITES = { lado: 1280, bytesFoto: 900 * 1024, fotos: 600, total: 200 * 1024 * 1024, porDia: 150, notas: 4000, aviso: 0.8 };
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
/** Tarefas que se marcam como feitas; flor e colheita são só aviso do que esperar; plantio é sugestão. */
export const TAREFAS = { adubo: 'Adubar', poda: 'Podar', corte: 'Cortar a grama' };

// ---------- Anotações ----------

const valida = (o) => o && typeof o.i === 'string' && typeof o.a === 'string' && typeof o.c === 'string' && Number.isFinite(o.em) && Array.isArray(o.s) && 'v' in o;

export function novaAnotacao(a, c, v, s = [], em = Date.now()) {
  const b = globalThis.crypto.getRandomValues(new Uint8Array(9));
  return { i: [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), a, c, v, em, s: [...s] };
}

/** União sem repetir. Devolve a própria lista `a` se nada novo entrou. */
export function juntar(a, b) {
  const tem = new Set(a.map((o) => o.i));
  const novas = b.filter((o) => valida(o) && !tem.has(o.i) && tem.add(o.i));
  return novas.length ? [...a, ...novas] : a;
}

export const contem = (grande, pequena) => {
  const tem = new Set(grande.map((o) => o.i));
  return pequena.every((o) => tem.has(o.i));
};

/** Lê o arquivo de um aparelho: null = não serve; 'novo' = de um Estúdio mais novo. */
export function lerArquivoJardim(texto) {
  let d;
  try { d = JSON.parse(texto); } catch { return null; }
  if (d?.versao > FORMATO) return 'novo';
  return d?.versao === FORMATO && Array.isArray(d.ops) ? d.ops.filter(valida) : null;
}

/** Estado: planta → campo → anotações vigentes, da mais nova para a mais antiga. */
export function montarEstado(ops) {
  const trocadas = new Set(ops.flatMap((o) => o.s));
  const est = new Map();
  for (const o of ops) {
    if (trocadas.has(o.i)) continue;
    if (!est.has(o.a)) est.set(o.a, new Map());
    const campos = est.get(o.a);
    campos.set(o.c, [...(campos.get(o.c) || []), o]);
  }
  for (const campos of est.values()) for (const l of campos.values()) l.sort((x, y) => y.em - x.em || (x.i < y.i ? 1 : -1));
  return est;
}

export const vigentes = (est, a, c) => est.get(a)?.get(c) || [];
export const valor = (est, a, c) => vigentes(est, a, c)[0]?.v ?? null;
export const idsVigentes = (est, a, c) => vigentes(est, a, c).map((o) => o.i);
/** A outra versão do campo, quando dois aparelhos mudaram sem se ver. */
export const outraVersao = (est, a, c) => {
  const [x, ...r] = vigentes(est, a, c);
  return r.find((o) => JSON.stringify(o.v) !== JSON.stringify(x.v)) || null;
};
/** Lista de registros de um tipo ("feito:", "foto:"). Remoção vence, se um aparelho removeu e o outro mudou. */
export function registros(est, a, prefixo) {
  const r = [];
  for (const [c, l] of est.get(a) || []) if (c.startsWith(prefixo) && l.every((o) => o.v !== null)) r.push({ id: c.slice(prefixo.length), ...l[0].v });
  return r.sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : 0));
}

// ---------- Datas ----------

const dois = (n) => String(n).padStart(2, '0');
export const diaDe = (d) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
const emDia = (s) => { const [a, m = 1, d = 1] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const somarDias = (s, n) => { const d = emDia(s); d.setDate(d.getDate() + n); return diaDe(d); };

/** "2021", "05/2021" ou "10/05/2021" → "2021", "2021-05", "2021-05-10". '' = vazio; null = não entendi ou futuro. */
export function lerData(texto, hoje = diaDe(new Date())) {
  const t = String(texto || '').trim();
  if (!t) return '';
  const m = /^(?:(?:(\d{1,2})[/.-])?(\d{1,2})[/.-])?(\d{4})$/.exec(t);
  if (!m) return null;
  const [, d, mes, ano] = m;
  if (+ano < 1800 || (mes && (+mes < 1 || +mes > 12))) return null;
  const s = [ano, mes && dois(mes), d && dois(d)].filter(Boolean).join('-');
  if (d && diaDe(emDia(s)) !== s) return null;
  return s > hoje.slice(0, s.length) ? null : s;
}
export const mostrarData = (s) => (s ? s.split('-').reverse().join('/') : '');

/** Idade em anos completos (aproximada quando só há o ano). */
export function idade(plantio, hoje) {
  if (!plantio) return null;
  const p = `${plantio}${plantio.length === 4 ? '-07-01' : plantio.length === 7 ? '-01' : ''}`;
  return Math.max(0, hoje.slice(0, 4) - p.slice(0, 4) - (hoje.slice(5) < p.slice(5) ? 1 : 0));
}

// ---------- Catálogo ----------

const PORID = new Map([...ESPECIES, ...GRAMAS].map((e) => [e.id, e]));
export const especie = (id) => PORID.get(id) || null;
const plano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const semParenteses = (n) => n.replace(/\(.*?\)/g, '');

/** Busca por nome popular ou científico. */
export function buscarEspecies(texto, lista = ESPECIES) {
  const p = plano(texto).split(' ').filter(Boolean);
  const nota = (e) => (plano(e.n).startsWith(p[0] || '') ? 0 : 1);
  return lista.filter((e) => { const t = plano(`${e.n} ${e.c}`); return p.every((x) => t.includes(x)); })
    .sort((a, b) => nota(a) - nota(b) || a.n.localeCompare(b.n, 'pt-BR'));
}

/**
 * Espécie de uma planta: a que a pessoa definiu; senão o nome do levantamento, que só vale como certo se foi confirmado
 * e bate por inteiro com o catálogo. { id, nome, certa, origem: 'pessoa' | 'levantamento' | null, naoSei }
 */
export function especieDaPlanta(est, item) {
  const v = valor(est, item.id, 'especie');
  if (v?.naoSei) return { id: null, nome: 'Não sei', certa: false, origem: 'pessoa', naoSei: true };
  if (v?.livre) return { id: null, nome: v.livre, certa: true, origem: 'pessoa' };
  if (v?.id) return { id: v.id, nome: especie(v.id)?.n || v.id, certa: true, origem: 'pessoa' };
  if (item.tipo === 'canteiro') return { id: null, nome: '', certa: false, origem: null };
  const nome = ` ${plano(item.nome)} `;
  const inteiro = ESPECIES.filter((e) => nome.includes(` ${plano(semParenteses(e.n))} `));
  const parte = inteiro.length ? inteiro : ESPECIES.filter((e) => nome.includes(` ${plano(e.n).split(' ')[0]} `));
  if (parte.length !== 1) return { id: null, nome: '', certa: false, origem: null };
  const certa = Boolean(inteiro.length) && /^confirmada/i.test(item.certeza || '') && !/prov[aá]vel|confirmar/i.test(`${item.certeza} ${item.nome}`);
  return { id: parte[0].id, nome: parte[0].n, certa, origem: 'levantamento' };
}

export const nomesDasFontes = (f = []) => f.map((k) => ({ nome: FONTES[k]?.[0] || k, url: FONTES[k]?.[1] || null }));

/** Texto de segurança para um animal. Sem fonte nunca vira "seguro". */
export function seguranca(e, animal) {
  const q = e?.[animal];
  if (!q?.n) return { nivel: 'sem-fonte', texto: 'Sem fonte de toxicidade: não quer dizer que é segura', obs: q?.o || '', fontes: q?.f || [] };
  return { nivel: q.n === 'toxica' ? 'toxica' : 'listada', texto: q.n === 'toxica' ? 'Tóxica: não deixar ao alcance' : 'Listada como não tóxica', obs: q.o || '', fontes: q.f };
}

// ---------- Tarefas ----------

/** Janela de meses seguidos que contém o mês: { ini: 'aaaa-mm-dd', fim } ou null. O ano inteiro vira janela de um mês. */
export function janela(meses, ano, mes) {
  if (!meses?.includes(mes)) return null;
  const tem = (n) => meses.includes(((n - 1) % 12 + 12) % 12 + 1);
  let a = mes;
  let b = mes;
  if (meses.length < 12) {
    while (tem(a - 1)) a--;
    while (tem(b + 1)) b++;
  }
  return { ini: diaDe(new Date(ano, a - 1, 1, 12)), fim: diaDe(new Date(ano, b, 0, 12)) };
}

/**
 * Tarefas de um mês. alvos: [{ a, nome, esp }] só com espécie confirmada; hoje: 'aaaa-mm-dd'.
 * situacao: 'fazer', 'feito' ou 'adiado'. ok = tem fonte conferida; sem ok a tela diz "a confirmar".
 */
export function tarefasDoMes(est, alvos, ano, mes, hoje) {
  const ini = `${ano}-${dois(mes)}-01`;
  const fim = diaDe(new Date(ano, mes, 0, 12));
  const agora = hoje >= ini && hoje <= fim;
  const lista = [];
  for (const { a, nome, esp } of alvos) {
    const feitos = registros(est, a, 'feito:');
    for (const tipo of Object.keys(TAREFAS)) {
      const doTipo = feitos.filter((f) => f.t === tipo);
      const adia = vigentes(est, a, `adiar:${tipo}`)[0];
      const ate = adia?.v && !doTipo.some((f) => f.d >= diaDe(new Date(adia.em)) && f.d <= adia.v) ? adia.v : null;
      const regras = (esp?.t || []).filter((r) => r.t === tipo).map((r) => ({ r, j: janela(r.m, ano, mes) })).filter((x) => x.j);
      const adiadaParaCa = ate && (agora ? ate <= fim : ate >= ini && ate <= fim) && !doTipo.some((f) => f.d >= ate);
      if (!regras.length && !adiadaParaCa) continue;
      const base = regras[0]?.r || (esp?.t || []).find((r) => r.t === tipo) || {};
      const j = regras[0]?.j || { ini, fim };
      const naJanela = doTipo.filter((f) => f.d >= j.ini && f.d <= j.fim);
      const ultima = doTipo.find((f) => f.d <= (agora ? hoje : fim))?.d || null;
      let situacao = 'fazer';
      if (base.rep) {
        const noMes = naJanela.filter((f) => f.d >= ini && f.d <= fim);
        if (agora ? ultima && somarDias(ultima, base.rep) > hoje : noMes.length) situacao = 'feito';
      } else if (naJanela.length) situacao = 'feito';
      if (ate && ate > (agora ? hoje : fim)) situacao = 'adiado';
      else if (adiadaParaCa) situacao = 'fazer';
      lista.push({
        a, nome, esp, tipo, situacao, ate, ultima,
        proxima: situacao === 'feito' && base.rep && ultima ? somarDias(ultima, base.rep) : null,
        textos: (regras.length ? regras.map((x) => x.r) : [base]).filter((r) => r.x).map((r) => ({ x: r.x, r: r.r || '', f: r.f || [], ok: Boolean(r.ok) })),
        ok: Boolean(base.ok), semRitmo: Boolean(base.semRitmo), janela: j,
      });
    }
  }
  return lista;
}

/** Junta as tarefas iguais de plantas da mesma espécie numa linha só. */
export function agrupar(tarefas) {
  const m = new Map();
  for (const t of tarefas) {
    const k = `${t.tipo}|${t.esp?.id || t.a}|${t.situacao}`;
    if (!m.has(k)) m.set(k, { ...t, chave: k, plantas: [] });
    m.get(k).plantas.push(t);
  }
  return [...m.values()].sort((a, b) => Object.keys(TAREFAS).indexOf(a.tipo) - Object.keys(TAREFAS).indexOf(b.tipo) || (a.esp?.n || a.nome).localeCompare(b.esp?.n || b.nome, 'pt-BR'));
}

/** O que esperar no mês (flor e fruta) das espécies dadas. */
export function esperado(especies, mes) {
  return especies.flatMap((e) => ['flor', 'colheita'].flatMap((t) => {
    const r = e.t?.find((x) => x.t === t && x.m.includes(mes));
    return r ? [{ esp: e, tipo: t, ok: Boolean(r.ok), r: r.r || '', x: r.x || '' }] : [];
  }));
}

/** Espécies do catálogo com época de plantio no mês; as de cultivo proibido em SC (categoria 1) ficam de fora. */
export function bomParaPlantar(mes, lista = ESPECIES) {
  return lista.filter((e) => e.inv !== 1).flatMap((e) => {
    const r = e.t?.find((x) => x.t === 'plantio' && x.m.includes(mes));
    return r ? [{ esp: e, ok: Boolean(r.ok), x: r.x || '' }] : [];
  });
}

// ---------- Crescimento ----------

export const ALVOS = [['0', 'Hoje'], ['2', '+2'], ['5', '+5'], ['10', '+10'], ['adulta', 'Adulta']];
const meio = (v) => (v ? (v[0] + v[1]) / 2 : null);

/** Porte médio adulto { altura, copa } do catálogo, ou null. */
export const porteAdulto = (e) => (e?.alt ? { altura: meio(e.alt.v), copa: meio(e.copa?.v) } : null);

/** "muda", "jovem" ou "adulta" pela altura de hoje diante do porte adulto; null sem dado. */
export function fase(e, altura) {
  const p = porteAdulto(e);
  return p ? (altura < p.altura * 0.25 ? 'muda' : altura < p.altura * 0.75 ? 'jovem' : 'adulta') : null;
}

function naCurva(pontos, x, de, para) {
  for (let k = 1; k < pontos.length; k++) {
    const [a, b] = [pontos[k - 1], pontos[k]];
    if (x <= b[de]) return b[de] === a[de] ? b[para] : a[para] + ((x - a[de]) / (b[de] - a[de])) * (b[para] - a[para]);
  }
  return pontos[pontos.length - 1][para];
}

/**
 * Tamanho estimado de uma planta. quando: anos à frente ou 'adulta'. Parte da altura de hoje, acha a idade equivalente na
 * curva do catálogo e anda nela. Nunca encolhe. Sem porte ou curva no catálogo devolve null (não inventa).
 */
export function crescer(e, hoje, quando) {
  if (quando === 0 || quando === '0') return { altura: hoje.altura, copa: hoje.copa, h: 1, c: 1 };
  const porte = porteAdulto(e);
  if (!porte || !(hoje.altura > 0) || (quando !== 'adulta' && !e.curva)) return null;
  let alvo = porte.altura;
  if (quando !== 'adulta') {
    const pts = [[0, 0], ...e.curva.map(([a, h]) => [a, h])];
    const ultimo = pts[pts.length - 1];
    if (hoje.altura >= ultimo[1]) alvo = hoje.altura;
    else alvo = naCurva(pts, naCurva(pts, hoje.altura, 1, 0) + Number(quando), 0, 1);
  }
  const h = Math.max(1, alvo / hoje.altura);
  // Copa: com medida adulta no catálogo, caminha até ela junto com a altura; sem medida, abre na mesma proporção.
  let c = h;
  if (porte.copa && hoje.copa > 0) {
    const falta = porte.altura - hoje.altura;
    const parte = falta > 0 ? Math.min(1, (hoje.altura * h - hoje.altura) / falta) : 0;
    c = Math.max(1, (hoje.copa + (porte.copa - hoje.copa) * parte) / hoje.copa);
  }
  return { altura: hoje.altura * h, copa: hoje.copa * c, h, c };
}

// ---------- Fotos ----------

/** Pode guardar mais uma foto? { pode, motivo, perto } com o uso já contado (as que ainda vão subir entram na conta). */
export function lugarParaFoto(uso, novo = 0) {
  const { fotos, total, aviso } = LIMITES;
  if (uso.fotos + 1 > fotos) return { pode: false, motivo: `A conta guarda até ${fotos} fotos. Remova alguma para pôr outra.` };
  if (uso.bytes + novo > total) return { pode: false, motivo: `As fotos chegaram ao limite de ${total / 1048576} MB. Remova alguma para pôr outra.` };
  return { pode: true, perto: uso.fotos + 1 > fotos * aviso || uso.bytes + novo > total * aviso };
}

const marcador = (b, p) => (b[p] << 8) | b[p + 1];
/** Partes de um JPEG antes da imagem: [{ m, ini, fim }], e onde a imagem começa. null se não for JPEG. */
function partesJpeg(b) {
  if (b.length < 4 || marcador(b, 0) !== 0xffd8) return null;
  const partes = [];
  let p = 2;
  while (p + 4 <= b.length) {
    const m = marcador(b, p);
    if (m === 0xffda) return { partes, imagem: p };
    if ((m & 0xff00) !== 0xff00) return null;
    const fim = p + 2 + marcador(b, p + 2);
    if (fim > b.length || fim < p + 4) return null;
    partes.push({ m, ini: p, fim });
    p = fim;
  }
  return null;
}
const extra = (m) => (m >= 0xffe1 && m <= 0xffef) || m === 0xfffe; // local, aparelho, miniatura, autor, comentário

/** Tira do JPEG tudo que não é imagem. null se o arquivo não for um JPEG inteiro (não se guarda o que não deu para limpar). */
export function limparJpeg(bytes) {
  const q = partesJpeg(bytes);
  if (!q) return null;
  const ficam = [[0, 2], ...q.partes.filter((x) => !extra(x.m)).map((x) => [x.ini, x.fim]), [q.imagem, bytes.length]];
  const r = new Uint8Array(ficam.reduce((t, [a, b]) => t + b - a, 0));
  let p = 0;
  for (const [a, b] of ficam) { r.set(bytes.subarray(a, b), p); p += b - a; }
  // Depois do fim da imagem alguns celulares guardam outra foto ou um vídeo: fica só até o fim da primeira.
  for (let k = p - 2, i = 2 + ficam.slice(1, -1).reduce((t, [a, b]) => t + b - a, 0); i <= k; i++) if (r[i] === 0xff && r[i + 1] === 0xd9) return r.slice(0, i + 2);
  return r;
}
export const temMetadados = (bytes) => { const q = partesJpeg(bytes); return !q || q.partes.some((x) => extra(x.m)); };

/** Dia em que a foto foi tirada (só lê a data, para sugerir), 'aaaa-mm-dd' ou null. */
export function dataDaFoto(bytes) {
  const p = partesJpeg(bytes)?.partes.find((x) => x.m === 0xffe1);
  if (!p) return null;
  const t = new TextDecoder('latin1').decode(bytes.subarray(p.ini, p.fim));
  const datas = [...t.matchAll(/((?:19|20)\d\d):(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) \d\d:\d\d:\d\d/g)].map((m) => `${m[1]}-${m[2]}-${m[3]}`);
  return datas.sort()[0] || null; // a mais antiga é a do clique; as outras são de edição
}
