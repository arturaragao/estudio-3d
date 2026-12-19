/**
 * Plantas prontas. "Apto 2 quartos" segue a planta de aprovação (cotas e tabela de esquadrias),
 * com pé-direito 2,70 m e bancada da cozinha 2,03 m medidos no local.
 * Coordenadas no eixo das paredes, em metros: x para a direita da planta, z para baixo (sacada embaixo).
 * Cotas que não fecharam na foto da planta estão em PLAN_PENDING.
 */
export const PLAN_PRESETS = {
  'apto-2q': {
    id: 'apto-2q',
    name: 'Apto 2 quartos',
    note: 'Montado pela planta (pé-direito 2,70 m, bancada 2,03 m). Toque num cômodo para mudar medidas, portas e cores.',
    height: 2.7,
    wallT: 0.12,
    spawn: { x: 8.0, z: 5.6 },
    rooms: [
      { id: 'servico', name: 'Área de serviço', x: 3.48, z: 0, w: 1.85, d: 1.66, wall: 'neve', floor: 'wood-light' },
      { id: 'cozinha', name: 'Cozinha', x: 5.33, z: 0, w: 4.33, d: 2.0, wall: 'neve', floor: 'wood-light' },
      { id: 'banho-suite', name: 'Banheiro da suíte', x: 0, z: 1.66, w: 2.68, d: 1.41, wall: 'neve', floor: 'porcelain' },
      { id: 'banho-social', name: 'Banheiro social', x: 2.68, z: 1.66, w: 2.65, d: 1.41, wall: 'neve', floor: 'porcelain' },
      { id: 'jantar', name: 'Sala de jantar', x: 5.33, z: 2.0, w: 4.33, d: 2.11, wall: 'neve', floor: 'wood-light' },
      { id: 'circulacao', name: 'Circulação', x: 3.65, z: 3.07, w: 1.68, d: 1.04, wall: 'neve', floor: 'wood-light' },
      { id: 'dorm-casal', name: 'Dormitório casal (suíte)', x: 0, z: 3.07, w: 3.65, d: 3.33, wall: 'neve', floor: 'wood-light' },
      { id: 'estar', name: 'Sala de estar', x: 6.4, z: 4.11, w: 3.26, d: 1.89, wall: 'neve', floor: 'wood-light' },
      { id: 'dorm-01', name: 'Dormitório 01', x: 3.65, z: 4.11, w: 2.75, d: 3.18, wall: 'neve', floor: 'wood-light' },
      { id: 'sacada', name: 'Sacada', x: 6.4, z: 6.0, w: 3.26, d: 1.4, wall: 'marinho', floor: 'wood-light' },
    ],
    openings: [
      { id: 'porta-entrada', kind: 'porta', x: 9.05, z: 0, width: 0.8, height: 2.1, into: 'cozinha' },
      { id: 'vao-servico-cozinha', kind: 'vao', x: 5.33, z: 0.45, width: 0.8, height: 2.1 },
      { id: 'jan-servico', kind: 'janela', x: 3.48, z: 0.83, width: 1.2, height: 1.0, sill: 1.3 },
      { id: 'jan-banho-social', kind: 'janela', x: 3.1, z: 1.66, width: 0.5, height: 0.5, sill: 1.8 },
      { id: 'jan-banho-suite', kind: 'janela', x: 0, z: 2.37, width: 0.6, height: 0.6, sill: 1.7 },
      { id: 'porta-banho-suite', kind: 'porta', x: 2.15, z: 3.07, width: 0.6, height: 2.1, into: 'banho-suite' },
      { id: 'porta-banho-social', kind: 'porta', x: 4.85, z: 3.07, width: 0.6, height: 2.1, into: 'banho-social' },
      { id: 'porta-dorm-casal', kind: 'porta', x: 3.65, z: 3.5, width: 0.7, height: 2.1, into: 'dorm-casal' },
      { id: 'porta-dorm-01', kind: 'porta', x: 4.12, z: 4.11, width: 0.7, height: 2.1, into: 'dorm-01' },
      { id: 'vao-circ-jantar', kind: 'vao', x: 5.33, z: 3.59, width: 1.04, height: 2.7 },
      { id: 'vao-cozinha-jantar', kind: 'vao', x: 7.495, z: 2.0, width: 4.33, height: 2.7 },
      { id: 'vao-jantar-estar', kind: 'vao', x: 8.03, z: 4.11, width: 3.26, height: 2.7 },
      { id: 'porta-sacada', kind: 'porta-vidro', x: 7.75, z: 6.0, width: 1.5, height: 2.3 },
      { id: 'jan-sacada', kind: 'janela', x: 8.03, z: 7.4, width: 3.0, height: 1.4, sill: 1.0 },
      { id: 'jan-dorm-01', kind: 'janela', x: 5.05, z: 7.29, width: 1.2, height: 1.2, sill: 1.1 },
      { id: 'jan-dorm-casal', kind: 'janela', x: 0, z: 4.48, width: 1.5, height: 1.2, sill: 1.1 },
    ],
    // Luminárias vistas nos vídeos: trilhos pretos com spots na cozinha e na sala, pendente sobre a mesa.
    lights: [
      { kind: 'trilho', x: 6.6, z: 0.9, len: 2.0, axis: 'x', room: 'cozinha' },
      { kind: 'trilho', x: 8.0, z: 5.05, len: 1.6, axis: 'z', room: 'estar' },
      { kind: 'pendente', x: 7.9, z: 3.0, drop: 0.85, room: 'jantar' },
      { kind: 'plafon', x: 4.4, z: 0.83, room: 'servico' },
      { kind: 'plafon', x: 1.34, z: 2.37, room: 'banho-suite' },
      { kind: 'plafon', x: 4.0, z: 2.37, room: 'banho-social' },
      { kind: 'plafon', x: 4.49, z: 3.59, room: 'circulacao' },
      { kind: 'plafon', x: 1.82, z: 4.73, room: 'dorm-casal' },
      { kind: 'plafon', x: 5.02, z: 5.7, room: 'dorm-01' },
      { kind: 'plafon', x: 8.0, z: 6.7, room: 'sacada' },
    ],
    // Peças fixas vistas nos vídeos: cozinha planejada em madeira, granito preto, torre de forno e micro-ondas.
    fixtures: [
      { id: 'balcao-cozinha', kind: 'balcao', name: 'Balcão da cozinha (2,03 m)', x: 5.39, z: 0.06, w: 2.03, d: 0.6, h: 0.88, color: '#7a5a43' },
      { id: 'tampo-cozinha', kind: 'tampo', name: 'Bancada de granito', x: 5.39, z: 0.06, w: 2.03, d: 0.62, h: 0.03, y: 0.88, color: '#1c1f23' },
      { id: 'aereo-cozinha', kind: 'aereo', name: 'Armário aéreo', x: 5.39, z: 0.06, w: 2.03, d: 0.35, h: 0.7, y: 1.55, color: '#7a5a43' },
      { id: 'torre-forno', kind: 'torre', name: 'Torre de forno e micro-ondas', x: 7.45, z: 0.06, w: 0.62, d: 0.62, h: 2.2, color: '#7a5a43' },
      { id: 'geladeira', kind: 'eletro', name: 'Geladeira', x: 5.43, z: 1.72, w: 0.68, d: 0.7, h: 1.8, color: '#c3c7cc' },
      { id: 'tanque', kind: 'eletro', name: 'Tanque', x: 3.54, z: 0.06, w: 0.58, d: 0.55, h: 0.88, color: '#e9ebee' },
      { id: 'maquina-lavar', kind: 'eletro', name: 'Máquina de lavar', x: 4.18, z: 0.06, w: 0.6, d: 0.62, h: 0.85, color: '#eef0f2' },
      { id: 'painel-tv', kind: 'painel', name: 'Painel ripado da TV', x: 6.46, z: 4.25, w: 0.04, d: 1.65, h: 2.4, y: 0.05, color: '#8b7b6a' },
      { id: 'pia-sacada', kind: 'eletro', name: 'Gabinete com pia (sacada)', x: 8.95, z: 6.06, w: 0.65, d: 0.55, h: 0.88, color: '#f1f1ee' },
      { id: 'tampo-sacada', kind: 'tampo', name: 'Tampo de granito (sacada)', x: 8.95, z: 6.06, w: 0.65, d: 0.57, h: 0.03, y: 0.88, color: '#1c1f23' },
      { id: 'vaso-suite', kind: 'eletro', name: 'Vaso', x: 1.3, z: 1.75, w: 0.38, d: 0.62, h: 0.42, color: '#f4f4f2' },
      { id: 'pia-suite', kind: 'eletro', name: 'Gabinete da pia', x: 1.95, z: 1.72, w: 0.6, d: 0.45, h: 0.85, color: '#f4f4f2' },
      { id: 'vaso-social', kind: 'eletro', name: 'Vaso', x: 3.95, z: 1.75, w: 0.38, d: 0.62, h: 0.42, color: '#f4f4f2' },
      { id: 'pia-social', kind: 'eletro', name: 'Gabinete da pia', x: 4.6, z: 1.72, w: 0.6, d: 0.45, h: 0.85, color: '#f4f4f2' },
    ],
    furniture: [
      { name: 'Sofá retrátil', kind: 'sofa-3', width: 2.1, depth: 1.0, height: 0.85, x: 9.1, z: 4.95, rotY: -Math.PI / 2, color: '#d9d4cc', status: 'keep' },
      { name: 'Rack branco', kind: 'escrivaninha', width: 1.6, depth: 0.4, height: 0.45, x: 6.72, z: 5.05, rotY: Math.PI / 2, color: '#f1f0ec', status: 'keep' },
      { name: 'Mesa de jantar', kind: 'mesa-6', width: 1.3, depth: 0.9, height: 0.76, x: 7.9, z: 3.0, rotY: 0, color: '#c4aa8c', status: 'keep' },
      { name: 'Cama casal', kind: 'cama-casal', width: 1.58, depth: 1.98, height: 0.55, x: 1.9, z: 5.3, rotY: 0, color: '#d8d2c8', status: 'keep' },
      { name: 'Guarda-roupa', kind: 'armario', width: 2.2, depth: 0.6, height: 2.3, x: 1.5, z: 3.45, rotY: 0, color: '#e7e4df', status: 'keep' },
      { name: 'Escrivaninha', kind: 'escrivaninha', width: 1.2, depth: 0.6, height: 0.75, x: 5.0, z: 6.9, rotY: 0, color: '#c8b69d', status: 'keep' },
    ],
  },
};

/** Medidas que a foto da planta não deixou fechar; conferir com trena. */
export const PLAN_PENDING = {
  'apto-2q': [
    'Largura da sala (3,15 m na cota de cima) e do Dormitório 01 (2,62 m na de baixo): as duas cadeias de cotas diferem 24 cm.',
    'Comprimento da sala de jantar + estar: usei 5,34 m da frente da bancada até a porta da sacada.',
    'Sacada: 2,28 × 1,34 m mais o nicho da pia à direita (incluí o nicho na sacada).',
    'Posição exata da porta de entrada e da geladeira.',
  ],
};
