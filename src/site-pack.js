/**
 * "Pacote do sítio": terreno real carregado de arquivos que ficam só no aparelho do usuário.
 * Funções puras (sem Three.js) para ler o pacote, amostrar alturas e medir.
 * Convenção local: x = E - centro (leste), z = -(N - centro) (sul), y = cota - cota mínima.
 */
export const PACK_VERSION = 1;
export const NO_DATA = -32768;

/** base64 de Int16 little-endian (cm) -> Float32Array em metros (NaN = sem dado). */
export function decodeHeights(b64, count) {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const n = Math.floor(bin.length / 2);
  if (count != null && n < count) throw new Error('Grade de alturas menor que colunas × linhas.');
  const out = new Float32Array(count ?? n);
  for (let i = 0; i < out.length; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v === NO_DATA ? NaN : v / 100;
  }
  return out;
}

export function polygonArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

export function polygonPerimeter(pts) {
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    p += Math.hypot(x2 - x1, y2 - y1);
  }
  return p;
}

export function pointInPolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function closedRing(pts) {
  if (!Array.isArray(pts) || pts.length < 3) return null;
  const ring = pts.map((p) => [Number(p[0]), Number(p[1])]).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const [a, b] = [ring[0], ring[ring.length - 1]];
  if (ring.length > 3 && a[0] === b[0] && a[1] === b[1]) ring.pop();
  return ring.length >= 3 ? ring : null;
}

/** Lê e valida o terreno.json. Devolve um objeto com alturas e conversões. */
export function parsePack(raw) {
  const j = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!j || typeof j !== 'object') throw new Error('Pacote inválido.');
  const cols = Math.floor(Number(j.colunas));
  const rows = Math.floor(Number(j.linhas));
  const step = Number(j.passo) || 1;
  const [E0, N0] = (j.origem || []).map(Number);
  if (!(cols > 1 && rows > 1) || cols * rows > 4_000_000) throw new Error('Tamanho da grade inválido.');
  if (!Number.isFinite(E0) || !Number.isFinite(N0)) throw new Error('Origem do pacote inválida.');
  if (typeof j.mdt_cm !== 'string') throw new Error('O pacote não tem o relevo (mdt_cm).');
  const mdt = decodeHeights(j.mdt_cm, cols * rows);
  const mds = typeof j.mds_cm === 'string' ? decodeHeights(j.mds_cm, cols * rows) : null;
  const lot = closedRing(j.lote);
  // Centro: o do lote, senão o da grade.
  let cE = E0 + (cols * step) / 2;
  let cN = N0 - (rows * step) / 2;
  if (lot) {
    const xs = lot.map((p) => p[0]);
    const ys = lot.map((p) => p[1]);
    cE = (Math.min(...xs) + Math.max(...xs)) / 2;
    cN = (Math.min(...ys) + Math.max(...ys)) / 2;
  }
  const pack = {
    version: Number(j.versao) || PACK_VERSION,
    crs: String(j.crs || 'EPSG:31982'),
    cols, rows, step, E0, N0, cE, cN, mdt, mds,
    lot,
    buildings: (Array.isArray(j.construcoes) ? j.construcoes : [])
      .map((b) => ({ name: String(b.nome || 'Construção').slice(0, 60), ring: closedRing(b.contorno), height: Number(b.altura_m) || null }))
      .filter((b) => b.ring),
    points: (Array.isArray(j.pontos) ? j.pontos : [])
      .map((p) => ({ name: String(p.nome || '').slice(0, 60), E: Number(p.E), N: Number(p.N) }))
      .filter((p) => p.name && Number.isFinite(p.E) && Number.isFinite(p.N)),
    ortho: j.orto && Array.isArray(j.orto.extensao) && j.orto.extensao.length === 4
      ? { file: String(j.orto.arquivo || 'orto.jpg'), extent: j.orto.extensao.map(Number) }
      : null,
    plan: j.planta && typeof j.planta === 'object'
      ? {
        file: typeof j.planta.arquivo === 'string' ? j.planta.arquivo : null,
        inline: j.planta.arquivo && typeof j.planta.arquivo === 'object' ? j.planta.arquivo : (j.planta.rooms ? j.planta : null),
        origin: (j.planta.origem || []).map(Number),
        // Padrão: giro horário visto de cima. Pacotes que declaram giro anti-horário são convertidos.
        rotationDeg: (/anti/i.test(String(j.planta.convencao || '')) ? -1 : 1) * (Number(j.planta.giro_graus) || 0),
      }
      : null,
    source: String(j.fonte || ''),
  };
  // Cota mínima de referência: dentro do lote se houver, senão da grade.
  let minH = Infinity;
  let maxH = -Infinity;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = mdt[r * cols + c];
      if (!Number.isFinite(h)) continue;
      if (lot) {
        const E = E0 + (c + 0.5) * step;
        const N = N0 - (r + 0.5) * step;
        if (!pointInPolygon([E, N], lot)) continue;
      }
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }
  if (!Number.isFinite(minH)) throw new Error('O relevo não tem dados dentro do lote.');
  pack.baseH = minH;
  pack.maxH = maxH;
  return pack;
}

