/**
 * Camadas do sítio (paisagismo): áreas (grama, brita…), linhas (cerca, caminho…) e objetos (árvores, portão…).
 * Funções puras, sem Three.js: validar, editar (com desfazer), decidir a sincronia com a nuvem e calcular sombras.
 * Coordenadas sempre em UTM (E, N), as mesmas do terreno.json; a conversão para a cena fica em site-pack.js.
 */
import { computeSunPosition } from './geometry.js?v=0.15.0';
import { pointInPolygon } from './site-pack.js?v=0.15.0';

export const NOME_CAMADAS = 'camadas.json';
export const TIPOS_AREA = ['grama', 'brita', 'terra', 'agua', 'horta', 'calcada'];
export const TIPOS_LINHA = ['cerca', 'muro', 'caminho', 'estrada'];
export const TIPOS_OBJETO = ['arvore', 'arbusto', 'palmeira', 'portao', 'poste', 'caixa-dagua'];
export const TIPOS_PLANTA = ['arvore', 'arbusto', 'palmeira'];

export const ROTULOS = {
  grama: 'Grama', brita: 'Brita', terra: 'Terra', agua: 'Água', horta: 'Horta', calcada: 'Calçada',
  cerca: 'Cerca', muro: 'Muro', caminho: 'Caminho', estrada: 'Estrada',
  arvore: 'Árvore', arbusto: 'Arbusto', palmeira: 'Palmeira', portao: 'Portão', poste: 'Poste', 'caixa-dagua': "Caixa-d'água",
};

/** Cor base de cada tipo de área e linha (a textura é desenhada em cima). */
export const CORES_TIPO = {
  grama: '#7fae5b', brita: '#bdb6aa', terra: '#a7825e', agua: '#5d9cc0', horta: '#6f8f3e', calcada: '#d4cfc6',
  cerca: '#8a6b4a', muro: '#cfc8bb', caminho: '#c9b48f', estrada: '#9d968b',
  portao: '#5b4a3a', poste: '#6b6f73', 'caixa-dagua': '#7aa0b8',
};

/** Espécies padrão pensadas para o litoral de SC (alturas e copas típicas de adulto, em metros). Editáveis. */
export const ESPECIES_PADRAO = [
  { id: 'pitangueira', nome: 'Pitangueira', tipo: 'arvore', cor: '#4f8a3c', altura_m: 4, copa_m: 3.5 },
  { id: 'jabuticabeira', nome: 'Jabuticabeira', tipo: 'arvore', cor: '#3e6b35', altura_m: 5, copa_m: 4.5 },
  { id: 'araca', nome: 'Araçá', tipo: 'arbusto', cor: '#6f9a48', altura_m: 3, copa_m: 2.5 },
  { id: 'goiabeira', nome: 'Goiabeira', tipo: 'arvore', cor: '#7ba05b', altura_m: 5, copa_m: 5 },
  { id: 'aroeira-vermelha', nome: 'Aroeira-vermelha', tipo: 'arvore', cor: '#5a7d3a', altura_m: 6, copa_m: 5 },
  { id: 'ipe-amarelo', nome: 'Ipê-amarelo', tipo: 'arvore', cor: '#e2bd3c', altura_m: 10, copa_m: 7 },
  { id: 'palmito-jucara', nome: 'Palmito-juçara', tipo: 'palmeira', cor: '#4d7a3f', altura_m: 10, copa_m: 3 },
  { id: 'limoeiro', nome: 'Limoeiro', tipo: 'arvore', cor: '#5c9a46', altura_m: 4, copa_m: 3.5 },
  { id: 'laranjeira', nome: 'Laranjeira', tipo: 'arvore', cor: '#4c8c3a', altura_m: 5, copa_m: 4 },
  { id: 'bananeira', nome: 'Bananeira', tipo: 'palmeira', cor: '#8db84a', altura_m: 4, copa_m: 4 },
  { id: 'grama-amendoim', nome: 'Grama-amendoim', tipo: 'area', cor: '#6fae4a', altura_m: 0.2, copa_m: 0 },
];

