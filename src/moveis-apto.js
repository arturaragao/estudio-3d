/**
 * Móveis e objetos do apartamento vistos no vídeo, desenhados por medidas (frente em +z, pivô no centro da base).
 * Cada peça é separada: seleciona, move, troca, recolore, apaga. A cor do projeto pinta a parte principal.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture, veios } from './materials.js?v=0.22.2';
import { fundir } from './malhas.js?v=0.22.2';

let semente = 7;
const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;

// ---------- materiais: novos a cada peça, para recolorir e apagar sem afetar as outras ----------
let M, cores, corDaPeca;
const LACA_TINTA = ['rack-sala', 'ar', 'prateleira', 'armario-vidro', 'alimentador', 'fonte', 'interfone', 'quadro-luz', 'ar-janela', 'condensadora', 'aereo-branco', 'gabinete-pia', 'quadro-multi', 'chuveiro'];
const veioBranco = () => canvasTexture('veio', 512, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); veios(g, 0, 0, s, s, 130, 0.13); });
/** Painel da TV: faixas horizontais de tons próximos, veio horizontal. */
const faixas = () => canvasTexture('faixas', 1024, (g, s) => {
  g.translate(0, s); g.rotate(-Math.PI / 2);
  for (let i = 0; i < 9; i++) { const lw = s / 9, k = Math.round(215 + rnd() * 40); g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(i * lw, 0, lw + 1, s); veios(g, i * lw, 0, lw, s, 26, 0.16); }
});
const trama = () => canvasTexture('trama', 256, (g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) if (((x + y) / 4) % 2) { g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(x, y, 3, 3); } }, 6);
const graos = () => canvasTexture('graos', 512, (g, s) => { g.fillStyle = '#9c9c9c'; g.fillRect(0, 0, s, s); for (const [n, c, r] of [[1600, '#d8d8d8', 2], [160, '#ffffff', 2]]) { g.fillStyle = c; for (let i = 0; i < n; i++) g.fillRect(rnd() * s, rnd() * s, r, r); } });
const foto = (k) => canvasTexture(`foto${k}`, 64, (g, s) => { g.fillStyle = k ? '#9fc0d2' : '#d9cdb4'; g.fillRect(0, 0, s, s); g.fillStyle = k ? '#5d7b56' : '#8f7f63'; g.beginPath(); g.moveTo(0, s); g.lineTo(0, s * 0.6); g.lineTo(s * 0.35, s * 0.35); g.lineTo(s * 0.6, s * 0.62); g.lineTo(s, s * 0.45); g.lineTo(s, s); g.fill(); g.strokeStyle = '#efece4'; g.lineWidth = 7; g.strokeRect(0, 0, s, s); });
/** Toalha de Natal: guirlandas, bicos-de-papagaio, laços, velas e ramos (ladrilho de 46 cm). */
function estampaNatal(base) {
  return canvasTexture(`natal${base}`, 1024, (g, s) => {
    const fl = (x, y, r, giro, a, l, c) => { g.save(); g.translate(x, y); g.rotate(giro); g.fillStyle = c; g.beginPath(); g.ellipse(0, -r, a, l, 0, 0, 7); g.fill(); g.restore(); };
    const laco = (x, y, k, giro) => { g.save(); g.translate(x, y); g.rotate(giro); g.strokeStyle = '#a5303a'; g.lineWidth = 7 * k; g.lineCap = 'round'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(d * 60 * k, -55 * k, d * 85 * k, 10 * k, 0, 0); g.bezierCurveTo(d * 20 * k, 40 * k, d * 45 * k, 45 * k, d * 38 * k, 80 * k); g.stroke(); } g.restore(); };
    const guirlanda = (x, y, R) => { for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283; fl(x + Math.cos(a) * R, y + Math.sin(a) * R, 0, a + (i % 3 - 1) * 0.8, 9, 24, ['#6f7a4f', '#59683f', '#8b9168'][i % 3]); } for (let i = 0; i < 7; i++) { const a = i * 0.9; g.fillStyle = '#a83a3a'; g.beginPath(); g.arc(x + Math.cos(a) * R, y + Math.sin(a) * R, 7, 0, 7); g.fill(); } laco(x, y + R, 0.7, 0); };
    const flor = (x, y, R) => { for (let i = 0; i < 5; i++) fl(x, y, R * 0.75, i * 1.257 + 0.5, R * 0.24, R * 0.5, '#6d7a4c'); for (let i = 0; i < 8; i++) fl(x, y, R * 0.5, i * 0.785, R * 0.2, R * 0.48, i % 2 ? '#a92f38' : '#c0474a'); for (let i = 0; i < 5; i++) fl(x, y, R * 0.24, i * 1.257, R * 0.12, R * 0.24, '#8c232d'); g.fillStyle = '#d9b45a'; g.beginPath(); g.arc(x, y, R * 0.1, 0, 7); g.fill(); };
    const vela = (x, y, giro) => { g.save(); g.translate(x, y); g.rotate(giro); g.fillStyle = '#b4413f'; g.fillRect(-14, -45, 28, 80); g.fillStyle = '#d8b24f'; g.beginPath(); g.ellipse(0, -60, 7, 15, 0, 0, 7); g.fill(); g.restore(); for (const a of [-1.2, 1.2, -1.8, 1.8]) fl(x, y + 30, 28, giro + a, 9, 26, '#76804f'); };
    const ramo = (x, y, giro) => { for (let i = 0; i < 6; i++) fl(x + Math.sin(giro) * i * 13, y - Math.cos(giro) * i * 13, 16, giro + (i % 2 ? 1 : -1) * 0.9, 7, 20, '#858c62'); };
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    for (const [ox, oy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) { g.save(); g.translate(ox, oy);
      guirlanda(190, 220, 95); flor(520, 170, 100); laco(820, 210, 1.05, 0.3); vela(360, 440, 0.2); flor(130, 640, 92); laco(420, 700, 0.95, -0.4); guirlanda(700, 520, 92); vela(930, 560, -0.25); ramo(560, 380, 0.7); ramo(300, 60, -0.8); flor(860, 850, 98); guirlanda(560, 900, 88); laco(210, 910, 0.95, 0.5); ramo(700, 760, 2.2); ramo(980, 380, 0.3); ramo(40, 420, 1.2); vela(690, 60, 0.4); g.restore(); }
  });
}

/** Colcha branca com orquídeas e o relevo de folhas do quarto, em desenho próprio (repete sem emenda). */
const estampa = (chave, fundo, desenho) => canvasTexture(chave, 512, (g, s) => {
  g.fillStyle = fundo; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 9; i++) {
    const x = ((i * 197 + 60) % 512), y = ((i * 331 + 90) % 512), a = i * 1.9;
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) { g.save(); g.translate(x + dx, y + dy); g.rotate(a); desenho(g, i); g.restore(); }
  }
});
const petala = (g, a, r, l) => { g.save(); g.rotate(a); g.beginPath(); g.ellipse(0, -r * 0.62, l, r * 0.6, 0, 0, 7); g.fill(); g.restore(); };
const orquideas = () => estampa('orquideas', '#ffffff', (g, i) => {
  const r = i % 3 ? 30 : 42; g.strokeStyle = '#b59aa6'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(24, 40, 10, 84); g.stroke();
  for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#d977a6' : '#e8a3c3'; petala(g, k * 1.257, r, r * 0.36); }
  g.fillStyle = '#a93a72'; g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.fill();
});
const folhagem = () => estampa('folhagem', '#ffffff', (g) => {
  g.strokeStyle = 'rgba(90,120,120,.28)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 70); g.lineTo(0, -70); g.stroke();
  for (let k = -5; k < 6; k++) for (const l of [-1, 1]) { g.beginPath(); g.moveTo(0, k * 12); g.quadraticCurveTo(l * 26, k * 12 - 8, l * 40, k * 12 - 28); g.stroke(); }
});
/** Reflexo de janela, bem leve, na frente de uma tela desligada. */
function brilho(w, h, z, y = 0) {
  const map = canvasTexture('brilho-tela', 256, (g, s) => {
    g.clearRect(0, 0, s, s); const d = g.createLinearGradient(0, s, s, 0);
    for (const [p, a] of [[0, 0], [0.42, 0.02], [0.52, 0.2], [0.6, 0.06], [0.64, 0.15], [0.72, 0.02], [1, 0.07]]) d.addColorStop(p, `rgba(214,228,240,${a})`);
    g.fillStyle = d; g.fillRect(0, 0, s, s);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.95 }));
  m.position.set(0, y, z); m.material.name = 'brilho'; m.userData.linha = 0;
  return m;
}

const fis = (p) => new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...p });
/** Metal e vidro refletem o ambiente com força própria (o motor aplica em `userData.reflexo`). */
const comEnv = (p, k = 1) => { const m = fis(p); m.userData.reflexo = k; return m; };
/** Material de cor `c`; vira a parte que muda com a cor do móvel quando `c` é a cor dele. */
function pintado(c, p) {
  const k = `${c}|${p.map?.uuid || ''}|${p.roughness}|${p.side || 0}`;
  if (!cores.has(k)) { const m = fis({ color: c, ...(p.map ? { bumpMap: p.map, bumpScale: p.roughness > 0.9 ? 1.6 : 0.3 } : {}), ...p }); m.userData.tinta = c === corDaPeca; cores.set(k, m); }
  return cores.get(k);
}
const cor = (c, r = 0.7) => pintado(c, { roughness: r });
const tecido = (c) => pintado(c, { map: trama(), roughness: 0.95 });
const mad = (c, r) => pintado(c, { map: veioBranco(), roughness: r });
const pedra = (c) => { const m = pintado(c, { map: graos(), roughness: 0.22, bumpScale: 0.25 }); m.userData.reflexo = 0.6; return m; };
const DOIS = { side: THREE.DoubleSide };
const RECEITAS = {
  laca: () => (LACA_TINTA.includes(M.kind) ? pintado(corDaPeca, { roughness: 0.6 }) : fis({ color: '#f0f0ec', roughness: 0.6 })),
  carvalho: () => mad('#b07b4c', 0.5),
  inox: () => comEnv({ color: '#d3d6da', metalness: 0.75, roughness: 0.3 }, 0.9),
  inoxEscuro: () => { const m = comEnv({ color: corDaPeca, metalness: 0.7, roughness: 0.36 }, 0.75); m.userData.tinta = true; return m; },
  perfil: () => comEnv({ color: '#a39a8b', metalness: 0.6, roughness: 0.35 }, 0.8),
  cuba: () => comEnv({ color: '#aeb3b7', metalness: 0.6, roughness: 0.3, ...DOIS }, 0.9),
  preto: () => { const m = comEnv({ color: M.kind === 'carrinho-metal' ? corDaPeca : '#222428', metalness: 0.4, roughness: 0.45 }, 0.4); m.userData.tinta = M.kind === 'carrinho-metal'; return m; },
  vidroEscuro: () => comEnv({ color: '#0d0f12', roughness: 0.07 }, 0.7),
  bronze: () => comEnv({ color: '#7d6c5d', metalness: 0.55, roughness: 0.1 }, 0.55),
  vidroBranco: () => comEnv({ color: '#eceae4', roughness: 0.1 }, 0.6),
  ambar: () => comEnv({ color: '#c9ab74', transparent: true, opacity: 0.45, roughness: 0.05, depthWrite: false, ...DOIS }, 1),
  vidroBronze: () => comEnv({ color: '#6e5f4f', transparent: true, opacity: 0.42, roughness: 0.06, depthWrite: false }, 0.8),
  vidroBox: () => comEnv({ color: '#cfe6df', transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }, 0.8),
  inoxCuba: () => comEnv({ color: '#8b9196', metalness: 0.65, roughness: 0.28, ...DOIS }, 1),
  inoxSacada: () => comEnv({ color: '#5c6166', metalness: 0.7, roughness: 0.32, ...DOIS }, 0.7),
  vidroPorta: () => comEnv({ color: '#565d63', metalness: 0.2, roughness: 0.08 }, 1),
  aluminio: () => comEnv({ color: '#dfe2e4', metalness: 0.35, roughness: 0.4 }, 0.5),
  cromado: () => comEnv({ color: '#dde1e5', metalness: 0.6, roughness: 0.16 }, 1),
  louca: () => comEnv({ color: '#f7f7f4', roughness: 0.18 }, 0.35),
  folha: () => fis({ color: '#4c7a45', roughness: 0.6, ...DOIS }),
  folhaEscura: () => fis({ color: '#345a37', roughness: 0.65, ...DOIS }),
  folhaClara: () => fis({ color: '#6fae4c', roughness: 0.6, ...DOIS }),
  palma: () => fis({ color: '#3a5c3a', roughness: 0.6, ...DOIS }),
  pinho: () => fis({ color: '#26402c', roughness: 0.8, ...DOIS }),
  panoNatal: () => fis({ map: estampaNatal('#a02c38'), roughness: 0.95 }),
  pano: () => pintado(corDaPeca, { roughness: 1, ...DOIS }),
  foto0: () => fis({ map: foto(0), roughness: 0.4 }),
  foto1: () => fis({ map: foto(1), roughness: 0.4 }),
};
const materiais = (kind) => { const o = { kind }; for (const [k, f] of Object.entries(RECEITAS)) { let m; Object.defineProperty(o, k, { get: () => (m ||= f()) }); } return o; };

