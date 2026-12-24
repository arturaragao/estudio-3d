/**
 * Pacote do modelo fiel de um terreno: um modelo.json (o índice) e alguns arquivos .bin, todos só com dados.
 * O pacote é privado (conta do dono); aqui fica apenas o formato. Nada do pacote é executado.
 * Funções puras, usadas no site, no gerador do pacote e nos testes.
 */
export const NOME_MODELO = 'modelo.json';
/** Casa de reforma (opcional): outro índice no mesmo formato, só com a casa que entra no lugar da de hoje. */
export const NOME_REFORMA = 'reforma.json';
export const LIMITE_ARQUIVO = 24 * 1024 * 1024;
export const CAMADAS_MODELO = ['construcoes', 'arvores', 'canteiros', 'agua', 'cercas', 'chao'];
export const EFEITOS = ['padrao', 'folha', 'relva', 'chao', 'agua'];
export const BASES = ['standard', 'lambert', 'basico', 'linha'];
/** Tetos folgados (várias vezes um terreno grande): um pacote defeituoso para aqui, com aviso, e não travando o aparelho. */
export const TETOS = {
  indice: 8 * 1024 * 1024, pacote: 80 * 1024 * 1024, arquivoAberto: 128 * 1024 * 1024, pacoteAberto: 256 * 1024 * 1024,
  ladoImagem: 8192, pixels: 160e6, imagens: 200, blocos: 10000, materiais: 500, formas: 3000, pecas: 2000, itens: 5000,
  vertices: 6e6, plantas: 20000, especies: 250, relva: 40000, volume: 8e6, colisao: 20000,
};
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

export async function compactar(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
/** Abre um arquivo do pacote e para assim que passar do teto, sem esperar o fim. */
export async function descompactar(bytes, teto = TETOS.arquivoAberto) {
  const leitor = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > teto) {
      leitor.cancel().catch(() => {});
      throw new Error(`Modelo grande demais: um arquivo aberto passa de ${Math.round(teto / 1048576)} MB`);
    }
    partes.push(value);
  }
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
}

/** Largura e altura reais de uma imagem WebP, pelo cabeçalho, antes de abrir a imagem. null se não for WebP. */
export function tamanhoWebp(b) {
  const txt = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (b.length < 30 || txt(0) !== 'RIFF' || txt(8) !== 'WEBP') return null;
  const tipo = txt(12);
  if (tipo === 'VP8X') return { w: 1 + (b[24] | b[25] << 8 | b[26] << 16), h: 1 + (b[27] | b[28] << 8 | b[29] << 16) };
  if (tipo === 'VP8L') return { w: 1 + ((b[21] | b[22] << 8) & 0x3fff), h: 1 + ((b[22] >> 6 | b[23] << 2 | b[24] << 10) & 0x3fff) };
  if (tipo === 'VP8 ') return { w: (b[26] | b[27] << 8) & 0x3fff, h: (b[28] | b[29] << 8) & 0x3fff };
  return null;
}

