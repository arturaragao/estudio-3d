import * as THREE from 'three';

/**
 * Constrói uma Sala de Exemplo em escala métrica real (5,20 m x 4,10 m x 2,70 m).
 * Y-up: piso em y = 0.0, teto em y = 2.70.
 * Objetos móveis da demo recebem userData.clippable = true para demonstrar o recorte 3D.
 */
export function buildDemoRoom() {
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

  // Materiais em tons pastéis calmos
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb8,
    roughness: 0.78,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xf1f3f5,
    roughness: 0.9,
    metalness: 0.0,
  });
  const accentWallMat = new THREE.MeshStandardMaterial({
    color: 0xdce6ee,
    roughness: 0.88,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe2f0,
    transparent: true,
    opacity: 0.35,
    roughness: 0.1,
    metalness: 0.05,
  });

  const structuralMeshes = [];
  const clippableMeshes = [];

  function addBox(w, h, d, x, y, z, mat, opts = {}) {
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
    root.add(mesh);
    if (opts.structural) structuralMeshes.push(mesh);
    if (opts.clippable) clippableMeshes.push(mesh);
    return mesh;
  }

  // Piso
  addBox(W, 0.06, D, 0, -0.03, 0, floorMat, {
    structural: true,
    isFloor: true,
    castShadow: false,
    label: 'Piso',
  });

  // Parede Norte (-Z) com janela ampla (1,80 m x 1,30 m)
  // Faixa inferior, superior, esquerda e direita da janela
  addBox(W + WALL_T * 2, 0.95, WALL_T, 0, 0.475, -D / 2 - WALL_T / 2, accentWallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Norte (abaixo janela)',
  });
  addBox(W + WALL_T * 2, 0.45, WALL_T, 0, H - 0.225, -D / 2 - WALL_T / 2, accentWallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Norte (acima janela)',
  });
  addBox(1.7, 1.3, WALL_T, -W / 2 + 0.85 - WALL_T / 2, 0.95 + 0.65, -D / 2 - WALL_T / 2, accentWallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Norte Esq',
  });
  addBox(1.7, 1.3, WALL_T, W / 2 - 0.85 + WALL_T / 2, 0.95 + 0.65, -D / 2 - WALL_T / 2, accentWallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Norte Dir',
  });
  // Vidro e moldura da janela
  addBox(1.8, 1.3, 0.02, 0, 0.95 + 0.65, -D / 2 - WALL_T / 2, glassMat, {
    structural: false,
    castShadow: false,
    receiveShadow: false,
    label: 'Janela',
  });

  // Parede Oeste (-X)
  addBox(WALL_T, H, D, -W / 2 - WALL_T / 2, H / 2, 0, wallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Oeste',
  });

  // Parede Leste (+X) com porta (0,80 m x 2,10 m)
  addBox(WALL_T, H, 2.5, W / 2 + WALL_T / 2, H / 2, -D / 2 + 1.25, wallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Leste',
  });
  addBox(WALL_T, H, 0.8, W / 2 + WALL_T / 2, H / 2, D / 2 - 0.4, wallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Leste',
  });
  addBox(WALL_T, 0.6, 0.8, W / 2 + WALL_T / 2, 2.1 + 0.3, D / 2 - 1.2, wallMat, {
    structural: true,
    isWall: true,
    label: 'Bandeira da Porta',
  });
  // Folha da porta entreaberta (0,80 x 2,10)
  const doorMat = new THREE.MeshStandardMaterial({ color: 0xcab8a3, roughness: 0.6 });
  addBox(0.04, 2.08, 0.8, W / 2 + 0.02, 1.04, D / 2 - 1.2, doorMat, {
    structural: true,
    label: 'Porta (0,80 m)',
  });

  // Parede Sul (+Z) baixa (meia-parede para facilitar visão em órbita)
  addBox(W + WALL_T * 2, 0.45, WALL_T, 0, 0.225, D / 2 + WALL_T / 2, wallMat, {
    structural: true,
    isWall: true,
    label: 'Parede Sul (corte)',
  });

  // Rodapés
  addBox(W, 0.08, 0.02, 0, 0.04, -D / 2 + 0.01, trimMat, { structural: true, castShadow: false });
  addBox(0.02, 0.08, D, -W / 2 + 0.01, 0.04, 0, trimMat, { structural: true, castShadow: false });

  // Móveis reais simulados (podem ser escondidos com a caixa de recorte)
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x8fa6bc, roughness: 0.85 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xb7c9d9, roughness: 0.9 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xb89e82, roughness: 0.65 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d8, roughness: 0.95 });
  const tvMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.35 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x86a889, roughness: 0.8 });

  // Tapete (2,40 x 1,70)
  addBox(2.4, 0.012, 1.7, -0.2, 0.006, 0.1, rugMat, {
    structural: true,
    castShadow: false,
    label: 'Tapete',
  });

  // Sofá existente (2,10 x 0,90 x 0,80) encostado perto da parede Oeste
  addBox(0.9, 0.42, 2.1, -1.95, 0.21, 0.0, sofaMat, { clippable: true, label: 'Sofá (base)' });
  addBox(0.22, 0.78, 2.1, -2.29, 0.39, 0.0, sofaMat, { clippable: true, label: 'Sofá (encosto)' });
  addBox(0.86, 0.56, 0.16, -1.95, 0.28, -0.97, cushionMat, { clippable: true });
  addBox(0.86, 0.56, 0.16, -1.95, 0.28, 0.97, cushionMat, { clippable: true });

  // Mesa de centro (1,10 x 0,60 x 0,38)
  addBox(0.6, 0.04, 1.1, -0.65, 0.36, 0.0, woodMat, { clippable: true, label: 'Mesa de centro' });
  addBox(0.5, 0.34, 0.95, -0.65, 0.17, 0.0, woodMat, { clippable: true });

  // Rack + TV na parede Leste/Norte
  addBox(1.8, 0.48, 0.42, 0.2, 0.24, -1.78, woodMat, { clippable: true, label: 'Rack TV' });
  addBox(1.25, 0.72, 0.05, 0.2, 1.05, -1.92, tvMat, { clippable: true, label: 'TV' });

  // Vaso com planta no canto
  addBox(0.32, 0.38, 0.32, -2.15, 0.19, -1.65, trimMat, { clippable: true, label: 'Vaso' });
  addBox(0.45, 0.55, 0.45, -2.15, 0.64, -1.65, plantMat, { clippable: true, label: 'Planta' });

  return {
    root,
    bounds,
    structuralMeshes,
    clippableMeshes,
    meta: {
      name: 'Sala Exemplo (5,20 × 4,10 m)',
      width: W,
      depth: D,
      height: H,
    },
  };
}
