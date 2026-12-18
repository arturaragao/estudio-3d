/**
 * Plantas prontas. O apartamento de 2 quartos é um ESBOÇO montado a partir de um vídeo curto:
 * a disposição segue o vídeo, mas as medidas são estimadas e devem ser trocadas pelas da trena.
 * Coordenadas: x para o Leste, z para o Sul (fachada com a sacada no Norte, z = 0).
 */
export const PLAN_PRESETS = {
  'apto-2q': {
    id: 'apto-2q',
    name: 'Apto 2 quartos (esboço)',
    note: 'Medidas estimadas; corrija com a trena (largura × profundidade de cada cômodo).',
    height: 2.6,
    wallT: 0.14,
    spawn: { x: 1.7, z: 4.6 },
    rooms: [
      { id: 'sacada', name: 'Sacada fechada', x: 0, z: 0, w: 3.4, d: 1.3, wall: 'neve', floor: 'porcelain' },
      { id: 'tv', name: 'Sala de TV', x: 0, z: 1.3, w: 3.4, d: 3.5, wall: 'neve', floor: 'wood-light' },
      { id: 'jantar', name: 'Sala de jantar', x: 0, z: 4.8, w: 3.4, d: 2.2, wall: 'neve', floor: 'wood-light' },
      { id: 'lavanderia', name: 'Lavanderia', x: 3.4, z: 1.3, w: 2.0, d: 1.6, wall: 'neve', floor: 'porcelain' },
      { id: 'cozinha', name: 'Cozinha', x: 3.4, z: 2.9, w: 2.0, d: 4.1, wall: 'neve', floor: 'wood-light' },
      { id: 'corredor', name: 'Corredor', x: -1.0, z: 3.0, w: 1.0, d: 4.2, wall: 'neve', floor: 'wood-light' },
      { id: 'suite', name: 'Suíte', x: -4.4, z: 1.3, w: 3.4, d: 3.3, wall: 'neve', floor: 'wood-light' },
      { id: 'banho-suite', name: 'Banheiro da suíte', x: -4.4, z: 4.6, w: 1.6, d: 1.8, wall: 'neve', floor: 'porcelain' },
      { id: 'banho-social', name: 'Banheiro social', x: -2.8, z: 4.6, w: 1.8, d: 1.8, wall: 'neve', floor: 'porcelain' },
      { id: 'quarto-2', name: 'Quarto 2', x: -4.4, z: 6.4, w: 3.4, d: 2.8, wall: 'neve', floor: 'wood-light' },
    ],
    openings: [
      { id: 'jan-sacada', kind: 'janela', x: 1.7, z: 0, width: 3.0, height: 1.3, sill: 0.9 },
      { id: 'vidro-sacada', kind: 'porta-vidro', x: 1.7, z: 1.3, width: 2.4, height: 2.2 },
      { id: 'vao-tv-jantar', kind: 'vao', x: 1.7, z: 4.8, width: 3.4, height: 2.6 },
      { id: 'jan-lavanderia', kind: 'janela', x: 4.4, z: 1.3, width: 1.0, height: 1.0, sill: 1.1 },
      { id: 'vao-lav-cozinha', kind: 'vao', x: 4.4, z: 2.9, width: 2.0, height: 2.6 },
      { id: 'vao-cozinha-jantar', kind: 'vao', x: 3.4, z: 5.9, width: 2.2, height: 2.6 },
      { id: 'porta-entrada', kind: 'porta', x: 4.75, z: 7.0, width: 0.9, height: 2.1 },
      { id: 'vao-sala-corredor', kind: 'vao', x: 0, z: 3.9, width: 0.9, height: 2.1 },
      { id: 'porta-suite', kind: 'porta', x: -1.0, z: 3.7, width: 0.8, height: 2.1 },
      { id: 'porta-banho-suite', kind: 'porta', x: -3.6, z: 4.6, width: 0.7, height: 2.1 },
      { id: 'porta-banho-social', kind: 'porta', x: -1.0, z: 5.5, width: 0.7, height: 2.1 },
      { id: 'porta-quarto-2', kind: 'porta', x: -1.0, z: 6.8, width: 0.8, height: 2.1 },
      { id: 'jan-suite', kind: 'janela', x: -2.7, z: 1.3, width: 1.5, height: 1.2, sill: 1.0 },
      { id: 'jan-quarto-2', kind: 'janela', x: -2.7, z: 9.2, width: 1.5, height: 1.2, sill: 1.0 },
      { id: 'jan-banho-suite', kind: 'janela', x: -4.4, z: 5.5, width: 0.6, height: 0.5, sill: 1.6 },
    ],
    // Peças fixas vistas no vídeo (cozinha planejada em madeira escura, bancada preta, torre de forno).
    fixtures: [
      { id: 'balcao-cozinha', kind: 'balcao', name: 'Balcão da cozinha', x: 4.73, z: 3.1, w: 0.6, d: 2.6, h: 0.9, color: '#6f4f3a' },
      { id: 'tampo-cozinha', kind: 'tampo', name: 'Bancada de granito', x: 4.71, z: 3.1, w: 0.62, d: 2.6, h: 0.03, y: 0.9, color: '#1f2226' },
      { id: 'aereo-cozinha', kind: 'aereo', name: 'Armário aéreo', x: 4.98, z: 3.1, w: 0.35, d: 2.6, h: 0.75, y: 1.6, color: '#6f4f3a' },
      { id: 'torre-forno', kind: 'torre', name: 'Torre de forno e micro-ondas', x: 4.73, z: 5.7, w: 0.6, d: 0.65, h: 2.2, color: '#6f4f3a' },
      { id: 'maquina-lavar', kind: 'eletro', name: 'Máquina de lavar', x: 4.72, z: 1.4, w: 0.6, d: 0.6, h: 0.85, color: '#e9ebee' },
      { id: 'painel-tv', kind: 'painel', name: 'Painel da TV', x: 3.29, z: 2.0, w: 0.04, d: 2.4, h: 2.3, y: 0.05, color: '#6f4f3a' },
    ],
    furniture: [
      { name: 'Sofá retrátil', kind: 'sofa-3', width: 2.3, depth: 1.0, height: 0.85, x: 0.55, z: 3.05, rotY: Math.PI / 2, color: '#b9b7b3', status: 'keep' },
      { name: 'Rack branco', kind: 'escrivaninha', width: 1.8, depth: 0.4, height: 0.45, x: 3.05, z: 3.0, rotY: -Math.PI / 2, color: '#f1f0ec', status: 'keep' },
      { name: 'Mesa de jantar', kind: 'mesa-6', width: 1.4, depth: 1.4, height: 0.76, x: 1.9, z: 5.9, rotY: 0, color: '#c4aa8c', status: 'keep' },
      { name: 'Cama casal (suíte)', kind: 'cama-casal', width: 1.58, depth: 1.98, height: 0.55, x: -2.7, z: 2.6, rotY: 0, color: '#d8d2c8', status: 'keep' },
      { name: 'Guarda-roupa (suíte)', kind: 'armario', width: 2.0, depth: 0.6, height: 2.3, x: -2.7, z: 4.25, rotY: 0, color: '#e7e4df', status: 'keep' },
      { name: 'Escrivaninha (quarto 2)', kind: 'escrivaninha', width: 1.2, depth: 0.6, height: 0.75, x: -2.7, z: 8.8, rotY: 0, color: '#c8b69d', status: 'keep' },
    ],
  },
};
