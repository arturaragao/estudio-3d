import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildPlan, uvEmMetros } from './plan-builder.js?v=0.22.2';
import { buildCeilings, buildPlanLights } from './lighting.js?v=0.22.2';
import { buildRealisticFurniture, modelosProntos } from './furniture-factory.js?v=0.22.2';
import { sanitizePlan, walkStart } from './floorplan.js?v=0.22.2';
import { createSurfaceMaterial } from './materials.js?v=0.22.2';
import { planParaVista } from './scenarios.js?v=0.22.2';
import { aplicarEfeito } from './modelo-luz.js?v=0.22.2';
import { ladosDeFora, moveisDentro, plantaDentro, somarColisao } from './casa-encaixe.js?v=0.22.2';

/**
 * Interior mobiliado no modelo do terreno: monta a planta de hoje e os móveis com as mesmas peças do modo Casa,
 * numa cópia só para ver (nada daqui volta para o projeto), e junta tudo por material para desenhar em poucas vezes.
 */
const respiro = () => new Promise((ok) => setTimeout(ok));

/** Um trecho da forma, só com posição, normal, uv e cor, já no lugar. */
function pedaco(geo, ini, n, matriz, cor, usaCor) {
  const src = geo.index?.array;
  const novo = new Map(); // ponto de antes -> ponto de agora
  const indice = new Uint32Array(n);
  const facetas = !geo.attributes.normal; // modelo sem normais: uma por face
  for (let i = 0; i < n; i++) {
    const v = src ? src[ini + i] : ini + i;
    const k = facetas ? i : v;
    if (!novo.has(k)) novo.set(k, [v, novo.size]);
    indice[i] = novo.get(k)[1];
  }
  if (matriz.determinant() < 0) for (let i = 0; i < n; i += 3) [indice[i], indice[i + 1]] = [indice[i + 1], indice[i]];
  const g = new THREE.BufferGeometry();
  const { position, normal, uv, color } = geo.attributes;
  const pega = (a, c) => { const out = new Float32Array(novo.size * c); if (a) for (const [v, j] of novo.values()) for (let k = 0; k < c; k++) out[j * c + k] = a.getComponent(v, k); return new THREE.BufferAttribute(out, c); };
  g.setAttribute('position', pega(position, 3));
  g.setAttribute('normal', pega(normal, 3));
  g.setAttribute('uv', pega(uv, 2));
  const tons = new Uint8Array(novo.size * 4).fill(255);
  for (const [v, j] of novo.values()) ['r', 'g', 'b'].forEach((k, i) => { tons[j * 4 + i] = Math.round(255 * Math.sqrt(Math.min(1, cor[k] * (usaCor && color ? color.getComponent(v, i) : 1)))); });
  g.setAttribute('color', new THREE.BufferAttribute(tons, 4, true));
  if (facetas) g.computeVertexNormals();
  g.setIndex(new THREE.BufferAttribute(indice, 1));
  return g.applyMatrix4(matriz);
}

