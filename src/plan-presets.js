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
    // Móveis, plantas e decoração principais vistos no vídeo 360 (21/12/2026); posições aproximadas, todos movíveis.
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
  },
};

/** Móveis de fábrica das versões anteriores à 0.8.0 que ganharam modelo fiel ou mudaram de lugar no apê. */
const APTO_OLD_FURNITURE = [
  { name: 'Mesa de jantar', kind: 'mesa-6', color: '#d8c7ad', at: [[7.9, 3.0]] },
  { name: 'Cadeira de jantar', kind: 'cadeira', color: '#e8dfcf', at: [[7.55, 2.32], [8.25, 2.32], [7.55, 3.68], [8.25, 3.68]] },
  { name: 'Sofá retrátil', kind: 'sofa-3', color: '#b9c9d8', at: [[9.125, 4.92], [9.125, 4.85]], to: 'Sofá com capa e manta' },
  { name: 'Rack branco', kind: 'rack', color: '#f1f0ec', at: [[6.72, 5.0]] },
  { name: 'Rack branco', kind: 'escrivaninha', color: '#f1f0ec', at: [[6.72, 5.05]] },
  { name: 'Mesa lateral', kind: 'mesa-centro', color: '#a07c5b', at: [[9.38, 3.6]] },
  { name: 'Árvore de Natal', kind: 'arvore-natal', color: '#ecd174', at: [[9.38, 3.6]] },
  { name: 'Arranhador dos gatos', kind: 'box', color: '#7d7f82', at: [[9.35, 2.33]] },
];

/** Esboço das versões até a 0.5.2: se ninguém mexeu nele, o apê mobiliado inteiro entra no lugar. */
const APTO_SKETCH = {
  'Sofá retrátil': [9.1, 4.95], 'Rack branco': [6.72, 5.05], 'Mesa de jantar': [7.9, 3.0],
  'Cama casal': [1.9, 5.3], 'Guarda-roupa': [1.5, 3.45], Escrivaninha: [5.0, 6.9],
};

/**
 * Projeto salvo antes dos móveis fiéis: troca os blocos genéricos do apê pelos modelos novos.
 * Mantém posição, giro, cor e status que a pessoa tenha mudado; o resto da lista não é tocado.
 */
export function upgradeSavedFurniture(planId, furniture) {
  const preset = planId === 'apto-2q' ? PLAN_PRESETS[planId].furniture : null;
  if (!preset) return furniture;
  const untouchedSketch = furniture.length === 6 && furniture.every((f) => {
    const at = APTO_SKETCH[f.name];
    return at && Math.abs(f.x - at[0]) < 0.02 && Math.abs(f.z - at[1]) < 0.02;
  });
  if (untouchedSketch) return preset.map((f) => ({ ...f }));
  return furniture.map((f) => {
    const old = APTO_OLD_FURNITURE.find((o) => o.name === f.name && o.kind === f.kind);
    if (!old || f.isCustomGlb) return f;
    const targets = preset.filter((p) => p.name === (old.to || old.name));
    if (targets.length === 0) return f;
    const slot = old.at.findIndex(([x, z]) => Math.abs(f.x - x) < 0.02 && Math.abs(f.z - z) < 0.02);
    const target = targets[Math.min(Math.max(slot, 0), targets.length - 1)];
    const { name, kind, width, depth, height } = target;
    return {
      ...f, name, kind, width, depth, height,
      ...(slot >= 0 ? { x: target.x, z: target.z } : {}),
      color: String(f.color).toLowerCase() === old.color ? target.color : f.color,
    };
  });
}

/** Medidas que a foto da planta não deixou fechar; conferir com trena. */
export const PLAN_PENDING = {
  'apto-2q': [
    'Largura da sala (3,15 m na cota de cima) e do Dormitório 01 (2,62 m na de baixo): as duas cadeias de cotas diferem 24 cm.',
    'Comprimento da sala de jantar + estar: usei 5,34 m da frente da bancada até a porta da sacada.',
    'Sacada: 2,28 × 1,34 m mais o nicho da pia à direita (incluí o nicho na sacada).',
    'Posição exata da porta de entrada e da geladeira.',
  ],
};