const MAX = { areas: 200, linhas: 300, objetos: 1000, pontos: 2000, especies: 60 };
const txt = (v, n = 60) => (v == null ? '' : String(v)).slice(0, n);
const num = (v) => (v === '' || v == null ? NaN : Number(v));
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const corOk = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : null);

export const vazias = () => ({ versao: 1, areas: [], linhas: [], objetos: [] });

function pontos(lista, min) {
  if (!Array.isArray(lista)) return null;
  const out = [];
  for (const p of lista.slice(0, MAX.pontos)) {
    const E = num(p?.[0]);
    const N = num(p?.[1]);
    if (Number.isFinite(E) && Number.isFinite(N)) out.push([E, N]);
  }
  return out.length >= min ? out : null;
}

function anel(lista) {
  const r = pontos(lista, 3);
  if (!r) return null;
  const [a, b] = [r[0], r[r.length - 1]];
  if (r.length > 3 && a[0] === b[0] && a[1] === b[1]) r.pop();
  return r.length >= 3 ? r : null;
}

function normalizarEspecie(e) {
  const id = txt(e?.id || e?.nome, 40).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!id) return null;
  const tipo = ['arvore', 'arbusto', 'palmeira', 'area'].includes(e.tipo) ? e.tipo : 'arvore';
  const alt = num(e.altura_m);
  const copa = num(e.copa_m);
  return {
    id,
    nome: txt(e.nome || id) || id,
    tipo,
    cor: corOk(e.cor) || '#5a8a40',
    altura_m: Number.isFinite(alt) ? limitar(alt, 0.1, 40) : 4,
    copa_m: Number.isFinite(copa) ? limitar(copa, 0, 30) : 3,
  };
}

/** Espécies em uso: as do arquivo (se ele trouxer) ou as padrão. */
export function especiesDe(camadas) {
  return camadas?.especies?.length ? camadas.especies : ESPECIES_PADRAO;
}

/**
 * Lê e limpa camadas vindas de camadas.json, do campo "camadas" do terreno.json ou do próprio app.
 * Nunca lança por item ruim: o item é descartado. Dá id a quem não tem.
 */
export function normalizarCamadas(raw) {
  let j = raw;
  if (typeof j === 'string') j = j.trim() ? JSON.parse(j) : {};
  if (j && typeof j === 'object' && j.camadas && typeof j.camadas === 'object' && !Array.isArray(j.camadas)) j = j.camadas;
  if (!j || typeof j !== 'object') return vazias();
  const out = vazias();
  // Ids válidos do arquivo ficam reservados; repetidos ou ausentes ganham um novo que não colide.
  const limpo = (v) => txt(v, 40).replace(/[^\w-]/g, '');
  const reservados = new Set();
  for (const k of ['areas', 'linhas', 'objetos']) for (const it of Array.isArray(j[k]) ? j[k] : []) if (limpo(it?.id)) reservados.add(limpo(it.id));
  const usados = new Set();
  const idFinal = (v, prefixo) => {
    let id = limpo(v);
    if (!id || usados.has(id)) {
      let n = 1;
      while (usados.has(`${prefixo}${n}`) || reservados.has(`${prefixo}${n}`)) n++;
      id = `${prefixo}${n}`;
    }
    usados.add(id);
    return id;
  };
  if (Array.isArray(j.especies)) {
    const vistos = new Set();
    out.especies = j.especies.slice(0, MAX.especies).map(normalizarEspecie).filter((e) => e && !vistos.has(e.id) && vistos.add(e.id));
    if (!out.especies.length) delete out.especies;
  }
  const especies = out.especies || ESPECIES_PADRAO;
  for (const a of (Array.isArray(j.areas) ? j.areas : []).slice(0, MAX.areas)) {
    const contorno = anel(a?.contorno);
    if (!contorno || !TIPOS_AREA.includes(a.tipo)) continue;
    const item = { id: idFinal(a.id, 'a'), tipo: a.tipo, contorno, nome: txt(a.nome) };
    if (a.especie) item.especie = txt(a.especie, 40);
    out.areas.push(item);
  }
  for (const l of (Array.isArray(j.linhas) ? j.linhas : []).slice(0, MAX.linhas)) {
    const pts = pontos(l?.pontos, 2);
    if (!pts || !TIPOS_LINHA.includes(l.tipo)) continue;
    out.linhas.push({ id: idFinal(l.id, 'l'), tipo: l.tipo, pontos: pts, nome: txt(l.nome) });
  }
  for (const o of (Array.isArray(j.objetos) ? j.objetos : []).slice(0, MAX.objetos)) {
    const E = num(o?.E);
    const N = num(o?.N);
    if (!Number.isFinite(E) || !Number.isFinite(N) || !TIPOS_OBJETO.includes(o.tipo)) continue;
    const alt = num(o.altura_m);
    const copa = num(o.copa_m);
    const esp = o.especie ? especies.find((e) => e.id === o.especie && e.tipo !== 'area') : null;
    const item = {
      id: idFinal(o.id, 'o'),
      tipo: o.tipo,
      E, N,
      altura_m: Number.isFinite(alt) ? limitar(alt, 0.2, 40) : esp?.altura_m ?? alturaPadrao(o.tipo),
      copa_m: Number.isFinite(copa) ? limitar(copa, 0.1, 30) : esp?.copa_m || copaPadrao(o.tipo),
      nome: txt(o.nome),
    };
    if (o.especie) item.especie = txt(o.especie, 40);
    if (typeof o.plantado_em === 'string' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(o.plantado_em)) item.plantado_em = o.plantado_em;
    if (Number.isFinite(num(o.giro_graus))) item.giro_graus = ((num(o.giro_graus) % 360) + 360) % 360;
    out.objetos.push(item);
  }
  return out;
}