/** Junta as malhas visíveis por aparência. A cor vai em cada ponto (guardada pela raiz, para os tons escuros). */
function juntar(raiz, valores, sombra) {
  raiz.updateMatrixWorld(true);
  const lotes = new Map();
  raiz.traverseVisible((o) => {
    if (!o.isMesh || o.userData.contorno) return;
    const mats = [].concat(o.material);
    const total = o.geometry.index?.count ?? o.geometry.attributes.position.count;
    for (const { start, count, materialIndex } of mats.length > 1 ? o.geometry.groups : [{ start: 0, count: total, materialIndex: 0 }]) {
      const m = mats[materialIndex];
      const n = Math.min(count, total - start);
      if (!m || n < 3 || (m.transparent && !m.opacity)) continue;
      const k = [m.map?.uuid, m.bumpMap?.uuid, m.normalMap?.uuid, m.side, m.transparent, m.opacity.toFixed(2), m.alphaTest, (m.roughness ?? 1).toFixed(1), (m.metalness ?? 0).toFixed(1), m.emissiveMap ? 0 : m.emissiveIntensity && m.emissive?.getHex()].join();
      if (!lotes.has(k)) lotes.set(k, { m, geos: [] });
      lotes.get(k).geos.push(pedaco(o.geometry, start, n, o.matrixWorld, m.color, m.vertexColors));
    }
  });
  const grupo = new THREE.Group();
  for (const { m, geos } of lotes.values()) {
    const p = { vertexColors: true, map: m.map, bumpMap: m.bumpMap || null, bumpScale: m.bumpScale ?? 1, normalMap: m.normalMap || null, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, depthWrite: m.depthWrite, roughness: m.roughness ?? 1, metalness: Math.min(0.3, m.metalness ?? 0) };
    // Onde encosta na parede de fora, no mesmo plano, a de fora ganha sempre (sem piscar).
    Object.assign(p, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    if (m.transparent) p.envMapIntensity = 0.5; // vidro: ver através conta mais que o reflexo
    if (m.emissiveIntensity && !m.emissiveMap && m.emissive) Object.assign(p, { emissive: m.emissive, emissiveIntensity: Math.min(1, m.emissiveIntensity) });
    const mat = new THREE.MeshStandardMaterial(p);
    aplicarEfeito(mat, 'dentro', 0.45, valores);
    const malha = new THREE.Mesh(mergeGeometries(geos), mat);
    geos.forEach((g) => g.dispose());
    malha.castShadow = sombra && !m.transparent;
    malha.receiveShadow = true;
    grupo.add(malha);
  }
  return grupo;
}

/** Forração de dentro onde a parede é do pacote: mesmo acabamento da face do cômodo. */
function painel({ comodo, lado, de, ate, y }, planta) {
  const pele = planta.rooms.find((r) => r.id === comodo)?.faces?.[lado];
  if (!pele) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(ate[0] - de[0], ate[1] - de[1]), y[1] - y[0], 0.013), createSurfaceMaterial(pele));
  m.position.set((de[0] + ate[0]) / 2, (y[0] + y[1]) / 2, (de[1] + ate[1]) / 2);
  m.rotation.y = Math.atan2(-(ate[1] - de[1]), ate[0] - de[0]);
  uvEmMetros(m);
  return m;
}

/** Solta o rascunho; texturas são do cache comum da casa e ficam. */
function largar(raiz) {
  raiz.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) if (!m.userData.compartilhado) m.dispose(); });
}

/** `plano`: a planta com os móveis (formato de casa.json); quem chama escolhe qual. Cenários de reforma dela não entram. */
export async function montarInterior({ plano, casa, colisao, valores, leve }) {
  const planta = plantaDentro(planParaVista(sanitizePlan(plano)), casa);
  const moveis = moveisDentro(plano.furniture, casa);
  const obra = buildPlan(planta, { contorno: false });
  const fora = ladosDeFora(planta, casa);
  for (const w of obra.wallGroups) if (fora.has(w.key)) w.group.visible = false;
  // Cômodo de teto inclinado com a casca do pacote mostra o próprio telhado por baixo.
  const cobertos = { ...planta, rooms: planta.rooms.filter((r) => !casa.deFora?.includes(r.id) || !r.forro?.sobe) };
  const luzes = buildPlanLights(cobertos);
  luzes.setLevel(0);
  const tetos = buildCeilings(cobertos);
  tetos.visible = true;
  obra.root.add(luzes.group, tetos, ...(casa.paineis || []).map((p) => painel(p, planta)).filter(Boolean));
  await respiro();
  const estrutura = juntar(obra.root, valores, true);
  largar(obra.root);
  await respiro();

  const rascunho = new THREE.Group();
  let desde = performance.now();
  for (const f of moveis) {
    const g = buildRealisticFurniture(f.kind === 'espelho' ? { ...f, color: '' } : f); // a cor pedida pintaria o vidro
    g.position.set(f.x, f.y || 0, f.z);
    g.rotation.y = f.rotY || 0;
    rascunho.add(g);
    if (performance.now() - desde > 12) { await respiro(); desde = performance.now(); }
  }
  await modelosProntos();
  const mobilia = juntar(rascunho, valores, !leve);
  largar(rascunho);

  const grupo = new THREE.Group();
  grupo.add(estrutura, mobilia);
  return {
    grupo, estrutura, mobilia, planta, inicio: walkStart(planta.rooms, planta.spawn), colisao: somarColisao(colisao, casa, planta, moveis),
    soltar() { grupo.removeFromParent(); largar(grupo); },
  };
}