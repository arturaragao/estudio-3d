/**
 * Apartamento como saía de fábrica até a 0.14.0. Serve só para reconhecer, num projeto salvo,
 * o que a pessoa não mexeu (isso pode ser atualizado) e o que ela mudou (isso fica como está).
 */
export const APTO_014 = {
  rooms: [
    { id: 'cozinha', name: 'Cozinha', x: 5.33, z: 0, w: 4.33, d: 2.0, wall: 'neve', floor: 'wood-light' },
    { id: 'jantar', name: 'Sala de jantar', x: 5.33, z: 2.0, w: 4.33, d: 2.11, wall: 'neve', floor: 'wood-light' },
    { id: 'estar', name: 'Sala de estar', x: 6.4, z: 4.11, w: 3.26, d: 1.89, wall: 'neve', floor: 'wood-light' },
    { id: 'sacada', name: 'Sacada', x: 6.4, z: 6.0, w: 3.26, d: 1.4, wall: 'marinho', floor: 'wood-light' },
  ],
  openings: [
    { id: 'porta-entrada', kind: 'porta', x: 9.05, z: 0, width: 0.8, height: 2.1, into: 'cozinha' },
    { id: 'vao-servico-cozinha', kind: 'vao', x: 5.33, z: 0.45, width: 0.8, height: 2.1 },
    { id: 'vao-cozinha-jantar', kind: 'vao', x: 7.495, z: 2.0, width: 4.33, height: 2.7 },
    { id: 'vao-jantar-estar', kind: 'vao', x: 8.03, z: 4.11, width: 3.26, height: 2.7 },
    { id: 'porta-sacada', kind: 'porta-vidro', x: 7.75, z: 6.0, width: 1.5, height: 2.3 },
    { id: 'jan-sacada', kind: 'janela', x: 8.03, z: 7.4, width: 3.0, height: 1.4, sill: 1.0 },
  ],
  fixtures: ['balcao-cozinha', 'tampo-cozinha', 'aereo-cozinha', 'torre-forno', 'geladeira', 'painel-tv'],
  furniture: [
    { name: 'Armário alto (vassoureiro)', kind: 'armario', width: 0.45, depth: 0.5, height: 2.2, x: 3.79, z: 1.33, rotY: Math.PI, color: '#8a6a52', status: 'keep' },
    { name: 'Tapete da cozinha', kind: 'tapete', width: 0.6, depth: 1.8, height: 0.01, x: 6.35, z: 1.02, rotY: Math.PI / 2, color: '#a9adb2', status: 'keep' },
    { name: 'Mesa de jantar', kind: 'mesa-toalha', width: 1.47, depth: 0.87, height: 0.76, x: 7.9, z: 3.0, rotY: 0, color: '#ece6da', status: 'keep' },
    { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 7.55, z: 2.38, rotY: 0, color: '#e4decf', status: 'keep' },
    { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 8.25, z: 2.38, rotY: 0, color: '#e4decf', status: 'keep' },
    { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 7.55, z: 3.62, rotY: Math.PI, color: '#e4decf', status: 'keep' },
    { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 8.25, z: 3.62, rotY: Math.PI, color: '#e4decf', status: 'keep' },
    { name: 'Espelho grande', kind: 'espelho', width: 1.2, depth: 0.02, height: 1.5, x: 9.59, z: 2.97, rotY: -Math.PI / 2, color: '#d6dde3', status: 'keep', elevation: 0.7 },
    { name: 'Carrinho sapateira', kind: 'carrinho', width: 0.75, depth: 0.38, height: 0.65, x: 9.41, z: 2.97, rotY: -Math.PI / 2, color: '#3a3d42', status: 'keep' },
    { name: 'Arranhador dos gatos', kind: 'box', width: 0.5, depth: 0.5, height: 1.05, x: 9.32, z: 2.33, rotY: 0, color: '#7d7f82', status: 'keep' },
    { name: 'Ventilador de coluna', kind: 'ventilador', width: 0.42, depth: 0.42, height: 1.25, x: 6.0, z: 3.8, rotY: 0, color: '#3a3d42', status: 'keep' },
    { name: 'Sofá com capa e manta', kind: 'sofa-capa', width: 2.2, depth: 0.95, height: 0.9, x: 9.125, z: 4.85, rotY: -Math.PI / 2, color: '#aebccd', status: 'keep' },
    { name: 'Rack branco', kind: 'rack-nicho', width: 2.0, depth: 0.4, height: 0.4, x: 6.72, z: 5.0, rotY: Math.PI / 2, color: '#efeeeb', status: 'keep' },
    { name: 'TV da sala', kind: 'tv', width: 1.12, depth: 0.06, height: 0.65, x: 6.53, z: 5.0, rotY: Math.PI / 2, color: '#2b2e33', status: 'keep', elevation: 1.05 },
    { name: 'Ar-condicionado da sala', kind: 'box', width: 0.85, depth: 0.22, height: 0.28, x: 6.6, z: 5.0, rotY: Math.PI / 2, color: '#f4f4f2', status: 'keep', elevation: 2.25 },
    { name: 'Cortina da sacada', kind: 'cortina', width: 2.1, depth: 0.1, height: 2.4, x: 7.6, z: 5.88, rotY: Math.PI, color: '#e9e6e1', status: 'keep' },
    { name: 'Mesa lateral', kind: 'mesa-centro', width: 0.4, depth: 0.4, height: 0.55, x: 9.38, z: 3.545, rotY: 0, color: '#a07c5b', status: 'keep' },
    { name: 'Árvore de Natal', kind: 'arvore-natal', width: 0.35, depth: 0.35, height: 0.6, x: 9.38, z: 3.545, rotY: 0, color: '#ecd174', status: 'keep', elevation: 0.55 },
    { name: 'Planta de chão', kind: 'planta', width: 0.45, depth: 0.45, height: 0.65, x: 8.95, z: 3.45, rotY: 0, color: '#d9cbbb', status: 'keep' },
    { name: 'Planta do painel', kind: 'planta', width: 0.3, depth: 0.25, height: 0.6, x: 6.6, z: 5.75, rotY: Math.PI / 2, color: '#e6dccf', status: 'keep', elevation: 1.85 },
    { name: 'Cadeira giratória', kind: 'cadeira', width: 0.55, depth: 0.55, height: 0.9, x: 9.2, z: 6.85, rotY: -Math.PI / 2, color: '#3c3f44', status: 'keep' },
    { name: 'Condensadora do ar', kind: 'box', width: 0.8, depth: 0.32, height: 0.55, x: 6.62, z: 6.7, rotY: Math.PI / 2, color: '#eef0f1', status: 'keep', elevation: 1.9 },
    { name: 'Caixa de areia', kind: 'box', width: 0.55, depth: 0.42, height: 0.25, x: 6.78, z: 7.05, rotY: 0, color: '#9a9ea3', status: 'keep' },
    { name: 'Tapete da sacada', kind: 'tapete', width: 0.6, depth: 0.9, height: 0.01, x: 7.8, z: 7.0, rotY: 0, color: '#bdb7ad', status: 'keep' },
    { name: 'Quadro de fotos', kind: 'quadro', width: 1.0, depth: 0.03, height: 0.65, x: 4.85, z: 4.04, rotY: Math.PI, color: '#2b2b2d', status: 'keep', elevation: 1.3 },
    { name: 'Passadeira do corredor', kind: 'tapete', width: 0.6, depth: 1.4, height: 0.01, x: 4.49, z: 3.59, rotY: Math.PI / 2, color: '#d3ccc0', status: 'keep' },
    { name: 'Espelho do banheiro social', kind: 'espelho', width: 0.8, depth: 0.02, height: 1.15, x: 4.6, z: 1.73, rotY: 0, color: '#d6dde3', status: 'keep', elevation: 1.0 },
    { name: 'Tapete do box', kind: 'tapete', width: 0.45, depth: 0.65, height: 0.01, x: 3.2, z: 2.6, rotY: 0, color: '#2f3135', status: 'keep' },
    { name: 'Espelho da suíte', kind: 'espelho', width: 0.8, depth: 0.02, height: 1.15, x: 1.95, z: 1.73, rotY: 0, color: '#d6dde3', status: 'keep', elevation: 1.0 },
    { name: 'Guarda-roupa 4 portas', kind: 'guarda-roupa', width: 2.1, depth: 0.58, height: 2.4, x: 6.05, z: 5.25, rotY: -Math.PI / 2, color: '#ece6dc', status: 'keep' },
    { name: 'Cama de solteiro', kind: 'cama-solteiro', width: 0.95, depth: 1.95, height: 0.9, x: 4.69, z: 6.76, rotY: Math.PI / 2, color: '#9fb3c8', status: 'keep' },
    { name: 'Criado-mudo', kind: 'criado', width: 0.55, depth: 0.55, height: 0.75, x: 3.99, z: 6.0, rotY: Math.PI / 2, color: '#dccfbe', status: 'keep' },
    { name: 'TV do quarto', kind: 'tv', width: 0.85, depth: 0.05, height: 0.5, x: 3.74, z: 4.95, rotY: Math.PI / 2, color: '#2b2e33', status: 'keep', elevation: 1.2 },
    { name: 'Painel de folhagem', kind: 'quadro', width: 0.55, depth: 0.05, height: 0.55, x: 6.33, z: 6.6, rotY: -Math.PI / 2, color: '#7aa36f', status: 'keep', elevation: 1.3 },
    { name: 'Quadro pequeno', kind: 'quadro', width: 0.25, depth: 0.02, height: 0.35, x: 3.72, z: 6.45, rotY: Math.PI / 2, color: '#5a5550', status: 'keep', elevation: 1.45 },
    { name: 'Cama box casal', kind: 'cama-casal', width: 1.45, depth: 1.95, height: 0.55, x: 2.21, z: 5.37, rotY: Math.PI, color: '#e9c7d6', status: 'keep' },
    { name: 'Prateleira da cabeceira', kind: 'box', width: 1.15, depth: 0.2, height: 0.04, x: 2.21, z: 6.23, rotY: Math.PI, color: '#f4f4f2', status: 'keep', elevation: 1.3 },
    { name: 'Guarda-roupa de correr', kind: 'guarda-roupa', width: 2.2, depth: 0.6, height: 2.4, x: 3.29, z: 5.05, rotY: -Math.PI / 2, color: '#d9c6ad', status: 'keep' },
    { name: 'Mesa do frigobar', kind: 'box', width: 0.52, depth: 0.5, height: 0.5, x: 0.36, z: 3.43, rotY: 0, color: '#f4f4f2', status: 'keep' },
    { name: 'Frigobar', kind: 'box', width: 0.48, depth: 0.48, height: 0.5, x: 0.36, z: 3.43, rotY: 0, color: '#fbfbfa', status: 'keep', elevation: 0.5 },
    { name: 'Cortina da suíte', kind: 'cortina', width: 1.8, depth: 0.1, height: 2.4, x: 0.12, z: 4.62, rotY: Math.PI / 2, color: '#d9d2c5', status: 'keep' },
  ],
};

