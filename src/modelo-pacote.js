/**
 * Pacote do modelo fiel de um terreno: um modelo.json (o índice) e alguns arquivos .bin, todos só com dados.
 * O pacote é privado (conta do dono); aqui fica apenas o formato. Nada do pacote é executado.
 * Funções puras, usadas no site, no gerador do pacote e nos testes.
 */
export const NOME_MODELO = 'modelo.json';
export const LIMITE_ARQUIVO = 24 * 1024 * 1024;
export const CAMADAS_MODELO = ['construcoes', 'arvores', 'canteiros', 'agua', 'cercas', 'chao'];
export const EFEITOS = ['padrao', 'folha', 'relva', 'chao', 'agua'];
export const BASES = ['standard', 'lambert', 'basico', 'linha'];
const NOME_BIN = /^modelo-[a-z0-9-]{1,60}\.bin$/;

const TIPO = { 1: [Uint8Array, 0xff], 2: [Uint16Array, 0xffff], 4: [Uint32Array, 0xffffffff] };

/** Números inteiros intercalados -> bytes por componente, em diferenças e separados por peso: comprime bem melhor. */
export function codificar(valores, comps, bytes) {
  const n = valores.length / comps;
  const out = new Uint8Array(valores.length * bytes);
  for (let c = 0, o = 0; c < comps; c++, o += n * bytes) {
    let antes = 0;
    for (let i = 0; i < n; i++) {
      const v = valores[i * comps + c] >>> 0;
      const d = (v - antes) >>> 0;
      antes = v;
      for (let b = 0; b < bytes; b++) out[o + b * n + i] = d >>> (8 * b);
    }
  }
  return out;
}

export function decodificar(dados, comps, bytes) {
  const [Classe, mascara] = TIPO[bytes];
  const out = new Classe(dados.length / bytes);
  const n = out.length / comps;
  for (let c = 0, o = 0; c < comps; c++, o += n * bytes) {
    let v = 0;
    for (let i = 0; i < n; i++) {
      let d = 0;
      for (let b = 0; b < bytes; b++) d |= dados[o + b * n + i] << (8 * b);
      v = (v + d) & mascara;
      out[i * comps + c] = v;
    }
  }
  return out;
}

/** Decimais -> inteiros de 8 ou 16 bits com mínimo e escala por componente. */
export function quantizar(valores, comps, bytes) {
  const teto = TIPO[bytes][1];
  const min = Array(comps).fill(Infinity);
  const max = Array(comps).fill(-Infinity);
  for (let i = 0; i < valores.length; i++) {
    const c = i % comps;
    min[c] = Math.min(min[c], valores[i]);
    max[c] = Math.max(max[c], valores[i]);
  }
  const esc = min.map((m, c) => (max[c] - m) / teto || 0);
  const q = new TIPO[bytes][0](valores.length);
  for (let i = 0; i < q.length; i++) q[i] = esc[i % comps] ? Math.round((valores[i] - min[i % comps]) / esc[i % comps]) : 0;
  return { q, min, esc };
}

export function desquantizar(q, { min, esc }) {
  const comps = min.length;
  const out = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) out[i] = min[i % comps] + q[i] * esc[i % comps];
  return out;
}

async function passar(bytes, Fluxo) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Fluxo('gzip'))).arrayBuffer());
}
export const compactar = (bytes) => passar(bytes, CompressionStream);
export const descompactar = (bytes) => passar(bytes, DecompressionStream);

