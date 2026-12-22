import * as THREE from 'three';
import { sampleTerrainHeight } from './geometry.js?v=0.8.1';

/**
 * Constrói a visualização 3D do Sítio (60 × 60 m) com curvas de nível a cada 1 m
 * e malha interativa do platô (mostrando áreas de corte e aterro).
 */
export function buildSiteTerrain(plateau = { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 }) {
  const root = new THREE.Group();
  root.name = 'SitioTerreno';

  const SIZE = 60;
  const SEGS = 60;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEGS, SEGS);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color('#9ab89d'); // sálvia baixo
  const cMid = new THREE.Color('#cfc3a8'); // areia médio
  const cHigh = new THREE.Color('#b4a595'); // pedra alto
  const tmp = new THREE.Color();

  let minH = Infinity;
  let maxH = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const h = sampleTerrainHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
    minH = Math.min(minH, h);
    maxH = Math.max(maxH, h);
  }
  geo.computeVertexNormals();

  const span = Math.max(0.1, maxH - minH);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) - minH) / span;
    if (t < 0.5) tmp.lerpColors(cLow, cMid, t * 2);
    else tmp.lerpColors(cMid, cHigh, (t - 0.5) * 2);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  root.add(terrainMesh);

  // Curvas de nível suaves (grade em Y inteiro)
  const contourGroup = new THREE.Group();
  const contourMat = new THREE.LineBasicMaterial({ color: 0x4e5d6c, transparent: true, opacity: 0.35 });
  const minLevel = Math.ceil(minH);
  const maxLevel = Math.floor(maxH);

  // Desenha segmentos de contorno por célula do grid (marching squares simplificado)
  const step = SIZE / SEGS;
  const half = SIZE / 2;
  const segPts = [];
  for (let lvl = minLevel; lvl <= maxLevel; lvl++) {
    for (let ix = 0; ix < SEGS; ix++) {
      for (let iz = 0; iz < SEGS; iz++) {
        const x0 = -half + ix * step;
        const z0 = -half + iz * step;
        const p = [
          [x0, sampleTerrainHeight(x0, z0), z0],
          [x0 + step, sampleTerrainHeight(x0 + step, z0), z0],
          [x0 + step, sampleTerrainHeight(x0 + step, z0 + step), z0 + step],
          [x0, sampleTerrainHeight(x0, z0 + step), z0 + step],
        ];
        const hits = [];
        for (let e = 0; e < 4; e++) {
          const a = p[e];
          const b = p[(e + 1) % 4];
          if ((a[1] < lvl && b[1] >= lvl) || (b[1] < lvl && a[1] >= lvl)) {
            const t = (lvl - a[1]) / (b[1] - a[1]);
            hits.push(a[0] + t * (b[0] - a[0]), lvl + 0.04, a[2] + t * (b[2] - a[2]));
          }
        }
        if (hits.length === 6) segPts.push(...hits);
      }
    }
  }
  if (segPts.length > 0) {
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(segPts, 3));
    contourGroup.add(new THREE.LineSegments(cGeo, contourMat));
  }
  root.add(contourGroup);

  // Platô visual
  const plateauGroup = new THREE.Group();
  root.add(plateauGroup);

  function updatePlateau(nextPlateau) {
    while (plateauGroup.children.length > 0) {
      const c = plateauGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }

    const { x, z, w, d, elevation } = nextPlateau;
    const pGeo = new THREE.BoxGeometry(w, 0.08, d);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0x7da1b8,
      transparent: true,
      opacity: 0.65,
      roughness: 0.6,
    });
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.position.set(x, elevation, z);
    pMesh.receiveShadow = true;
    plateauGroup.add(pMesh);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(pGeo),
      new THREE.LineBasicMaterial({ color: 0x2c6b9e })
    );
    edges.position.copy(pMesh.position);
    plateauGroup.add(edges);
  }

  updatePlateau(plateau);

  return {
    root,
    terrainMesh,
    updatePlateau,
  };
}
