import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toLocal } from './site-pack.js?v=0.12.0';
import { CORES_TIPO, especiesDe, formaCopa } from './site-layers.js?v=0.12.0';

/**
 * Desenho 3D das camadas do sítio (ver site-layers.js): áreas com textura leve assentadas no relevo,
 * cercas/muros/caminhos como faixas, árvores low-poly em InstancedMesh, portão, poste e caixa-d'água.
 * Também desenha o rascunho da edição, o anel de seleção e as sombras por estação.
 * heightFn(x, z) é a altura da cena (metros acima da cota mínima), a mesma do terreno.
 */

// ---------- Texturas procedurais (uma por tipo, criadas uma vez) ----------
const texturas = new Map();
function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function texturaDoTipo(tipo) {
  if (texturas.has(tipo)) return texturas.get(tipo);
  const n = 128;
  const cv = document.createElement('canvas');
  cv.width = n;
  cv.height = n;
  const g = cv.getContext('2d');
  const r = rand(tipo.length * 977 + tipo.charCodeAt(0));
  const base = CORES_TIPO[tipo] || '#999999';
  g.fillStyle = base;
  g.fillRect(0, 0, n, n);
  const tom = (d, a = 1) => {
    const c = new THREE.Color(base);
    c.offsetHSL(0, 0, d);
    return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
  };
  if (tipo === 'grama' || tipo === 'horta') {
    if (tipo === 'horta') {
      g.fillStyle = '#8a6a4b';
      g.fillRect(0, 0, n, n);
      for (let y = 8; y < n; y += 32) {
        g.fillStyle = tom(0, 1);
        g.fillRect(0, y, n, 16);
      }
    }
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = tom((r() - 0.5) * 0.18, 0.6);
      g.lineWidth = 1;
      const x = r() * n;
      const y = r() * n;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 4);
      g.stroke();
    }
  } else if (tipo === 'brita') {
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = tom((r() - 0.5) * 0.3, 0.9);
      g.beginPath();
      g.arc(r() * n, r() * n, 0.8 + r() * 1.8, 0, Math.PI * 2);
      g.fill();
    }
  } else if (tipo === 'terra' || tipo === 'caminho') {
    for (let i = 0; i < 260; i++) {
      g.fillStyle = tom((r() - 0.5) * 0.14, 0.35);
      g.beginPath();
      g.arc(r() * n, r() * n, 2 + r() * 7, 0, Math.PI * 2);
      g.fill();
    }
  } else if (tipo === 'agua') {
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    for (let y = 6; y < n; y += 14) {
      g.beginPath();
      for (let x = 0; x <= n; x += 4) g.lineTo(x, y + Math.sin((x / n) * Math.PI * 4 + y) * 2.5);
      g.stroke();
    }
  } else if (tipo === 'calcada' || tipo === 'estrada') {
    for (let i = 0; i < 500; i++) {
      g.fillStyle = tom((r() - 0.5) * 0.08, 0.5);
      g.fillRect(r() * n, r() * n, 2, 2);
    }
    if (tipo === 'calcada') {
      g.strokeStyle = tom(-0.12, 0.6);
      for (let k = 0; k <= n; k += 32) {
        g.beginPath(); g.moveTo(k, 0); g.lineTo(k, n); g.stroke();
        g.beginPath(); g.moveTo(0, k); g.lineTo(n, k); g.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  texturas.set(tipo, tex);
  return tex;
}

// ---------- Malhas assentadas no relevo ----------
/** Malha de um polígono (pontos locais [x, z]) seguindo o relevo; uv em metros/3 para a textura repetir. */
export function malhaSobreTerreno(anel, heightFn, lift = 0.06, maxTris = 60000) {
  const contorno = anel.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.isClockWise(contorno)) contorno.reverse();
  const faces = THREE.ShapeUtils.triangulateShape(contorno, []);
  if (!faces.length) return null;
  let maior = 0;
  for (let i = 0; i < contorno.length; i++) maior = Math.max(maior, contorno[i].distanceTo(contorno[(i + 1) % contorno.length]));
  // Mesma profundidade de subdivisão em todos os triângulos: as arestas comuns batem e não abrem frestas.
  let nivel = Math.max(0, Math.ceil(Math.log2(Math.max(1, maior / 1.5))));
  while (nivel > 0 && faces.length * 4 ** nivel > maxTris) nivel--;
  const pos = [];
  const uv = [];
  const ponto = (p) => {
    pos.push(p.x, heightFn(p.x, p.y) + lift, p.y);
    uv.push(p.x / 3, -p.y / 3);
  };
  const dividir = (a, b, c, k) => {
    if (k === 0) {
      // Ordem para a face olhar para cima (+y): no plano (x, z) com y para cima, o giro horário de (x, z) é o certo.
      if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0) { ponto(a); ponto(c); ponto(b); } else { ponto(a); ponto(b); ponto(c); }
      return;
    }
    const ab = a.clone().add(b).multiplyScalar(0.5);
    const bc = b.clone().add(c).multiplyScalar(0.5);
    const ca = c.clone().add(a).multiplyScalar(0.5);
    dividir(a, ab, ca, k - 1);
    dividir(ab, b, bc, k - 1);
    dividir(ca, bc, c, k - 1);
    dividir(ab, bc, ca, k - 1);
  };
  for (const [i, j, k] of faces) dividir(contorno[i], contorno[j], contorno[k], nivel);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Amostra uma polilinha local a cada `passo` m. */
function amostrar(pts, passo = 0.75) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / passo));
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Faixa (caminho, estrada) de largura w seguindo o relevo. */
function faixa(pts, w, heightFn, lift = 0.08) {
  const s = amostrar(pts);
  const pos = [];
  const uv = [];
  const idx = [];
  let dist = 0;
  for (let i = 0; i < s.length; i++) {
    const a = s[Math.max(0, i - 1)];
    const b = s[Math.min(s.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dz = b[1] - a[1];
    const L = Math.hypot(dx, dz) || 1;
    dx /= L;
    dz /= L;
    if (i > 0) dist += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
    for (const lado of [-1, 1]) {
      const x = s[i][0] - dz * (w / 2) * lado;
      const z = s[i][1] + dx * (w / 2) * lado;
      pos.push(x, heightFn(x, z) + lift, z);
      uv.push((lado * w) / 6, dist / 3);
    }
    if (i > 0) {
      const o = (i - 1) * 2;
      idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Parede fina (muro) de altura h seguindo o relevo. */
function parede(pts, h, heightFn) {
  const s = amostrar(pts, 1);
  const pos = [];
  const idx = [];
  s.forEach(([x, z], i) => {
    const y = heightFn(x, z);
    pos.push(x, y - 0.2, z, x, y + h, z);
    if (i > 0) {
      const o = (i - 1) * 2;
      idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Geometrias unitárias dos objetos (escaladas por instância) ----------
let unitarias = null;
function geometrias() {
  if (unitarias) return unitarias;
  const tronco = new THREE.CylinderGeometry(0.35, 0.5, 1, 6).translate(0, 0.5, 0);
  // Copa em camadas: um bloco grande e dois menores, todos dentro de uma esfera de raio 1.
  const copa = mergeGeometries([
    new THREE.IcosahedronGeometry(0.82, 1).translate(0, -0.05, 0),
    new THREE.IcosahedronGeometry(0.55, 0).translate(0.35, 0.35, 0.15),
    new THREE.IcosahedronGeometry(0.5, 0).translate(-0.3, 0.3, -0.25),
  ]);
  const moita = new THREE.IcosahedronGeometry(1, 1);
  const folhas = [];
  for (let i = 0; i < 8; i++) {
    const f = new THREE.BoxGeometry(1, 0.05, 0.28).translate(0.5, 0, 0);
    f.rotateZ(-0.45 - (i % 2) * 0.15);
    f.rotateY((i / 8) * Math.PI * 2);
    folhas.push(f);
  }
  const palma = mergeGeometries(folhas);
  const portao = mergeGeometries([
    new THREE.BoxGeometry(0.08, 1.1, 0.08).translate(-0.5, 0.55, 0),
    new THREE.BoxGeometry(0.08, 1.1, 0.08).translate(0.5, 0.55, 0),
    new THREE.BoxGeometry(0.92, 0.06, 0.04).translate(0, 0.25, 0),
    new THREE.BoxGeometry(0.92, 0.06, 0.04).translate(0, 0.85, 0),
    ...[-0.3, -0.1, 0.1, 0.3].map((x) => new THREE.BoxGeometry(0.035, 0.6, 0.03).translate(x, 0.55, 0)),
  ]);
  const poste = mergeGeometries([
    new THREE.CylinderGeometry(0.4, 0.5, 1, 6).translate(0, 0.5, 0),
    new THREE.BoxGeometry(2.4, 0.03, 0.3).translate(0, 0.95, 0),
  ]);
  const caixa = mergeGeometries([
    new THREE.CylinderGeometry(0.5, 0.45, 0.35, 12).translate(0, 0.82, 0),
    new THREE.BoxGeometry(0.1, 0.65, 0.1).translate(0.3, 0.32, 0.3),
    new THREE.BoxGeometry(0.1, 0.65, 0.1).translate(-0.3, 0.32, 0.3),
    new THREE.BoxGeometry(0.1, 0.65, 0.1).translate(0.3, 0.32, -0.3),
    new THREE.BoxGeometry(0.1, 0.65, 0.1).translate(-0.3, 0.32, -0.3),
  ]);
  unitarias = { tronco, copa, moita, palma, portao, poste, caixa };
  return unitarias;
}

const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/**
 * Monta as camadas na cena. Devolve { root, pickables, setOpacidade, setVisivel, dispose }.
 * Cada malha clicável leva userData.ids (instância -> id) ou userData.id.
 */
export function construirCamadas(camadas, pack, heightFn, { opacidade = 0.85 } = {}) {
  const root = new THREE.Group();
  root.name = 'camadas-sitio';
  const descartar = [];
  const materiaisArea = [];
  const pickables = [];
  if (!pack || !camadas) return { root, pickables, setOpacidade() {}, dispose() {} };
  const local = ([E, N]) => {
    const l = toLocal(pack, E, N);
    return [l.x, l.z];
  };

  // Áreas: as maiores primeiro, para as pequenas (horta dentro do gramado) ficarem por cima.
  const areas = [...camadas.areas].sort((a, b) => b.contorno.length - a.contorno.length);
  areas.forEach((a, i) => {
    const geo = malhaSobreTerreno(a.contorno.map(local), heightFn, 0.05 + i * 0.004);
    if (!geo) return;
    const esp = a.especie ? especiesDe(camadas).find((e) => e.id === a.especie) : null;
    const mat = new THREE.MeshStandardMaterial({
      map: texturaDoTipo(a.tipo),
      color: esp ? new THREE.Color(esp.cor).lerp(new THREE.Color('#ffffff'), 0.35) : 0xffffff,
      transparent: true,
      opacity: opacidade,
      roughness: a.tipo === 'agua' ? 0.25 : 0.95,
      metalness: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2 - i,
      polygonOffsetUnits: -2,
    });
    descartar.push(geo, mat);
    materiaisArea.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.renderOrder = 2 + i;
    m.userData.id = a.id;
    m.name = `area-${a.tipo}`;
    root.add(m);
    pickables.push(m);
  });

  // Linhas.
  const postes = [];
  for (const l of camadas.linhas) {
    const pts = l.pontos.map(local);
    if (l.tipo === 'caminho' || l.tipo === 'estrada') {
      const geo = faixa(pts, l.tipo === 'estrada' ? 4 : 1.2, heightFn, 0.09);
      const mat = new THREE.MeshStandardMaterial({
        map: texturaDoTipo(l.tipo), transparent: true, opacity: Math.min(1, opacidade + 0.1), roughness: 0.95, side: THREE.DoubleSide,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -4,
      });
      descartar.push(geo, mat);
      materiaisArea.push(mat);
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      m.renderOrder = 40;
      m.userData.id = l.id;
      root.add(m);
      pickables.push(m);
    } else if (l.tipo === 'muro') {
      const geo = parede(pts, 1.8, heightFn);
      const mat = new THREE.MeshStandardMaterial({ color: CORES_TIPO.muro, roughness: 0.9, side: THREE.DoubleSide });
      descartar.push(geo, mat);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.id = l.id;
      root.add(m);
      pickables.push(m);
    } else {
      // Cerca: mourões a cada 2,5 m e três fios.
      for (const [x, z] of amostrar(pts, 2.5)) postes.push({ x, z, id: l.id });
      const fios = [];
      for (const h of [0.45, 0.85, 1.25]) {
        const s = amostrar(pts, 1);
        for (let i = 0; i < s.length - 1; i++) {
          const [a, b] = [s[i], s[i + 1]];
          fios.push(a[0], heightFn(a[0], a[1]) + h, a[1], b[0], heightFn(b[0], b[1]) + h, b[1]);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(fios, 3));
      const mat = new THREE.LineBasicMaterial({ color: 0x5c5148, transparent: true, opacity: 0.8 });
      descartar.push(geo, mat);
      root.add(new THREE.LineSegments(geo, mat));
    }
  }
  if (postes.length) {
    const geo = new THREE.BoxGeometry(0.1, 1.45, 0.1).translate(0, 0.62, 0);
    const mat = new THREE.MeshStandardMaterial({ color: CORES_TIPO.cerca, roughness: 0.9 });
    const im = new THREE.InstancedMesh(geo, mat, postes.length);
    const m4 = new THREE.Matrix4();
    postes.forEach((p, i) => im.setMatrixAt(i, m4.makeTranslation(p.x, heightFn(p.x, p.z), p.z)));
    im.userData.ids = postes.map((p) => p.id);
    im.castShadow = true;
    descartar.push(geo, mat);
    root.add(im);
    pickables.push(im);
  }

  // Objetos: um InstancedMesh por peça (tronco, copa, moita, palma…), cor por instância.
  const g = geometrias();
  const pecas = new Map();
  const add = (nome, geo, mat, item) => {
    if (!pecas.has(nome)) pecas.set(nome, { geo, mat, itens: [] });
    pecas.get(nome).itens.push(item);
  };
  const tronco = new THREE.Color('#6b5240');
  const corEsp = (o) => {
    const esp = especiesDe(camadas).find((e) => e.id === o.especie);
    return new THREE.Color(esp?.cor || (o.tipo === 'palmeira' ? '#4d7a3f' : '#5a8a40'));
  };
  for (const o of camadas.objetos) {
    const [x, z] = local([o.E, o.N]);
    const y = heightFn(x, z);
    const giro = o.giro_graus != null ? (o.giro_graus * Math.PI) / 180 : hash(o.id) * Math.PI * 2;
    const base = { id: o.id, x, y, z, giro };
    if (o.tipo === 'arvore' || o.tipo === 'arbusto' || o.tipo === 'palmeira') {
      const f = formaCopa(o);
      const cor = corEsp(o);
      if (f.tronco > 0) add('tronco', g.tronco, 'casca', { ...base, sx: f.tronco * 2, sy: Math.max(0.2, f.centro), sz: f.tronco * 2, cor: tronco });
      if (o.tipo === 'palmeira') add('palma', g.palma, 'folha', { ...base, y: y + f.centro, sx: f.raio, sy: f.raio, sz: f.raio, cor });
      else if (o.tipo === 'arbusto') add('moita', g.moita, 'folha', { ...base, y: y + f.centro, sx: f.raio, sy: f.meiaAltura, sz: f.raio, cor });
      else add('copa', g.copa, 'folha', { ...base, y: y + f.centro, sx: f.raio, sy: f.meiaAltura, sz: f.raio, cor });
    } else if (o.tipo === 'portao') {
      add('portao', g.portao, 'madeira', { ...base, sx: o.copa_m, sy: o.altura_m / 1.1, sz: 1, cor: new THREE.Color(CORES_TIPO.portao) });
    } else if (o.tipo === 'poste') {
      add('poste', g.poste, 'cinza', { ...base, sx: 0.25, sy: o.altura_m, sz: 0.25, cor: new THREE.Color(CORES_TIPO.poste) });
    } else if (o.tipo === 'caixa-dagua') {
      add('caixa', g.caixa, 'cinza', { ...base, sx: o.copa_m, sy: o.altura_m, sz: o.copa_m, cor: new THREE.Color(CORES_TIPO['caixa-dagua']) });
    }
  }
  const materiais = {
    casca: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }),
    folha: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
    madeira: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    cinza: () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.1 }),
  };
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eixoY = new THREE.Vector3(0, 1, 0);
  for (const [nome, { geo, mat, itens }] of pecas) {
    const material = materiais[mat]();
    const im = new THREE.InstancedMesh(geo, material, itens.length);
    itens.forEach((it, i) => {
      q.setFromAxisAngle(eixoY, it.giro);
      m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.sx, it.sy, it.sz));
      im.setMatrixAt(i, m4);
      im.setColorAt(i, it.cor);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true;
    im.receiveShadow = nome !== 'copa';
    im.userData.ids = itens.map((it) => it.id);
    im.name = `objetos-${nome}`;
    descartar.push(material);
    root.add(im);
    pickables.push(im);
  }

  return {
    root,
    pickables,
    setOpacidade(v) {
      for (const m of materiaisArea) m.opacity = v;
    },
    dispose() {
      for (const d of descartar) d.dispose?.();
      for (const c of root.children) c.dispose?.(); // InstancedMesh
    },
  };
}

/** Id do item sob o raio (objeto, área ou linha) ou null. */
export function idDoAcerto(hit) {
  if (!hit) return null;
  const ids = hit.object.userData.ids;
  if (ids && hit.instanceId != null) return ids[hit.instanceId] || null;
  return hit.object.userData.id || null;
}

// ---------- Ajudas visuais da edição ----------
function limparGrupo(g) {
  while (g.children.length) {
    const c = g.children.pop();
    c.geometry?.dispose?.();
    c.material?.map?.dispose?.();
    c.material?.dispose?.();
  }
}

/** Anel de seleção no chão em volta de um objeto (pos local). */
export function desenharSelecao(grupo, sel, heightFn) {
  limparGrupo(grupo);
  if (!sel) return;
  const r = Math.max(0.6, sel.raio + 0.3);
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const x = sel.x + Math.cos(a) * r;
    const z = sel.z + Math.sin(a) * r;
    pts.push(new THREE.Vector3(x, heightFn(x, z) + 0.15, z));
  }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }));
  line.renderOrder = 90;
  grupo.add(line);
}

/** Rascunho de área/linha: pontos e traço (pts locais [{x, z}]). */
export function desenharRascunho(grupo, pts, fechar, heightFn) {
  limparGrupo(grupo);
  if (!pts?.length) return;
  for (const p of pts) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
    m.position.set(p.x, heightFn(p.x, p.z) + 0.3, p.z);
    m.renderOrder = 91;
    grupo.add(m);
  }
  if (pts.length < 2) return;
  const lista = fechar ? [...pts, pts[0]] : pts;
  const s = amostrar(lista.map((p) => [p.x, p.z]), 0.5).map(([x, z]) => new THREE.Vector3(x, heightFn(x, z) + 0.2, z));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(s), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.6, gapSize: 0.35, depthTest: false }));
  line.computeLineDistances();
  line.renderOrder = 90;
  grupo.add(line);
}

