/**
 * Arestas visíveis da união de caixas alinhadas aos eixos (função pura, testável no Node).
 * Trechos de parede encostados viram um corpo só: sem risco falso nas emendas.
 * Caixa: { x0, x1, y0, y1, z0, z1 }. Devolve [x, y, z, x, y, z, ...] em pares de pontos.
 */
export function arestasDaUniao(caixas, tol = 0.002) {
  if (!caixas.length) return [];
  const nomes = ['x', 'y', 'z'];
  const nos = nomes.map((n) => {
    const v = caixas.flatMap((c) => [c[`${n}0`], c[`${n}1`]]).sort((a, b) => a - b);
    const out = [];
    for (const x of v) if (!out.length || x - out[out.length - 1] > tol) out.push(x);
    return out;
  });
  const [nx, ny, nz] = nos.map((v) => v.length - 1);
  const ind = (lista, v) => {
    let best = 0;
    for (let i = 1; i < lista.length; i++) if (Math.abs(lista[i] - v) < Math.abs(lista[best] - v)) best = i;
    return best;
  };
  const cheio = new Uint8Array(Math.max(0, nx * ny * nz));
  for (const c of caixas) {
    const [a0, a1, b0, b1, c0, c1] = nomes.flatMap((n, e) => [ind(nos[e], c[`${n}0`]), ind(nos[e], c[`${n}1`])]);
    for (let i = a0; i < a1; i++) for (let j = b0; j < b1; j++) cheio.fill(1, (i * ny + j) * nz + c0, (i * ny + j) * nz + c1);
  }
  const tem = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : cheio[(i * ny + j) * nz + k]);
  const n = [nx, ny, nz];
  const out = [];
  for (let e = 0; e < 3; e++) {
    const u = (e + 1) % 3;
    const v = (e + 2) % 3;
    const cel = (t, p, q) => { const c = []; c[e] = t; c[u] = p; c[v] = q; return tem(...c); };
    const ponto = (t, p, q) => { const c = []; c[e] = nos[e][t]; c[u] = nos[u][p]; c[v] = nos[v][q]; return c; };
    for (let p = 0; p <= n[u]; p++) for (let q = 0; q <= n[v]; q++) {
      let ini = -1;
      for (let t = 0; t <= n[e]; t++) {
        const a = cel(t, p - 1, q - 1), b = cel(t, p, q - 1), c = cel(t, p - 1, q), d = cel(t, p, q);
        const soma = a + b + c + d;
        const quina = t < n[e] && (soma === 1 || soma === 3 || (soma === 2 && a === d));
        if (quina && ini < 0) ini = t;
        if (!quina && ini >= 0) { out.push(...ponto(ini, p, q), ...ponto(t, p, q)); ini = -1; }
      }
    }
  }
  return out;
}
