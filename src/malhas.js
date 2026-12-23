import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

/**
 * Contorno e fusão de malhas. O contorno é um só material para a cena toda (espessura em pixels);
 * cada peça tem uma malha por material e uma de linhas, para ficar leve.
 * A linha não tem cor: só escurece um pouco o que está embaixo (sai no tom do próprio material, de dia e de noite)
 * e some com a distância. Quem separa as formas é a luz (luz-suave.js e refino.js).
 */
export const linhaMat = new LineMaterial({
  linewidth: 1, transparent: true, opacity: 0.3, depthWrite: false,
  blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
});
linhaMat.userData.compartilhado = true;
linhaMat.vertexShader = linhaMat.vertexShader.replace('void main() {', 'varying float vLonge;\nvoid main() {\n  vLonge = -(modelViewMatrix * vec4(position.y < 0.5 ? instanceStart : instanceEnd, 1.0)).z;');
linhaMat.fragmentShader = linhaMat.fragmentShader.replace('void main() {', 'varying float vLonge;\nvoid main() {').replace('float alpha = opacity;', 'float alpha = opacity * (1.0 - 0.85 * smoothstep(3.0, 15.0, vLonge));');

/** Tecido, estofado e tapete não têm quina riscada. */
const macio = (m) => (Array.isArray(m) ? m : [m]).every((x) => x.roughness >= 0.86);

export function ajustarContorno({ noite = false, vista = 'orbit' } = {}) {
  linhaMat.opacity = (vista === 'top' ? 0.75 : vista === 'walk' ? 0.22 : 0.32) * (noite ? 0.7 : 1);
}

/** Linhas a partir de pares de pontos; não seguram clique nem fazem sombra. */
export function linhas(pontos) {
  const g = new LineSegmentsGeometry();
  g.setPositions(pontos);
  const l = new LineSegments2(g, linhaMat);
  l.userData.contorno = true;
  l.raycast = () => {};
  return l;
}

const v = new THREE.Vector3();
/** Acrescenta a `out` as arestas de uma malha, no espaço dado por `matriz`. */
function juntarArestas(out, geo, ang, matriz) {
  const e = new THREE.EdgesGeometry(geo, ang).attributes.position;
  for (let i = 0; e && i < e.count; i++) {
    v.fromBufferAttribute(e, i).applyMatrix4(matriz);
    out.push(v.x, v.y, v.z);
  }
}

/** Arestas (pares de pontos) de um grupo, no espaço do próprio grupo. */
export function arestasDoGrupo(grupo, angulo = 40, filtro = null) {
  grupo.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(grupo.matrixWorld).invert();
  const out = [];
  grupo.traverse((o) => {
    if (!o.isMesh || o.userData.contorno || !o.visible || macio(o.material) || (filtro && !filtro(o))) return;
    juntarArestas(out, o.geometry, angulo, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
  });
  return out;
}

/** Afasta um nada as faces, para a linha não piscar em cima delas. */
export function recuarFaces(grupo) {
  grupo.traverse((o) => {
    if (!o.isMesh || o.userData.contorno) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
    }
  });
}

/** Contorno de um grupo já montado (móveis genéricos, portas, peças fixas). */
export function contornar(grupo, angulo = 40, filtro = null) {
  const pts = arestasDoGrupo(grupo, angulo, filtro);
  recuarFaces(grupo);
  if (pts.length) grupo.add(linhas(pts));
  return grupo;
}

/**
 * Funde o rascunho (muitas malhas) em uma malha por material mais o contorno.
 * `userData.linha` da malha: ângulo do contorno; `userData.arestas`: geometria própria para as linhas.
 */
export function fundir(rascunho, destino = new THREE.Group()) {
  rascunho.updateMatrixWorld(true);
  const porMat = new Map();
  const pts = [];
  rascunho.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld);
    if (!porMat.has(o.material)) porMat.set(o.material, []);
    porMat.get(o.material).push(g);
    if (o.userData.linha && !macio(o.material)) juntarArestas(pts, o.userData.arestas || o.geometry, o.userData.linha, o.matrixWorld);
  });
  for (const [mat, geos] of porMat) {
    const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat);
    m.castShadow = !mat.transparent;
    m.receiveShadow = true;
    m.userData.isPrimaryTint = Boolean(mat.userData.tinta);
    destino.add(m);
  }
  if (pts.length) destino.add(linhas(pts));
  rascunho.traverse((o) => o.geometry?.dispose());
  return destino;
}
