import * as THREE from 'three';
import { sampleTerrainHeight } from './geometry.js?v=0.23.2';
import { heightAtLocal, planPointToLocal, toLocal } from './site-pack.js?v=0.23.2';

/**
 * Constrói o Sítio em 3D: terreno com curvas de nível (1 m; 5 m mais fortes) e o platô de corte/aterro.
 * Sem pacote: encosta de exemplo de 60 × 60 m. Com o "pacote do sítio" (ver site-pack.js): a grade real,
 * a foto aérea por cima, o contorno do lote, as construções em volume, os pontos e a planta da casa.
 * extras: { orthoImage (HTMLImageElement/ImageBitmap), planObject (THREE.Object3D da planta) }
 * Visual (v0.11): céu em cúpula, névoa (o motor aplica `fog` à cena no Modo Sítio), borda da grade em degradê,
 * foto com leve ajuste de saturação/contraste e contorno do lote fino e tracejado (setLotVisible).
 */
const SKY_TOP = '#9cc1e2';
const SKY_HORIZON = '#e3ebf0';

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

  // Céu, névoa e borda: a grade some em degradê na cor do horizonte, sem corte seco.
  const span = Math.max(sizeX, sizeZ);
  const horizonte = new THREE.Color(SKY_HORIZON);
  const fog = new THREE.Fog(horizonte.clone(), span * 0.9, span * 3.2);
  const uniforms = {
    uFadeBox: { value: new THREE.Vector4(cx - sizeX / 2, cz - sizeZ / 2, cx + sizeX / 2, cz + sizeZ / 2) },
    uFadeW: { value: Math.max(6, Math.min(sizeX, sizeZ) * 0.1) },
    uHorizon: { value: (() => { const c = horizonte.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace); return new THREE.Vector3(c.r, c.g, c.b); })() },
    uSat: { value: pack?.ortho && extras.orthoImage ? 1.12 : 1 },
    uContrast: { value: pack?.ortho && extras.orthoImage ? 1.06 : 1 },
  };
  terrainMat.customProgramCacheKey = () => 'terreno-sitio';
  terrainMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform vec4 uFadeBox;\nuniform float uFadeW;\nuniform vec3 uHorizon;\nuniform float uSat;\nuniform float uContrast;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uSat);
          c = max(vec3(0.0), mix(vec3(0.18), c, uContrast));
          diffuseColor.rgb = c;
        }`)
      .replace('#include <fog_fragment>', `{
          float dB = min(min(vWPos.x - uFadeBox.x, uFadeBox.z - vWPos.x), min(vWPos.z - uFadeBox.y, uFadeBox.w - vWPos.z));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHorizon, 1.0 - smoothstep(0.0, uFadeW, dB));
        }
        #include <fog_fragment>`);
  };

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
  const comFoto = Boolean(pack?.ortho && extras.orthoImage);
  for (const [pts, color, opacity] of [[fine, 0x4e5d6c, comFoto ? 0.14 : 0.3], [bold, 0x2f3b47, comFoto ? 0.32 : 0.6]]) {
    if (!pts.length) continue;
    const cGeo = new THREE.BufferGeometry();
    cGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const cMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    disposables.push(cGeo, cMat);
    contourGroup.add(new THREE.LineSegments(cGeo, cMat));
  }
  root.add(contourGroup);

  // Linha sobre o terreno (contorno do lote, construções).
  const drapedLine = (ring, color, lift = 0.25, dashed = false) => {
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
    const m = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 1.4, gapSize: 0.9, transparent: true, opacity: 0.8 })
      : new THREE.LineBasicMaterial({ color });
    disposables.push(g, m);
    const line = new THREE.Line(g, m);
    if (dashed) line.computeLineDistances();
    return line;
  };

  const labels = [];
  // Contorno do lote: linha fina, tracejada e clara (dá para esconder pelo painel).
  let lotLine = null;
  if (pack?.lot) {
    lotLine = drapedLine(pack.lot, 0xf7f4ec, 0.3, true);
    lotLine.name = 'contorno-lote';
    lotLine.renderOrder = 50;
    root.add(lotLine);
  }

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
      const g = new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8);
      const m = new THREE.MeshStandardMaterial({ color: 0x6f8fa8, roughness: 0.6 });
      disposables.push(g, m);
      const pin = new THREE.Mesh(g, m);
      pin.position.set(l.x, y + 0.8, l.z);
      pin.userData.label = p.name;
      root.add(pin);
      labels.push({ name: p.name, x: l.x, y: y + 1.9, z: l.z });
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

  // Cúpula do céu (degradê azul claro -> horizonte). Sem névoa e sem tone mapping, para casar com a cor da névoa.
  const skyR = span * 2.6;
  const skyGeo = new THREE.SphereGeometry(skyR, 32, 16);
  const skyCol = new Float32Array(skyGeo.attributes.position.count * 3);
  const cTopo = new THREE.Color(SKY_TOP);
  const tmpC = new THREE.Color();
  for (let i = 0; i < skyGeo.attributes.position.count; i++) {
    const t = Math.max(0, skyGeo.attributes.position.getY(i) / skyR);
    tmpC.lerpColors(horizonte, cTopo, Math.pow(t, 0.6));
    skyCol.set([tmpC.r, tmpC.g, tmpC.b], i * 3);
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyCol, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
  disposables.push(skyGeo, skyMat);
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'ceu';
  sky.position.set(cx, minH - 2, cz);
  sky.renderOrder = -10;
  sky.raycast = () => {};
  root.add(sky);

  // Platô visual
  const plateauGroup = new THREE.Group();
  plateauGroup.name = 'plato';
  plateauGroup.visible = false; // o dono não usa o platô (29/12/2026): fica guardado, sem aparecer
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
    fog,
    setLotVisible(v) {
      if (lotLine) lotLine.visible = Boolean(v);
    },
    dispose() {
      for (const d of disposables) d.dispose?.();
      plateauGroup.children.forEach((c) => { c.geometry?.dispose?.(); c.material?.dispose?.(); });
    },
  };
}
