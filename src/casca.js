/**
 * Casca da casa em Three.js: telhados, forro inclinado, frontões, pele externa, claraboias, bochechas,
 * pilares de madeira e guarda-corpo. A geometria vem de telhado.js; aqui só viram malhas.
 * Planta sem telhados, fachada, pilar ou guarda não ganha nada.
 */
import * as THREE from 'three';
import { canvasTexture, createSurfaceMaterial } from './materials.js?v=0.22.0';
import { linhas } from './malhas.js?v=0.22.0';
import { andarDe, roomEdges } from './floorplan.js?v=0.22.0';
import {
  ESPESSURA, aguasVisiveis, alturaEm, bochechas, bordasLivres, ehBorda, frontoes, paredeComTelhado, recortar, semiplanos, semJuntasEmT, subtrair, todasAguas, area,
} from './telhado.js?v=0.22.0';

const PELE = -0.012; // a fachada fica um pouco para fora da linha da parede, sem disputar face com ela
const MADEIRA = '#7a4e2d';

// ---------- texturas (desenhadas uma vez, medidas em metros) ----------
const tom = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
function acaso(semente) {
  let s = semente;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function textura(chave, [u, v], desenhar) {
  const t = canvasTexture(chave, 512, desenhar);
  t.repeat.set(1 / u, 1 / v);
  return t;
}
const pedra = (c) => textura(`pedra-casca-${c}`, [1.6, 1.2], (g, s) => {
  const r = acaso(11);
  g.fillStyle = tom(c, 0.55); g.fillRect(0, 0, s, s);
  const fiadas = 6, h = s / fiadas;
  for (let i = 0; i < fiadas; i++) {
    for (let x = -r() * 60; x < s;) {
      const w = 60 + r() * 100;
      g.fillStyle = tom(c, 0.82 + r() * 0.36);
      for (const dx of [0, s, -s]) { g.beginPath(); g.roundRect(x + dx + 3, i * h + 3 + r() * 3, w - 6, h - 8, 12); g.fill(); }
      x += w;
    }
  }
});
const tabua = (c) => textura(`tabua-casca-${c}`, [2, 1], (g, s) => {
  const r = acaso(23), n = 6, h = s / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = tom(c, 0.9 + r() * 0.2); g.fillRect(0, i * h, s, h);
    g.strokeStyle = 'rgba(60,35,15,.18)'; g.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) { const y = i * h + 8 + r() * (h - 16); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * 0.3, y + 4, s * 0.7, y - 4, s, y); g.stroke(); }
    g.fillStyle = 'rgba(35,20,8,.55)'; g.fillRect(0, i * h, s, 4);
  }
});
const shingle = (c) => textura(`shingle-${c}`, [1.2, 0.84], (g, s) => {
  const r = acaso(31), n = 6, h = s / n;
  for (let i = 0; i < n; i++) {
    for (let j = -1; j < 6; j++) {
      const w = s / 5, x = j * w + (i % 2 ? w / 2 : 0);
      g.fillStyle = tom(c, 0.82 + r() * 0.34); g.fillRect(x, i * h, w - 3, h);
    }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, i * h, s, 7);
  }
});
const chapa = (c) => textura(`chapa-${c}`, [0.9, 1], (g, s) => {
  g.fillStyle = c; g.fillRect(0, 0, s, s);
  for (const x of [0, s / 2]) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, 0, 10, s); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x + 10, 0, 8, s); }
});

// ---------- malhas soltas por material ----------
class Lote {
  constructor() { this.por = new Map(); }

  /** Polígono convexo em 3D, virado para o lado de `fora`. */
  face(mat, pts, uvs, fora) {
    if (pts.length < 3) return;
    if (pts.length > 3) { // leque pelo centro: vértice no meio de uma aresta não vira triângulo vazio
      const media = (lista) => lista[0].map((_, k) => lista.reduce((a, p) => a + p[k], 0) / lista.length);
      const c = media(pts), cuv = media(uvs);
      pts.forEach((p, i) => this.face(mat, [c, p, pts[(i + 1) % pts.length]], [cuv, uvs[i], uvs[(i + 1) % uvs.length]], fora));
      return;
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 1; i < pts.length - 1; i++) {
      n.add(a.fromArray(pts[i]).sub(b.fromArray(pts[0])).cross(new THREE.Vector3().fromArray(pts[i + 1]).sub(b)));
    }
    const vira = n.dot(a.fromArray(fora)) < 0;
    if (!this.por.has(mat)) this.por.set(mat, { p: [], uv: [] });
    const d = this.por.get(mat);
    for (let i = 1; i < pts.length - 1; i++) {
      for (const k of vira ? [0, i + 1, i] : [0, i, i + 1]) { d.p.push(...pts[k]); d.uv.push(...uvs[k]); }
    }
  }