// ---------- geometria ----------
function malha(pai, geo, mat, x, y, z, linha = true, ang = 40) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (linha) m.userData.linha = ang;
  pai.add(m);
  return m;
}
/** Caixa de cantos levemente arredondados; (x, y, z) é o centro. */
function caixa(pai, w, h, d, x, y, z, mat, raio = 0.006, linha = true) {
  // Chanfro de verdade: a quina pega luz e desenha a peça sem precisar de risco. Emenda interna (sem linha) fica reta.
  const r = Math.min(!linha && raio <= 0.002 ? raio : raio > 0 ? Math.max(raio * 1.8, 0.005) : 0, w * 0.3, h * 0.3, d * 0.3);
  const m = malha(pai, r > 0.0025 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), mat, x, y, z, linha && r < 0.02);
  if (r > 0.0025) { const k = 0.586 * r; m.userData.arestas = new THREE.BoxGeometry(w - k, h - k, d - k); }
  return m;
}
const cil = (pai, rt, rb, h, x, y, z, mat, seg = 24, linha = true) => malha(pai, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, linha);
const bola = (pai, r, x, y, z, mat) => malha(pai, new THREE.SphereGeometry(r, r > 0.03 ? 24 : 12, r > 0.03 ? 16 : 8), mat, x, y, z, false);
function torus(pai, R, r, x, y, z, mat, deitado = true) { const m = malha(pai, new THREE.TorusGeometry(R, r, r > 0.02 ? 14 : 6, r > 0.02 ? 40 : 24), mat, x, y, z, false); if (deitado) m.rotation.x = Math.PI / 2; return m; }
const bloco = (pai, x0, x1, z0, z1, y0, y1, mat, raio, linha) => caixa(pai, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, raio, linha);
const fio = (pai, pontos, raio, mat) => malha(pai, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos.map((p) => new THREE.Vector3(...p))), 24, raio, 8), mat, 0, 0, 0, false);
/** Extrusão reta com tampas: sem chanfro nenhum o three 0.175 não fecha as pontas; um chanfro de tamanho zero resolve. */
const extrusao = (forma, depth, curveSegments = 12, c = 0) => new THREE.ExtrudeGeometry(forma, { depth: depth - 2 * c, curveSegments, bevelEnabled: true, bevelThickness: c, bevelSize: c, bevelOffset: -c, bevelSegments: c ? 3 : 1 }).translate(0, 0, c);
/** Recorte plano com espessura (estrela, árvore de madeira, peixe). */
function recorte(pai, pts, esp, mat, x, y, z, linha = true, verso = null) {
  const v = pts.map((p) => new THREE.Vector2(...p));
  if (THREE.ShapeUtils.isClockWise(v)) v.reverse();
  const s = new THREE.Shape(v), m = malha(pai, extrusao(s, esp), mat, x, y, z, linha);
  if (verso) malha(m, new THREE.ShapeGeometry(s).rotateY(Math.PI).scale(-1, 1, 1), verso, 0, 0, -0.0006, false);
  return m;
}
/** Frentes com fresta, voltadas para +z. */
function frentes(g, x0, x1, z, y0, y1, n, mat, esp = 0.018) { const lw = (x1 - x0) / n; for (let i = 0; i < n; i++) bloco(g, x0 + i * lw + 0.0025, x0 + (i + 1) * lw - 0.0025, z, z + esp, y0 + 0.002, y1 - 0.002, mat, 0.002); }
/** Muitas cópias da mesma folha viram malhas comuns, para valer também na foto realista. */
function espalhar(pai, geo, mat, matrizes) { for (const mt of matrizes) { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.matrix.copy(mt); pai.add(m); } }
function folhas(pai, n, cx, cy, cz, rx, ry, tam, mat, cai = 0) {
  const s = new THREE.Shape(); s.moveTo(0, -0.5); s.quadraticCurveTo(0.42, -0.05, 0, 0.5); s.quadraticCurveTo(-0.42, -0.05, 0, -0.5);
  const m = [], geo = new THREE.ShapeGeometry(s, 3), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const u = rnd() * Math.PI * 2, v = Math.acos(2 * rnd() - 1), r = Math.cbrt(rnd());
    o.position.set(cx + Math.sin(v) * Math.cos(u) * rx * r, cy + Math.cos(v) * ry * r, cz + Math.sin(v) * Math.sin(u) * rx * r);
    o.rotation.set(-Math.PI / 2 + cai + (rnd() - 0.5) * 1.4, rnd() * 6.28, rnd() * 6.28, 'YXZ'); o.scale.setScalar(tam * (0.7 + rnd() * 0.6));
    o.updateMatrix(); m.push(o.matrix.clone());
  }
  espalhar(pai, geo, mat, m);
}
/** Fronde de palmeira: nervura em arco com foliolos dos dois lados. */
function fronde(pai, x, y, z, ang, comp, sobe) {
  const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector3(x + Math.cos(ang) * comp * t, y + sobe * Math.sin(t * 2.1) - 0.12 * t * t, z + Math.sin(ang) * comp * t)); }
  const c = new THREE.CatmullRomCurve3(pts); malha(pai, new THREE.TubeGeometry(c, 20, 0.004, 5), M.palma, 0, 0, 0, false);
  const g = new THREE.PlaneGeometry(1, 0.24, 3, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5; p.setX(i, u); p.setY(i, p.getY(i) * Math.sin(Math.min(1, u * 1.1 + 0.12) * 2.9)); p.setZ(i, -0.25 * u * u); }
  g.computeVertexNormals();
  const n = 22, m = [], o = new THREE.Object3D();
  for (let i = 0; i < n; i++) for (const l of [-1, 1]) { const t = 0.18 + 0.82 * i / n, q0 = c.getPoint(t); o.position.copy(q0); o.rotation.set(-Math.PI / 2, 0, 0); o.rotation.order = 'YXZ'; o.rotation.y = -ang + l * (1.0 - t * 0.55); o.scale.setScalar(comp * 0.38 * Math.sin(0.5 + t * 2.3)); o.updateMatrix(); m.push(o.matrix.clone()); }
  espalhar(pai, g, M.palma, m);
}
const estrela = (n, R, r) => Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n, k = i % 2 ? r : R; return [Math.sin(a) * k, Math.cos(a) * k]; });
const IMAS = [[85, 40, 110, 80, 'f'], [185, 30, 45, 50, 'm'], [240, 45, 45, 60, 'e'], [292, 35, 22, 22, 'o'], [340, 80, 40, 55, 'e'], [375, 90, 26, 50, 'm'], [403, 100, 20, 45, 'e'], [88, 112, 70, 32, 'm'], [215, 120, 45, 55, 'c'], [290, 140, 50, 40, 'm'], [155, 185, 58, 65, 'f'], [260, 205, 25, 75, 'c'], [345, 185, 28, 55, 'm'], [398, 185, 22, 38, 'm'], [218, 235, 42, 75, 'e'], [302, 215, 28, 42, 'e'], [98, 265, 90, 55, 'c'], [293, 298, 50, 48, 'f'], [350, 270, 38, 42, 'e'], [390, 250, 26, 32, 'm'], [398, 310, 32, 42, 'e'], [200, 335, 78, 40, 'm'], [100, 365, 62, 62, 'o'], [285, 370, 70, 34, 'c'], [352, 353, 38, 42, 'm'], [390, 375, 26, 32, 'm'], [205, 412, 55, 78, 'r'], [100, 490, 68, 105, 'f'], [195, 505, 62, 52, 'a'], [268, 460, 34, 88, 'r'], [325, 452, 45, 50, 'f'], [380, 450, 40, 58, 'f']];

/** Toalha dobrada sobre a barra: ondula um pouco e fica mais cheia embaixo. */
function toalha(g, w, topo, x, esp, mat, base = 0.004) {
  const h = topo - base, rico = new THREE.BoxGeometry(w, h, esp, 18, 6, 1), p = rico.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.5 - p.getY(i) / h, u = p.getX(i) / w; p.setX(i, p.getX(i) * (0.86 + 0.16 * k)); p.setZ(i, p.getZ(i) * (1 - 0.7 * Math.pow(Math.abs(u) * 2, 6)) + Math.sin(u * 15) * 0.006 * (0.4 + k)); }
  rico.computeVertexNormals(); malha(g, rico, mat, x, base + h / 2, 0.01, false);
}
/** Tampo com recorte retangular de cantos redondos (centro cx, cz; meias medidas a, b). */
function tampoComFuro(g, w, d, e, cx, cz, a, b, mat) {
  const s = new THREE.Shape(), o = new THREE.Path(), r = 0.03, y = -cz;
  s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); s.closePath();
  o.moveTo(cx - a + r, y - b); o.absarc(cx - a + r, y - b + r, r, -Math.PI / 2, Math.PI, true); o.absarc(cx - a + r, y + b - r, r, Math.PI, Math.PI / 2, true); o.absarc(cx + a - r, y + b - r, r, Math.PI / 2, 0, true); o.absarc(cx + a - r, y - b + r, r, 0, -Math.PI / 2, true); o.closePath();
  s.holes.push(o); const t = malha(g, extrusao(s, e, 10, 0.004), mat, 0, 0, 0); t.rotation.x = -Math.PI / 2;
}
/** Cuba retangular aberta em cima, com borda, fundo e ralo; `y` é o topo. */
function cubaRetangular(g, cx, y, cz, a, b, prof, mat, borda = 0.012, fora = 0.004) {
  const t = 0.012, y0 = y - prof, y1 = y + fora;
  bloco(g, cx - a, cx + a, cz - b, cz + b, y0, y0 + t, mat, 0.004, false);
  for (const s of [-1, 1]) { bloco(g, cx + (s < 0 ? -a - borda : a - t), cx + (s < 0 ? -a + t : a + borda), cz - b - borda, cz + b + borda, y0, y1, mat, 0.006, false); bloco(g, cx - a, cx + a, cz + (s < 0 ? -b - borda : b - t), cz + (s < 0 ? -b + t : b + borda), y0, y1, mat, 0.006, false); }
  cil(g, 0.024, 0.024, 0.004, cx, y0 + t + 0.001, cz, M.cromado, 24, false); cil(g, 0.014, 0.014, 0.005, cx, y0 + t + 0.0015, cz, M.preto, 18, false);
}
function torneiraArco(g, x, y, z, h) { cil(g, 0.018, 0.02, 0.05, x, y + 0.025, z, M.cromado, 20, false); fio(g, [[x, y + 0.03, z], [x, y + h * 0.75, z], [x, y + h, z + 0.05], [x, y + h * 0.88, z + 0.12], [x, y + h * 0.72, z + 0.13]], 0.0085, M.cromado); caixa(g, 0.045, 0.01, 0.012, x + 0.03, y + 0.045, z, M.cromado, 0.004, false); }
/** Bancada suspensa de pedra bege com gabinete de madeira e cuba quadrada de louça; `dx`: centro da cuba. */
function bancadaBanho(g, f, dx) {
  const { width: w, depth: d, height: h } = f, k = h / 0.44, y0 = 0.17 * k, y1 = 0.27 * k, z0 = -d / 2, z1 = z0 + d * 0.84, m = pedra(f.color), a = 0.21, cx = Math.max(-w / 2 + a + 0.01, Math.min(w / 2 - a - 0.01, dx)), c0 = z0 + d * 0.17, c1 = d / 2;
  const wd = mad('#8a5a3c', 0.5); bloco(g, -w / 2 + 0.01, w / 2 - 0.01, z0, z1 - 0.03, 0, y0 * 0.7, wd, 0.002); bloco(g, w / 2 - 0.028, w / 2 - 0.01, z0, z1 - 0.03, y0 * 0.7, y0, wd, 0.002, false); bloco(g, -w / 2 + 0.01, -w / 2 + 0.028, z0, z1 - 0.03, y0 * 0.7, y0, wd, 0.002, false); frentes(g, -w / 2 + 0.01, w / 2 - 0.01, z1 - 0.03, 0, y0, 2, wd, 0.016);
  // tampo em volta da cuba, sem fechar o buraco dela
  bloco(g, -w / 2, cx - a, z0, z1, y0, y1, m, 0.003); bloco(g, cx + a, w / 2, z0, z1, y0, y1, m, 0.003); bloco(g, cx - a, cx + a, z0, c0, y0, y1, m, 0, false);
  bloco(g, -w / 2, w / 2, z0, z0 + 0.018, y1, h, m, 0.002); bloco(g, w / 2 - 0.018, w / 2, z0 + 0.018, z1, y1, h, m, 0.002);
  const cz = (c0 + c1) / 2, b = (c1 - c0) / 2; cubaRetangular(g, cx, y1, cz, a - 0.014, b - 0.014, 0.095 * k, M.louca, 0.014, 0.045);
  bloco(g, cx - a + 0.01, cx + a - 0.01, c0 + 0.008, c0 + 0.075, y1 + 0.02, y1 + 0.044, M.louca, 0.004, false);
  const t = y1 + 0.044; caixa(g, 0.04, 0.012, 0.04, cx, t + 0.006, c0 + 0.045, M.cromado, 0.003, false); caixa(g, 0.024, 0.12, 0.024, cx, t + 0.06, c0 + 0.045, M.cromado, 0.004); caixa(g, 0.026, 0.018, 0.13, cx, t + 0.105, c0 + 0.1, M.cromado, 0.004); caixa(g, 0.02, 0.01, 0.06, cx, t + 0.13, c0 + 0.055, M.cromado, 0.003, false);
  const p = Math.sign(-cx - 0.001) > 0 ? cx + a + 0.09 : cx - a - 0.09; for (const [x, z, r, q, c] of [[0, 0.07, 0.022, 0.12, '#e9e4da'], [0.06, 0.08, 0.018, 0.09, '#a9bfcf'], [0.03, 0.14, 0.026, 0.08, '#d9b7b4']]) { cil(g, r, r, q, p + x, y1 + q / 2, z0 + z, cor(c, 0.5), 22, false); cil(g, r * 0.4, r * 0.4, 0.025, p + x, y1 + q + 0.012, z0 + z, cor('#f4f3ef', 0.5), 14, false); }
}