function alturaPadrao(tipo) {
  return { arvore: 5, arbusto: 1.5, palmeira: 8, portao: 1.6, poste: 6, 'caixa-dagua': 4 }[tipo] || 2;
}
function copaPadrao(tipo) {
  return { arvore: 4, arbusto: 1.5, palmeira: 3, portao: 3.5, poste: 0.3, 'caixa-dagua': 1.6 }[tipo] || 1;
}

/** Texto estável para salvar (camadas.json). */
export function serializarCamadas(c) {
  const n = normalizarCamadas(c);
  return `${JSON.stringify(n, null, 1)}\n`;
}

export const contarCamadas = (c) => ({ areas: c?.areas?.length || 0, linhas: c?.linhas?.length || 0, objetos: c?.objetos?.length || 0 });

/**
 * De onde vêm as camadas ao abrir o sítio: camadas.json se existir, senão o campo "camadas" do terreno.json, senão nenhuma.
 * Um camadas.json quebrado não derruba a abertura: cai no terreno e devolve o erro para avisar.
 */
export function camadasIniciais({ camadasTexto = null, terrenoMeta = null } = {}) {
  let erro = null;
  if (camadasTexto) {
    try {
      return { camadas: normalizarCamadas(camadasTexto), origem: NOME_CAMADAS, erro };
    } catch (err) {
      erro = err;
    }
  }
  const meta = typeof terrenoMeta === 'string' ? JSON.parse(terrenoMeta) : terrenoMeta;
  if (meta?.camadas && typeof meta.camadas === 'object') return { camadas: normalizarCamadas(meta.camadas), origem: 'terreno.json', erro };
  return { camadas: vazias(), origem: 'nenhuma', erro };
}

/**
 * O que fazer com camadas.json ao conferir a nuvem.
 * 'baixar': o servidor tem versão diferente da guardada; 'subir': há camadas do aparelho que nunca subiram;
 * 'apagar': o arquivo foi removido no servidor (volta às camadas do terreno); 'manter': nada a fazer.
 */
export function decidirCamadasNuvem({ temLocal = false, shaLocal = '', shaRemoto = '', pendente = false } = {}) {
  if (pendente) return 'manter';
  if (shaRemoto) return shaRemoto === shaLocal ? 'manter' : 'baixar';
  if (temLocal) return shaLocal ? 'apagar' : 'subir';
  return 'manter';
}