/** Confere o índice antes de usar. Devolve o próprio objeto ou lança um erro que dá para mostrar. */
export function validarModelo(texto) {
  const m = typeof texto === 'string' ? JSON.parse(texto) : texto;
  const falha = (o) => { throw new Error(`Modelo inválido: ${o}`); };
  if (m?.formato !== 'modelo-fiel' || m.versao !== 1) falha('formato ou versão que este site não conhece');
  if (!Array.isArray(m.arquivos) || !m.arquivos.length || m.arquivos.length > 40) falha('lista de arquivos');
  for (const a of m.arquivos) {
    if (!NOME_BIN.test(a?.nome || '')) falha('nome de arquivo');
    if (!/^[0-9a-f]{64}$/.test(a.sha || '') || !(a.tamanho > 0 && a.tamanho <= LIMITE_ARQUIVO)) falha(`tamanho ou conferência de ${a.nome}`);
    if (!(a.etapa >= 1)) falha('etapa');
  }
  const { E, N, cota, giro } = m.encaixe || {};
  if (![E, N, cota, giro].every(Number.isFinite)) falha('encaixe no terreno');
  for (const b of Object.values(m.blocos || {})) {
    if (!m.arquivos[b?.arq] || !(b.ini >= 0) || !(b.tam >= 0)) falha('bloco fora do arquivo');
  }
  for (const k of Object.values(m.materiais || {})) {
    if (!BASES.includes(k.base) || !EFEITOS.includes(k.efeito)) falha('material desconhecido');
  }
  for (const x of m.malhas || []) {
    if (!CAMADAS_MODELO.includes(x.camada) || !m.geometrias?.[x.geo] || !m.materiais?.[x.material]) falha('peça sem camada, forma ou material');
  }
  if (!Array.isArray(m.itens)) falha('lista de plantas');
  const cods = new Set();
  for (const i of m.itens) {
    if (!i?.id || !i.cod || cods.has(i.cod) || ![i.x, i.z, i.altura, i.copa].every(Number.isFinite)) falha('planta sem código único ou medida');
    cods.add(i.cod);
  }
  return m;
}

/** Arquivos que faltam no aparelho, na ordem das etapas. guardados: conjunto de sha. */
export function faltamBaixar(modelo, guardados) {
  return modelo.arquivos.filter((a) => !guardados.has(a.sha)).sort((a, b) => a.etapa - b.etapa);
}

export async function sha256(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Item apontado: a copa (elipse na tela) que contém o ponto; entre várias, a mais próxima. limite = distância da parede na frente. */
export function itemNaTela(itens, ponto, projetar, limite = Infinity) {
  let melhor = null;
  let menor = Infinity;
  for (const a of itens) {
    const p = projetar(a); // { x, y, dist, escala } em pixels, ou null se estiver atrás
    if (!p || p.dist - a.copa / 2 > limite) continue;
    const k = Math.hypot((p.x - ponto.x) / Math.max(12, (a.copa / 2) * p.escala), (p.y - ponto.y) / Math.max(12, (a.altura / 2) * p.escala));
    const nota = p.dist * (0.6 + k);
    if (k < 1 && nota < menor) { menor = nota; melhor = a; }
  }
  return melhor;
}

/** Colisão da caminhada. dados: { paredes: [[x,z,x,z]], redondos: [[x,z,r]], pisos: [[x,z,x,z,y]], limite, vedados }. */
export function criarColisao(dados, altura, dentro) {
  const { paredes, redondos, pisos, limite, vedados = [] } = dados;
  const RAIO = 0.28;
  const maisPerto = ([a, b, c, d], x, z) => {
    const vx = c - a;
    const vz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * vx + (z - b) * vz) / (vx * vx + vz * vz || 1)));
    return [x - a - vx * t, z - b - vz * t];
  };
  const piso = (x, z) => {
    let h = altura(x, z);
    for (const [a, b, c, d, y] of pisos) if (x > a && x < c && z > b && z < d && y > h) h = y;
    return h;
  };
  const empurra = (x, z) => {
    for (let volta = 0; volta < 4; volta++) {
      for (const p of paredes) {
        const [dx, dz] = maisPerto(p, x, z);
        const l = Math.hypot(dx, dz);
        if (l < RAIO && l > 1e-5) { x += (dx * (RAIO - l)) / l; z += (dz * (RAIO - l)) / l; }
      }
      for (const [a, b, r] of redondos) {
        const dx = x - a;
        const dz = z - b;
        const l = Math.hypot(dx, dz);
        const m = r + RAIO;
        if (l < m && l > 1e-5) { x += (dx * (m - l)) / l; z += (dz * (m - l)) / l; }
      }
    }
    return [x, z];
  };
  const cabe = (x, z) => dentro([x, z], limite) && !vedados.some((v) => dentro([x, z], v)) && paredes.every((p) => Math.hypot(...maisPerto(p, x, z)) > 0.24);
  /** Anda em passos curtos, para nunca pular uma parede. */
  const andar = (pe, dx, dz) => {
    const n = Math.ceil(Math.hypot(dx, dz) / 0.1);
    for (let i = 0; i < n; i++) {
      const [x, z] = empurra(pe.x + dx / n, pe.z + dz / n);
      if (!cabe(x, z) || Math.hypot(x - pe.x, z - pe.z) > 0.35 || piso(x, z) - piso(pe.x, pe.z) > 0.55) return;
      pe.x = x;
      pe.z = z;
    }
  };
  return { piso, cabe, andar };
}