// ---------- peças ----------
const F = {
  'tapete-borda'(g, f) {
    caixa(g, f.width, 0.012, f.depth, 0, 0.006, 0, tecido(f.color, 10), 0.004);
    const b = tecido(`#${new THREE.Color(f.color).multiplyScalar(0.72).getHexString()}`, 10);
    for (const s of [-1, 1]) { caixa(g, f.width - 0.08, 0.002, 0.018, 0, 0.0128, s * (f.depth / 2 - 0.05), b, 0, false); caixa(g, 0.018, 0.002, f.depth - 0.08, s * (f.width / 2 - 0.05), 0.0128, 0, b, 0, false); }
  },
  'carrinho-metal'(g, f) {
    const { width: w, depth: d } = f, ty = 0.7;
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) caixa(g, 0.022, 0.8, 0.022, x * (w / 2 - 0.011), 0.4, z * (d / 2 - 0.011), M.preto, 0.002);
      caixa(g, 0.022, 0.022, d - 0.04, x * (w / 2 - 0.011), 0.789, 0, M.preto, 0.002);
    }
    for (const y of [0.17, ty]) { caixa(g, w - 0.03, 0.012, d - 0.02, 0, y, 0, M.preto, 0.002); for (const z of [-1, 1]) caixa(g, w - 0.04, 0.035, 0.012, 0, y + 0.012, z * (d / 2 - 0.008), M.preto, 0.002); }
    // caminho de Natal: creme com barra vermelha caindo na frente
    caixa(g, w - 0.06, 0.006, d - 0.03, 0, ty + 0.012, 0, tecido('#a3242f', 5), 0.002, false); caixa(g, w - 0.12, 0.006, d - 0.1, 0, ty + 0.0155, 0, tecido('#ece7d6', 5), 0.002, false);
    caixa(g, w - 0.06, 0.055, 0.004, 0, ty - 0.008, d / 2 + 0.002, tecido('#b3202e', 5), 0.001);
    for (let i = 0; i < 10; i++) bola(g, 0.012, -w / 2 + 0.1 + rnd() * (w - 0.2), ty + 0.018, (rnd() - 0.5) * (d - 0.14), cor(i % 2 ? '#7d8f5b' : '#a3543f')).scale.y = 0.12;
    // sapatos na prateleira de baixo
    const cs = ['#6b4a34', '#6b4a34', '#e9e7e1', '#d8d4cb', '#6f7478', '#5a3f2d', '#efede8'];
    for (let i = 0; i < 7; i++) { const x = -w / 2 + 0.09 + i * 0.1; for (const dx of [-0.022, 0.022]) { caixa(g, 0.036, 0.018, 0.2, x + dx, 0.186, 0, cor('#e8e6e0'), 0.008, false); const c = bola(g, 0.05, x + dx, 0.2, 0.03, cor(cs[i], 0.85)); c.scale.set(0.36, 0.55, 1.25); const t = bola(g, 0.05, x + dx, 0.215, -0.055, cor(cs[i], 0.85)); t.scale.set(0.36, 0.75, 0.75); } }
  },
  'arvore-madeira'(g, f) {
    const h = f.height, w = f.width / 2, L = [], n = 5;
    for (let i = 0; i < n; i++) { const y0 = i * h * 0.19 + 0.02, k = 1 - i * 0.17; L.push([w * k, y0], [w * k * 0.52, y0 + h * 0.19]); } L.push([0, h]);
    recorte(g, [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])], 0.012, mad(f.color, 0.7), 0, 0, -0.006, true, M.laca);
    caixa(g, 0.08, 0.02, 0.05, 0, 0.01, 0, M.carvalho); for (const [x, y] of [[0, 0.07], [0.03, 0.13], [-0.02, 0.18]]) cil(g, 0.016, 0.016, 0.004, x, y, 0.009, cor('#e9e3d2'), 20).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) bola(g, 0.016, s * 0.014, h - 0.005, 0.006, cor('#c4283a')).scale.set(1.1, 0.8, 0.5);
  },
  arranhador(g, f) {
    const e = tecido(f.color, 4), sis = tecido('#d3c39f', 3), clara = tecido('#bcc3ce', 3), h = f.height;
    caixa(g, 0.46, 0.05, 0.46, 0, 0.025, 0, e, 0.014);
    cil(g, 0.045, 0.045, h - 0.12, 0.09, (h - 0.12) / 2 + 0.05, 0.1, e); cil(g, 0.036, 0.036, 0.42, -0.15, 0.26, 0.12, sis); cil(g, 0.036, 0.036, 0.2, -0.13, 0.15, -0.12, sis); cil(g, 0.034, 0.034, 0.2, 0.0, 0.15, -0.15, tecido('#a9adb8', 3));
    caixa(g, 0.2, 0.17, 0.24, 0.12, 0.135, -0.1, e, 0.014);
    caixa(g, 0.4, 0.035, 0.15, -0.03, 0.27, -0.1, e, 0.014).rotation.y = 0.62; caixa(g, 0.38, 0.035, 0.15, -0.02, 0.38, 0.0, e, 0.014).rotation.y = 0.22; caixa(g, 0.42, 0.035, 0.17, -0.06, 0.49, 0.11, e, 0.014);
    cil(g, 0.19, 0.17, 0.03, 0.09, h - 0.085, 0.16, clara, 40);
    const a = new THREE.TorusGeometry(0.175, 0.045, 18, 72), p = a.attributes.position; // borda de pelucia, irregular
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.03 * Math.sin(i * 12.9898) + 0.02 * Math.sin(i * 4.1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * (1 + 0.12 * Math.sin(i * 7.7))); }
    a.computeVertexNormals(); malha(g, a, clara, 0.09, h - 0.045, 0.16, false).rotation.x = Math.PI / 2;
    cil(g, 0.15, 0.15, 0.012, 0.09, h - 0.062, 0.16, tecido('#7b716b', 3), 36, false);
  },
  'arranhador-parede'(g, f) { const { width: w, height: h } = f; caixa(g, w, h, 0.018, 0, h / 2, -0.03, cor('#3b3a3d', 0.8), 0.004); const c = cil(g, w * 0.36, w * 0.36, h - 0.03, 0, h / 2, -0.012, tecido(f.color, 4), 24); c.scale.z = 0.75; },
  alimentador(g, f) { cil(g, 0.095, 0.095, 0.13, 0, 0.065, 0, M.laca, 36); cil(g, 0.093, 0.093, 0.07, 0, 0.165, 0, M.vidroEscuro, 36); cil(g, 0.095, 0.095, 0.09, 0, 0.245, 0, M.laca, 36); cil(g, 0.07, 0.055, 0.035, -0.12, 0.03, 0.02, M.laca, 32); },
  fonte(g) { cil(g, 0.1, 0.09, 0.15, 0, 0.075, 0, M.laca, 8); cil(g, 0.08, 0.08, 0.006, 0, 0.152, 0, M.vidroEscuro, 32); cil(g, 0.02, 0.02, 0.02, 0, 0.162, 0, M.laca, 16, false); },
  palmeira(g, f) {
    cil(g, 0.15, 0.12, 0.32, 0, 0.16, 0, cor(f.color, 0.6), 40); cil(g, 0.138, 0.138, 0.01, 0, 0.312, 0, cor('#3f2d20', 1), 32, false);
    for (let i = 0; i < 17; i++) { const a = i * 2.4; // encostada na parede: frondes para dentro da sala
      const ang = Math.cos(a) > 0.35 ? a + Math.PI * 0.8 : a; fronde(g, Math.cos(ang) * 0.02, 0.32, Math.sin(ang) * 0.02, ang, 0.24 + rnd() * 0.15, 0.2 + rnd() * 0.32); }
  },
  'mesa-redonda'(g, f) {
    const r = f.width / 2, tampo = mad(f.color, 0.5);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; cil(g, 0.009, 0.009, 0.6, Math.cos(a) * (r - 0.03), 0.3, Math.sin(a) * (r - 0.03), M.preto, 10); }
    cil(g, r, r, 0.02, 0, 0.6, 0, tampo, 48); cil(g, r - 0.03, r - 0.03, 0.018, 0, 0.24, 0, tampo, 48);
    cil(g, r + 0.004, r + 0.014, 0.05, 0, 0.592, 0, M.panoNatal, 28); cil(g, 0.11, 0.11, 0.014, -0.05, 0.625, -0.11, M.carvalho, 40);
  },
  'arvore-natal-mesa'(g, f) {
    const h = f.height; cil(g, 0.006, 0.008, h * 0.9, 0, h * 0.45, 0, M.carvalho, 8, false); for (let i = 0; i < 3; i++) { const v = cil(g, 0.004, 0.004, 0.12, Math.cos(i * 2.1) * 0.04, 0.03, Math.sin(i * 2.1) * 0.04, M.preto, 6, false); v.rotation.z = Math.cos(i * 2.1) * 1.0; v.rotation.x = -Math.sin(i * 2.1) * 1.0; }
    for (let i = 0; i < 8; i++) folhas(g, 170 - i * 17, 0, h * (0.2 + i * 0.092), 0, 0.12 * (1 - i * 0.105), h * 0.022, 0.034, M.pinho);
    for (const s of [-1, 1]) { bola(g, 0.024, s * 0.024, h * 0.95, 0, tecido(f.color, 3)).scale.set(1.2, 0.8, 0.6); caixa(g, 0.014, 0.08, 0.004, s * 0.018, h * 0.87, 0.02, tecido(f.color, 3), 0.001, false).rotation.z = s * 0.35; }
  },
  cacto(g, f) {
    const v = tecido(f.color, 3), cl = tecido('#8fc79a', 3); cil(g, 0.15, 0.15, 0.04, 0, 0.02, 0, v, 44); malha(g, new THREE.CapsuleGeometry(0.045, f.height - 0.14, 8, 24), v, 0, f.height / 2 + 0.02, 0, false);
    for (const [y, s] of [[0.27, 1], [0.4, -1]]) { const b = cil(g, 0.028, 0.028, 0.08, s * 0.07, y, 0, v, 18, false); b.rotation.z = Math.PI / 2; bola(g, 0.048, s * 0.115, y + 0.04, 0, cl).scale.y = 1.35; if (s > 0) bola(g, 0.024, 0.115, y + 0.11, 0, cor('#e0a94e')); }
  },
  toca(g, f) { const m = tecido(f.color, 4), t = torus(g, 0.165, 0.11, 0, 0.13, 0, m); t.scale.set(1, 1, 1.15); cil(g, 0.17, 0.17, 0.02, 0, 0.05, 0, tecido('#17181a', 4), 32, false); },
  'rack-sala'(g, f) {
    const w = f.width, d = f.depth, x0 = -w / 2, x1 = x0 + 1.75, L = M.laca;
    caixa(g, w, 0.055, d, 0, 0.0275, 0, L, 0.003);                                    // base que passa do corpo
    const B = (a, b, c, e, y0, y1, m) => bloco(g, a, b, c, e, y0, y1, m, 0.002);
    B(x0, x1, -d / 2, d / 2 - 0.02, 0.415, 0.45, L); for (const x of [x0, x1 - 0.03]) B(x, x + 0.03, -d / 2, d / 2 - 0.02, 0.055, 0.415, L);
    B(x0 + 0.03, x1 - 0.03, -d / 2, d / 2 - 0.02, 0.055, 0.3, L); B(x0 + 0.03, x1 - 0.03, -d / 2, -d / 2 + 0.02, 0.3, 0.415, M.preto);
    for (let i = 0; i < 2; i++) { const a = x0 + 0.035 + i * 0.84; B(a, a + 0.835, d / 2 - 0.02, d / 2 - 0.002, 0.065, 0.29, L); B(a + 0.32, a + 0.52, d / 2 - 0.002, d / 2 + 0.004, 0.262, 0.276, M.perfil); }
    B(-0.55, -0.2, -0.12, 0.12, 0.302, 0.355, M.preto); B(0.1, 0.42, -0.12, 0.1, 0.302, 0.345, M.vidroEscuro);
  },
  'porta-retrato'(g, f) { const a = caixa(g, f.width, f.height, 0.02, 0, f.height / 2, 0, cor(f.color, 0.4), 0.02); a.rotation.x = -0.16; const o = cil(g, 0.052, 0.052, 0.006, 0, f.height / 2, 0.012, cor('#e9e4da'), 40); o.rotation.x = Math.PI / 2 - 0.16; o.scale.set(1, 1, 1.45); },
  'planta-pequena'(g, f) { cil(g, 0.045, 0.035, 0.07, 0, 0.035, 0, cor(f.color)); folhas(g, 240, 0, 0.13, 0, f.width / 2, 0.065, 0.035, M.folhaClara); },
  'tv-articulada'(g, f) { const y = f.height / 2, z = f.depth / 2; // o suporte encosta na parede; a tela fica paralela a ela
    caixa(g, f.width, f.height, 0.024, 0, y, z - 0.014, M.preto, 0.005); caixa(g, f.width - 0.016, f.height - 0.022, 0.004, 0, y + 0.003, z - 0.002, M.vidroEscuro, 0.001, false); g.add(brilho(f.width - 0.03, f.height - 0.036, z + 0.0015, y + 0.003));
    caixa(g, Math.min(0.4, f.width * 0.5), Math.min(0.3, f.height * 0.5), f.depth - 0.02, 0, y, -0.01, M.preto, 0.002, false);  },
  prateleira(g, f) { caixa(g, f.width, f.height, f.depth, 0, f.height / 2, 0, M.laca, 0.002); },
  quadrinho(g, f) { const a = new THREE.Group(); a.rotation.x = -0.12; g.add(a); caixa(a, f.width, f.height, 0.014, 0, f.height / 2, 0, cor(f.color), 0.002); caixa(a, f.width * 0.62, f.height * 0.68, 0.002, 0, f.height / 2, 0.008, cor('#4a4f55'), 0, false); },
  'quadrinho-frase'(g, f) { const a = new THREE.Group(); a.rotation.x = -0.12; g.add(a); caixa(a, f.width, f.height, 0.014, 0, f.height / 2, 0, cor(f.color), 0.002); for (let i = 0; i < 4; i++) caixa(a, 0.1 - (i % 2) * 0.03, 0.012, 0.002, 0, f.height * (0.75 - i * 0.16), 0.008, cor('#6a6460'), 0, false); },
  'planta-pendente'(g, f) {
    cil(g, 0.06, 0.045, 0.09, 0, 0.045, 0, M.laca); folhas(g, 160, 0, 0.11, 0, 0.13, 0.06, 0.05, M.folhaEscura);
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.28, r = 0.05 + rnd() * 0.07, c = 0.25 + rnd() * 0.3; folhas(g, 26, Math.cos(a) * r, 0.05 - c / 2, 0.02 + Math.abs(Math.sin(a)) * r, 0.022, c / 2, 0.04, i % 2 ? M.folhaEscura : M.folha, 1.2); }
  },
  ar(g, f) { caixa(g, f.width, f.height, f.depth, 0, f.height / 2, 0, M.laca, 0.045); caixa(g, f.width - 0.07, 0.012, 0.01, 0, 0.055, f.depth / 2 - 0.004, M.preto, 0.002, false); caixa(g, f.width - 0.06, 0.004, 0.004, 0, 0.1, f.depth / 2, cor('#cfcfca'), 0, false); },
  'cortina-presa'(g, f) { // duas folhas presas com flores, uma de cada lado (a da direita é mais larga)
    const mat = M.pano, k = f.width / 1.95, H = f.height, no = H * 0.44;
    const v = cil(g, 0.01, 0.01, f.width, 0, H - 0.01, 0, M.preto, 12); v.rotation.z = Math.PI / 2; for (const s of [-1, 1]) bola(g, 0.02, s * f.width / 2, H - 0.01, 0, M.preto);
    for (const [c0, l0, ct, cb, lb] of [[-0.395, 0.57, -0.405, -0.395, 0.3], [0.57, 0.43, 0.645, 0.635, 0.26]]) {
      const geo = new THREE.PlaneGeometry(1, 1, 72, 24), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), y = (p.getY(i) + 0.5) * (H - 0.02);
        const t = y > no ? Math.pow((y - no) / (H - 0.02 - no), 0.75) : Math.pow((no - y) / no, 0.5), c = y > no ? ct + (c0 - ct) * t : ct + (cb - ct) * t, l = y > no ? 0.075 + (l0 - 0.075) * t : 0.075 + (lb - 0.075) * t;
        p.setXYZ(i, (c + u * l) * k, y + 0.01, Math.sin(u * Math.PI * 12) * (0.012 + 0.022 * t));
      }
      geo.computeVertexNormals(); malha(g, geo, mat, 0, 0, 0, false);
      caixa(g, 0.095, 0.02, 0.06, ct * k, no + 0.01, 0, tecido('#d8c88e', 3), 0.008, false);
      for (const [dx, dy] of [[-0.012, 0.012], [0.014, -0.03]]) for (let i = 0; i < 6; i++) { const a = i * 1.047; bola(g, 0.013, ct * k + dx + Math.cos(a) * 0.016, no + 0.01 + dy + Math.sin(a) * 0.016, 0.036, cor(i % 2 ? '#e3d08a' : '#d9c272')).scale.z = 0.4; }
    }
  },
  'quadro-fotos'(g, f) {
    const { width: w, height: h } = f; caixa(g, w, h, 0.025, 0, h / 2, 0, M.preto, 0.003);
    const fotos = ['#c9cdd0', '#a4b4c4', '#d8d3c8', '#8a9aa8', '#b9a89a']; let i = 0;
    for (const [x, y, a, b] of [[-0.4, 0.44, 0.13, 0.1], [-0.4, 0.29, 0.13, 0.13], [-0.4, 0.13, 0.13, 0.1], [-0.22, 0.45, 0.15, 0.1], [-0.22, 0.12, 0.15, 0.1], [0, 0.29, 0.52, 0.2], [0, 0.46, 0.16, 0.1], [0, 0.11, 0.16, 0.1], [0.21, 0.46, 0.15, 0.1], [0.21, 0.11, 0.15, 0.1], [0.4, 0.44, 0.13, 0.13], [0.4, 0.28, 0.13, 0.12], [0.4, 0.12, 0.13, 0.11]]) caixa(g, a * 0.92, b, 0.003, x * w * 0.96, y, 0.014, cor(fotos[i++ % 5], 0.4), 0, false);
  },
  estrela(g, f) { const r = f.width / 2; recorte(g, estrela(14, r, r * 0.42), 0.012, cor(f.color), 0, r, 0, false); recorte(g, estrela(14, r * 0.72, r * 0.3), 0.01, cor('#fbfaf4'), 0, r, 0.012, false); bola(g, 0.02, 0, r, 0.022, cor(f.color)); },
  interfone(g, f) { caixa(g, f.width, f.height, 0.045, 0, f.height / 2, 0.02, M.laca, 0.01); caixa(g, 0.035, f.height - 0.02, 0.025, -0.02, f.height / 2, 0.05, M.laca, 0.01); fio(g, [[0, 0, 0.03], [0.02, -0.1, 0.03], [0.05, -0.22, 0.03], [0.02, -0.16, 0.035], [0, -0.02, 0.04]], 0.004, M.laca); },
  peixe(g, f) {
    const y = 0.58, k = f.width / 0.27, P = [[-0.135, 0], [-0.1, 0.03], [-0.03, 0.04], [0, 0.065], [0.012, 0.038], [0.07, 0.015], [0.12, 0.05], [0.105, 0], [0.125, -0.04], [0.065, -0.012], [0.01, -0.035], [0, -0.055], [-0.02, -0.035], [-0.09, -0.028]].map(([a, b]) => [-a * k, b * k]);
    recorte(g, P, 0.02, mad(f.color, 0.6), 0, y, -0.01); for (const s of [-1, 1]) { const c = cil(g, 0.006, 0.006, 0.12, s * 0.012, y - 0.09, 0.005, tecido('#cdb58c', 2), 8, false); c.rotation.z = s * 0.1; }
    for (let i = 0; i < 20; i++) bola(g, 0.009, 0, y - 0.16 - i * 0.018, 0.005, tecido('#cdb58c', 2)); caixa(g, 0.008, 0.06, 0.006, 0, y - 0.55, 0.006, cor('#4a2f20'), 0.001, false); caixa(g, 0.034, 0.008, 0.006, 0, y - 0.54, 0.006, cor('#4a2f20'), 0.001, false);
  },
  meia(g, f) { recorte(g, [[-0.04, 0.32], [0.04, 0.32], [0.045, 0.14], [0.09, 0.08], [0.08, 0.02], [0, 0.02], [-0.045, 0.1]], 0.012, tecido(f.color, 3), 0, 0, 0); caixa(g, 0.095, 0.05, 0.018, 0, 0.32, 0.006, tecido('#efede6', 3), 0.006); for (const y of [0.24, 0.18]) caixa(g, 0.08, 0.018, 0.003, 0, y, 0.014, cor('#efede6'), 0, false); },
  'quadro-luz'(g) { caixa(g, 0.3, 0.38, 0.03, -0.15, 0.19, 0.01, M.laca, 0.012); caixa(g, 0.24, 0.24, 0.014, 0.18, 0.16, 0.006, M.laca, 0.006); },
  camera(g) { caixa(g, 0.05, 0.012, 0.05, 0, 0.02, -0.02, M.laca, 0.002, false); bola(g, 0.034, 0, 0.055, 0.03, M.preto).scale.set(0.8, 1.2, 1); cil(g, 0.004, 0.004, 0.06, -0.02, 0.04, 0, M.laca, 8, false); },
  arandela(g, f) { // letreiro de Natal: HO, Papai Noel de gorro, HO
    const k = f.width / 0.32, v = f.height / 0.26, pr = cor('#5d1f22', 0.6), e = 0.014, a = new THREE.Group(); a.scale.set(k, v, 1); g.add(a);
    for (const x of [-0.128, 0.052]) {
      for (const dx of [0, 0.036]) caixa(a, 0.014, 0.09, e, x + dx, 0.066, 0, pr, 0.002); caixa(a, 0.03, 0.013, e, x + 0.018, 0.066, 0, pr, 0.002);
      const o = torus(a, 0.026, 0.0075, x + 0.076, 0.066, 0, cor('#2c3a34', 0.6), false); o.scale.set(1, 1.42, 1);
    }
    recorte(a, [[-0.042, 0.1], [0.042, 0.1], [0.036, 0.05], [0.016, 0.018], [0, 0.008], [-0.016, 0.018], [-0.036, 0.05]], 0.02, cor('#efece2', 0.95), 0, 0, 0, false);
    bola(a, 0.022, 0, 0.098, 0.016, cor('#e2b796')).scale.set(1.25, 0.7, 0.6); bola(a, 0.007, 0, 0.092, 0.032, cor('#d99a80'));
    const gorro = cil(a, 0.006, 0.047, 0.075, 0, 0.155, 0.004, cor('#a02430', 0.95), 24, false); gorro.scale.z = 0.4; caixa(a, 0.1, 0.02, 0.03, 0, 0.116, 0.008, cor('#8a4a3a', 0.95), 0.009, false);
    fio(a, [[0, 0.19, 0.002], [0.003, 0.225, 0], [0, 0.26, -0.01]], 0.0018, M.aluminio);
  },

  // ---------- cozinha ----------
  'balcao-gavetoes'(g, f) {
    const x0 = -f.width / 2, x1 = -x0, z0 = -f.depth / 2, F1 = f.depth / 2 - 0.018, k = f.height / 0.85, m = mad(f.color, 0.5), n = Math.max(1, Math.round(f.width / 0.7));
    bloco(g, x0 + 0.02, x1, z0, F1 - 0.05, 0, 0.1, M.preto, 0.002);
    bloco(g, x0, x1, z0, F1, 0.1, 0.68 * k, m, 0.002); bloco(g, x0, x1, F1 - 0.02, F1, 0.68 * k, f.height, m, 0.001, false); bloco(g, x0, x1, z0, z0 + 0.02, 0.68 * k, f.height, m, 0.001, false);
    for (const x of [x0, x1 - 0.02]) bloco(g, x, x + 0.02, z0, F1, 0.68 * k, f.height, m, 0.001, false);
    for (const [y0, y1] of [[0.1, 0.44 * k], [0.48 * k, 0.81 * k]]) { frentes(g, x0, x1, F1, y0, y1, n, m); bloco(g, x0, x1, F1, F1 + 0.012, y1 + 0.004, y1 + 0.034, M.perfil, 0.002); }
  },
  'bancada-granito'(g, f) { // tampo com a cuba redonda; o frontão sobe 10 cm no fundo e na lateral
    const { width: w, depth: d, height: h } = f, cx = w * 0.337, rc = Math.min(0.21, d * 0.36), m = pedra(f.color), P = M.inox;
    const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); s.closePath();
    const furo = new THREE.Path(); furo.absarc(cx, 0, rc, 0, Math.PI * 2, true); s.holes.push(furo);
    const t = malha(g, extrusao(s, h, 32, 0.004), m, 0, 0, 0); t.rotation.x = -Math.PI / 2;
    bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.02, h, h + 0.1, m, 0.002); bloco(g, -w / 2, -w / 2 + 0.02, -d / 2 + 0.02, d / 2, h, h + 0.1, m, 0.002); bloco(g, -w / 2, -w / 2 + 0.39, -d / 2 + 0.08, -d / 2 + 0.1, h, h + 0.1, m, 0.002);
    malha(g, new THREE.LatheGeometry([[0.001, 0], [0.71, 0], [0.9, 0.03], [1, 0.17], [1.07, 0.181]].map(([a, b]) => new THREE.Vector2(a * rc, b)), 40), M.cuba, cx, h - 0.179, 0, false); cil(g, 0.03, 0.03, 0.006, cx, h - 0.174, 0, P);
  },
  torneira(g, f) { cil(g, 0.024, 0.027, 0.05, 0, 0.025, -0.07, M.inox); fio(g, [[0, 0.04, -0.07], [0, 0.22, -0.07], [0, f.height - 0.01, -0.02], [0, 0.25, 0.06], [0, 0.2, 0.08]], 0.011, M.inox); caixa(g, 0.06, 0.012, 0.012, 0.04, 0.06, -0.07, M.inox, 0.004, false); },
  cooktop(g, f) {
    const { width: w, depth: d } = f, k = w / 0.6;
    bloco(g, -w / 2, w / 2, -d / 2, d / 2, 0, 0.012, M.vidroEscuro, 0.004);
    for (const [dx, dz, r0] of [[-0.16, -0.1, 0.042], [0.14, -0.11, 0.036], [-0.15, 0.11, 0.036], [0.13, 0.1, 0.048]]) {
      const x = dx * k, z = dz * (d / 0.46), r = r0 * Math.min(1, k);
      cil(g, r, r * 1.1, 0.014, x, 0.019, z, M.inox, 20); cil(g, r * 0.72, r * 0.76, 0.012, x, 0.031, z, M.preto, 20); torus(g, r * 1.55, 0.004, x, 0.038, z, M.preto);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; caixa(g, 0.034, 0.005, 0.006, x + Math.cos(a) * r * 1.35, 0.04, z + Math.sin(a) * r * 1.35, M.preto, 0.001, false).rotation.y = -a; }
    }
    for (let i = 0; i < 4; i++) cil(g, 0.014, 0.016, 0.018, (-0.065 + i * 0.045) * k, 0.02, d / 2 - 0.035, M.preto, 14, false);
  },
  coifa(g, f) {
    const { width: w, depth: d, height: h } = f, z0 = -d / 2, z1 = d / 2, y0 = 0.05, y1 = Math.min(0.29, h * 0.4);
    bloco(g, -w / 2, w / 2, z0, z1, 0, y0, M.inox, 0.003); bloco(g, -w / 2 + 0.04, w / 2 - 0.04, z0 + 0.04, z1 - 0.04, -0.004, 0.01, M.preto, 0.001, false);
    for (let i = 0; i < 5; i++) cil(g, 0.006, 0.006, 0.006, -0.05 + i * 0.025, 0.026, z1 + 0.001, M.preto, 10, false).rotation.x = Math.PI / 2;
    const P = (a, b, c, e, y) => [[a, y, e], [b, y, e], [b, y, c], [a, y, c]], A = P(-w / 2, w / 2, z0, z1, y0), B = P(-0.12, 0.12, z0, z0 + 0.24, y1), q = [];
    for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; q.push(...A[i], ...A[k], ...B[k], ...A[i], ...B[k], ...B[i]); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); pg.computeVertexNormals(); malha(g, pg, M.inox, 0, 0, 0, true, 10);
    bloco(g, -0.12, 0.12, z0, z0 + 0.24, y1, h, M.inox, 0.002);
  },
  'aereo-vidro'(g, f) { // madeira em cima, vidro branco basculante embaixo
    const x0 = -f.width / 2, x1 = -x0, z0 = -f.depth / 2, F1 = f.depth / 2, h = f.height, ym = h * 0.536, m = mad(f.color, 0.5);
    bloco(g, x0, x1, z0, F1 - 0.02, 0, h, m, 0.002); bloco(g, x0, x1, F1 - 0.02, F1, ym + 0.028, h, m, 0.002); bloco(g, x0, x1, F1 - 0.02, F1 + 0.004, ym, ym + 0.026, M.perfil, 0.002);
    bloco(g, x0 + 0.02, x1 - 0.02, F1 - 0.02, F1 - 0.004, 0.03, ym - 0.03, M.vidroBranco, 0.001, false);
    for (const [a, b, c, e] of [[x0, x1, 0, 0.03], [x0, x1, ym - 0.032, ym - 0.004], [x0, x0 + 0.028, 0, ym], [x1 - 0.028, x1, 0, ym]]) bloco(g, a, b, F1 - 0.02, F1 + 0.002, c, e, M.perfil, 0.002);
    bloco(g, -0.055, 0.055, F1, F1 + 0.014, 0.012, 0.034, M.preto, 0.002, false);
  },
  'armario-alto'(g, f) { const x = f.width / 2, z = f.depth / 2, m = mad(f.color, 0.5); bloco(g, -x, x, -z, z - 0.018, 0, f.height, m, 0.002); bloco(g, -x, x, z - 0.018, z, 0.03, f.height, m, 0.002); bloco(g, -x, x, z - 0.016, z, 0, 0.028, M.perfil, 0.002); },
  'torre-fornos'(g, f) { // caixa de madeira; forno e micro-ondas são peças à parte, na frente dela
    const x0 = -f.width / 2, x1 = -x0, F1 = f.depth / 2 - 0.018, m = mad(f.color, 0.5);
    bloco(g, x0, x1, -f.depth / 2, F1, 0, f.height, m, 0.002);
    for (const [y0, y1] of [[0.08, 0.36], [0.4, 0.66]]) { frentes(g, x0, x1, F1, y0, y1, 1, m); bloco(g, x0, x1, F1, F1 + 0.012, y1 + 0.004, y1 + 0.032, M.perfil, 0.002); }
    if (f.height > 2.05) { frentes(g, x0, x1, F1, 1.95, f.height, 1, m); bloco(g, x0, x1, F1, F1 + 0.012, 1.905, 1.945, M.perfil, 0.002); }
  },
  forno(g, f) {
    const a = -f.width / 2, b = -a, z = -f.depth / 2 - 0.018, h = f.height;
    bloco(g, a, b, z, z + 0.022, 0, h, M.inox, 0.004); bloco(g, a + 0.06, b - 0.06, z + 0.02, z + 0.028, h * 0.19, h * 0.69, M.vidroEscuro, 0.004);
    bloco(g, a + 0.03, b - 0.03, z + 0.045, z + 0.062, h * 0.733, h * 0.764, M.inox, 0.006); for (const x of [a + 0.05, b - 0.05]) bloco(g, x - 0.008, x + 0.008, z + 0.02, z + 0.05, h * 0.734, h * 0.762, M.inox, 0.002, false);
    for (const d of [-0.09, 0, 0.09]) cil(g, 0.017, 0.019, 0.022, d, h * 0.888, z + 0.033, M.preto, 20).rotation.x = Math.PI / 2;
  },
  microondas(g, f) {
    const c = -f.width / 2, d = -c, z = -f.depth / 2 - 0.018, h = f.height;
    bloco(g, c, d, z, z + 0.02, 0, h, M.inox, 0.004); bloco(g, c + 0.075, d - 0.075, z + 0.018, z + 0.03, h * 0.2, h * 0.8, M.vidroEscuro, 0.006);
    for (const y of [0.035, 0.045, 0.055, h - 0.055, h - 0.045, h - 0.035]) for (let i = 0; i < 16; i++) bloco(g, c + 0.06 + i * 0.0365, c + 0.084 + i * 0.0365, z + 0.0195, z + 0.0212, y, y + 0.004, M.preto, 0, false);
    bloco(g, d - 0.2, d - 0.18, z + 0.04, z + 0.058, h * 0.24, h * 0.76, M.inox, 0.006, false); bloco(g, d - 0.145, d - 0.1, z + 0.03, z + 0.031, h * 0.7, h * 0.73, cor('#2f6b4c', 0.4), 0, false);
  },
  geladeira(g, f) { // congelador em cima; ímãs na porta de cima
    const { width: w, depth: d, height: h } = f, z = d / 2, yd = h * 0.698;
    caixa(g, w, h - 0.03, d - 0.05, 0, (h + 0.03) / 2, -0.025, M.preto, 0.01);
    for (const [y0, y1] of [[0.05, yd - 0.007], [yd + 0.008, h]]) caixa(g, w - 0.004, y1 - y0, 0.045, 0, (y0 + y1) / 2, z - 0.024, M.inoxEscuro, 0.012);
    caixa(g, w * 0.66, 0.05, 0.004, 0.03, yd - 0.037, z - 0.001, M.preto, 0, false); caixa(g, w * 0.6, 0.075, 0.004, 0, yd + 0.073, z - 0.001, M.vidroEscuro, 0, false);
    const T = { e: '#4b4744', m: '#7d7770', c: '#c9c4ba', r: '#6f5b4e', a: '#5f8494' };
    for (const [n, [x, y, lw0, lh0, c]] of IMAS.entries()) {
      const px = -w / 2 + 0.02 + ((x - 30) / 385) * (w - 0.04), py = h - 0.015 - (y / 590) * 0.4, lw = (lw0 / 385) * w * 0.92, lh = (lh0 / 590) * 0.42;
      if (c === 'o') { cil(g, lw / 2, lw / 2, 0.006, px, py, z + 0.002, cor('#eceae4', 0.6), 20, false).rotation.x = Math.PI / 2; cil(g, lw * 0.3, lw * 0.3, 0.007, px, py, z + 0.0022, cor('#8b8076', 0.6), 16, false).rotation.x = Math.PI / 2; }
      else caixa(g, lw, lh, 0.008, px, py, z + 0.003, c === 'f' ? M[n % 2 ? 'foto1' : 'foto0'] : cor(T[c], 0.6), 0, false);
    }
  },
  'armario-vidro'(g, f) { // 2 portas brancas embaixo, nicho, 2 portas de vidro bronze e vão no alto
    const a0 = -f.width / 2, a1 = -a0, r = -f.depth / 2, F1 = f.depth / 2, b = M.laca, B = (x0, x1, z0, z1, y0, y1, m, raio = 0.002, l) => bloco(g, x0, x1, z0, z1, y0, y1, m, raio, l);
    B(a0, a1, r, F1 - 0.02, 0, 0.9, b); frentes(g, a0, a1, F1 - 0.02, 0.07, 0.9, 2, b); for (const x of [a0 + 0.2, 0.2]) B(x - 0.07, x + 0.07, F1 - 0.004, F1 + 0.003, 0.872, 0.898, M.preto, 0.002, false);
    B(a0, a1, r, F1, 0.905, 0.95, b); B(a0, a1, r, r + 0.012, 0.95, f.height, b, 0, false); for (const x of [a0, a1 - 0.012]) B(x, x + 0.012, r, F1 - 0.02, 0.95, f.height, b, 0);
    B(a0 + 0.012, a1 - 0.012, r + 0.012, r + 0.018, 1.36, 2.14, cor('#a6927c'), 0, false); B(a0 + 0.012, a1 - 0.012, r + 0.018, F1 - 0.03, 1.742, 1.758, cor('#a6927c'), 0.002, false); B(a0, a1, r, F1, 1.315, 1.358, b); B(a0, a1, r, F1, 2.142, 2.18, b);
    for (const [y0, y1] of [[1.36, 1.748], [1.752, 2.14]]) { B(a0 + 0.004, a1 - 0.004, F1 - 0.018, F1 - 0.004, y0, y1, M.vidroBronze, 0.001); for (const y of [y0, y1 - 0.012]) B(a0 + 0.004, a1 - 0.004, F1 - 0.018, F1, y, y + 0.012, M.preto, 0, false); }
  },
  garrafas(g, f) { for (const [x, h, w] of [[-0.345, 0.2, 0.026], [-0.245, 0.15, 0.03], [-0.165, 0.22, 0.03], [-0.015, 0.17, 0.042], [0.135, 0.2, 0.034], [0.275, 0.18, 0.045]]) { const k = f.width / 0.74; cil(g, w, w, h * 0.65, x * k, h * 0.325, 0, M.vidroEscuro, 18); cil(g, w * 0.35, w * 0.5, h * 0.35, x * k, h * 0.825, 0, M.vidroEscuro, 14, false); } },
  concha(g, f) { bola(g, f.width / 2, 0, f.height / 2, 0, cor(f.color)).scale.set(1, f.height / f.width, 0.5); bola(g, f.width / 4, 0, f.height * 0.36, 0.03, cor('#a5795a')).scale.set(1, 1.4, 0.5); },
  difusor(g) { caixa(g, 0.05, 0.08, 0.05, 0, 0.04, 0, M.vidroEscuro, 0.004); for (let i = 0; i < 5; i++) { const v = cil(g, 0.0018, 0.0018, 0.18, (i - 2) * 0.008, 0.16, 0, M.carvalho, 6, false); v.rotation.z = (2 - i) * 0.09; } },
  utensilios(g) { cil(g, 0.04, 0.036, 0.1, 0, 0.05, 0, M.vidroEscuro); for (let i = 0; i < 4; i++) { const h = 0.24 + rnd() * 0.05, v = cil(g, 0.006, 0.006, h, (i - 1.5) * 0.018, 0.04 + h / 2, 0, i % 2 ? M.carvalho : M.preto, 8, false); v.rotation.z = (1.5 - i) * 0.14; } },
  escorredor(g) {
    for (let i = 0; i < 4; i++) { const p = cil(g, 0.12 - i * 0.012, 0.11 - i * 0.012, 0.012, -0.08 + i * 0.045, 0.15, 0, cor('#eceae4', 0.4), 32); p.rotation.z = Math.PI / 2 - 0.12; }
    for (const z of [-0.13, 0.13]) bloco(g, -0.15, 0.15, z, z + 0.006, 0.02, 0.026, M.inox, 0, false); for (let i = 0; i < 8; i++) bloco(g, -0.14 + i * 0.04, -0.136 + i * 0.04, -0.13, 0.136, 0.014, 0.019, M.inox, 0, false);
    for (const x of [-0.15, 0.15]) bloco(g, x - 0.003, x + 0.003, -0.13, -0.124, 0, 0.14, M.inox, 0, false);
  },
  'painel-liso'(g, f) { // madeira lisa, veio horizontal
    const { width: w, height: h, depth: d } = f, geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv, n = geo.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (Math.abs(n.getZ(i)) > 0.5) uv.setXY(i, uv.getX(i) * w / 2.3, uv.getY(i) * h / 2.3); else uv.setXY(i, uv.getX(i) * 0.05, uv.getY(i) * 0.05);
    malha(g, geo, pintado(f.color, { map: faixas(), roughness: 0.55 }), 0, h / 2, 0);
  },

  // ---------- banheiros ----------
  'bancada-banheiro'(g, f) { bancadaBanho(g, f, -0.045); },
  'bancada-banheiro-e'(g, f) { bancadaBanho(g, f, -0.215); },
  'box-vidro'(g, f) { // trilho em cima e embaixo, uma folha fixa e uma de correr
    const { width: w, depth: d, height: h } = f, x = w / 2, A = M.aluminio;
    bloco(g, -x, x, -d / 2, d / 2, 0, 0.03, A, 0.004); bloco(g, -x, x, -d / 2, d / 2, h - 0.05, h, A, 0.004);
    for (const s of [-1, 1]) bloco(g, s * x - (s > 0 ? 0.025 : 0), s * x + (s < 0 ? 0.025 : 0), -d * 0.35, d * 0.35, 0.03, h - 0.05, A, 0.003);
    bloco(g, -x + 0.02, 0.03, -0.018, -0.01, 0.03, h - 0.05, M.vidroBox, 0); bloco(g, -0.03, x - 0.02, 0.01, 0.018, 0.03, h - 0.05, M.vidroBox, 0);
    for (const z of [0.03, -0.002]) { const p = cil(g, 0.017, 0.017, 0.022, x - 0.09, h * 0.52, z, M.cromado, 20); p.rotation.x = Math.PI / 2; }
  },
  chuveiro(g, f) { // ducha elétrica branca, com o chuveirinho
    const y = f.height, z = -f.depth / 2, b = M.laca;
    caixa(g, 0.1, 0.07, 0.05, 0, y - 0.05, z + 0.025, b, 0.012); const br = cil(g, 0.022, 0.03, 0.26, 0, y - 0.055, z + 0.16, b, 20, false); br.rotation.x = Math.PI / 2;
    cil(g, 0.05, 0.1, 0.045, 0, y - 0.075, z + 0.3, b, 36, false); cil(g, 0.105, 0.1, 0.018, 0, y - 0.105, z + 0.3, b, 36); cil(g, 0.085, 0.085, 0.004, 0, y - 0.115, z + 0.3, cor('#cfd3d6'), 36, false);
    fio(g, [[0.03, y - 0.07, z + 0.1], [0.1, y - 0.2, z + 0.12], [0.09, y - 0.42, z + 0.07], [0.02, y - 0.46, z + 0.05], [-0.05, y - 0.32, z + 0.05], [-0.07, y - 0.2, z + 0.05]], 0.007, b);
    const m = cil(g, 0.016, 0.022, 0.13, -0.075, y - 0.2, z + 0.05, b, 18, false); m.rotation.x = 0.3; caixa(g, 0.03, 0.03, 0.05, -0.075, y - 0.2, z + 0.02, b, 0.008, false);
  },
  'toalheiro-argola'(g, f) {
    const y = f.height, r = cil(g, 0.022, 0.022, 0.03, 0, y - 0.03, -f.depth / 2 + 0.015, M.cromado, 24); r.rotation.x = Math.PI / 2;
    torus(g, 0.068, 0.0045, 0, y - 0.1, 0, M.cromado, false); toalha(g, f.width * 0.72, y - 0.165, 0, 0.026, tecido(f.color));
  },
  'toalheiro-barra'(g, f) {
    const y = f.height - 0.02, b = cil(g, 0.007, 0.007, f.width - 0.02, 0, y, 0.01, M.cromado, 14, false); b.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) { const r = cil(g, 0.02, 0.02, 0.05, s * (f.width / 2 - 0.02), y, -f.depth / 2 + 0.025, M.cromado, 20); r.rotation.x = Math.PI / 2; }
    toalha(g, f.width * 0.62, y + 0.01, -f.width * 0.06, 0.034, tecido(f.color), 0.01);
  },
  'barra-toalha'(g, f) { const y = f.height / 2, b = cil(g, 0.007, 0.007, f.width - 0.02, 0, y, 0.015, M.cromado, 14, false); b.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const r = cil(g, 0.02, 0.02, f.depth - 0.01, s * (f.width / 2 - 0.02), y, 0, M.cromado, 20); r.rotation.x = Math.PI / 2; } },
  'lixeira-inox'(g, f) { const r = f.width / 2, h = f.height; cil(g, r * 0.94, r * 0.94, h * 0.84, 0, h * 0.44, 0, M.inox, 36, false); cil(g, r, r, 0.02, 0, 0.01, 0, M.preto, 36); const t = bola(g, r * 0.96, 0, h * 0.86, 0, M.inox); t.scale.y = 0.24; torus(g, r * 0.95, 0.004, 0, h * 0.86, 0, M.preto); caixa(g, 0.05, 0.01, 0.05, 0, 0.016, r, M.preto, 0.004, false); },
  'porta-papel'(g, f) {
    const h = f.height; fio(g, [[-0.05, h - 0.04, 0], [-0.05, 0.02, 0], [0, 0.008, 0.05], [0.05, 0.02, 0], [0.05, h - 0.04, 0], [0, h, 0], [-0.05, h - 0.04, 0]], 0.0035, M.cromado);
    const p = cil(g, 0.052, 0.052, 0.1, 0, h * 0.62, 0.03, cor('#f6f5f1', 0.95), 32, false); p.rotation.z = Math.PI / 2; const c = cil(g, 0.018, 0.018, 0.104, 0, h * 0.62, 0.03, cor('#cdbfa9'), 18, false); c.rotation.z = Math.PI / 2;
  },

  // ---------- lavanderia ----------
  'gabinete-tanque'(g, f) { const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.5); bloco(g, -w / 2, w / 2, -d / 2, d / 2 - 0.018, 0.08, h - 0.2, m, 0.002); for (const s of [-1, 1]) bloco(g, s * w / 2 - (s > 0 ? 0.018 : 0), s * w / 2 + (s < 0 ? 0.018 : 0), -d / 2, d / 2 - 0.018, h - 0.2, h, m, 0.002, false); bloco(g, -w / 2, w / 2, -d / 2, d / 2 - 0.06, 0, 0.08, cor('#3a332d'), 0, false); frentes(g, -w / 2, w / 2, d / 2 - 0.018, 0.08, h - 0.03, 2, m); bloco(g, -w / 2, w / 2, d / 2 - 0.02, d / 2 - 0.006, h - 0.026, h, M.perfil, 0.001, false); },
  'bancada-lavanderia'(g, f) { // granito preto com tanque de inox; frontão alto no fundo e na lateral esquerda
    const { width: w, depth: d, height: h } = f, m = pedra(f.color), cx = -w / 2 + 0.48, cz = 0.04, a = 0.19, b = 0.15, e = 0.04;
    tampoComFuro(g, w, d, e, cx, cz, a, b, m);
    bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.02, e, h, m, 0.002); bloco(g, -w / 2, -w / 2 + 0.02, -d / 2 + 0.02, d / 2, e, h, m, 0.002);
    cubaRetangular(g, cx, e, cz, a, b, 0.17, M.inoxCuba); torneiraArco(g, cx + 0.02, e, -d / 2 + 0.07, 0.24);
  },
  'varal-teto'(g, f) { // duas travessas e as varetas, presas por cordinhas
    const { width: w, depth: d, height: h } = f, b = cor('#f3f3f1', 0.5);
    for (const s of [-1, 1]) { caixa(g, 0.024, 0.024, d, s * (w / 2 - 0.02), 0.03, 0, b, 0.005); caixa(g, 0.024, 0.02, d, s * (w / 2 - 0.02), h - 0.01, 0, b, 0.004); for (const z of [-0.4, 0.4]) cil(g, 0.0014, 0.0014, h - 0.05, s * (w / 2 - 0.02), h / 2 + 0.01, z * d, b, 5, false); }
    for (let i = 0; i < 8; i++) { const v = cil(g, 0.0055, 0.0055, w - 0.05, 0, 0.03, -d / 2 + 0.03 + i * (d - 0.06) / 7, b, 10, false); v.rotation.z = Math.PI / 2; }
  },

  // ---------- sacada ----------
  'gabinete-pia'(g, f) { // portas brancas, tampo preto e cuba redonda de inox
    const { width: w, depth: d, height: h } = f, t = h - 0.03, m = pedra('#1f2225'), rc = Math.min(0.16, d * 0.3);
    const y = h - 0.145; bloco(g, -w / 2, w / 2, -d / 2, d / 2 - 0.03, 0.06, y, M.laca, 0.002); // para abaixo da cuba, senão o fundo branco a cobre
    for (const x of [-w / 2, w / 2 - 0.016]) bloco(g, x, x + 0.016, -d / 2, d / 2 - 0.03, y, t, M.laca, 0, false); bloco(g, -w / 2 + 0.016, w / 2 - 0.016, d / 2 - 0.046, d / 2 - 0.03, y, t, M.laca, 0, false);
    bloco(g, -w / 2 + 0.01, w / 2 - 0.01, -d / 2, d / 2 - 0.07, 0, 0.06, cor('#d9d8d3'), 0, false); frentes(g, -w / 2, w / 2, d / 2 - 0.03, 0.06, t - 0.01, 2, M.laca);
    for (const s of [-1, 1]) bloco(g, s * 0.022 - 0.009, s * 0.022 + 0.009, d / 2 - 0.012, d / 2 - 0.004, 0.07, t - 0.02, M.aluminio, 0.002);
    const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2); s.lineTo(-w / 2, d / 2); s.closePath(); const o = new THREE.Path(); o.absarc(0, -0.03, rc, 0, Math.PI * 2, true); s.holes.push(o);
    const p = malha(g, extrusao(s, 0.03, 32, 0.004), m, 0, t, 0); p.rotation.x = -Math.PI / 2;
    malha(g, new THREE.LatheGeometry([[0.001, 0], [0.7, 0], [0.93, 0.04], [1, 0.13], [1.08, 0.141]].map(([a, b]) => new THREE.Vector2(a * rc, b)), 36), M.inoxSacada, 0, h - 0.139, 0.03, false); torneiraArco(g, 0, h, -d / 2 + 0.07, 0.22);
    bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.015, h, h + 0.72, m, 0.002); // granito até o armário de cima
  },
  'aereo-branco'(g, f) { const { width: w, depth: d, height: h } = f; bloco(g, -w / 2, w / 2, -d / 2, d / 2 - 0.018, 0, h, M.laca, 0.002); frentes(g, -w / 2, w / 2, d / 2 - 0.018, 0, h, 2, M.laca); for (const s of [-1, 1]) bloco(g, s * 0.022 - 0.009, s * 0.022 + 0.009, d / 2 - 0.001, d / 2 + 0.006, 0.01, h - 0.01, M.aluminio, 0.002); },
  'churrasqueira-porta'(g, f) { // moldura de inox, duas folhas de vidro e a soleira de pedra
    const { width: w, depth: d, height: h } = f, x = w / 2, y0 = 0.03, z = -d / 2;
    bloco(g, -x - 0.02, x + 0.02, z, d / 2, 0, y0, pedra('#24272b'), 0.003); bloco(g, -x + 0.03, x - 0.03, z, z + 0.01, y0 + 0.03, h - 0.03, cor('#17191b'), 0, false);
    for (const s of [-1, 1]) bloco(g, s * x - (s > 0 ? 0.045 : 0), s * x + (s < 0 ? 0.045 : 0), z, z + 0.03, y0, h, M.cromado, 0.003); bloco(g, -x + 0.045, x - 0.045, z, z + 0.03, h - 0.05, h, M.cromado, 0.003);
    for (const s of [-1, 1]) { bloco(g, s < 0 ? -x + 0.05 : 0.004, s < 0 ? -0.004 : x - 0.05, z + 0.014, z + 0.022, y0 + 0.01, h - 0.055, M.vidroPorta, 0.001); const b = cil(g, 0.007, 0.007, 0.2, s * 0.05, h * 0.46, z + 0.05, M.preto, 12, false); for (const v of [-0.08, 0.08]) caixa(g, 0.012, 0.012, 0.03, s * 0.05, h * 0.46 + v, z + 0.036, M.preto, 0.003, false); b.userData.linha = 0; }
  },
  'registro-exaustor'(g, f) { const r = f.width / 2; const a = cil(g, r, r, 0.012, 0, r, -f.depth / 2 + 0.006, M.cromado, 40); a.rotation.x = Math.PI / 2; const b = cil(g, r * 0.32, r * 0.4, 0.03, 0, r, 0, M.cromado, 28); b.rotation.x = Math.PI / 2; caixa(g, 0.018, r * 1.25, 0.014, 0, r * 1.5, f.depth / 2 - 0.01, cor('#7a3a22', 0.5), 0.006); },
  condensadora(g, f) {
    const { width: w, depth: d, height: h } = f, y = h / 2 + 0.02, z = d / 2 - 0.02, cx = -w * 0.15, R = Math.min(h * 0.43, w * 0.3);
    caixa(g, w, h - 0.04, d - 0.04, 0, y, 0, M.laca, 0.012); const v = cil(g, R, R, 0.012, cx, y, z - 0.004, cor('#4a4d50'), 44, false); v.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) { const p = caixa(g, R * 0.36, R * 0.86, 0.004, cx + Math.cos(i * 1.571 + 0.4) * R * 0.46, y + Math.sin(i * 1.571 + 0.4) * R * 0.46, z + 0.004, cor('#8c9094'), 0, false); p.rotation.z = i * 1.571 + 0.4 - 1.571 + 0.35; }
    for (let i = 1; i < 9; i++) torus(g, R * i / 8.2, 0.0026, cx, y, z + 0.014, M.laca, false); for (let i = 0; i < 6; i++) { const e = caixa(g, R * 1.98, 0.005, 0.005, cx, y, z + 0.014, M.laca, 0, false); e.rotation.z = i * Math.PI / 6; } torus(g, R * 1.02, 0.009, cx, y, z + 0.008, M.laca, false);
    caixa(g, w * 0.17, 0.05, 0.002, w * 0.34, y - h * 0.12, z + 0.001, cor('#d8c98a'), 0, false); for (const s of [-0.3, 0.3]) { bloco(g, s * w - 0.02, s * w + 0.02, -d / 2, d / 2, 0, 0.02, M.aluminio, 0.002); }
  },
  'caixa-areia'(g, f) { const { width: w, depth: d, height: h } = f, m = cor(f.color, 0.6), e = 0.012; for (const s of [-1, 1]) { const a = caixa(g, w, h, e, 0, h / 2, s * (d / 2 - e), m, 0.005); a.rotation.x = s * 0.06; const b = caixa(g, e, h, d, s * (w / 2 - e), h / 2, 0, m, 0.005); b.rotation.z = -s * 0.06; } caixa(g, w - 0.03, 0.05, d - 0.03, 0, 0.03, 0, cor('#cfc4ae', 1), 0.01, false); },

  // ---------- suíte e quarto ----------
  'ar-janela'(g, f) {
    const { width: w, depth: d, height: h } = f, z = d / 2; caixa(g, w, h, d - 0.02, 0, h / 2, -0.01, M.laca, 0.012); caixa(g, w * 0.94, h * 0.9, 0.02, 0, h / 2, z - 0.01, M.laca, 0.012);
    for (let i = 0; i < 9; i++) caixa(g, w * 0.84, 0.005, 0.006, 0, h * 0.34 + i * h * 0.062, z + 0.001, cor('#cfd1cf'), 0, false); caixa(g, w * 0.84, h * 0.13, 0.005, 0, h * 0.16, z, cor('#5a5e62'), 0.002, false); caixa(g, 0.08, 0.02, 0.004, w * 0.3, h * 0.25, z + 0.001, cor('#8b9094'), 0.002, false);
  },
  'cortina-dupla'(g, f) { // duas folhas curtas de ilhós, abertas para os lados
    const { width: w, height: H } = f, mat = pintado(corDaPeca, { map: trama(), roughness: 0.9, ...DOIS }), y = H - 0.05;
    const v = cil(g, 0.011, 0.011, w, 0, y, 0, M.preto, 14, false); v.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const p = cil(g, 0.018, 0.018, 0.04, s * (w / 2 - 0.02), y, 0, M.preto, 16); p.rotation.z = Math.PI / 2; caixa(g, 0.014, 0.014, 0.06, s * (w / 2 - 0.08), y, -0.03, M.preto, 0.003, false); }
    for (const [t0, t1, b0, b1] of [[-0.368, -0.148, -0.45, -0.175], [0.17, 0.375, 0.106, 0.402]]) {
      const geo = new THREE.PlaneGeometry(1, 1, 84, 18), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, k = p.getY(i) + 0.5, a = b0 + (t0 - b0) * k, b = b1 + (t1 - b1) * k;
        p.setXYZ(i, (a + (b - a) * u) * w, 0.004 + k * (H - 0.008), Math.sin(u * Math.PI * 12) * (0.034 - 0.008 * k) + Math.sin(u * 23 + k * 2) * 0.004 * (1 - k)); uv.setXY(i, u * 4, k * 8);
      }
      geo.computeVertexNormals(); malha(g, geo, mat, 0, 0, 0, false);
    }
  },
  'guarda-roupa-canto'(g, f) { // 4 portas de frente e, na ponta, nichos abertos para o lado da porta do quarto
    const { width: w, depth: d, height: h } = f, x = w / 2, z = d / 2, lat = cor('#8c8277'), dentro = cor('#6a6056'), n = 0.26, b = pintado(corDaPeca, { roughness: 0.55 });
    bloco(g, -x + n, x, -z, z - 0.02, 0.06, h - 0.06, lat, 0.002); bloco(g, -x, x, -z, z - 0.02, h - 0.06, h, lat, 0.003); bloco(g, -x, x, -z, z - 0.04, 0, 0.06, dentro, 0.002);
    bloco(g, -x, -x + n, z - 0.03, z - 0.012, 0.06, h - 0.06, b, 0.003); bloco(g, -x, -x + n, -z, -z + 0.018, 0.06, h - 0.06, lat, 0.002); for (const y of [0.42, 0.86, 1.3, 1.78]) bloco(g, -x + 0.002, -x + n, -z + 0.018, z - 0.03, y, y + 0.03, lat, 0.002);
    frentes(g, -x + n, x, z - 0.02, 0.06, h - 0.06, 4, b); const l = (w - n) / 4;
    for (const p of [0.93, 1.07, 2.93, 3.07]) { const k = -x + n + l * p; const c = cil(g, 0.006, 0.006, 0.54, k, 1.27, z + 0.024, M.cromado, 12, false); c.userData.linha = 0; for (const y of [1.03, 1.51]) caixa(g, 0.01, 0.01, 0.024, k, y, z + 0.011, M.cromado, 0.002, false); }
  },
  'gabinete-impressora'(g, f) { const { width: w, depth: d, height: h } = f, m = cor(f.color, 0.55); bloco(g, -w / 2, w / 2, -d / 2, d / 2 - 0.018, 0.05, h - 0.025, m, 0.002); bloco(g, -w / 2 + 0.01, w / 2 - 0.01, -d / 2, d / 2 - 0.05, 0, 0.05, cor('#4a443f'), 0, false); bloco(g, -w / 2, w / 2, -d / 2, d / 2, h - 0.025, h, m, 0.003); frentes(g, -w / 2, w / 2, d / 2 - 0.018, 0.05, h - 0.028, 1, m); caixa(g, w * 0.52, h * 0.5, 0.008, 0, h * 0.44, d / 2, cor('#6d6e70', 0.75), 0.004); },
  impressora(g, f) { const { width: w, depth: d, height: h } = f, p = cor(f.color, 0.5); caixa(g, w, h * 0.72, d, 0, h * 0.36, 0, p, 0.014); caixa(g, w * 0.96, h * 0.26, d * 0.92, 0, h * 0.85, -d * 0.02, p, 0.014); caixa(g, w * 0.6, 0.012, 0.05, 0, h * 0.2, d / 2, cor('#3b3d40'), 0.004, false); caixa(g, w * 0.34, 0.03, 0.006, -w * 0.05, h * 0.58, d / 2, M.vidroEscuro, 0.002, false); },
  'tv-prata'(g, f) { const { width: w, depth: d, height: h } = f, z = d / 2; caixa(g, w, h, 0.03, 0, h / 2, z - 0.016, M.aluminio, 0.006); caixa(g, w - 0.022, h - 0.03, 0.004, 0, h / 2 + 0.004, z, M.vidroEscuro, 0.001, false); g.add(brilho(w - 0.03, h - 0.04, z + 0.0032, h / 2 + 0.004)); caixa(g, w * 0.4, h * 0.5, d - 0.03, 0, h / 2, -0.015, M.preto, 0.002, false); },
  'painel-folhagem'(g, f) { // placa de folhas artificiais
    const { width: w, height: h } = f; caixa(g, w * 0.94, h * 0.94, 0.012, 0, h / 2, -f.depth / 2 + 0.006, cor('#2f4a2c', 0.95), 0, false);
    const s = new THREE.Shape(); s.moveTo(0, -0.5); s.quadraticCurveTo(0.42, -0.05, 0, 0.5); s.quadraticCurveTo(-0.42, -0.05, 0, -0.5); const geo = new THREE.ShapeGeometry(s, 2), o = new THREE.Object3D(), L = [[], [], []];
    for (let i = 0; i < 620; i++) { o.position.set((rnd() - 0.5) * w, h / 2 + (rnd() - 0.5) * h, -f.depth / 2 + 0.016 + rnd() * f.depth * 0.6); o.rotation.set((rnd() - 0.5) * 1.5, (rnd() - 0.5) * 1.5, rnd() * 6.28); o.scale.setScalar(0.04 * (0.7 + rnd() * 0.6)); o.updateMatrix(); L[i % 3].push(o.matrix.clone()); }
    [M.folha, M.folhaEscura, M.folhaClara].forEach((m, i) => espalhar(g, geo, m, L[i]));
  },
  'quadro-multi'(g, f) { const { width: w, height: h } = f, a = w / 2, b = h / 5; caixa(g, w, h, 0.018, 0, h / 2, 0, M.laca, 0.004); for (let i = 0; i < 10; i++) { const c = i % 2, l = i >> 1, alto = (c + l) % 2; caixa(g, a * (alto ? 0.6 : 0.78), b * (alto ? 0.82 : 0.62), 0.003, (c - 0.5) * a * 0.96, b * (l + 0.5), 0.0105, i % 3 === 1 ? M.foto0 : i % 4 === 2 ? M.foto1 : cor('#9a7350'), 0, false); } },
  'quadro-flores'(g, f) { const { width: w, height: h } = f; caixa(g, w, h, f.depth, 0, h / 2, 0, cor(f.color, 0.7), 0.003); const z = f.depth / 2; for (let i = 0; i < 16; i++) { const p = cil(g, 0.02, 0.02, 0.003, (rnd() - 0.5) * w * 0.55, h * (0.55 + rnd() * 0.3), z + 0.001 + i * 0.0002, cor(['#e6d2b0', '#d9a679', '#f0e8d8', '#b9705a'][i % 4]), 12, false); p.rotation.x = Math.PI / 2; } for (let i = 0; i < 3; i++) caixa(g, w * (0.5 - i * 0.05), h * 0.055, 0.003, 0, h * (0.16 + i * 0.07), z + 0.001, cor(['#8a5a3c', '#c9b28a', '#6d4a3a'][i]), 0, false); },
};

