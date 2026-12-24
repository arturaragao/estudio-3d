import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { REAL_MODELS, usaModeloReal, WALL_LIFT } from './geometry.js?v=0.22.1';
import { getFabricTexture, getWoodTexture } from './materials.js?v=0.22.1';
import { arestasDoGrupo, contornar, enxugar, linhas, recuarFaces } from './malhas.js?v=0.22.1';
import { buildMovelApto, refinarModelo, temMovelApto } from './moveis-apto.js?v=0.22.1';

const realCache = new Map();
/** Ângulo a partir do qual uma dobra do modelo ganha linha. */
const ANGULO = { 'sofa-capa': 78, 'cadeira-concha': 66 };
/** No sofá só a estrutura ganha linha: nas almofadas o contorno viraria rabisco. */
const COM_LINHA = { 'sofa-capa': (o) => ['cfd2d4', 'a7aec2', 'lateral'].includes(o.material.name) };
let aoCarregar = () => {};
/** Avisa quando um modelo .glb troca o provisório (a cena precisa ser redesenhada). */
export function quandoCarregar(fn) { aoCarregar = fn; }
/** Espera os modelos .glb pedidos até aqui (os que falharem ficam no genérico). */
export const modelosProntos = () => Promise.allSettled([...realCache.values()]);
/** Modelo fiel (.glb) no lugar do bloco genérico, que fica só até carregar ou se falhar. */
function buildRealModel(spec, real, w, d, h) {
  const lift = Number.isFinite(Number(spec.elevation)) ? Number(spec.elevation) : (WALL_LIFT[spec.kind] || 0);
  const group = buildRealisticFurniture({ ...spec, kind: real.fallback, _noReal: true, elevation: lift });
  group.userData.elevation = lift;
  const url = new URL(`../${real.file}`, import.meta.url).href;
  if (!realCache.has(url)) realCache.set(url, new GLTFLoader().loadAsync(url).then((gltf) => {
    refinarModelo(spec.kind, gltf.scene);
    // Usa o contorno sutil da v0.15.1 (escurece no tom do material e pula materiais macios roughness >= 0.86)
    gltf.arestas = arestasDoGrupo(gltf.scene, ANGULO[spec.kind] || 58, COM_LINHA[spec.kind]);
    const mudam = [real.tint, real.junto, 'd6dde3', 'd0d8de', '3b3f44'];
    enxugar(gltf.scene, (m) => mudam.includes(m.name));
    return gltf;
  }).catch((e) => { realCache.delete(url); throw e; }));
  realCache.get(url).then((gltf) => {
    const tinted = group.children.find((c) => c.userData.isPrimaryTint)?.material;
    const ref = tinted || group.children.find((c) => c.isMesh)?.material;
    const corPedido = spec.color ? String(spec.color).replace('#', '').toLowerCase() : '';
    const corMudada = corPedido && corPedido !== real.tint.toLowerCase();
    const model = gltf.scene.clone(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    if (size.x > 0 && size.y > 0 && size.z > 0) model.scale.set(w / size.x, h / size.y, d / size.z);
    if (lift) model.position.y += lift;
    if (gltf.arestas.length) model.add(linhas(gltf.arestas));
    model.traverse((n) => {
      n.userData.furnitureId = group.userData.furnitureId;
      if (!n.isMesh || n.userData.contorno) return;
      n.geometry = n.geometry.clone();
      n.material = n.material.clone();
      n.castShadow = n.receiveShadow = true;
      n.userData.isPrimaryTint = n.material.name === real.tint;
      // Espelhos muito metálicos (0.9+) refletem escuro no WebGL sem mapa HDR de ambiente; suaviza para vidro claro arquitetônico
      if ((n.material.name === 'd6dde3' || n.material.name === 'd0d8de') && n.material.metalness >= 0.85) {
        n.material.color.setHex(0xcfdce6);
        n.material.metalness = 0.25;
        n.material.roughness = 0.14;
      }
      // Inox e cromados dos demais modelos: pela mesma razão do espelho, metal demais sai quase preto
      else if (n.material.metalness > 0.45) n.material.metalness = 0.3;
      // Fundo do espelho em tom neutro claro para não parecer uma placa preta quando a parede entra em corte automático
      if (spec.kind === 'espelho' && n.material.name === '3b3f44') {
        n.material.color.setHex(0xe5e1d8);
        n.material.metalness = 0.0;
        n.material.roughness = 0.85;
      }
      if (ref && ref.transparent) {
        n.material.transparent = true;
        n.material.opacity = ref.opacity;
      }
      if (n.userData.isPrimaryTint && corMudada) {
        n.material.color.copy(new THREE.Color(spec.color));
      }
      // Parte que acompanha a cor escolhida, um tom abaixo (a manta da cama).
      if (real.junto && corMudada && n.material.name === real.junto) n.material.color.copy(new THREE.Color(spec.color)).multiplyScalar(0.72);
    });
    recuarFaces(model);
    group.clear();
    group.add(model);
    group.userData.realModel = true;
    group.userData.elevation = lift;
    aoCarregar(group);
  }).catch((e) => console.warn('Modelo real não carregou, fica o genérico:', e));
  return group;
}

/**
 * Constrói móveis 3D compostos em escala métrica real (pivô no centro da base, Y-up).
 */
export function buildRealisticFurniture(spec) {
  const w = Math.max(0.05, Number(spec.width) || 1);
  const d = Math.max(0.01, Number(spec.depth) || 0.8);
  const h = Math.max(0.01, Number(spec.height) || 0.75);
  const color = spec.color || '#8fa6bc';
  const kind = spec.kind || 'box';
  if (!spec._noReal && usaModeloReal(spec)) return buildRealModel(spec, REAL_MODELS[kind], w, d, h);

  const noAlto = (g) => {
    const lift = Number.isFinite(Number(spec.elevation)) ? Number(spec.elevation) : WALL_LIFT[kind] || 0;
    if (lift) g.children.forEach((c) => { c.position.y += lift; });
    g.userData.elevation = lift;
    return g;
  };
  if (temMovelApto(kind)) return noAlto(buildMovelApto({ ...spec, kind, color, width: w, depth: d, height: h, name: spec.name || '' }));

  const group = new THREE.Group();
  const mainColor = new THREE.Color(color);

  const fabricMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    map: getFabricTexture('#ffffff', 3, 3), // trama neutra: a cor vem só do material
    roughness: 0.88,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: getWoodTexture('#b89572', 2, 2),
    roughness: 0.55,
    metalness: 0.04,
  });
  fabricMat.bumpMap = fabricMat.map; fabricMat.bumpScale = 1.5;
  woodMat.bumpMap = woodMat.map; woodMat.bumpScale = 0.3;
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b424a,
    roughness: 0.35,
    metalness: 0.7,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f6,
    roughness: 0.75,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0x4f7d4d,
    roughness: 0.85,
  });
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xdbe5ec,
    roughness: 0.08,
    metalness: 0.9,
  });

  // Quina arredondada em toda caixa: almofada e estofado bem macios, madeira e laca com um chanfro.
  const MACIOS = /^(sofa|poltrona|cama|puff|almofada)/;
  function arredondar(geo, mat) {
    if (geo.type !== 'BoxGeometry') return geo;
    const { width: a, height: b, depth: c } = geo.parameters;
    const r = Math.min(mat === fabricMat && MACIOS.test(kind) ? 0.05 : 0.008, a * 0.3, b * 0.3, c * 0.3);
    return r > 0.0015 ? new RoundedBoxGeometry(a, b, c, r > 0.02 ? 4 : 2, r) : geo;
  }
  function part(caixa, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const geo = arredondar(caixa, mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.isPrimaryTint = mat === fabricMat;
    group.add(m);
    return m;
  }

  if (kind === 'sofa-3') {
    const legH = 0.1;
    const armW = 0.16;
    const innerW = Math.max(0.4, w - armW * 2);
    // 4 pés
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.022, 0.016, legH, 10), woodMat, sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.08));
      }
    }
    // Base + Braços
    part(new THREE.BoxGeometry(w, 0.16, d), fabricMat, 0, legH + 0.08, 0);
    part(new THREE.BoxGeometry(armW, h * 0.65, d), fabricMat, -w / 2 + armW / 2, legH + h * 0.325, 0);
    part(new THREE.BoxGeometry(armW, h * 0.65, d), fabricMat, w / 2 - armW / 2, legH + h * 0.325, 0);
    // Encosto traseiro
    part(new THREE.BoxGeometry(innerW, h - legH, 0.18), fabricMat, 0, legH + (h - legH) / 2, -d / 2 + 0.09);
    // 3 almofadas de assento e encosto
    const segW = innerW / 3 - 0.015;
    for (let i = -1; i <= 1; i++) {
      const cx = i * (innerW / 3);
      part(new THREE.BoxGeometry(segW, 0.14, d - 0.22), fabricMat, cx, legH + 0.23, 0.07);
      part(new THREE.BoxGeometry(segW, h * 0.42, 0.14), fabricMat, cx, legH + 0.48, -d / 2 + 0.22, -0.15, 0, 0);
    }
    // 2 almofadas decorativas pastel
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.9 });
    part(new THREE.BoxGeometry(0.32, 0.32, 0.1), pillowMat, -innerW / 2 + 0.18, legH + 0.44, -0.05, -0.2, 0.4, 0.1);
    part(new THREE.BoxGeometry(0.32, 0.32, 0.1), pillowMat, innerW / 2 - 0.18, legH + 0.44, -0.05, -0.2, -0.4, -0.1);
  } else if (kind === 'poltrona') {
    const legH = 0.14;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.02, 0.014, legH, 10), woodMat, sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.08));
      }
    }
    part(new THREE.BoxGeometry(w, 0.18, d), fabricMat, 0, legH + 0.09, 0);
    part(new THREE.BoxGeometry(0.14, h * 0.62, d), fabricMat, -w / 2 + 0.07, legH + h * 0.31, 0);
    part(new THREE.BoxGeometry(0.14, h * 0.62, d), fabricMat, w / 2 - 0.07, legH + h * 0.31, 0);
    part(new THREE.BoxGeometry(w - 0.28, h - legH, 0.16), fabricMat, 0, legH + (h - legH) / 2, -d / 2 + 0.08);
    part(new THREE.BoxGeometry(w - 0.3, 0.14, d - 0.2), fabricMat, 0, legH + 0.24, 0.06);
  } else if (kind === 'mesa-6') {
    const topT = 0.045;
    part(new THREE.BoxGeometry(w, topT, d), woodMat, 0, h - topT / 2, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(new THREE.BoxGeometry(0.06, h - topT, 0.06), metalMat, sx * (w / 2 - 0.09), (h - topT) / 2, sz * (d / 2 - 0.09));
      }
    }
    // 4 cadeiras discretas encaixadas
    for (const sz of [-1, 1]) {
      for (const cx of [-w * 0.24, w * 0.24]) {
        const chairZ = sz * (d / 2 + 0.16);
        part(new THREE.BoxGeometry(0.42, 0.04, 0.4), fabricMat, cx, 0.45, chairZ);
        part(new THREE.BoxGeometry(0.42, 0.38, 0.04), fabricMat, cx, 0.66, chairZ + sz * 0.18);
        for (const lx of [-0.17, 0.17]) {
          for (const lz of [-0.16, 0.16]) {
            part(new THREE.BoxGeometry(0.03, 0.44, 0.03), metalMat, cx + lx, 0.22, chairZ + lz);
          }
        }
      }
    }
  } else if (kind === 'cama-casal') {
    // Base + Cabeceira + Colchão + Edredom + 2 Travesseiros
    part(new THREE.BoxGeometry(w, 0.24, d), woodMat, 0, 0.12, 0);
    part(new THREE.BoxGeometry(w + 0.08, 1.05, 0.08), fabricMat, 0, 0.525, -d / 2 + 0.04);
    part(new THREE.BoxGeometry(w - 0.04, 0.22, d - 0.1), whiteMat, 0, 0.35, 0.03);
    part(new THREE.BoxGeometry(w + 0.02, 0.1, d * 0.64), fabricMat, 0, 0.42, d * 0.16);
    for (const sx of [-1, 1]) {
      part(new THREE.BoxGeometry(w * 0.38, 0.1, 0.36), whiteMat, sx * (w * 0.24), 0.5, -d / 2 + 0.32);
    }
  } else if (kind === 'escrivaninha') {
    part(new THREE.BoxGeometry(w, 0.035, d), woodMat, 0, h - 0.0175, 0);
    part(new THREE.BoxGeometry(0.04, h - 0.035, d - 0.06), metalMat, -w / 2 + 0.05, (h - 0.035) / 2, 0);
    part(new THREE.BoxGeometry(0.38, h - 0.035, d - 0.04), whiteMat, w / 2 - 0.2, (h - 0.035) / 2, 0);
  } else if (kind === 'armario') {
    part(new THREE.BoxGeometry(w, h, d), whiteMat, 0, h / 2, 0);
    const doors = 3;
    const dw = w / doors - 0.01;
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + (i + 0.5) * (w / doors);
      part(new THREE.BoxGeometry(dw, h - 0.06, 0.02), fabricMat, dx, h / 2, d / 2 + 0.01);
      part(new THREE.BoxGeometry(0.015, 0.22, 0.02), metalMat, dx + dw * 0.35, h * 0.5, d / 2 + 0.03);
    }
  } else if (kind === 'mesa-centro') {
    part(new THREE.BoxGeometry(w, 0.035, d), woodMat, 0, h - 0.0175, 0);
    part(new THREE.BoxGeometry(w - 0.12, 0.025, d - 0.12), woodMat, 0, 0.12, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.018, 0.014, h - 0.03, 8), metalMat, sx * (w / 2 - 0.08), (h - 0.03) / 2, sz * (d / 2 - 0.08));
      }
    }
  } else if (kind === 'luminaria') {
    part(new THREE.CylinderGeometry(0.16, 0.18, 0.03, 18), metalMat, 0, 0.015, 0);
    part(new THREE.CylinderGeometry(0.016, 0.016, h - 0.35, 10), metalMat, 0, (h - 0.35) / 2 + 0.03, 0);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xf9f3e8,
      emissive: 0xffdfaa,
      emissiveIntensity: 0.35,
      roughness: 0.6,
    });
    part(new THREE.CylinderGeometry(0.14, 0.2, 0.32, 18), shadeMat, 0, h - 0.16, 0);
  } else if (kind === 'tv') {
    const border = Math.min(0.03, w * 0.04, h * 0.06);
    const frameD = d * 0.85;
    const screenD = Math.max(0.006, d - frameD);
    part(new THREE.BoxGeometry(w, h, frameD), fabricMat, 0, h / 2, -screenD / 2);
    part(
      new THREE.BoxGeometry(Math.max(0.04, w - border * 2), Math.max(0.04, h - border * 2), screenD),
      metalMat,
      0,
      h / 2,
      frameD / 2
    );
  } else if (kind === 'painel-tv') {
    const backD = d * 0.2;
    const slatD = d * 0.14;
    const shelfD = d * 0.8;
    const shelfH = Math.min(0.04, h * 0.05);
    part(new THREE.BoxGeometry(w, h, backD), fabricMat, 0, h / 2, -d / 2 + backD / 2);
    const slatCount = 7;
    const slatW = (w / slatCount) * 0.62;
    for (let i = 0; i < slatCount; i++) {
      const sx = -w / 2 + (i + 0.5) * (w / slatCount);
      part(new THREE.BoxGeometry(slatW, h, slatD), woodMat, sx, h / 2, -d / 2 + backD + slatD / 2);
    }
    part(new THREE.BoxGeometry(w, shelfH, shelfD), woodMat, 0, h * 0.22, d / 2 - shelfD / 2);
  } else if (kind === 'rack') {
    const legH = Math.min(0.14, h * 0.28);
    const bodyH = h - legH;
    const bodyD = Math.max(0.08, d - 0.04);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(
          new THREE.CylinderGeometry(0.018, 0.012, legH, 8),
          metalMat,
          sx * (w / 2 - 0.07),
          legH / 2,
          sz * (bodyD / 2 - 0.06)
        );
      }
    }
    part(new THREE.BoxGeometry(w, bodyH, bodyD), woodMat, 0, legH + bodyH / 2, -0.02);
    const doors = 3;
    const dw = w / doors - 0.012;
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + (i + 0.5) * (w / doors);
      part(new THREE.BoxGeometry(dw, bodyH - 0.04, 0.02), fabricMat, dx, legH + bodyH / 2, d / 2 - 0.03);
      part(new THREE.BoxGeometry(Math.min(0.12, dw * 0.35), 0.015, 0.018), metalMat, dx, legH + bodyH * 0.6, d / 2 - 0.011);
    }
  } else if (kind === 'cadeira') {
    const seatT = 0.04;
    const seatH = Math.min(0.45, h * 0.54);
    const legH = Math.max(0.08, seatH - seatT / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(
          new THREE.CylinderGeometry(0.018, 0.014, legH, 8),
          woodMat,
          sx * (w / 2 - 0.05),
          legH / 2,
          sz * (d / 2 - 0.05)
        );
      }
    }
    part(new THREE.BoxGeometry(w, seatT, d), fabricMat, 0, seatH, 0);
    const backH = Math.max(0.08, h - seatH);
    part(new THREE.BoxGeometry(w, backH, 0.045), fabricMat, 0, seatH + backH / 2, -d / 2 + 0.0225);
  } else if (kind === 'banqueta') {
    const r = Math.min(w, d) / 2;
    const seatT = Math.min(0.05, h * 0.1);
    const legH = Math.max(0.1, h - seatT);
    const spread = r * 0.56;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(new THREE.CylinderGeometry(0.013, 0.01, legH, 8), metalMat, sx * spread, legH / 2, sz * spread);
      }
    }
    part(new THREE.TorusGeometry(spread * 1.15, 0.01, 6, 18), metalMat, 0, h * 0.32, 0, Math.PI / 2, 0, 0);
    part(new THREE.CylinderGeometry(r * 0.9, r * 0.85, seatT, 20), fabricMat, 0, h - seatT / 2, 0);
  } else if (kind === 'cama-solteiro') {
    const baseH = Math.min(0.22, h * 0.42);
    const mattH = Math.min(0.2, h * 0.38);
    const topH = Math.max(0.04, h - baseH - mattH);
    const quiltH = Math.min(0.05, topH * 0.6);
    part(new THREE.BoxGeometry(w, baseH, d), woodMat, 0, baseH / 2, 0);
    part(new THREE.BoxGeometry(w - 0.04, mattH, d - 0.04), whiteMat, 0, baseH + mattH / 2, 0);
    part(new THREE.BoxGeometry(w, quiltH, d * 0.6), fabricMat, 0, baseH + mattH + quiltH / 2, d * 0.18);
    part(
      new THREE.BoxGeometry(w * 0.62, topH, Math.min(0.36, d * 0.2)),
      whiteMat,
      0,
      baseH + mattH + topH / 2,
      -d / 2 + Math.min(0.26, d * 0.16)
    );
  } else if (kind === 'criado') {
    const legH = Math.min(0.12, h * 0.24);
    const bodyH = h - legH;
    const bodyD = Math.max(0.08, d - 0.03);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(
          new THREE.CylinderGeometry(0.016, 0.012, legH, 8),
          woodMat,
          sx * (w / 2 - 0.05),
          legH / 2,
          sz * (bodyD / 2 - 0.05)
        );
      }
    }
    part(new THREE.BoxGeometry(w, bodyH, bodyD), woodMat, 0, legH + bodyH / 2, -0.015);
    const drawH = bodyH * 0.42;
    for (const fy of [0.26, 0.72]) {
      const cy = legH + bodyH * fy;
      part(new THREE.BoxGeometry(w - 0.04, drawH, 0.02), fabricMat, 0, cy, d / 2 - 0.02);
      part(new THREE.BoxGeometry(Math.min(0.12, w * 0.3), 0.014, 0.016), metalMat, 0, cy, d / 2 - 0.002);
    }
  } else if (kind === 'guarda-roupa') {
    const bodyD = Math.max(0.1, d - 0.04);
    part(new THREE.BoxGeometry(w, h, bodyD), whiteMat, 0, h / 2, -0.02);
    const doors = w >= 1.7 ? 3 : 2;
    const dw = w / doors - 0.004;
    for (let i = 0; i < doors; i++) {
      const dx = -w / 2 + (i + 0.5) * (w / doors);
      const zDoor = d / 2 - (i % 2 === 0 ? 0.014 : 0.032);
      part(new THREE.BoxGeometry(dw, h - 0.05, 0.018), fabricMat, dx, h / 2, zDoor);
      const handleSide = i % 2 === 0 ? -1 : 1;
      part(
        new THREE.BoxGeometry(0.016, Math.min(0.55, h * 0.28), 0.014),
        metalMat,
        dx + handleSide * (dw * 0.38),
        h * 0.48,
        zDoor + 0.014
      );
    }
  } else if (kind === 'comoda') {
    const legH = Math.min(0.08, h * 0.1);
    const bodyH = h - legH;
    const bodyD = Math.max(0.1, d - 0.035);
    for (const sx of [-1, 1]) {
      part(new THREE.BoxGeometry(0.04, legH, bodyD - 0.04), woodMat, sx * (w / 2 - 0.04), legH / 2, -0.0175);
    }
    part(new THREE.BoxGeometry(w, bodyH, bodyD), whiteMat, 0, legH + bodyH / 2, -0.0175);
    const drawers = 4;
    const dh = bodyH / drawers - 0.014;
    for (let i = 0; i < drawers; i++) {
      const cy = legH + (i + 0.5) * (bodyH / drawers);
      part(new THREE.BoxGeometry(w - 0.04, dh, 0.02), fabricMat, 0, cy, d / 2 - 0.025);
      part(new THREE.BoxGeometry(Math.min(0.18, w * 0.25), 0.015, 0.018), metalMat, 0, cy, d / 2 - 0.006);
    }
  } else if (kind === 'estante') {
    const sideT = 0.03;
    for (const sx of [-1, 1]) {
      part(new THREE.BoxGeometry(sideT, h, d), metalMat, sx * (w / 2 - sideT / 2), h / 2, 0);
    }
    const shelves = 5;
    const shelfT = 0.025;
    const innerW = Math.max(0.05, w - sideT * 2);
    for (let i = 0; i < shelves; i++) {
      const sy = 0.05 + (i * (h - 0.05 - shelfT / 2)) / (shelves - 1);
      part(new THREE.BoxGeometry(innerW, shelfT, d), fabricMat, 0, sy, 0);
    }
  } else if (kind === 'carrinho') {
    const wheelR = Math.min(0.045, h * 0.06);
    const postH = h - wheelR;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        part(
          new THREE.CylinderGeometry(wheelR, wheelR, 0.022, 12),
          metalMat,
          sx * (w / 2 - 0.06),
          wheelR,
          sz * (d / 2 - 0.06),
          0,
          0,
          Math.PI / 2
        );
        part(
          new THREE.CylinderGeometry(0.012, 0.012, postH, 8),
          metalMat,
          sx * (w / 2 - 0.04),
          wheelR + postH / 2,
          sz * (d / 2 - 0.04)
        );
      }
    }
    part(new THREE.BoxGeometry(w - 0.02, 0.03, d - 0.02), fabricMat, 0, wheelR * 2 + (h - wheelR * 2) * 0.18, 0);
    part(new THREE.BoxGeometry(w - 0.02, 0.03, d - 0.02), fabricMat, 0, h - 0.05, 0);
  } else if (kind === 'planta') {
    const potH = h * 0.34;
    const crownH = h - potH;
    const potR = Math.min(w, d) * 0.34;
    const rMax = Math.min(w, d) * 0.44;
    part(new THREE.CylinderGeometry(potR, potR * 0.72, potH, 16), fabricMat, 0, potH / 2, 0);
    part(new THREE.CylinderGeometry(0.018, 0.022, crownH * 0.55, 8), woodMat, 0, potH + crownH * 0.25, 0);
    const clusters = [
      { r: rMax * 0.6, det: 0, sx: 1, sy: 0.55, sz: 1, x: -rMax * 0.28, y: potH + crownH * 0.28, z: rMax * 0.16 },
      { r: rMax * 0.58, det: 0, sx: 1, sy: 0.55, sz: 1, x: rMax * 0.28, y: potH + crownH * 0.32, z: -rMax * 0.14 },
      { r: rMax * 0.56, det: 1, sx: 1, sy: 0.6, sz: 1, x: 0, y: potH + crownH * 0.52, z: rMax * 0.22 },
      { r: rMax * 0.54, det: 0, sx: 1, sy: 0.58, sz: 1, x: -rMax * 0.16, y: potH + crownH * 0.58, z: -rMax * 0.2 },
    ];
    for (const c of clusters) {
      const m = part(new THREE.IcosahedronGeometry(c.r, c.det), foliageMat, c.x, c.y, c.z);
      m.scale.set(c.sx, c.sy, c.sz);
    }
    const rTop = Math.min(rMax * 0.56, crownH * 0.35);
    const syTop = 0.62;
    const topMesh = part(new THREE.IcosahedronGeometry(rTop, 1), foliageMat, 0, h - rTop * syTop, 0);
    topMesh.scale.set(1, syTop, 1);
  } else if (kind === 'arvore-natal') {
    const baseH = h * 0.12;
    const starH = h * 0.1;
    const treeTop = h - starH;
    const span = treeTop - baseH;
    const baseR = Math.min(w, d) * 0.16;
    part(new THREE.CylinderGeometry(baseR, baseR * 0.85, baseH, 12), woodMat, 0, baseH / 2, 0);
    const c1h = span * 0.46;
    const c2h = span * 0.4;
    const c3h = span * 0.36;
    part(new THREE.ConeGeometry(Math.min(w, d) * 0.48, c1h, 14), foliageMat, 0, baseH + c1h / 2, 0);
    part(new THREE.ConeGeometry(Math.min(w, d) * 0.37, c2h, 14), foliageMat, 0, baseH + span * 0.32 + c2h / 2, 0);
    part(new THREE.ConeGeometry(Math.min(w, d) * 0.25, c3h, 14), foliageMat, 0, treeTop - c3h / 2, 0);
    part(new THREE.OctahedronGeometry(starH * 0.5, 0), fabricMat, 0, h - starH * 0.5, 0);
  } else if (kind === 'quadro') {
    const frame = Math.min(0.03, w * 0.06, h * 0.06);
    const frameD = d * 0.75;
    const artD = Math.max(0.004, d - frameD);
    part(new THREE.BoxGeometry(w, h, frameD), fabricMat, 0, h / 2, -artD / 2);
    part(
      new THREE.BoxGeometry(Math.max(0.04, w - frame * 2), Math.max(0.04, h - frame * 2), artD),
      whiteMat,
      0,
      h / 2,
      frameD / 2
    );
  } else if (kind === 'espelho') {
    const frame = Math.min(0.035, w * 0.06, h * 0.05);
    const frameD = d * 0.75;
    const glassD = Math.max(0.004, d - frameD);
    part(new THREE.BoxGeometry(w, h, frameD), fabricMat, 0, h / 2, -glassD / 2);
    part(
      new THREE.BoxGeometry(Math.max(0.04, w - frame * 2), Math.max(0.04, h - frame * 2), glassD),
      mirrorMat,
      0,
      h / 2,
      frameD / 2
    );
  } else if (kind === 'tapete') {
    part(new THREE.BoxGeometry(w, h, d), fabricMat, 0, h / 2, 0);
  } else if (kind === 'cortina') {
    part(new THREE.CylinderGeometry(0.012, 0.012, w, 10), metalMat, 0, h - 0.015, 0, 0, 0, Math.PI / 2);
    const gap = Math.min(0.06, w * 0.04);
    const panelW = (w - gap) / 2;
    const pregas = Math.max(3, Math.round(panelW / 0.13));
    const onda = Math.min(0.035, d * 0.4);
    fabricMat.side = THREE.DoubleSide;
    const panelH = Math.max(0.1, h - 0.03);
    for (const side of [-1, 1]) {
      const geo = new THREE.PlaneGeometry(panelW, panelH, pregas * 10, 8), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { // pregas mais abertas embaixo
        const u = p.getX(i) / panelW + 0.5, baixo = 0.5 - p.getY(i) / panelH;
        p.setZ(i, Math.sin(u * pregas * 6.283 + side) * onda * (0.55 + 0.45 * baixo));
      }
      geo.computeVertexNormals();
      part(geo, fabricMat, side * (gap + panelW) / 2, panelH / 2, 0);
    }
  } else if (kind === 'ventilador') {
    const baseR = Math.min(w, d) * 0.45;
    const baseH = Math.min(0.04, h * 0.05);
    const headR = Math.min(w, d) * 0.46;
    const tubeR = 0.012;
    const headY = Math.max(baseH + headR + tubeR, h - headR - tubeR);
    part(new THREE.CylinderGeometry(baseR * 0.9, baseR, baseH, 18), fabricMat, 0, baseH / 2, 0);
    part(new THREE.CylinderGeometry(0.018, 0.022, headY - baseH, 10), metalMat, 0, baseH + (headY - baseH) / 2, 0);
    part(
      new THREE.CylinderGeometry(headR * 0.22, headR * 0.24, Math.min(0.14, d * 0.35), 14),
      fabricMat,
      0,
      headY,
      -headR * 0.1,
      Math.PI / 2,
      0,
      0
    );
    part(new THREE.TorusGeometry(headR, tubeR, 8, 22), metalMat, 0, headY, headR * 0.08);
    part(new THREE.CylinderGeometry(headR * 0.14, headR * 0.14, 0.025, 12), metalMat, 0, headY, headR * 0.08, Math.PI / 2, 0, 0);
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      part(
        new THREE.BoxGeometry(headR * 0.78, headR * 0.2, 0.012),
        whiteMat,
        Math.cos(a) * headR * 0.42,
        headY + Math.sin(a) * headR * 0.42,
        headR * 0.08,
        0.15,
        0,
        a
      );
    }
  } else {
    // Bloco paramétrico limpo
    const boxMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      roughness: 0.65,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(arredondar(new THREE.BoxGeometry(w, h, d), boxMat), boxMat);
    mesh.position.set(0, h / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isPrimaryTint = true;
    group.add(mesh);
  }

  // Peças de parede ficam na altura certa (spec.elevation em metros a partir do chão até a base da peça).
  return noAlto(contornar(group));
}