/** O que cada peça (pela ordem de APTO_014.furniture) tinha de diferente nas versões 0.6 a 0.8. */
export const ANTES_014 = {
  2: [{ kind: 'mesa-6', width: 1.4, depth: 0.8, color: '#d8c7ad' }],
  3: [{ kind: 'cadeira', width: 0.54, depth: 0.54, height: 0.8, z: 2.32, color: '#e8dfcf' }],
  4: [{ kind: 'cadeira', width: 0.54, depth: 0.54, height: 0.8, z: 2.32, color: '#e8dfcf' }],
  5: [{ kind: 'cadeira', width: 0.54, depth: 0.54, height: 0.8, z: 3.68, color: '#e8dfcf' }],
  6: [{ kind: 'cadeira', width: 0.54, depth: 0.54, height: 0.8, z: 3.68, color: '#e8dfcf' }],
  7: [{ height: 1.65, elevation: 0.55 }],
  9: [{ x: 9.35 }],
  11: [{ name: 'Sofá retrátil', kind: 'sofa-3', z: 4.92, color: '#b9c9d8' }, { name: 'Sofá retrátil', kind: 'sofa-3', color: '#b9c9d8' }],
  12: [{ kind: 'rack', color: '#f1f0ec' }],
  15: [{ x: 7.75 }],
  16: [{ z: 3.6 }],
  17: [{ z: 3.6 }],
  18: [{ z: 3.55 }],
  40: [{ z: 4.48 }],
};