// ---------- casa de campo: móveis rústicos e objetos de parede ----------
const pano = (chave, lado, desenho, repete, rugoso = 0.95) => fis({ map: canvasTexture(chave, lado, desenho, repete), roughness: rugoso });
const xadrez = (base, repete) => pano(`xadrez${base}`, 128, (g, s) => { g.fillStyle = '#f1ece2'; g.fillRect(0, 0, s, s); g.fillStyle = `${base}99`; for (let i = 0; i < s; i += s / 4) { g.fillRect(i, 0, s / 8, s); g.fillRect(0, i, s, s / 8); } }, repete);
const RISCADO = 0.21; // lado do desenho, em metros: três riscos
/** Riscos finos a cada 7 cm: em pé, ou nos dois sentidos sobre fundo transparente. */
const riscado = (chave, risco, cruzado) => canvasTexture(chave, 256, (g, s) => {
  if (!cruzado) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); }
  g.fillStyle = risco;
  for (let i = 0; i < 3; i++) { const p = ((i + 0.5) * s) / 3; g.fillRect(p, 0, 5, s); if (cruzado) g.fillRect(0, p, s, 5); }
});
const renda = () => pano('renda', 256, (g, s) => { g.fillStyle = '#f4f0e7'; g.fillRect(0, 0, s, s); g.strokeStyle = '#cfc6b4'; g.lineWidth = 2; for (let y = 16; y < s; y += 32) for (let x = 16; x < s; x += 32) { g.beginPath(); g.arc(x, y, 11, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, 4, 0, 7); g.stroke(); } }, 3);
const retalhos = () => pano('retalhos', 512, (g, s) => {
  const n = 6, l = s / n;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const escuro = (i + j) % 2;
    g.fillStyle = escuro ? '#2b2422' : '#e9e4da'; g.fillRect(i * l, j * l, l, l);
    g.fillStyle = escuro ? '#e9e4da' : '#3a302c';
    for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(i * l + 12 + rnd() * (l - 24), j * l + 12 + rnd() * (l - 24), 4 + rnd() * 9, 3 + rnd() * 6, rnd() * 3, 0, 7); g.fill(); }
    g.strokeStyle = '#8d8279'; g.lineWidth = 2; g.strokeRect(i * l, j * l, l, l);
  }
});
const paisagem = () => pano('paisagem', 256, (g, s) => {
  const ceu = g.createLinearGradient(0, 0, 0, s * 0.55); ceu.addColorStop(0, '#8fb4d6'); ceu.addColorStop(1, '#e3e9e6'); g.fillStyle = ceu; g.fillRect(0, 0, s, s);
  const morro = (y, cor, alt) => { g.fillStyle = cor; g.beginPath(); g.moveTo(0, s); g.lineTo(0, y); g.quadraticCurveTo(s * 0.3, y - alt, s * 0.6, y); g.quadraticCurveTo(s * 0.8, y + alt * 0.5, s, y - alt * 0.4); g.lineTo(s, s); g.fill(); };
  morro(s * 0.5, '#6f8a5c', 40); morro(s * 0.62, '#a8913f', 30);
  g.fillStyle = '#7fa6c4'; g.beginPath(); g.ellipse(s * 0.5, s * 0.82, s * 0.42, s * 0.13, 0, 0, 7); g.fill();
  g.fillStyle = '#35502f'; for (const x of [0.1, 0.18, 0.82, 0.9]) { g.beginPath(); g.ellipse(s * x, s * 0.62, 12, 30, 0, 0, 7); g.fill(); }
}, undefined, 0.6);
/** Quatro pés nos cantos de um retângulo w x d. */
const pes = (g, w, d, h, e, mat, y = 0) => { for (const x of [-1, 1]) for (const z of [-1, 1]) caixa(g, e, h, e, x * (w / 2 - e / 2), y + h / 2, z * (d / 2 - e / 2), mat, 0.004); };
/** Mesa posta: tampo, pés e toalha caindo `queda` m, redonda (oval) ou reta. */
function mesaComToalha(g, f, toalha, oval, queda) {
  const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.6);
  pes(g, w * 0.78, d * 0.72, h - 0.03, 0.08, m);
  if (oval) {
    for (const [r, alt, y] of [[1, 0.025, h - 0.015], [1.035, queda, h - queda / 2]]) { const c = cil(g, 0.5, 0.5, alt, 0, y, 0, toalha, 48, r === 1); c.scale.set(w * r, 1, d * r); }
  } else {
    bloco(g, -w / 2, w / 2, -d / 2, d / 2, h - 0.025, h - 0.002, toalha, 0.006);
    for (const s of [-1, 1]) { caixa(g, w + 0.01, queda, 0.008, 0, h - queda / 2, s * (d / 2 + 0.002), toalha, 0.002, false); caixa(g, 0.008, queda, d, s * (w / 2 + 0.002), h - queda / 2, 0, toalha, 0.002, false); }
  }
}
/** Cama com cabeceira no lado -z; `f.color` é a colcha. */
function camaDe(g, f, cabeceira, travesseiro) {
  const { width: w, depth: d, height: h } = f, m = mad('#4b2f20', 0.55);
  bloco(g, -w / 2, w / 2, -d / 2 + 0.08, d / 2, 0.12, 0.34, m, 0.01); pes(g, w, d - 0.1, 0.12, 0.07, m);
  bloco(g, -w / 2 + 0.03, w / 2 - 0.03, -d / 2 + 0.09, d / 2 - 0.03, 0.34, 0.5, tecido('#f1efe9'), 0.04);
  bloco(g, -w / 2 - 0.01, w / 2 + 0.01, -d / 2 + 0.62, d / 2 + 0.005, 0.3, 0.535, tecido(f.color), 0.03);
  bloco(g, -w / 2 - 0.015, w / 2 + 0.015, -d / 2 + 0.6, -d / 2 + 0.78, 0.45, 0.55, tecido('#f4f2ec'), 0.025);
  const n = w > 1.2 ? 2 : 1;
  for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : (i - 0.5) * w * 0.48; caixa(g, Math.min(0.62, w / n - 0.1), 0.13, 0.36, x, 0.56, -d / 2 + 0.34, tecido(i ? '#f4f2ec' : travesseiro), 0.06).rotation.x = 0.22; }
  bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.08, 0.12, h, cabeceira, 0.015);
}
Object.assign(F, {
  'cama-estofada'(g, f) {
    camaDe(g, f, tecido('#cdbfa6'), '#5f7db0');
    for (let i = 1; i < 4; i++) caixa(g, 0.008, f.height - 0.55, 0.006, -f.width / 2 + (i * f.width) / 4, (f.height + 0.55) / 2, -f.depth / 2 + 0.083, tecido('#a99a80'), 0.001, false);
  },
  'cama-cabeceira-madeira'(g, f) { camaDe(g, f, mad('#3e2618', 0.5), '#7f9c6c'); },
  'poltrona-reclinavel'(g, f) {
    const { width: w, depth: d, height: h } = f, c = cor(f.color, 0.45), b = 0.19;
    bloco(g, -w / 2 + b, w / 2 - b, -d / 2 + 0.1, d / 2 - 0.04, 0.05, 0.34, c, 0.03);
    bloco(g, -w / 2 + b, w / 2 - b, -d / 2 + 0.28, d / 2 - 0.02, 0.34, 0.47, c, 0.055);
    bloco(g, -w / 2 + b - 0.01, w / 2 - b + 0.01, d / 2 - 0.05, d / 2, 0.14, 0.4, c, 0.02);
    for (const s of [-1, 1]) { const x = s * (w / 2 - b / 2); bloco(g, x - b / 2, x + b / 2, -d / 2 + 0.08, d / 2 - 0.02, 0.03, 0.54, c, 0.05); bloco(g, x - b / 2, x + b / 2, -d / 2 + 0.1, d / 2, 0.54, 0.64, c, 0.045); }
    const costas = new THREE.Group(); costas.position.set(0, 0.42, -d / 2 + 0.26); costas.rotation.x = -0.14; g.add(costas);
    for (let i = 0; i < 3; i++) caixa(costas, w - 2 * b + 0.04, (h - 0.42) / 3, 0.2 + (i === 2 ? 0.02 : 0), 0, ((i + 0.5) * (h - 0.42)) / 3, 0, c, 0.07);
  },
  'banco-canto'(g, f) { // em L: encosto no fundo (-z) e à esquerda (-x)
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.55), x = xadrez('#c9466b', 4), p = 0.48;
    for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, -d / 2, -d / 2 + p], [-w / 2, -w / 2 + p, -d / 2 + p, d / 2]]) { bloco(g, x0, x1, z0, z1, 0.05, 0.42, m, 0.008); bloco(g, x0 + 0.02, x1 - 0.02, z0 + 0.02, z1 - 0.02, 0.42, 0.5, x, 0.03); }
    bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.05, 0.42, h, m, 0.008); bloco(g, -w / 2, -w / 2 + 0.05, -d / 2 + 0.05, d / 2, 0.42, h, m, 0.008);
    bloco(g, -w / 2 + 0.06, w / 2 - 0.04, -d / 2 + 0.05, -d / 2 + 0.11, 0.56, h - 0.08, x, 0.025); bloco(g, -w / 2 + 0.05, -w / 2 + 0.11, -d / 2 + 0.13, d / 2 - 0.04, 0.56, h - 0.08, x, 0.025);
  },
  'bau-banco'(g, f) { // até 0,6 m é baú; acima disso ganha encosto
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.55), a = Math.min(h, 0.48);
    bloco(g, -w / 2 + 0.02, w / 2 - 0.02, -d / 2, d / 2 - 0.02, 0.05, a - 0.035, m, 0.008); pes(g, w, d, 0.05, 0.06, m);
    bloco(g, -w / 2, w / 2, -d / 2, d / 2, a - 0.035, a, m, 0.006); frentes(g, -w / 2 + 0.06, w / 2 - 0.06, d / 2 - 0.02, 0.1, a - 0.08, 2, m, 0.012);
    for (const s of [-1, 1]) bola(g, 0.014, s * w * 0.18, a * 0.55, d / 2, M.preto);
    bloco(g, -w * 0.3, w * 0.22, -d / 2 + 0.06, d / 2 - 0.06, a, a + 0.07, tecido('#8a7b63'), 0.025);
    if (h > 0.6) { bloco(g, -w / 2, w / 2, -d / 2, -d / 2 + 0.04, h - 0.16, h, m, 0.008); for (const s of [-1, 0, 1]) bloco(g, s * (w / 2 - 0.03) - 0.025, s * (w / 2 - 0.03) + 0.025, -d / 2, -d / 2 + 0.035, a, h - 0.16, m, 0.004); }
  },
  'banco-ripa'(g, f) {
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.6);
    for (const s of [-1, 1]) caixa(g, w * 0.46, 0.045, d, s * w * 0.27, h - 0.022, 0, m, 0.008);
    for (const s of [-1, 1]) { caixa(g, 0.06, h - 0.045, d * 0.8, s * (w / 2 - 0.14), (h - 0.045) / 2, 0, m, 0.006); }
    caixa(g, w - 0.3, 0.07, 0.035, 0, h * 0.35, 0, m, 0.004);
  },
  'poltrona-madeira'(g, f) {
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.55), a = xadrez('#6b4632', 3);
    pes(g, w, d, 0.62, 0.065, m);
    for (const s of [-1, 1]) { caixa(g, 0.11, 0.04, d + 0.02, s * (w / 2 - 0.05), 0.64, 0, m, 0.012); caixa(g, 0.05, h - 0.3, 0.05, s * (w / 2 - 0.08), (h + 0.3) / 2, -d / 2 + 0.04, m, 0.008); }
    bloco(g, -w / 2 + 0.07, w / 2 - 0.07, -d / 2 + 0.04, d / 2 - 0.02, 0.27, 0.33, m, 0.006); bloco(g, -w / 2 + 0.09, w / 2 - 0.09, -d / 2 + 0.1, d / 2 - 0.04, 0.33, 0.47, a, 0.05);
    caixa(g, w - 0.18, h - 0.52, 0.13, 0, (h + 0.46) / 2, -d / 2 + 0.11, a, 0.06).rotation.x = -0.12;
    caixa(g, w - 0.14, 0.08, 0.04, 0, h - 0.02, -d / 2 + 0.02, m, 0.012);
  },
  'mesa-xadrez'(g, f) { mesaComToalha(g, f, xadrez(f.color.length === 7 ? '#b32d2d' : '#555555', 5), false, 0.14); },
  'cortina-xadrez'(g, f) { // uma folha se for estreita, duas se for larga; os riscos ficam por cima da cor do tecido
    const { width: w, depth: d, height: h } = f, folhas = w < 0.8 ? [[0, w]] : [[-w / 4 - 0.01, w / 2 - 0.02], [w / 4 + 0.01, w / 2 - 0.02]];
    const riscos = fis({ map: riscado('riscos-xadrez', 'rgba(232,206,172,0.75)', true), transparent: true, depthWrite: false, roughness: 0.95, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...DOIS });
    cil(g, 0.012, 0.012, w, 0, h - 0.015, 0, M.preto, 12, false).rotation.z = Math.PI / 2;
    for (const [x, larg] of folhas) {
      const pregas = Math.max(3, Math.round(larg / 0.075)), geo = new THREE.PlaneGeometry(larg, h - 0.03, pregas * 10, 8), p = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) / larg + 0.5, k = p.getY(i) / (h - 0.03) + 0.5;
        p.setZ(i, Math.sin(a * pregas * 6.283) * Math.min(0.03, d * 0.3) * (1 - 0.4 * k));
        uv.setXY(i, (a * larg * 1.8) / RISCADO, (k * h) / RISCADO); // pano franzido: 1,8 m por metro
      }
      geo.computeVertexNormals();
      malha(g, geo, M.pano, x, h / 2 - 0.015, 0, false); malha(g, geo.clone(), riscos, x, h / 2 - 0.015, 0, false);
    }
  },
  'sofa-cama-listrado'(g, f) { // estofado baixo com riscos finos; braços arredondados
    const { width: w, depth: d, height: h } = f, m = pintado(f.color, { map: riscado('riscos-sofa', 'rgba(52,44,38,0.75)', false), roughness: 0.95 }), b = Math.min(0.2, w * 0.12), a = h * 0.68;
    const riscar = (o) => { emPlano(o, RISCADO); return o; };
    riscar(bloco(g, -w / 2 + b, w / 2 - b, -d / 2 + 0.06, d / 2 - 0.03, 0.05, h * 0.32, m, 0.02));
    for (const [x0, x1] of [[-w / 2 + b, 0], [0, w / 2 - b]]) riscar(bloco(g, x0, x1, -d / 2 + 0.2, d / 2, h * 0.32, h * 0.54, m, 0.04));
    riscar(bloco(g, -w / 2 + b, w / 2 - b, -d / 2, -d / 2 + 0.22, h * 0.3, h, m, 0.06));
    // o risco dá a volta no braço: desenhado de lado e girado
    for (const s of [-1, 1]) riscar(caixa(g, d - 0.02, a - 0.04, b, s * (w / 2 - b / 2), a / 2 + 0.02, 0, m, 0.05)).rotation.y = Math.PI / 2;
    pes(g, w - 0.1, d - 0.1, 0.05, 0.05, M.preto);
  },
  'fogao-lenha'(g, f) { // esmaltado, com chapa de ferro, portinholas de metal e panelas ao lado da toalha
    const { width: w, depth: d, height: h } = f, c = cor(f.color, 0.28), z = d / 2 - 0.02, y0 = 0.08, y1 = h - 0.05, alto = y1 - y0, meio = y0 + alto * 0.45;
    c.userData.reflexo = 0.5;
    pes(g, w - 0.06, d - 0.06, y0, 0.05, M.preto);
    bloco(g, -w / 2 + 0.02, w / 2 - 0.02, -d / 2 + 0.02, z, y0, y1, c, 0.02);
    bloco(g, -w / 2, w / 2, -d / 2, d / 2, y1, h - 0.012, c, 0.012);
    bloco(g, -w / 2 - 0.004, w / 2 + 0.004, -d / 2 - 0.004, d / 2 + 0.004, y1 - 0.012, y1, M.cromado, 0.003);
    bloco(g, -w / 2 + 0.05, w / 2 - 0.05, -d / 2 + 0.05, d / 2 - 0.05, h - 0.012, h, M.preto, 0.003);
    const porta = (a, b, e, t) => { // moldura de metal, folha esmaltada e puxador
      bloco(g, a * w, b * w, z, z + 0.006, e, t, M.cromado, 0.002);
      bloco(g, a * w + 0.008, b * w - 0.008, z + 0.004, z + 0.014, e + 0.008, t - 0.008, c, 0.004);
      caixa(g, 0.012, Math.min(0.09, (t - e) * 0.5), 0.02, b * w - 0.028, (e + t) / 2, z + 0.022, M.cromado, 0.004);
    };
    for (const [a, b] of [[-0.46, -0.2], [-0.17, 0.46]]) { porta(a, b, meio, y1 - 0.04); porta(a, b, y0 + 0.03, meio - 0.02); }
    for (let i = 0; i < 4; i++) caixa(g, 0.01, alto * 0.24, 0.006, (-0.08 + i * 0.09) * w, (meio + y1 - 0.04) / 2, z + 0.016, M.cromado, 0.002, false);
    const toalha = xadrez('#b04a5c', 3);
    bloco(g, w * 0.17, w * 0.47, -d / 2 + 0.03, d / 2 + 0.004, h, h + 0.005, toalha, 0.002, false);
    bloco(g, w * 0.17, w * 0.47, d / 2 + 0.004, d / 2 + 0.009, h - 0.07, h + 0.005, toalha, 0.002, false);
    const k = Math.min(1, d / 0.45);
    for (const [x, r, alt, t] of [[-0.27, 0.115, 0.12, '#b98a55'], [0.0, 0.105, 0.1, '#2b3140']]) {
      const panela = cor(t, 0.35), pz = -d * 0.12;
      cil(g, r * k, r * 0.82 * k, alt, x * w, h + alt / 2, pz, panela, 28); cil(g, r * 0.35 * k, r * 1.04 * k, 0.035, x * w, h + alt + 0.017, pz, panela, 28); bola(g, 0.016, x * w, h + alt + 0.045, pz, panela);
    }
  },
  'mesa-renda'(g, f) {
    mesaComToalha(g, f, renda(), true, 0.2);
    for (const [x, z, r, alt, c] of [[-0.18, 0.05, 0.05, 0.14, '#9a6b3f'], [0.22, -0.08, 0.09, 0.05, '#d9cdb4']]) cil(g, r, r * 0.8, alt, x * f.width, f.height + alt / 2, z * f.depth, cor(c, 0.4), 24);
  },
  'mesa-manta'(g, f) { // mesa de centro com pano branco
    mesaComToalha(g, f, renda(), false, 0.07);
    cil(g, 0.07, 0.05, 0.06, f.width * 0.18, f.height + 0.03, 0, cor('#8a5a3c', 0.5), 24);
  },
  'mesa-vidro'(g, f) {
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.55);
    pes(g, w, d, h - 0.02, 0.07, m); bloco(g, -w / 2 + 0.06, w / 2 - 0.06, -d / 2 + 0.06, d / 2 - 0.06, 0.14, 0.17, m, 0.004);
    for (const s of [-1, 1]) { bloco(g, -w / 2, w / 2, s * (d / 2 - 0.03) - 0.03, s * (d / 2 - 0.03) + 0.03, h - 0.07, h - 0.02, m, 0.004); bloco(g, s * (w / 2 - 0.03) - 0.03, s * (w / 2 - 0.03) + 0.03, -d / 2 + 0.06, d / 2 - 0.06, h - 0.07, h - 0.02, m, 0.004); }
    caixa(g, w, 0.012, d, 0, h - 0.008, 0, M.vidroBox, 0.003);
    for (const [s, c] of [[-1, '#231f1d'], [1, '#231f1d']]) caixa(g, w * 0.2, 0.004, d * 0.85, s * w * 0.18, h, 0, cor(c, 0.9), 0.001, false);
  },
  pufe(g, f) {
    const { width: w, depth: d, height: h } = f, m = mad('#8a5a3c', 0.5);
    pes(g, w * 0.9, d * 0.9, 0.09, 0.05, m); bloco(g, -w / 2, w / 2, -d / 2, d / 2, 0.09, h - 0.08, tecido(f.color), 0.035); bloco(g, -w / 2 + 0.01, w / 2 - 0.01, -d / 2 + 0.01, d / 2 - 0.01, h - 0.09, h, tecido(f.color), 0.05);
  },
  'aparador-rustico'(g, f) { // gavetas em cima, portas almofadadas embaixo
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.5), n = Math.max(2, Math.round(w / 0.5));
    pes(g, w, d, 0.08, 0.08, m); bloco(g, -w / 2 + 0.02, w / 2 - 0.02, -d / 2, d / 2 - 0.02, 0.08, h - 0.035, m, 0.006);
    bloco(g, -w / 2, w / 2, -d / 2, d / 2 + 0.01, h - 0.035, h, m, 0.01);
    const y = h - 0.22; frentes(g, -w / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.02, y, h - 0.05, n, m); frentes(g, -w / 2 + 0.04, w / 2 - 0.04, d / 2 - 0.02, 0.11, y - 0.02, n, m);
    const l = (w - 0.08) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.04 + l * (i + 0.5); bola(g, 0.014, x, (y + h - 0.05) / 2, d / 2 + 0.008, M.preto); bola(g, 0.014, x + l * 0.3 * (i % 2 ? -1 : 1), y * 0.62, d / 2 + 0.008, M.preto); }
  },
  'tapete-retalhos'(g, f) { caixa(g, f.width, 0.01, f.depth, 0, 0.005, 0, retalhos(), 0.003); },
  'quadro-paisagem'(g, f) {
    const { width: w, height: h } = f;
    caixa(g, w, h, 0.025, 0, h / 2, 0, mad(f.color, 0.5), 0.004);
    const t = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.07, h - 0.07), paisagem()); t.position.set(0, h / 2, 0.014); g.add(t);
  },
  chapeus(g, f) { // chapéus pendurados na parede
    const { width: w, height: h } = f;
    for (const [x, y, c, r] of [[-0.34, 0.72, f.color, 0.17], [0.3, 0.78, '#c9a86a', 0.16], [-0.05, 0.28, '#4a3526', 0.18], [0.36, 0.24, '#8d7350', 0.14]]) {
      const aba = cil(g, r, r, 0.012, x * w, y * h, 0, cor(c, 0.9), 32); aba.rotation.x = Math.PI / 2;
      const copa = cil(g, r * 0.42, r * 0.56, 0.08, x * w, y * h, 0.045, cor(c, 0.9), 32); copa.rotation.x = Math.PI / 2;
    }
  },
  cabideiro(g, f) {
    const { width: w, height: h } = f;
    caixa(g, w, 0.08, 0.025, 0, h - 0.04, 0, mad('#7b4a2a', 0.5), 0.006);
    const n = Math.max(3, Math.round(w / 0.24));
    for (let i = 0; i < n; i++) { const x = -w / 2 + (w / n) * (i + 0.5); bola(g, 0.016, x, h - 0.05, 0.035, M.preto); if (i % 2 === 0 || n < 4) caixa(g, (w / n) * 1.15, h * (0.55 + 0.2 * (i % 3) * 0.5), 0.075, x, h - 0.08 - h * (0.55 + 0.2 * (i % 3) * 0.5) / 2, 0.05, tecido(i % 4 ? f.color : '#3f4a5c'), 0.035); }
  },
  lustre(g, f) { // pendente de cinco braços; o topo é o teto
    const { width: w, height: h } = f, m = cor(f.color, 0.4), y = 0.16;
    cil(g, 0.008, 0.008, h - y, 0, (h + y) / 2, 0, m, 10); bola(g, 0.07, 0, y, 0, mad('#a8702f', 0.4));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, x = Math.cos(a) * (w / 2 - 0.05), z = Math.sin(a) * (w / 2 - 0.05); fio(g, [[0, y, 0], [x * 0.55, y - 0.1, z * 0.55], [x, y - 0.02, z]], 0.009, m); cil(g, 0.052, 0.028, 0.08, x, y + 0.02, z, M.vidroBranco, 20); }
  },
  'lustre-roda'(g, f) { // roda de carroça deitada, com lâmpadas
    const { width: w, height: h } = f, m = mad(f.color, 0.6), R = w / 2 - 0.04;
    torus(g, R, 0.03, 0, 0.1, 0, m); torus(g, R * 0.18, 0.035, 0, 0.1, 0, m);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R; fio(g, [[0, 0.1, 0], [x * 0.5, 0.1, z * 0.5], [x, 0.1, z]], 0.014, m); bola(g, 0.035, x, 0.04, z, M.vidroBranco); cil(g, 0.014, 0.014, 0.05, x, 0.085, z, M.preto, 8); if (i % 2 === 0) fio(g, [[x, 0.1, z], [x * 0.45, (h + 0.1) / 2, z * 0.45], [0, h, 0]], 0.004, M.preto); }
  },
  'prateleira-potes'(g, f) {
    const { width: w, depth: d, height: h } = f, m = cor(f.color, 0.6), n = Math.max(3, Math.round(h / 0.38));
    for (const s of [-1, 1]) caixa(g, 0.03, h, d, s * (w / 2 - 0.015), h / 2, 0, m, 0.004);
    caixa(g, w, h, 0.012, 0, h / 2, -d / 2 + 0.006, m, 0.002);
    const cs = ['#c9b48a', '#a8503a', '#e8e4da', '#6d7c4a', '#8a5a3c', '#d6b25e'];
    for (let i = 0; i <= n; i++) {
      const y = (i * (h - 0.025)) / n + 0.012; caixa(g, w - 0.05, 0.025, d - 0.012, 0, y, 0.006, m, 0.003);
      if (i < n) for (let k = 0; k < 3; k++) { const r = 0.035 + rnd() * 0.02, a = 0.09 + rnd() * 0.11; cil(g, r, r, a, -w / 2 + 0.08 + (k * (w - 0.16)) / 2, y + 0.012 + a / 2, 0.01, cor(cs[(i * 3 + k) % cs.length], 0.35), 16); }
    }
  },
  'adega-nichos'(g, f) {
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.55);
    for (const s of [-1, 1]) caixa(g, 0.025, h, d, s * (w / 2 - 0.0125), h / 2, 0, m, 0.003);
    caixa(g, w, h, 0.012, 0, h / 2, -d / 2 + 0.006, m, 0.002);
    const n = Math.max(3, Math.round(h / 0.18)), c = Math.max(2, Math.round(w / 0.14)), lx = (w - 0.05) / c, ly = (h - 0.022) / n;
    for (let i = 0; i <= n; i++) caixa(g, w - 0.03, 0.022, d, 0, i * ly + 0.011, 0, m, 0.003);
    for (let k = 1; k < c; k++) caixa(g, 0.018, h - 0.022, d - 0.02, -(w - 0.05) / 2 + k * lx, h / 2, 0.008, m, 0.002);
    const r = Math.min(lx, ly) * 0.3;
    for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) { if ((i + 2 * k) % 5 === 4) continue; const x = -(w - 0.05) / 2 + (k + 0.5) * lx, v = cil(g, r, r, d * 0.8, x, i * ly + 0.022 + r, 0.01, cor(['#20301f', '#3a1c1c', '#1d2233'][(i + k) % 3], 0.15), 14); v.rotation.x = Math.PI / 2; }
  },
  persiana(g, f) { // lâminas de madeira em uma janela; pivô embaixo
    const { width: w, height: h } = f, m = mad(f.color, 0.55);
    caixa(g, w, 0.05, 0.05, 0, h - 0.025, 0, m, 0.006); caixa(g, w, 0.035, 0.035, 0, 0.018, 0, m, 0.004);
    for (let y = 0.07; y < h - 0.07; y += 0.06) caixa(g, w - 0.01, 0.006, 0.045, 0, y, 0, m, 0.001, false).rotation.x = 0.45;
    for (const s of [-0.33, 0.33]) caixa(g, 0.025, h - 0.06, 0.004, s * w, h / 2, 0.026, tecido('#5a4030'), 0.001, false);
  },
  'disco-parede'(g, f) { // prato, relógio ou enfeite redondo na parede
    const r = f.width / 2;
    [[1, f.color], [0.74, '#e8e2d2'], [0.3, f.color]].forEach(([k, c], i) => { const m = cil(g, r * k, r * k, 0.02 + i * 0.006, 0, r, 0, cor(c, 0.3), 40); m.rotation.x = Math.PI / 2; });
  },
  'escudo-redondo'(g, f) {
    const r = f.width / 2;
    [[1, f.color], [0.66, '#43202b'], [0.42, '#222d49']].forEach(([k, c], i) => { const m = cil(g, r * k, r * k, 0.02 + i * 0.006, 0, r, 0, cor(c, 0.3), 40); m.rotation.x = Math.PI / 2; });
    recorte(g, estrela(5, r * 0.2, r * 0.085), 0.006, cor('#46547c', 0.3), 0, r, 0.02, false);
  },
  crucifixo(g, f) {
    const { width: w, height: h } = f, m = mad(f.color, 0.5);
    caixa(g, w * 0.2, h, 0.025, 0, h / 2, 0, m, 0.004); caixa(g, w, w * 0.2, 0.025, 0, h * 0.68, 0.001, m, 0.004);
    cil(g, 0.012, 0.018, h * 0.36, 0, h * 0.48, 0.022, cor('#d8c29a', 0.5), 10); bola(g, 0.022, 0, h * 0.72, 0.025, cor('#d8c29a', 0.5));
    for (const s of [-1, 1]) fio(g, [[0, h * 0.62, 0.02], [s * w * 0.2, h * 0.66, 0.022], [s * w * 0.4, h * 0.69, 0.02]], 0.007, cor('#d8c29a', 0.5));
  },
  'bancada-bar'(g, f) { // tampo alto de madeira escura na parede, com mãos francesas
    const { width: w, depth: d, height: h } = f, m = mad(f.color, 0.4);
    bloco(g, -w / 2, w / 2, -d / 2, d / 2, h - 0.045, h, m, 0.015);
    for (const s of [-1, 1]) caixa(g, 0.05, h - 0.045, d * 0.6, s * (w / 2 - 0.12), (h - 0.045) / 2, -d * 0.2, m, 0.006);
  },
});