  fechar(parent, dados = {}, sombra = true) {
    const out = [];
    for (const [mat, d] of this.por) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(d.uv, 2));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = sombra && !mat.transparent;
      m.receiveShadow = true;
      m.userData = { ...dados };
      parent.add(m);
      out.push(m);
    }
    return out;
  }
}

/** Caixa comprida de um ponto a outro. */
function barra(parent, a, b, largura, altura, mat) {
  const va = new THREE.Vector3().fromArray(a), dir = new THREE.Vector3().fromArray(b).sub(va);
  const m = new THREE.Mesh(new THREE.BoxGeometry(dir.length(), altura, largura), mat);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize());
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** (s, y) sobre uma linha de parede → ponto 3D a `t` metros para o lado `n`. */
const mundo = (eixo, linha, n) => (s, y, t = 0) => (eixo === 'x' ? [s, y, linha + n * t] : [linha + n * t, y, s]);
const normalDe = (eixo, n) => (eixo === 'x' ? [0, 0, n] : [n, 0, 0]);

/**
 * Prisma de um polígono em (s, y) entre os afastamentos t0 e t1. `ajustar(s, y, t)` deixa o topo acompanhar
 * a inclinação do telhado na espessura. `matFrente` vai na face t1. `vizinhos`: os pedaços da mesma parede; a
 * lateral encostada em outro pedaço não é desenhada (senão vira um risco claro na emenda).
 */
function prisma(lote, para, eixo, n, poly, t0, t1, mat, matFrente = mat, ajustar = null, vizinhos = []) {
  const P = (s, y, t) => para(s, ajustar ? ajustar(s, y, t) : y, t);
  const uv = poly.map(([s, y]) => [s, y]);
  lote.face(matFrente, poly.map(([s, y]) => P(s, y, t1)), uv, normalDe(eixo, n));
  lote.face(mat, poly.map(([s, y]) => P(s, y, t0)), uv, normalDe(eixo, -n));
  const cs = poly.reduce((a, p) => a + p[0], 0) / poly.length;
  const cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  for (let i = 0; i < poly.length; i++) {
    const [s0, y0] = poly[i], [s1, y1] = poly[(i + 1) % poly.length];
    const ms = (s0 + s1) / 2 - cs, my = (y0 + y1) / 2 - cy;
    let ns = y1 - y0, ny = s0 - s1;
    if (ns * ms + ny * my < 0) { ns = -ns; ny = -ny; }
    const fora = eixo === 'x' ? [ns, ny, 0] : [0, ny, ns];
    const trechos = Math.abs(s0 - s1) < 1e-6 ? livres(vizinhos, s0, Math.sign(ns), y0, y1) : [[y0, y1]];
    for (const [a, b] of trechos) {
      const e = trechos.length === 1 && a === y0 && b === y1 ? s1 : s0;
      lote.face(mat, [P(s0, a, t0), P(e, b, t0), P(e, b, t1), P(s0, a, t1)], [[s0, t0], [e, t0], [e, t1], [s0, t1]], fora);
    }
  }
}

/** O que sobra da aresta vertical em `s` (de y0 a y1) depois de tirar o que encosta num vizinho do lado `lado`. */
function livres(vizinhos, s, lado, y0, y1) {
  let sobra = [[Math.min(y0, y1), Math.max(y0, y1)]];
  for (const v of vizinhos) {
    if (!v.some(([u]) => (u - s) * lado > 1e-4)) continue; // não está do outro lado da aresta
    const ys = v.filter(([u]) => Math.abs(u - s) < 1e-4).map(([, y]) => y);
    if (ys.length < 2) continue;
    const de = Math.min(...ys), ate = Math.max(...ys);
    sobra = sobra.flatMap(([a, b]) => [[a, Math.min(b, de)], [Math.max(a, ate), b]].filter(([x, z]) => z - x > 1e-4));
  }
  return sobra.length === 1 && sobra[0][0] === Math.min(y0, y1) && sobra[0][1] === Math.max(y0, y1) ? [[y0, y1]] : sobra;
}