// ---------- Edição (sempre devolve um objeto novo; o anterior fica para o desfazer) ----------
const clonar = (c) => JSON.parse(JSON.stringify(c || vazias()));

function novoId(c, prefixo) {
  const usados = new Set([...(c.areas || []), ...(c.linhas || []), ...(c.objetos || [])].map((x) => x.id));
  let n = 1;
  while (usados.has(`${prefixo}${n}`)) n++;
  return `${prefixo}${n}`;
}

/** Acha um item por id em qualquer lista: { lista: 'objetos'|'areas'|'linhas', item, indice } ou null. */
export function acharItem(c, id) {
  for (const lista of ['objetos', 'areas', 'linhas']) {
    const indice = (c?.[lista] || []).findIndex((x) => x.id === id);
    if (indice >= 0) return { lista, item: c[lista][indice], indice };
  }
  return null;
}

export function novoObjeto(c, dados) {
  const out = clonar(c);
  const esp = especiesDe(c).find((e) => e.id === dados.especie);
  const tipo = TIPOS_OBJETO.includes(dados.tipo) ? dados.tipo : (esp && esp.tipo !== 'area' ? esp.tipo : 'arvore');
  const id = novoId(out, 'o');
  const bruto = {
    id, tipo,
    E: dados.E, N: dados.N,
    altura_m: dados.altura_m ?? esp?.altura_m,
    copa_m: dados.copa_m ?? esp?.copa_m,
    nome: dados.nome || esp?.nome || ROTULOS[tipo],
    especie: TIPOS_PLANTA.includes(tipo) ? (dados.especie || undefined) : undefined,
    plantado_em: dados.plantado_em,
  };
  const [item] = normalizarCamadas({ objetos: [bruto] }).objetos;
  if (!item) throw new Error('Posição ou tipo inválido.');
  item.id = id;
  out.objetos.push(item);
  return { camadas: out, id };
}

export function moverObjeto(c, id, E, N) {
  const out = clonar(c);
  const o = out.objetos.find((x) => x.id === id);
  if (!o || !Number.isFinite(E) || !Number.isFinite(N)) return out;
  o.E = E;
  o.N = N;
  return out;
}

export function editarObjeto(c, id, patch) {
  const out = clonar(c);
  const i = out.objetos.findIndex((x) => x.id === id);
  if (i < 0) return out;
  const [item] = normalizarCamadas({ objetos: [{ ...out.objetos[i], ...patch }] }).objetos;
  if (item) out.objetos[i] = { ...item, id };
  return out;
}

export function apagarItem(c, id) {
  const out = clonar(c);
  for (const k of ['objetos', 'areas', 'linhas']) out[k] = out[k].filter((x) => x.id !== id);
  return out;
}

export function novaArea(c, { tipo, contorno, nome = '', especie = '' }) {
  const out = clonar(c);
  const id = novoId(out, 'a');
  const [item] = normalizarCamadas({ areas: [{ tipo, contorno, nome: nome || ROTULOS[tipo], especie: especie || undefined }] }).areas;
  if (!item) throw new Error('Área precisa de um tipo e de pelo menos 3 cantos.');
  item.id = id;
  out.areas.push(item);
  return { camadas: out, id };
}

export function novaLinha(c, { tipo, pontos: pts, nome = '' }) {
  const out = clonar(c);
  const id = novoId(out, 'l');
  const [item] = normalizarCamadas({ linhas: [{ tipo, pontos: pts, nome: nome || ROTULOS[tipo] }] }).linhas;
  if (!item) throw new Error('Linha precisa de um tipo e de pelo menos 2 pontos.');
  item.id = id;
  out.linhas.push(item);
  return { camadas: out, id };
}

/** Cria ou troca uma espécie na lista do arquivo (copia as padrão na primeira edição). */
export function salvarEspecie(c, esp) {
  const out = clonar(c);
  const e = normalizarEspecie(esp);
  if (!e) throw new Error('Dê um nome para a espécie.');
  const lista = (out.especies?.length ? out.especies : clonar({ e: ESPECIES_PADRAO }).e).filter((x) => x.id !== e.id);
  lista.push(e);
  out.especies = lista.slice(-MAX.especies);
  return out;
}

