import * as THREE from 'three';
import { getFabricTexture, getWoodTexture } from './materials.js?v=0.3.0';

/**
 * Constrói móveis 3D compostos em escala métrica real (pivô no centro da base, Y-up).
 */
export function buildRealisticFurniture(spec) {
  const w = Math.max(0.15, Number(spec.width) || 1);
  const d = Math.max(0.15, Number(spec.depth) || 0.8);
  const h = Math.max(0.15, Number(spec.height) || 0.75);
  const color = spec.color || '#8fa6bc';
  const kind = spec.kind || 'box';

  const group = new THREE.Group();
  const mainColor = new THREE.Color(color);

  const fabricMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    map: getFabricTexture(color, 3, 3),
    roughness: 0.88,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: getWoodTexture('#b89572', 2, 2),
    roughness: 0.55,
    metalness: 0.04,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x3b424a,
    roughness: 0.35,
    metalness: 0.7,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4f5f6,
    roughness: 0.75,
  });

  function part(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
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
  } else {
    // Bloco paramétrico limpo
    const boxMat = new THREE.MeshStandardMaterial({
      color: mainColor,
      roughness: 0.65,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    mesh.position.set(0, h / 2, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.isPrimaryTint = true;
    group.add(mesh);
  }

  return group;
}