export function criarCasca(plan, { contorno = true, baixa = 0.42 } = {}) {
  const lista = todasAguas(plan);
  const temTelhado = lista.length > 0;
  const fachada = plan.fachada || null;
  const grupos = []; // somem junto com o telhado
  const estruturais = [];

  const mats = new Map();
  const uma = (chave, criar) => { if (!mats.has(chave)) mats.set(chave, criar()); return mats.get(chave); };
  const padrao = (chave, opts) => uma(chave, () => new THREE.MeshStandardMaterial(opts));
  const dePele = (p) => uma(`pele-${p.m}-${p.c}`, () => {
    const map = p.m === 'pedra' ? pedra(p.c) : ['madeira', 'tabua', 'lambri', 'ripado'].includes(p.m) ? tabua(p.c) : null;
    if (map) return new THREE.MeshStandardMaterial({ map, roughness: p.m === 'pedra' ? 0.95 : 0.7, side: THREE.DoubleSide });
    const m = createSurfaceMaterial(p.m === 'tijolo' ? p : { m: 'pintura', c: p.c });
    m.side = THREE.DoubleSide;
    return m;
  });
  const madeira = () => padrao('madeira', { color: MADEIRA, roughness: 0.65 });
  const testeira = () => padrao('testeira', { color: 0x2e2218, roughness: 0.7, side: THREE.DoubleSide });
  const topo = () => padrao('topo', { color: 0xd9d4cb, roughness: 0.9 });
  const metal = () => padrao('metal', { color: 0x1d1f21, roughness: 0.45, metalness: 0.6 });
  const forro = () => uma('forro', () => {
    const m = new THREE.MeshStandardMaterial({ map: tabua('#c29462'), emissive: new THREE.Color('#c29462'), emissiveIntensity: 0, roughness: 0.75, side: THREE.DoubleSide });
    m.userData.parede = true;
    return m;
  });
  // Acabamento do forro do cômodo (room.forro): sob o telhado muda a forma do teto, não o acabamento.
  const acabamento = ({ m, c }) => uma(`forro-${m}-${c}`, () => Object.assign(createSurfaceMaterial({ m, c }), { side: THREE.DoubleSide }));
  const comForro = plan.rooms.filter((r) => r.forro && (r.teto === 'telhado' || (r.externo
    && !plan.rooms.some((o) => andarDe(o) > andarDe(r) && o.x < r.x + r.w && o.x + o.w > r.x && o.z < r.z + r.d && o.z + o.d > r.z))));
  const telha = (tipo) => padrao(`telha-${tipo}`, tipo === 'metal'
    ? { map: chapa('#737a81'), roughness: 0.45, metalness: 0.45, side: THREE.DoubleSide }
    : { map: shingle('#514a45'), roughness: 0.92, side: THREE.DoubleSide });
  const revestimento = () => (fachada?.parede ? dePele(fachada.parede) : forro());

  function guarda(room, side, group, y) {
    const e = roomEdges(room)[side];
    const n = e.normal.x || e.normal.z;
    const para = mundo(e.axis, e.line, n);
    for (const v of bordasLivres(plan, room, side)) {
      const a = e.from + v.start + 0.03, b = e.from + v.end - 0.03;
      if (b - a < 0.15) continue;
      const g = new THREE.Group();
      group.add(g);
      for (const [alt, l, h] of [[1.025, 0.06, 0.05], [0.1, 0.03, 0.03]]) barra(g, para(a, y + alt, 0.05), para(b, y + alt, 0.05), l, h, metal());
      const postes = Math.max(1, Math.ceil((b - a) / 1.3));
      for (let i = 0; i <= postes; i++) { const s = a + ((b - a) * i) / postes; barra(g, para(s, y, 0.05), para(s, y + 1.05, 0.05), 0.05, 0.05, metal()); }
      for (let s = a + 0.11; s < b - 0.05; s += 0.11) barra(g, para(s, y + 0.1, 0.05), para(s, y + 1.0, 0.05), 0.016, 0.016, metal());
    }
  }

  /** O que um lado de cômodo ganha. `y` = altura do piso do andar (os grupos já estão nessa altura). */
  function lado({ room, side, y, group, baixaGroup, wallMat, skinMat }) {
    if (room.externo && room.guarda === 'metal') guarda(room, side, group, 0);
    if (!temTelhado && !fachada) return;
    const e = roomEdges(room)[side];
    const n = e.normal.x || e.normal.z;
    const half = plan.wallT / 2;
    const para = mundo(e.axis, e.line, n);
    const local = (poly) => poly.map(([s, h]) => [s, h - y]);
    const dados = { isWall: true, roomId: room.id, side };
    const r = paredeComTelhado(plan, room, side, lista);

    // Parede interna do teto alto, do piso até o forro inclinado.
    if (temTelhado && r.alto.length) {
      const lote = new Lote();
      const tracos = [];
      const inteiros = semJuntasEmT(r.alto.flatMap((t) => t.polys)); // sem risco entre os pedaços da mesma parede
      const juntos = inteiros.map(local);
      let k = 0;
      for (const { agua, polys } of r.alto) {
        const h = (s, t) => alturaEm(agua, ...(e.axis === 'x' ? [s, e.line + n * t] : [e.line + n * t, s])) - ESPESSURA - y;
        const noTopo = (s, v) => Math.abs(v - h(s, half / 2)) < 0.002;
        for (let n2 = 0; n2 < polys.length; n2++) {
          const p = local(inteiros[k++]);
          prisma(lote, para, e.axis, n, p, 0.001, half, wallMat, skinMat || wallMat, (s, v, t) => (noTopo(s, v) ? h(s, t) : v), juntos);
          for (let i = 0; i < p.length; i++) {
            const [s0, v0] = p[i], [s1, v1] = p[(i + 1) % p.length];
            const quina = Math.abs(s0 - s1) < 1e-6 && (Math.abs(s0 - e.from) < 0.002 || Math.abs(s0 - e.to) < 0.002);
            const cume = noTopo(s0, v0) && noTopo(s1, v1);
            if (quina || cume) tracos.push(...para(s0, cume ? h(s0, half) : v0, half), ...para(s1, cume ? h(s1, half) : v1, half));
          }
        }
      }
      for (const m of lote.fechar(group, dados)) estruturais.push(m);
      if (contorno && tracos.length) group.add(linhas(tracos));
    }

    // Fachada e empenas.
    const corte = fachada?.base ? fachada.base.altura : 0;
    const vestir = (polys, parent, limite = Infinity) => {
      const lote = new Lote();
      for (const poly of semJuntasEmT(polys)) {
        const faixas = fachada?.base
          ? [[recortar(poly, [0, -1, corte]), dePele(fachada.base)], [recortar(poly, [0, 1, -corte]), fachada.parede ? dePele(fachada.parede) : wallMat]]
          : [[poly, fachada?.parede ? dePele(fachada.parede) : wallMat]];
        for (let [p, mat] of faixas) {
          p = recortar(p, [0, -1, limite]);
          if (p.length < 3 || area(p) < 1e-4) continue;
          // Nas quinas a pele avança o mesmo tanto, para não ficar fresta.
          const q = p.map(([s, v]) => [Math.abs(s - e.from) < 0.002 ? s + PELE : Math.abs(s - e.to) < 0.002 ? s - PELE : s, v]);
          lote.face(mat, q.map(([s, v]) => para(s, v - y, PELE)), q.map(([s, v]) => [s, v]), normalDe(e.axis, -n));
        }
      }
      lote.fechar(parent, dados);
    };
    if (fachada && r.pele.length) {
      vestir(r.pele, group);
      if (baixaGroup) vestir(r.pele, baixaGroup, y + baixa);
    }
    if (r.empena.length) {
      const g = new THREE.Group();
      g.name = 'empena';
      group.add(g);
      grupos.push(g);
      vestir(r.empena, g);
    }
  }

  function pilar(f, parent) {
    const x = f.x + f.w / 2, z = f.z + f.d / 2, y = f.y || 0;
    const soco = f.soco === false ? 0 : Math.min(0.9, f.h);
    const bloco = (w, h, d, base, mat, nome) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, base + h / 2, z);
      m.castShadow = m.receiveShadow = true;
      m.userData = { label: nome, medidas: [w, h, d], linha: 40 };
      parent.add(m);
      estruturais.push(m);
    };
    if (soco) {
      const mat = dePele(fachada?.base || { m: 'pedra', c: '#8f918f' });
      bloco(f.w + 0.12, soco, f.d + 0.12, y, mat, f.name);
      const uv = parent.children[parent.children.length - 1].geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * f.w, uv.getY(i) * soco); // pedra no tamanho real
    }
    if (f.h - soco > 0.01) bloco(f.w, f.h - soco, f.d, y + soco, f.color === '#c9c2b8' ? madeira() : padrao(`pilar-${f.color}`, { color: f.color, roughness: 0.65 }), f.name);
  }

  /** Telhados, claraboias, bochechas e frontões (coordenadas do térreo). */
  function telhado() {
    if (!temTelhado) return null;
    const root = new THREE.Group();
    root.name = 'Telhado';
    const lote = new Lote();
    const visiveis = aguasVisiveis(plan);
    for (const g of visiveis) {
      const emX = g.a === 0; // cumeeira em x
      const esc = Math.hypot(1, g.a, g.b);
      const uv = ([x, z]) => (emX ? [x, z * esc] : [z, x * esc]);
      const em = ([x, z], baixo = 0) => [x, alturaEm(g, x, z) - baixo, z];
      // Quatro águas: as águas vizinhas também emprestam vértices, para o espigão não abrir risco.
      const irmas = plan.telhados[g.indice].tipo === 'quatro-aguas' ? visiveis.filter((o) => o !== g && o.indice === g.indice).flatMap((o) => o.pecas) : [];
      for (const peca of semJuntasEmT([...g.pecas, ...irmas]).slice(0, g.pecas.length)) {
        lote.face(telha(g.material), peca.map((p) => em(p)), peca.map(uv), [0, 1, 0]);
        const porBaixo = (mat, poly) => lote.face(mat, poly.map((p) => em(p, ESPESSURA)), poly.map(([x, z]) => (emX ? [x, z] : [z, x])), [0, -1, 0]);
        let resto = [peca];
        for (const r of comForro) {
          const lados = semiplanos(r.x, r.x + r.w, r.z, r.z + r.d);
          for (const parte of resto) {
            const dentro = lados.reduce((p, l) => (p.length ? recortar(p, l) : p), parte);
            if (dentro.length >= 3 && area(dentro) > 1e-6) porBaixo(acabamento(r.forro), dentro);
          }
          resto = subtrair(resto, lados);
        }
        for (const parte of resto) porBaixo(forro(), parte);
        for (let i = 0; i < peca.length; i++) {
          const p = peca[i], q = peca[(i + 1) % peca.length];
          if (!ehBorda(plan, g, p, q)) continue;
          const cx = peca.reduce((a, c) => a + c[0], 0) / peca.length, cz = peca.reduce((a, c) => a + c[1], 0) / peca.length;
          let nx = q[1] - p[1], nz = p[0] - q[0];
          if (nx * ((p[0] + q[0]) / 2 - cx) + nz * ((p[1] + q[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
          lote.face(testeira(), [em(p, -0.004), em(q, -0.004), em(q, ESPESSURA + 0.004), em(p, ESPESSURA + 0.004)], [[0, 0], [1, 0], [1, 1], [0, 1]], [nx, 0, nz]);
        }
      }
      for (const f of g.furos) {
        const cantos = [[f.x0, f.z0], [f.x1, f.z0], [f.x1, f.z1], [f.x0, f.z1]];
        lote.face(padrao('vidro-teto', { color: 0xbcd8e4, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
          cantos.map((p) => em(p, 0.04)), [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 1, 0]);
        cantos.forEach((p, i) => {
          const q = cantos[(i + 1) % 4];
          barra(root, em(p, -0.02), em(q, -0.02), 0.07, 0.07, metal());
          lote.face(forro(), [em(p, 0), em(q, 0), em(q, ESPESSURA), em(p, ESPESSURA)], [[0, 0], [1, 0], [1, 0.2], [0, 0.2]],
            [(f.x0 + f.x1) / 2 - (p[0] + q[0]) / 2, 0, (f.z0 + f.z1) / 2 - (p[1] + q[1]) / 2]);
        });
      }
    }
    const degraus = bochechas(plan, lista);
    const mesma = (a, b) => a.eixo === b.eixo && a.n === b.n && Math.abs(a.linha - b.linha) < 0.02;
    for (const b of degraus) {
      const juntos = degraus.filter((o) => mesma(o, b)).flatMap((o) => o.polys);
      // Um pouco para fora da linha: cobre a quina das paredes que sobem ali.
      for (const poly of b.polys) prisma(lote, mundo(b.eixo, b.linha, b.n), b.eixo, b.n, poly, -0.008, 0.055, revestimento(), forro(), null, juntos);
    }
    const { ripas, tesouras } = frontoes(plan, lista);
    for (const r of ripas) {
      const para = mundo(r.eixo, r.linha, r.fora);
      for (const poly of r.polys) prisma(lote, para, r.eixo, r.fora, poly, 0.016, 0.048, madeira());
      for (const { de, ate, y } of r.soleiras) barra(root, para(de, y, 0.045), para(ate, y, 0.045), 0.07, 0.12, madeira());
    }
    for (const t of tesouras) {
      const para = mundo(t.eixo, t.linha, t.fora);
      for (const [s0, y0, s1, y1] of t.barras) barra(root, para(s0, y0), para(s1, y1), 0.11, 0.13, madeira());
    }
    lote.fechar(root);
    grupos.push(root);
    return root;
  }

  return { temTelhado, lado, pilar, telhado, grupos, estruturais };
}