export function apagarEspecie(c, id) {
  const out = clonar(c);
  out.especies = (out.especies?.length ? out.especies : clonar({ e: ESPECIES_PADRAO }).e).filter((x) => x.id !== id);
  if (!out.especies.length) delete out.especies;
  return out;
}

/** Pilha de desfazer/refazer de estados inteiros (camadas são pequenas). */
export function criarHistorico(inicial = vazias(), limite = 60) {
  let pilha = [clonar(inicial)];
  let pos = 0;
  return {
    atual: () => pilha[pos],
    aplicar(novo) {
      pilha = pilha.slice(0, pos + 1);
      pilha.push(clonar(novo));
      if (pilha.length > limite) pilha.shift();
      pos = pilha.length - 1;
      return pilha[pos];
    },
    desfazer() {
      if (pos > 0) pos--;
      return pilha[pos];
    },
    refazer() {
      if (pos < pilha.length - 1) pos++;
      return pilha[pos];
    },
    podeDesfazer: () => pos > 0,
    podeRefazer: () => pos < pilha.length - 1,
    reiniciar(c) {
      pilha = [clonar(c)];
      pos = 0;
      return pilha[0];
    },
  };
}

// ---------- Sombra por estação ----------
export const DATAS_SOMBRA = [
  { rotulo: '21/12', mes: 12, estacao: 'verão' },
  { rotulo: '21/06', mes: 6, estacao: 'inverno' },
];
export const HORAS_SOMBRA = [9, 12, 15];

/** Envoltória convexa (cadeia monótona). Pontos [x, y]. */
export function envoltoriaConvexa(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const baixo = [];
  for (const q of p) {
    while (baixo.length >= 2 && cruz(baixo[baixo.length - 2], baixo[baixo.length - 1], q) <= 0) baixo.pop();
    baixo.push(q);
  }
  const cima = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (cima.length >= 2 && cruz(cima[cima.length - 2], cima[cima.length - 1], q) <= 0) cima.pop();
    cima.push(q);
  }
  cima.pop();
  baixo.pop();
  return baixo.concat(cima);
}

/**
 * Projeta um ponto [E, N, cota] no terreno, andando no sentido contrário ao sol.
 * sol: direção para o sol em coordenadas da cena (x leste, y cima, z sul). alturaFn(E, N) = cota absoluta.
 */
export function projetarNoTerreno([E, N, cota], sol, alturaFn, { passo = 0.25, max = 250 } = {}) {
  const dE = -sol.x;
  const dN = sol.z; // z da cena aponta para o sul
  const dH = -sol.y;
  if (!(sol.y > 0.01)) return null;
  let anterior = { E, N, h: cota, d: cota - alturaFn(E, N) };
  if (!(anterior.d > 0)) return [E, N];
  for (let t = passo; t <= max; t += passo) {
    const pE = E + dE * t;
    const pN = N + dN * t;
    const h = cota + dH * t;
    const chao = alturaFn(pE, pN);
    if (!Number.isFinite(chao)) return [pE, pN];
    const d = h - chao;
    if (d <= 0) {
      const f = anterior.d / (anterior.d - d);
      return [anterior.E + (pE - anterior.E) * f, anterior.N + (pN - anterior.N) * f];
    }
    anterior = { E: pE, N: pN, h, d };
  }
  return null;
}

/** Forma da copa (centro e meios-eixos) a partir da altura e da largura da copa. */
export function formaCopa(o) {
  const r = Math.max(0.1, o.copa_m / 2);
  if (o.tipo === 'palmeira') return { centro: o.altura_m - r * 0.25, raio: r, meiaAltura: Math.min(r * 0.35, o.altura_m * 0.15), tronco: 0.12 };
  if (o.tipo === 'arbusto') {
    const v = Math.min(r * 0.8, o.altura_m / 2);
    return { centro: o.altura_m - v, raio: r, meiaAltura: v, tronco: 0 };
  }
  const v = Math.min(o.altura_m * 0.4, r * 0.9);
  return { centro: o.altura_m - v, raio: r, meiaAltura: v, tronco: Math.max(0.08, Math.min(0.3, o.altura_m * 0.03)) };
}