export const temMovelApto = (kind) => Object.hasOwn(F, kind);

/** Monta a peça: uma malha por material mais o contorno. */
export function buildMovelApto(f) {
  semente = 7;
  corDaPeca = String(f.color);
  cores = new Map();
  M = materiais(f.kind);
  const g = new THREE.Group();
  F[f.kind](g, f);
  return fundir(g);
}

/** UV em metros pelo plano dominante de cada face (`L`: tamanho do desenho); o modelo pronto vem sem UV. */
function emPlano(o, L) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const s = ['getX', 'getY', 'getZ'].map((k) => [0, 1, 2].reduce((a, j) => a + Math.abs(n[k](i + j)), 0));
    const e = s[1] >= s[0] && s[1] >= s[2] ? 'y' : s[0] > s[2] ? 'x' : 'z';
    for (let k = i; k < i + 3; k++) { uv[k * 2] = (e === 'x' ? p.getZ(k) : p.getX(k)) / L; uv[k * 2 + 1] = (e === 'y' ? -p.getZ(k) : p.getY(k)) / L; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  o.geometry = g;
}

/** Ajustes nos modelos prontos: estampa da toalha como no vídeo e lateral de madeira do sofá. */
export function refinarModelo(kind, modelo) {
  if (kind === 'sofa-capa') {
    const b = new THREE.Box3().setFromObject(modelo), t = b.getSize(new THREE.Vector3());
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, t.y * 0.69, t.z * 0.85), fis({ color: '#4a322a', map: veioBranco(), roughness: 0.45 }));
    m.position.set(b.min.x - 0.012, b.min.y + t.y * 0.345, (b.min.z + b.max.z) / 2 - 0.04);
    m.material.name = 'lateral'; modelo.add(m);
  }
  const malhas = [];
  modelo.traverse((o) => { if (o.isMesh) malhas.push(o); });
  if (kind === 'tv-articulada') {
    const b = new THREE.Box3().setFromObject(modelo), t = b.getSize(new THREE.Vector3());
    modelo.add(brilho(t.x * 0.965, t.y * 0.93, b.max.z + 0.001, (b.min.y + b.max.y) / 2));
  }
  // Perfis do guarda-roupa de correr em madeira, como no vídeo (vinham quase pretos).
  if (kind === 'guarda-roupa-correr') for (const o of malhas) if (o.material.name === '4b3e34') o.material.color.set('#8d7660');
  const PANOS = { 'cama-casal': [/^(f5f2ed|f2efe9)$/, orquideas, 0.62], 'cama-solteiro': [/^(9fb3c8|7e9db0)$/, folhagem, 0.5] }[kind];
  if (PANOS) for (const o of malhas) if (PANOS[0].test(o.material.name)) { emPlano(o, PANOS[2]); o.material = o.material.clone(); o.material.map = PANOS[1](); o.material.roughness = 0.95; }
  if (kind !== 'mesa-toalha') return;
  for (const o of malhas) {
    o.geometry.computeBoundingBox();
    const v = o.geometry.boundingBox.getSize(new THREE.Vector3());
    if (v.y < 0.03 && v.x > 0.2 && v.x < 0.5 && Math.abs(v.x - v.z) < 0.03) { o.position.add(new THREE.Vector3(0.37, 0, 0.03)); o.userData.disco = true; }
  }
  // Descanso de panela: anéis em relevo.
  const disco = malhas.find((o) => o.userData.disco);
  if (disco) {
    const b = new THREE.Box3().setFromObject(disco), c = b.getCenter(new THREE.Vector3()), R = (b.max.x - b.min.x) / 2, mat = fis({ color: '#6f6872', roughness: 0.9 });
    for (const k of [0.94, 0.76, 0.58, 0.4, 0.22]) torus(modelo, R * k, 0.0035, c.x, b.max.y, c.z, mat).userData.disco = true;
  }
  for (const o of malhas) {
    if (o.userData.disco || o.material.name === 'c79a78') continue;
    if (o.material.name !== 'ece6da') { o.removeFromParent(); continue; }
    emPlano(o, 0.46);
    o.material = o.material.clone(); o.material.map = estampaNatal('#ffffff'); o.material.roughness = 0.95;
  }
}