/** Confere o índice antes de usar. Devolve o próprio objeto ou lança um erro que dá para mostrar. */
export function validarModelo(texto) {
  const falha = (o) => { throw new Error(`Modelo inválido: ${o}`); };
  const ate = (valor, teto, oque) => { if (!(valor >= 0 && valor <= teto)) throw new Error(`Modelo grande demais: ${oque} (o limite é ${teto.toLocaleString('pt-BR')})`); };
  const conta = (o) => Object.keys(o || {}).length;
  if (typeof texto === 'string') ate(texto.length, TETOS.indice, 'índice, em letras');
  const m = typeof texto === 'string' ? JSON.parse(texto) : texto;
  if (m?.formato !== 'modelo-fiel' || m.versao !== 1) falha('formato ou versão que este site não conhece');
  if (!Array.isArray(m.arquivos) || !m.arquivos.length || m.arquivos.length > 40) falha('lista de arquivos');
  for (const a of m.arquivos) {
    if (!NOME_BIN.test(a?.nome || '')) falha('nome de arquivo');
    if (!/^[0-9a-f]{64}$/.test(a.sha || '') || !(a.tamanho > 0 && a.tamanho <= LIMITE_ARQUIVO)) falha(`tamanho ou conferência de ${a.nome}`);
    if (!(a.etapa >= 1)) falha('etapa');
  }
  ate(m.arquivos.reduce((s, a) => s + a.tamanho, 0), TETOS.pacote, 'arquivos somados, em bytes');
  ate(m.arquivos.reduce((s, a) => s + (a.cru ?? 0), 0), TETOS.pacoteAberto, 'arquivos abertos, em bytes');
  for (const a of m.arquivos) ate(a.cru ?? 0, TETOS.arquivoAberto, `${a.nome} aberto, em bytes`);
  ate(conta(m.blocos), TETOS.blocos, 'blocos');
  ate(conta(m.materiais), TETOS.materiais, 'materiais');
  ate(conta(m.geometrias), TETOS.formas, 'formas');
  ate(m.malhas?.length ?? 0, TETOS.pecas, 'peças');
  ate(conta(m.texturas), TETOS.imagens, 'imagens');
  let pixels = 0;
  for (const t of Object.values(m.texturas || {})) {
    if (!(t?.w >= 1 && t.h >= 1)) falha('imagem sem tamanho');
    ate(Math.max(t.w, t.h), TETOS.ladoImagem, 'lado de imagem, em pixels');
    pixels += t.w * t.h;
  }
  ate(pixels, TETOS.pixels, 'imagens somadas, em pixels');
  ate(Object.values(m.geometrias || {}).reduce((s, g) => s + (g?.n ?? 0), 0), TETOS.vertices, 'pontos das formas');
  ate(m.plantas?.n ?? 0, TETOS.plantas, 'plantas na cena');
  ate(m.plantas?.especies?.length ?? 0, TETOS.especies, 'espécies');
  ate((m.relva || []).reduce((s, r) => s + (r?.max ?? 0), 0), TETOS.relva, 'capim e folhas');
  ate((m.luz?.volume?.n || []).reduce((s, n) => s * n, 1), TETOS.volume, 'volume de luz');
  for (const lista of Object.values(m.colisao || {})) if (Array.isArray(lista)) ate(lista.length, TETOS.colisao, 'colisão');
  const { E, N, cota, giro } = m.encaixe || {};
  if (![E, N, cota, giro].every(Number.isFinite)) falha('encaixe no terreno');
  for (const b of Object.values(m.blocos || {})) {
    if (!m.arquivos[b?.arq] || !(b.ini >= 0) || !(b.tam >= 0)) falha('bloco fora do arquivo');
    ate(b.ini + b.tam, TETOS.arquivoAberto, 'bloco, em bytes');
  }
  for (const k of Object.values(m.materiais || {})) {
    if (!BASES.includes(k.base) || !EFEITOS.includes(k.efeito)) falha('material desconhecido');
  }
  for (const x of m.malhas || []) {
    if (!CAMADAS_MODELO.includes(x.camada) || !m.geometrias?.[x.geo] || !m.materiais?.[x.material]) falha('peça sem camada, forma ou material');
  }
  // Casa por dentro (opcional): o que o interior mobiliado troca. Ver casa-encaixe.js.
  const indices = (l, de) => Array.isArray(l) && l.every((i) => Number.isInteger(i) && i >= 0 && i < (de?.length ?? 0));
  const casa = (c) => {
    if (![c.deFora, c.sem].every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string'))) falha('casa: listas');
    if (!indices(c.paredes, m.colisao?.paredes) || !indices(c.redondos, m.colisao?.redondos)) falha('casa: paredes trocadas');
    if (![c.saida?.x, c.saida?.z, ...(c.saida?.alvo || [NaN])].every(Number.isFinite)) falha('casa: saída');
    if (!Object.values(c.vaos || {}).every((v) => v?.width > 0.3 && v.width < 8) || !Object.values(c.sobe || {}).every((v) => v >= 0) || !Object.values(c.desloca || {}).every((v) => v?.length === 2 && v.every(Number.isFinite))) falha('casa: ajustes');
    if (!(c.paineis || []).every((p) => typeof p.comodo === 'string' && [p.de, p.ate, p.y].every((v) => v?.length === 2 && v.every(Number.isFinite)))) falha('casa: painéis');
  };
  if (m.malhas?.some((x) => x.casa && !['sem', 'com'].includes(x.casa))) falha('marca da casa');
  if (m.casa) casa(m.casa);
  // Casa de reforma (opcional): o que ela mantém do pacote, a planta e os ajustes dos cômodos que já existem,
  // onde a colisão é dela e as lâmpadas fixas.
  if (m.reforma) {
    const r = m.reforma;
    const nums = (l, n) => Array.isArray(l) && l.length === n && l.every(Number.isFinite);
    const ponto = (p) => Number.isFinite(p?.x) && Number.isFinite(p.z) && nums(p.alvo, 2);
    if (typeof r.nome !== 'string' || !r.nome || r.nome.length > 40 || !Array.isArray(r.mantem) || !r.mantem.every((x) => typeof x === 'string' && x)) falha('reforma: nome');
    if (!nums(r.caixa, 4) || !nums(r.terreo, 2) || !Array.isArray(r.comodos) || !r.comodos.every((c) => nums(c, 4)) || !ponto(r.inicio) || !ponto(r.saida)) falha('reforma: medidas');
    if (!Array.isArray(r.lampadas) || r.lampadas.length > 24 || !r.lampadas.every((l) => nums(l, 8)) || !(r.queda >= 0)) falha('reforma: lâmpadas');
    const c = m.colisao;
    if (!c?.paredes?.every((p) => nums(p, 6)) || !c.redondos?.every((p) => nums(p, 3)) || !c.pisos?.every((p) => nums(p, 5))) falha('reforma: colisão');
    const p = r.planta;
    if (!Array.isArray(p?.rooms) || !p.rooms.length || !Array.isArray(p.openings) || !Array.isArray(p.furniture) || !r.casa) falha('reforma: planta');
    casa({ ...r.casa, saida: r.saida });
  }
  const ganhos = m.chao?.ganhos ?? [];
  if (!Array.isArray(ganhos) || ganhos.length > 4 || !ganhos.every((g) => [g?.x, g?.z].every((v) => v?.length === 4 && v.every(Number.isFinite)) && Number.isFinite(g.f))) falha('ganho do gramado');
  if (!Array.isArray(m.itens)) falha('lista de plantas');
  ate(m.itens.length, TETOS.itens, 'plantas com ficha');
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

/**
 * Colisão da caminhada. dados: { paredes: [[x,z,x,z]], redondos: [[x,z,r]], pisos: [[x,z,x,z,y]], limite, vedados }.
 * Dois andares: a parede pode trazer [.., de, ate] (só barra quem está nessa altura) e, informando a altura de
 * quem anda, os pisos acima do alcance de um passo não contam. Sem altura, vale o piso mais alto, como antes.
 */
export function criarColisao(dados, altura, dentro) {
  const { paredes, redondos, pisos, limite, vedados = [] } = dados;
  const RAIO = 0.28;
  const maisPerto = ([a, b, c, d], x, z) => {
    const vx = c - a;
    const vz = d - b;
    const t = Math.max(0, Math.min(1, ((x - a) * vx + (z - b) * vz) / (vx * vx + vz * vz || 1)));
    return [x - a - vx * t, z - b - vz * t];
  };
  const PASSO = 0.55;
  const piso = (x, z, de = Infinity) => {
    let h = altura(x, z);
    // só os pisos de reforma (marcados) são andares, ignorados por quem está embaixo; os demais valem sempre
    for (const [a, b, c, d, y, andar] of pisos) if (x > a && x < c && z > b && z < d && y > h && (!andar || y <= de + PASSO)) h = y;
    return h;
  };
  const vale = (p, y) => p.length < 6 || y === undefined || (y >= p[4] && y < p[5]);
  const empurra = (x, z, y) => {
    for (let volta = 0; volta < 4; volta++) {
      for (const p of paredes) {
        if (!vale(p, y)) continue;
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
  const cabe = (x, z, y) => dentro([x, z], limite) && !vedados.some((v) => dentro([x, z], v)) && paredes.every((p) => !vale(p, y) || Math.hypot(...maisPerto(p, x, z)) > 0.24);
  /** Anda em passos curtos, para nunca pular uma parede. */
  const andar = (pe, dx, dz) => {
    const n = Math.ceil(Math.hypot(dx, dz) / 0.1);
    for (let i = 0; i < n; i++) {
      const h = piso(pe.x, pe.z, pe.y); // o andar em que se está
      const [x, z] = empurra(pe.x + dx / n, pe.z + dz / n, h);
      if (!cabe(x, z, h) || Math.hypot(x - pe.x, z - pe.z) > 0.35 || piso(x, z, h) - h > PASSO) return;
      pe.x = x;
      pe.z = z;
    }
  };
  return { piso, cabe, andar };
}