/**
 * Sombra de uma planta no terreno para uma posição do sol: polígono (envoltória da copa projetada) e a linha do tronco.
 * Devolve null à noite ou com o sol baixo demais (< 3°).
 */
export function sombraPlanta(o, sol, alturaFn) {
  if (!sol || !(sol.y > Math.sin((3 * Math.PI) / 180))) return null;
  const base = alturaFn(o.E, o.N);
  if (!Number.isFinite(base)) return null;
  const f = formaCopa(o);
  const pts = [];
  const anel = 16;
  for (const lat of [-0.75, -0.35, 0, 0.35, 0.75]) {
    const rr = f.raio * Math.cos(lat * (Math.PI / 2));
    const yy = f.centro + f.meiaAltura * Math.sin(lat * (Math.PI / 2));
    for (let k = 0; k < anel; k++) {
      const a = (k / anel) * Math.PI * 2;
      const p = projetarNoTerreno([o.E + Math.cos(a) * rr, o.N + Math.sin(a) * rr, base + yy], sol, alturaFn);
      if (p) pts.push(p);
    }
  }
  if (pts.length < 3) return null;
  const poligono = envoltoriaConvexa(pts);
  const topoTronco = projetarNoTerreno([o.E, o.N, base + Math.max(0, f.centro - f.meiaAltura)], sol, alturaFn) || [o.E, o.N];
  let comprimento = 0;
  for (const [E, N] of poligono) comprimento = Math.max(comprimento, Math.hypot(E - o.E, N - o.N));
  return { poligono, tronco: [[o.E, o.N], topoTronco], comprimento };
}

/** As 6 sombras (21/12 e 21/06 às 9h, 12h e 15h) de uma planta. */
export function sombrasEstacao(o, { lat, lon, alturaFn, solFn = computeSunPosition } = {}) {
  const out = [];
  for (const d of DATAS_SOMBRA) {
    for (const hora of HORAS_SOMBRA) {
      const sol = solFn(lat, lon, d.mes, hora);
      const s = sol.isDaylight ? sombraPlanta(o, sol.direction, alturaFn) : null;
      out.push({ ...d, hora, sol: { elevacao: sol.elevationDeg, azimute: sol.azimuthDeg }, sombra: s });
    }
  }
  return out;
}

function segmentosCruzam(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

/** Dois polígonos se tocam (um vértice dentro do outro ou arestas que se cruzam)? */
export function poligonosTocam(p, q) {
  if (!p?.length || !q?.length) return false;
  if (p.some((v) => pointInPolygon(v, q)) || q.some((v) => pointInPolygon(v, p))) return true;
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      if (segmentosCruzam(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length])) return true;
    }
  }
  return false;
}

/** Ponto mais próximo de um objeto (para tocar e selecionar no mapa), dentro de um raio. */
export function objetoMaisProximo(c, E, N, raio = 2) {
  let melhor = null;
  for (const o of c?.objetos || []) {
    const d = Math.hypot(o.E - E, o.N - N);
    const alcance = Math.max(raio, (o.copa_m || 0) / 2);
    if (d <= alcance && (!melhor || d < melhor.d)) melhor = { id: o.id, d };
  }
  return melhor?.id || null;
}

/** Área que contém o ponto ou linha a menos de 1,5 m dele (para apagar tocando). */
export function itemNoPonto(c, E, N) {
  const obj = objetoMaisProximo(c, E, N);
  if (obj) return obj;
  for (const l of c?.linhas || []) {
    for (let i = 0; i < l.pontos.length - 1; i++) {
      if (distanciaSegmento([E, N], l.pontos[i], l.pontos[i + 1]) < 1.5) return l.id;
    }
  }
  for (let i = (c?.areas || []).length - 1; i >= 0; i--) {
    if (pointInPolygon([E, N], c.areas[i].contorno)) return c.areas[i].id;
  }
  return null;
}

export function distanciaSegmento(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L ? limitar(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L, 0, 1) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