/** Esboço das versões 0.4 e 0.5: seis peças genéricas. `vira`: peça de hoje que entra no lugar; `so`: medida que só ele tinha. */
export const ESBOCO = [
  { nomes: ['Sofá retrátil', 'Sofá com capa e manta'], x: 9.1, z: 4.95, rotY: -1.571, vira: 'Sofá com capa e almofadas' },
  { nomes: ['Rack branco'], x: 6.72, z: 5.05, rotY: 1.571, vira: 'Rack branco' },
  { nomes: ['Mesa de jantar'], x: 7.9, z: 3.0, rotY: 0, vira: 'Mesa de jantar' },
  { nomes: ['Cama casal'], x: 1.9, z: 5.3, rotY: 0, vira: 'Cama box casal', so: [1.58, 1.98] },
  { nomes: ['Guarda-roupa'], x: 1.5, z: 3.45, rotY: 0, vira: 'Guarda-roupa de correr', so: [2.2, 0.6] },
  { nomes: ['Escrivaninha'], x: 5.0, z: 6.9, rotY: 0, vira: null, so: [1.2, 0.6] },
];

/** Primeiro esboço (0.3), com outra planta: só é trocado se nada tiver sido mexido. */
export const PLANTA_03 = {
  rooms: [["sacada", 0, 0, 3.4, 1.3], ["tv", 0, 1.3, 3.4, 3.5], ["jantar", 0, 4.8, 3.4, 2.2], ["lavanderia", 3.4, 1.3, 2, 1.6], ["cozinha", 3.4, 2.9, 2, 4.1], ["corredor", -1, 3, 1, 4.2], ["suite", -4.4, 1.3, 3.4, 3.3], ["banho-suite", -4.4, 4.6, 1.6, 1.8], ["banho-social", -2.8, 4.6, 1.8, 1.8], ["quarto-2", -4.4, 6.4, 3.4, 2.8]],
  furniture: [["Sofá retrátil", 0.55, 3.05], ["Rack branco", 3.05, 3], ["Mesa de jantar", 1.9, 5.9], ["Cama casal (suíte)", -2.7, 2.6], ["Guarda-roupa (suíte)", -2.7, 4.25], ["Escrivaninha (quarto 2)", -2.7, 8.8]],
};
