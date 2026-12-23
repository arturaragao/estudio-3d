/**
 * Miniatura de cada móvel, tirada do próprio 3D uma vez e guardada no aparelho. Usa um desenhador à parte,
 * pequeno, sem tocar na cena; só começa quando a imagem aparece na tela, uma por vez.
 */
import * as THREE from 'three';
import { buildRealisticFurniture } from './furniture-factory.js?v=0.17.0';
import { FURNITURE_CATALOG } from './geometry.js?v=0.17.0';

const W = 160, H = 112;
const chave = (id) => `estudio3d_mini:0.17.0:${id}`;
const fila = [];
const prontas = new Map();
let desenhador = null, ocupado = false;

function guardada(id) {
  if (prontas.has(id)) return prontas.get(id);
  try { return localStorage.getItem(chave(id)); } catch { return null; }
}

function cena() {
  if (desenhador) return desenhador;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(W, H);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8078, 2.2));
  const sol = new THREE.DirectionalLight(0xfff2e0, 1.8);
  sol.position.set(2, 4, 3);
  scene.add(sol);
  desenhador = { renderer, scene, camera: new THREE.PerspectiveCamera(28, W / H, 0.01, 50) };
  return desenhador;
}

async function tirar(spec) {
  const grupo = buildRealisticFurniture({ ...spec, id: undefined });
  // Modelos .glb chegam depois: espera o modelo de verdade (ou fica o genérico).
  if (/sofa-capa|rack-sala|mesa-toalha|cadeira-concha/.test(spec.kind)) {
    for (let i = 0; i < 40 && !grupo.userData.realModel; i++) await new Promise((r) => setTimeout(r, 150));
  }
  const { renderer, scene, camera } = cena();
  scene.add(grupo);
  const esfera = new THREE.Box3().setFromObject(grupo).getBoundingSphere(new THREE.Sphere());
  const dist = esfera.radius / Math.sin((camera.fov * Math.PI) / 360) * 0.92;
  camera.position.set(0.62, 0.55, 1).normalize().multiplyScalar(dist).add(esfera.center);
  camera.lookAt(esfera.center);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(grupo);
  return url;
}

async function andar() {
  if (ocupado) return;
  ocupado = true;
  while (fila.length) {
    const id = fila.shift();
    const spec = FURNITURE_CATALOG.find((i) => i.id === id);
    if (!spec || guardada(id)) { pintar(id); continue; }
    try {
      const url = await tirar(spec);
      prontas.set(id, url);
      try { localStorage.setItem(chave(id), url); } catch { /* aparelho cheio: vale só nesta visita */ }
      pintar(id);
    } catch (e) {
      console.warn('Miniatura não saiu', id, e);
    }
    await new Promise((r) => setTimeout(r, 30));
  }
  ocupado = false;
}

function pintar(id) {
  const url = guardada(id);
  if (url) document.querySelectorAll(`img[data-mini="${id}"]`).forEach((img) => { img.src = url; });
}

const visor = new IntersectionObserver((entradas) => {
  for (const e of entradas) {
    if (!e.isIntersecting) continue;
    visor.unobserve(e.target);
    fila.push(e.target.dataset.mini);
  }
  setTimeout(andar, 0);
}, { rootMargin: '200px' });

/** Liga as imagens `img[data-mini]` de dentro de `raiz`. */
export function mostrarMiniaturas(raiz) {
  for (const img of raiz.querySelectorAll('img[data-mini]')) {
    const url = guardada(img.dataset.mini);
    if (url) img.src = url;
    else visor.observe(img);
  }
}