function rotulo(texto, cor) {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.88)';
  g.beginPath();
  g.roundRect(4, 10, 120, 44, 22);
  g.fill();
  g.fillStyle = cor;
  g.font = '600 28px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(texto, 64, 33);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(2.4, 1.2, 1);
  sp.renderOrder = 95;
  return sp;
}

export const CORES_ESTACAO = { 12: '#e08a2e', 6: '#3f73c4' };

/**
 * Sombras por estação no terreno. lista: saída de sombrasEstacao (UTM). Verão laranja, inverno azul,
 * com rótulo da hora no fim de cada sombra.
 */
export function desenharSombras(grupo, lista, pack, heightFn) {
  limparGrupo(grupo);
  if (!lista?.length || !pack) return;
  for (const s of lista) {
    if (!s.sombra) continue;
    const cor = CORES_ESTACAO[s.mes] || '#555555';
    const anel = s.sombra.poligono.map(([E, N]) => {
      const l = toLocal(pack, E, N);
      return [l.x, l.z];
    });
    const geo = malhaSobreTerreno(anel, heightFn, 0.12 + (s.mes === 6 ? 0.01 : 0), 8000);
    if (!geo) continue;
    const mat = new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -8 });
    const m = new THREE.Mesh(geo, mat);
    m.renderOrder = 60;
    grupo.add(m);
    // Contorno e rótulo na ponta mais distante.
    const contorno = anel.map(([x, z]) => new THREE.Vector3(x, heightFn(x, z) + 0.16, z));
    contorno.push(contorno[0].clone());
    grupo.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(contorno), new THREE.LineBasicMaterial({ color: cor, transparent: true, opacity: 0.85 })));
    const base = toLocal(pack, s.sombra.tronco[0][0], s.sombra.tronco[0][1]);
    let longe = anel[0];
    for (const p of anel) if (Math.hypot(p[0] - base.x, p[1] - base.z) > Math.hypot(longe[0] - base.x, longe[1] - base.z)) longe = p;
    const sp = rotulo(`${s.hora}h`, cor);
    sp.position.set(longe[0], heightFn(longe[0], longe[1]) + 1.1, longe[1]);
    grupo.add(sp);
  }
}