export const toLocal = (pack, E, N) => ({ x: E - pack.cE, z: -(N - pack.cN) });
export const toUTM = (pack, x, z) => ({ E: pack.cE + x, N: pack.cN - z });

/** Cota absoluta (m) bilinear na grade, por coordenada UTM. NaN fora da grade. */
export function heightAtUTM(pack, E, N, which = 'mdt') {
  const grid = which === 'mds' && pack.mds ? pack.mds : pack.mdt;
  const fc = (E - pack.E0) / pack.step - 0.5;
  const fr = (pack.N0 - N) / pack.step - 0.5;
  const c0 = Math.max(0, Math.min(pack.cols - 1, Math.floor(fc)));
  const r0 = Math.max(0, Math.min(pack.rows - 1, Math.floor(fr)));
  const c1 = Math.min(pack.cols - 1, c0 + 1);
  const r1 = Math.min(pack.rows - 1, r0 + 1);
  if (fc < -0.5 || fr < -0.5 || fc > pack.cols - 0.5 || fr > pack.rows - 0.5) return NaN;
  const tx = Math.max(0, Math.min(1, fc - c0));
  const tz = Math.max(0, Math.min(1, fr - r0));
  const g = (r, c) => grid[r * pack.cols + c];
  const vals = [g(r0, c0), g(r0, c1), g(r1, c0), g(r1, c1)];
  if (vals.some((v) => !Number.isFinite(v))) {
    const ok = vals.filter(Number.isFinite);
    return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : NaN;
  }
  const top = vals[0] * (1 - tx) + vals[1] * tx;
  const bot = vals[2] * (1 - tx) + vals[3] * tx;
  return top * (1 - tz) + bot * tz;
}

/** Altura local (y do 3D) em (x, z): cota - cota mínima do lote. Fora da grade devolve 0. */
export function heightAtLocal(pack, x, z, which = 'mdt') {
  const { E, N } = toUTM(pack, x, z);
  const h = heightAtUTM(pack, E, N, which);
  return Number.isFinite(h) ? h - pack.baseH : 0;
}

/** Distâncias entre dois pontos locais: horizontal, sobre o terreno e diferença de altura. */
export function terrainDistance(pack, a, b, sample = 0.5) {
  const horiz = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(horiz / sample));
  let surf = 0;
  let prev = { x: a.x, z: a.z, y: heightAtLocal(pack, a.x, a.z) };
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
    p.y = heightAtLocal(pack, p.x, p.z);
    surf += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    prev = p;
  }
  const dy = heightAtLocal(pack, b.x, b.z) - heightAtLocal(pack, a.x, a.z);
  return { horizontal: horiz, surface: surf, dy, slopePct: horiz > 0 ? (Math.abs(dy) / horiz) * 100 : 0 };
}

/** Números do lote: área, perímetro, cotas e declividade (média e máxima, em %). */
export function lotStats(pack) {
  const out = { area: null, perimeter: null, minH: pack.baseH, maxH: pack.maxH, medianH: null, slopeMean: null, slopeMax: null };
  if (pack.lot) {
    out.area = polygonArea(pack.lot);
    out.perimeter = polygonPerimeter(pack.lot);
  }
  const hs = [];
  let sSum = 0;
  let sN = 0;
  let sMax = 0;
  const { cols, rows, step, mdt } = pack;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const E = pack.E0 + (c + 0.5) * step;
      const N = pack.N0 - (r + 0.5) * step;
      if (pack.lot && !pointInPolygon([E, N], pack.lot)) continue;
      const h = mdt[r * cols + c];
      if (!Number.isFinite(h)) continue;
      hs.push(h);
      const dx = (mdt[r * cols + c + 1] - mdt[r * cols + c - 1]) / (2 * step);
      const dz = (mdt[(r + 1) * cols + c] - mdt[(r - 1) * cols + c]) / (2 * step);
      if (!Number.isFinite(dx) || !Number.isFinite(dz)) continue;
      const s = Math.hypot(dx, dz) * 100;
      sSum += s;
      sN++;
      if (s > sMax) sMax = s;
    }
  }
  if (hs.length) {
    hs.sort((a, b) => a - b);
    out.medianH = hs[Math.floor(hs.length / 2)];
  }
  if (sN) {
    out.slopeMean = sSum / sN;
    out.slopeMax = sMax;
  }
  return out;
}

/**
 * Converte um ponto da planta (x para a direita, z para baixo, metros) para o local do terreno,
 * dada a origem da planta em UTM e o giro em graus (horário, a partir do norte para o "cima" da planta).
 */
export function planPointToLocal(pack, origin, rotationDeg, px, pz) {
  const o = toLocal(pack, origin[0], origin[1]);
  const t = (rotationDeg * Math.PI) / 180;
  // Sem giro: x da planta = leste, z da planta = sul (igual ao local).
  const x = o.x + px * Math.cos(t) - pz * Math.sin(t);
  const z = o.z + px * Math.sin(t) + pz * Math.cos(t);
  return { x, z };
}
