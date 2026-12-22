import * as THREE from 'three';
import { sampleTerrainHeight } from './geometry.js?v=0.10.1';
import { heightAtLocal, planPointToLocal, toLocal } from './site-pack.js?v=0.10.1';

/**
 * Constrói o Sítio em 3D: terreno com curvas de nível (1 m; 5 m mais fortes) e o platô de corte/aterro.
 * Sem pacote: encosta de exemplo de 60 × 60 m. Com o "pacote do sítio" (ver site-pack.js): a grade real,
 * a foto aérea por cima, o contorno do lote, as construções em volume, os pontos e a planta da casa.
 * extras: { orthoImage (HTMLImageElement/ImageBitmap), planObject (THREE.Object3D da planta) }
 */
export function buildSiteTerrain(plateau = { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 }, pack = null, extras = {}) {
  const root = new THREE.Group();
  root.name = 'SitioTerreno';
  const disposables = [];

  const heightFn = pack ? (x, z) => heightAtLocal(pack, x, z) : sampleTerrainHeight;
  let sizeX = 60;
  let sizeZ = 60;
  let cx = 0;
  let cz = 0;
  if (pack) {
    const nw = toLocal(pack, pack.E0, pack.N0);
    sizeX = pack.cols * pack.step;
    sizeZ = pack.rows * pack.step;
    cx = nw.x + sizeX / 2;
    cz = nw.z + sizeZ / 2;
  }
  const segX = pack ? Math.max(2, Math.min(250, Math.round(sizeX / pack.step))) : 60;
  const segZ = pack ? Math.max(2, Math.min(250, Math.round(sizeZ / pack.step))) : 60;
  const geo = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);
  disposables.push(geo);

  const pos = geo.attributes.position;
  let minH = Infinity;
  let maxH = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const h = heightFn(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
    minH = Math.min(minH, h);
    maxH = Math.max(maxH, h);
  }
  geo.computeVertexNormals();

  let terrainMat;
  if (pack?.ortho && extras.orthoImage) {
    // UV pela extensão da foto (pode ser maior ou menor que a grade).
    const [eMin, nMin, eMax, nMax] = pack.ortho.extent;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const E = pack.cE + pos.getX(i);
      const N = pack.cN - pos.getZ(i);
      uv.setXY(i, (E - eMin) / (eMax - eMin), (N - nMin) / (nMax - nMin));
    }
    uv.needsUpdate = true;
    const tex = new THREE.Texture(extras.orthoImage);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false; // ImageBitmap já vem virado (imageOrientation: 'flipY')
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    disposables.push(tex);
    terrainMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  } else {
    const colors = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color('#9ab89d'); // sálvia baixo
    const cMid = new THREE.Color('#cfc3a8'); // areia médio
    const cHigh = new THREE.Color('#b4a595'); // pedra alto
    const tmp = new THREE.Color();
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
    terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide });
  }
  disposables.push(terrainMat);
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = !pack; // terreno grande: sem sombra própria, fica leve
  terrainMesh.name = 'terreno';
  root.add(terrainMesh);

  // Curvas de nível (marching squares por célula da malha): 1 m fina, 5 m forte.
  const contourGroup = new THREE.Group();
  const fine = [];
  const bold = [];
  const stepX = sizeX / segX;
  const stepZ = sizeZ / segZ;
  const x0g = cx - sizeX / 2;
  const z0g = cz - sizeZ / 2;
  const H = (ix, iz) => pos.getY(iz * (segX + 1) + ix);
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const xa = x0g + ix * stepX;
      const za = z0g + iz * stepZ;
      const p = [
        [xa, H(ix, iz), za],
        [xa + stepX, H(ix + 1, iz), za],
        [xa + stepX, H(ix + 1, iz + 1), za + stepZ],
        [xa, H(ix, iz + 1), za + stepZ],
      ];
      const lo = Math.ceil(Math.min(p[0][1], p[1][1], p[2][1], p[3][1]));
      const hi = Math.floor(Math.max(p[0][1], p[1][1], p[2][1], p[3][1]));
      for (let lvl = lo; lvl <= hi; lvl++) {
        const hits = [];
        for (let e = 0; e < 4; e++) {
          const a = p[e];
          const b = p[(e + 1) % 4];
          if ((a[1] < lvl && b[1] >= lvl) || (b[1] < lvl && a[1] >= lvl)) {
            const t = (lvl - a[1]) / (b[1] - a[1]);
            hits.push(a[0] + t * (b[0] - a[0]), lvl + 0.05, a[2] + t * (b[2] - a[2]));
          }
        }
        if (hits.length >= 6) {
          const absLvl = pack ? Math.round(lvl + pack.baseH) : lvl;
          (absLvl % 5 === 0 ? bold : fine).push(...hits.slice(0, 6));
        }
      }
    }
  }
  for (const [pts, color, opacity] of [[fine, 0x4e5d6c, 0.3], [bold, 0x2f3b47, 0.6]]) {
    if (!pts.length) continue;
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const cMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    disposables.push(cGeo, cMat);
    contourGroup.add(new THREE.LineSegments(cGeo, cMat));
  }
  root.add(contourGroup);

  // Linha sobre o terreno (contorno do lote, construções).
  const drapedLine = (ring, color, lift = 0.25) => {
    const pts = [];
    for (let i = 0; i < ring.length; i++) {
      const a = toLocal(pack, ring[i][0], ring[i][1]);
      const b = toLocal(pack, ring[(i + 1) % ring.length][0], ring[(i + 1) % ring.length][1]);
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        pts.push(new THREE.Vector3(x, heightFn(x, z) + lift, z));
      }
    }
    pts.push(pts[0].clone());
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color });
    disposables.push(g, m);
    return new THREE.Line(g, m);
  };

  const labels = [];
  if (pack?.lot) root.add(drapedLine(pack.lot, 0xf2b84b, 0.35));

  if (pack) {
    for (const b of pack.buildings) {
      const shape = new THREE.Shape(b.ring.map(([E, N]) => {
        const l = toLocal(pack, E, N);
        return new THREE.Vector2(l.x, -l.z);
      }));
      const cxB = b.ring.reduce((s, p) => s + p[0], 0) / b.ring.length;
      const cnB = b.ring.reduce((s, p) => s + p[1], 0) / b.ring.length;
      const c = toLocal(pack, cxB, cnB);
      const base = heightFn(c.x, c.z);
      const hgt = b.height && b.height > 0 ? b.height : 3;
      const g = new THREE.ExtrudeGeometry(shape, { depth: hgt, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      const m = new THREE.MeshStandardMaterial({ color: 0xe9e2d6, transparent: true, opacity: 0.45, roughness: 0.8 });
      disposables.push(g, m);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.y = base;
      mesh.name = `construcao-${b.name}`;
      mesh.userData.label = b.name;
      root.add(mesh);
    }
    for (const p of pack.points) {
      const l = toLocal(pack, p.E, p.N);
      const y = heightFn(l.x, l.z);
      const g = new THREE.CylinderGeometry(0.18, 0.18, 2.2, 10);
      const m = new THREE.MeshStandardMaterial({ color: 0x3d7fbf, roughness: 0.5 });
      disposables.push(g, m);
      const pin = new THREE.Mesh(g, m);
      pin.position.set(l.x, y + 1.1, l.z);
      pin.userData.label = p.name;
      root.add(pin);
      labels.push({ name: p.name, x: l.x, y: y + 2.4, z: l.z });
    }
  }

  // Planta da casa assentada no terreno (origem + giro do pacote).
  if (pack?.plan && extras.planObject && pack.plan.origin.length === 2) {
    const o = planPointToLocal(pack, pack.plan.origin, pack.plan.rotationDeg, 0, 0);
    const holder = new THREE.Group();
    holder.name = 'casa-no-terreno';
    // Assenta no ponto mais alto do terreno sob a planta, para o piso não ficar enterrado.
    const box = new THREE.Box3().setFromObject(extras.planObject);
    let base = heightFn(o.x, o.z);
    for (let px = box.min.x; px <= box.max.x; px += 1) {
      for (let pz = box.min.z; pz <= box.max.z; pz += 1) {
        const l = planPointToLocal(pack, pack.plan.origin, pack.plan.rotationDeg, px, pz);
        base = Math.max(base, heightFn(l.x, l.z));
      }
    }
    holder.position.set(o.x, base + 0.05, o.z);
    holder.rotation.y = -(pack.plan.rotationDeg * Math.PI) / 180;
    holder.add(extras.planObject);
    root.add(holder);
  }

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
    const pMat = new THREE.MeshStandardMaterial({ color: 0x7da1b8, transparent: true, opacity: 0.65, roughness: 0.6 });
    const pMesh = new THREE.Mesh(pGeo, pMat);
    pMesh.position.set(x, elevation, z);
    pMesh.receiveShadow = true;
    plateauGroup.add(pMesh);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(pGeo), new THREE.LineBasicMaterial({ color: 0x2c6b9e }));
    edges.position.copy(pMesh.position);
    plateauGroup.add(edges);
  }

  updatePlateau(plateau);

  return {
    root,
    terrainMesh,
    heightFn,
    labels,
    bounds: { minX: cx - sizeX / 2, maxX: cx + sizeX / 2, minZ: cz - sizeZ / 2, maxZ: cz + sizeZ / 2, minH, maxH },
    updatePlateau,
    dispose() {
      for (const d of disposables) d.dispose?.();
      plateauGroup.children.forEach((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); });
    },
  };
}
