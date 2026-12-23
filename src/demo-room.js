import * as THREE from 'three';
import { buildRealisticFurniture } from './furniture-factory.js?v=0.14.0';
import { FLOOR_FINISHES, WALL_FINISHES } from './geometry.js?v=0.14.0';
import { createFloorMaterial, getFabricTexture, getWoodTexture } from './materials.js?v=0.14.0';

/**
 * Sala de Exemplo em escala métrica real (5,20 m x 4,10 m x 2,70 m) com acabamentos PBR,
 * 4 paredes completas preparadas para Auto-Cutaway, arco da porta e móveis realistas.
 */
export function buildDemoRoom(wallFinishId = 'nevoa', floorFinishId = 'wood-light') {
  const root = new THREE.Group();
  root.name = 'SalaExemplo';

  const W = 5.2;
  const D = 4.1;
  const H = 2.7;
  const WALL_T = 0.14;

  const bounds = {
    minX: -W / 2,
    maxX: W / 2,
    minY: 0,
    maxY: H,
    minZ: -D / 2,
    maxZ: D / 2,
  };

  const wallFinish = WALL_FINISHES.find((f) => f.id === wallFinishId) || WALL_FINISHES[1];
  const floorFinish = FLOOR_FINISHES.find((f) => f.id === floorFinishId) || FLOOR_FINISHES[0];

  let floorMat = createFloorMaterial(floorFinish);
  const wallMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(wallFinish.color),
    roughness: 0.9,
    metalness: 0.0,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe2f0,
    transparent: true,
    opacity: 0.3,
    roughness: 0.08,
    metalness: 0.05,
  });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    map: getWoodTexture('#9b7a59', 2, 2),
    roughness: 0.55,
  });
  const curtainMat = new THREE.MeshStandardMaterial({
    map: getFabricTexture('#f4f2ed', 2, 4),
    roughness: 0.95,
  });

  const structuralMeshes = [];
  const clippableMeshes = [];

  function addBox(parent, w, h, d, x, y, z, mat, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.userData = {
      isStructural: opts.structural ?? false,
      isFloor: opts.isFloor ?? false,
      isWall: opts.isWall ?? false,
      clippable: opts.clippable ?? false,
      label: opts.label || '',
    };
    parent.add(mesh);
    if (opts.structural) structuralMeshes.push(mesh);
    if (opts.clippable) clippableMeshes.push(mesh);
    return mesh;
  }

  // Piso
  const floorMesh = addBox(root, W, 0.06, D, 0, -0.03, 0, floorMat, {
    structural: true,
    isFloor: true,
    castShadow: false,
    label: 'Piso',
  });

  // 4 grupos de parede para Auto-Cutaway (normal aponta PARA DENTRO do cômodo)
  const wallGroups = [
    { key: 'north', group: new THREE.Group(), normal: new THREE.Vector3(0, 0, 1) },
    { key: 'south', group: new THREE.Group(), normal: new THREE.Vector3(0, 0, -1) },
    { key: 'west', group: new THREE.Group(), normal: new THREE.Vector3(1, 0, 0) },
    { key: 'east', group: new THREE.Group(), normal: new THREE.Vector3(-1, 0, 0) },
  ];
  const byKey = Object.fromEntries(wallGroups.map((wg) => [wg.key, wg.group]));
  wallGroups.forEach((wg) => root.add(wg.group));

  // Parede Norte (-Z) com janela ampla (1,80 m x 1,30 m) + esquadria + cortinas
  const gN = byKey.north;
  addBox(gN, W + WALL_T * 2, 0.95, WALL_T, 0, 0.475, -D / 2 - WALL_T / 2, wallMat, { structural: true, isWall: true });
  addBox(gN, W + WALL_T * 2, 0.45, WALL_T, 0, H - 0.225, -D / 2 - WALL_T / 2, wallMat, { structural: true, isWall: true });
  addBox(gN, 1.7, 1.3, WALL_T, -W / 2 + 0.85 - WALL_T / 2, 1.6, -D / 2 - WALL_T / 2, wallMat, { structural: true, isWall: true });
  addBox(gN, 1.7, 1.3, WALL_T, W / 2 - 0.85 + WALL_T / 2, 1.6, -D / 2 - WALL_T / 2, wallMat, { structural: true, isWall: true });
  addBox(gN, 1.8, 1.3, 0.02, 0, 1.6, -D / 2 - WALL_T / 2, glassMat, { castShadow: false, receiveShadow: false });
  // Peitoril + esquadria + cortinas
  addBox(gN, 1.86, 0.04, 0.2, 0, 0.95, -D / 2 - 0.03, trimMat, { structural: true });
  addBox(gN, 0.04, 1.3, 0.04, 0, 1.6, -D / 2 - WALL_T / 2, trimMat, { castShadow: false });
  addBox(gN, 0.38, 2.35, 0.08, -1.05, 1.25, -D / 2 + 0.06, curtainMat, { castShadow: true });
  addBox(gN, 0.38, 2.35, 0.08, 1.05, 1.25, -D / 2 + 0.06, curtainMat, { castShadow: true });
  addBox(gN, W, 0.09, 0.02, 0, 0.045, -D / 2 + 0.01, trimMat, { structural: true, castShadow: false });

  // Parede Sul (+Z) completa (o Auto-Cutaway rebaixa automaticamente quando a câmera olha de frente)
  const gS = byKey.south;
  addBox(gS, W + WALL_T * 2, H, WALL_T, 0, H / 2, D / 2 + WALL_T / 2, wallMat, { structural: true, isWall: true });
  addBox(gS, W, 0.09, 0.02, 0, 0.045, D / 2 - 0.01, trimMat, { structural: true, castShadow: false });

  // Parede Oeste (-X) com quadro minimalista
  const gW = byKey.west;
  addBox(gW, WALL_T, H, D, -W / 2 - WALL_T / 2, H / 2, 0, wallMat, { structural: true, isWall: true });
  addBox(gW, 0.02, 0.09, D, -W / 2 + 0.01, 0.045, 0, trimMat, { structural: true, castShadow: false });
  addBox(gW, 0.03, 0.72, 1.05, -W / 2 + 0.02, 1.55, 0, woodDarkMat, { castShadow: true });
  addBox(gW, 0.035, 0.62, 0.95, -W / 2 + 0.022, 1.55, 0, curtainMat, { castShadow: false });

  // Parede Leste (+X) com porta (0,80 m x 2,10 m) e batente
  const gE = byKey.east;
  addBox(gE, WALL_T, H, 2.5, W / 2 + WALL_T / 2, H / 2, -D / 2 + 1.25, wallMat, { structural: true, isWall: true });
  addBox(gE, WALL_T, H, 0.8, W / 2 + WALL_T / 2, H / 2, D / 2 - 0.4, wallMat, { structural: true, isWall: true });
  addBox(gE, WALL_T, 0.6, 0.8, W / 2 + WALL_T / 2, 2.4, D / 2 - 1.2, wallMat, { structural: true, isWall: true });
  addBox(gE, 0.04, 2.08, 0.8, W / 2 + 0.02, 1.04, D / 2 - 1.2, woodDarkMat, { structural: true, label: 'Porta (0,80 m)' });
  addBox(gE, 0.02, 0.09, 2.48, W / 2 - 0.01, 0.045, -D / 2 + 1.24, trimMat, { structural: true, castShadow: false });

  // Arco de abertura da porta no piso (indica zona livre para ergonomia)
  const doorHinge = { x: W / 2, z: D / 2 - 0.8 };
  const doorSwing = { x: doorHinge.x, z: doorHinge.z, radius: 0.85 };
  const arcPts = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * (Math.PI / 2);
    arcPts.push(new THREE.Vector3(doorHinge.x - Math.sin(a) * 0.8, 0.008, doorHinge.z - Math.cos(a) * 0.8));
  }
  const arcLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arcPts),
    new THREE.LineBasicMaterial({ color: 0x7da1b8, transparent: true, opacity: 0.55 })
  );
  root.add(arcLine);

  // Tapete central em tecido
  const rugMat = new THREE.MeshStandardMaterial({
    map: getFabricTexture('#e6e1d8', 4, 3),
    roughness: 0.96,
  });
  addBox(root, 2.5, 0.012, 1.8, -0.25, 0.006, 0.05, rugMat, {
    structural: true,
    castShadow: false,
    label: 'Tapete',
  });

  // Móveis reais existentes na sala (podem ser escondidos com a Caixa de Recorte)
  function addClippableGroup(grp, x, z, rotY = 0) {
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    grp.traverse((node) => {
      if (node.isMesh) {
        node.userData.clippable = true;
        clippableMeshes.push(node);
      }
    });
    root.add(grp);
  }

  const realSofa = buildRealisticFurniture({ kind: 'sofa-3', width: 2.1, depth: 0.9, height: 0.85, color: '#8fa6bc' });
  addClippableGroup(realSofa, -1.95, 0, Math.PI / 2);

  const realTable = buildRealisticFurniture({ kind: 'mesa-centro', width: 1.1, depth: 0.6, height: 0.38, color: '#bfa68a' });
  addClippableGroup(realTable, -0.65, 0, Math.PI / 2);

  const realLamp = buildRealisticFurniture({ kind: 'luminaria', width: 0.4, depth: 0.4, height: 1.65, color: '#e6dfd3' });
  addClippableGroup(realLamp, -2.15, 1.5, 0);

  // Rack + TV
  const rackGroup = new THREE.Group();
  const tvMat = new THREE.MeshStandardMaterial({ color: 0x22272d, roughness: 0.25, metalness: 0.2 });
  addBox(rackGroup, 1.8, 0.46, 0.42, 0, 0.23, 0, woodDarkMat, { clippable: true });
  addBox(rackGroup, 1.28, 0.72, 0.04, 0, 1.02, -0.14, tvMat, { clippable: true });
  rackGroup.position.set(0.25, 0, -1.78);
  root.add(rackGroup);

  // Planta ornamental orgânica no canto
  const plantGroup = new THREE.Group();
  addBox(plantGroup, 0.34, 0.38, 0.34, 0, 0.19, 0, trimMat, { clippable: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x7fa382, roughness: 0.82 });
  for (const [lx, ly, lz, r] of [
    [0, 0.58, 0, 0.22],
    [-0.1, 0.72, 0.08, 0.16],
    [0.12, 0.68, -0.06, 0.17],
  ]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), leafMat);
    leaf.position.set(lx, ly, lz);
    leaf.castShadow = true;
    leaf.userData.clippable = true;
    clippableMeshes.push(leaf);
    plantGroup.add(leaf);
  }
  plantGroup.position.set(-2.15, 0, -1.65);
  root.add(plantGroup);

  function applyFinishes(nextWallId, nextFloorId) {
    const wf = WALL_FINISHES.find((f) => f.id === nextWallId);
    if (wf) wallMat.color.set(wf.color);

    const ff = FLOOR_FINISHES.find((f) => f.id === nextFloorId);
    if (ff) {
      const nextFloorMat = createFloorMaterial(ff);
      floorMesh.material = nextFloorMat;
      floorMat.dispose();
      floorMat = nextFloorMat;
    }
  }

  return {
    root,
    bounds,
    wallGroups,
    doorSwing,
    structuralMeshes,
    clippableMeshes,
    applyFinishes,
    meta: {
      name: 'Sala Exemplo (5,20 × 4,10 m)',
      width: W,
      depth: D,
      height: H,
    },
  };
}
