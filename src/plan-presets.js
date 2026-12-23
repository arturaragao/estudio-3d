/**
 * Plantas prontas. "Apto 2 quartos" segue a planta de aprovação (cotas e tabela de esquadrias),
 * com pé-direito 2,70 m medido no local; sala e cozinha conciliadas com o vídeo 360.
 * Coordenadas no eixo das paredes, em metros: x para a direita da planta, z para baixo (sacada embaixo).
 * Cotas que não fecharam na foto da planta estão em PLAN_PENDING.
 */
import { sanitizePlan, openingsOfRoom } from './floorplan.js?v=0.20.0';
import { ANTES_014, APTO_014, ESBOCO, PLANTA_03, QUARTOS_015 } from './apto-antigo.js?v=0.20.0';
import { sobrepostos } from './geometry.js?v=0.20.0';

/** Azulejo branco em todas as paredes (banheiros e área de serviço). */
const AZULEJO = Object.fromEntries(['n', 's', 'w', 'e'].map((k) => [k, { m: 'azulejo', c: '#f3f3f0' }]));

export const PLAN_PRESETS = {
  'apto-2q': {
    id: 'apto-2q',
    name: 'Apto 2 quartos',
    note: 'Montado pela planta e pelo vídeo (pé-direito 2,70 m). Toque num cômodo para mudar medidas, portas e cores.',
    height: 2.7,
    wallT: 0.12,
    spawn: { x: 7.45, z: 5.6 },
    foco: { x: 7.4, z: 2.95 }, // a vista inicial abre na sala com cozinha
    rev: 16,
    giroSol: 158, // azimute (graus) para onde aponta o alto da planta (-z)
    rooms: [
      { id: 'servico', name: 'Área de serviço', x: 3.48, z: 0, w: 1.85, d: 1.66, wall: 'neve', floor: 'assoalho', faces: AZULEJO },
      { id: 'cozinha', name: 'Cozinha', x: 5.33, z: 0, w: 4.07, d: 2.0, wall: 'neve', floor: 'assoalho' },
      { id: 'banho-suite', name: 'Banheiro da suíte', x: 0, z: 1.66, w: 2.68, d: 1.41, wall: 'neve', floor: 'porcelain', faces: AZULEJO },
      { id: 'banho-social', name: 'Banheiro social', x: 2.68, z: 1.66, w: 2.65, d: 1.41, wall: 'neve', floor: 'porcelain', faces: AZULEJO },
      { id: 'jantar', name: 'Sala de jantar', x: 5.33, z: 2.0, w: 4.07, d: 2.11, wall: 'neve', floor: 'assoalho' },
      { id: 'circulacao', name: 'Circulação', x: 3.65, z: 3.07, w: 1.68, d: 1.04, wall: 'neve', floor: 'assoalho' },
      { id: 'dorm-casal', name: 'Dormitório casal (suíte)', x: 0, z: 3.07, w: 3.65, d: 3.33, wall: 'neve', floor: 'assoalho' },
      { id: 'estar', name: 'Sala de estar', x: 6.4, z: 4.11, w: 3.0, d: 2.03, wall: 'neve', floor: 'assoalho' },
      { id: 'dorm-01', name: 'Dormitório 01', x: 3.65, z: 4.11, w: 2.75, d: 3.18, wall: 'neve', floor: 'assoalho' },
      { id: 'sacada', name: 'Sacada', x: 6.4, z: 6.14, w: 3.0, d: 1.4, wall: 'marinho', floor: 'wood-light', faces: { w: { m: 'pintura', c: '#f6f4ef' } } },
    ],
    openings: [
      { id: 'porta-entrada', kind: 'porta', x: 8.8, z: 0, width: 0.8, height: 2.1, into: 'cozinha', fechada: true },
      { id: 'vao-servico-cozinha', kind: 'vao', x: 5.33, z: 0.99, width: 0.74, height: 2.25 },
      { id: 'jan-servico', kind: 'janela', x: 3.48, z: 0.83, width: 1.2, height: 1.0, sill: 1.3 },
      { id: 'jan-banho-social', kind: 'janela', x: 3.1, z: 1.66, width: 0.5, height: 0.5, sill: 1.8 },
      { id: 'jan-banho-suite', kind: 'janela', x: 0, z: 2.37, width: 0.6, height: 0.6, sill: 1.7 },
      { id: 'porta-banho-suite', kind: 'porta', x: 2.15, z: 3.07, width: 0.6, height: 2.1, into: 'banho-suite' },
      { id: 'porta-banho-social', kind: 'porta', x: 4.85, z: 3.07, width: 0.6, height: 2.1, into: 'banho-social' },
      { id: 'porta-dorm-casal', kind: 'porta', x: 3.65, z: 3.5, width: 0.7, height: 2.1, into: 'dorm-casal' },
      { id: 'porta-dorm-01', kind: 'porta', x: 4.12, z: 4.11, width: 0.7, height: 2.1, into: 'dorm-01' },
      { id: 'vao-circ-jantar', kind: 'vao', x: 5.33, z: 3.59, width: 1.04, height: 2.7 },
      { id: 'vao-cozinha-jantar', kind: 'vao', x: 7.365, z: 2.0, width: 4.07, height: 2.7 },
      { id: 'vao-jantar-estar', kind: 'vao', x: 7.9, z: 4.11, width: 3.0, height: 2.7 },
      { id: 'porta-sacada', kind: 'porta-vidro', x: 7.905, z: 6.14, width: 1.57, height: 2.3, aberta: 'start' },
      { id: 'jan-sacada', kind: 'janela', x: 7.9, z: 7.54, width: 2.8, height: 1.4, sill: 1.0 },
      { id: 'jan-dorm-01', kind: 'janela', x: 5.05, z: 7.29, width: 1.2, height: 1.2, sill: 1.1 },
      { id: 'jan-dorm-casal', kind: 'janela', x: 0, z: 4.9, width: 1.5, height: 1.2, sill: 1.03 },
    ],
    // Luminárias do vídeo: três trilhos pretos com 4 spots e dois pendentes de vidro âmbar.
    lights: [
      { kind: 'trilho', x: 6.78, z: 0.73, len: 1.97, axis: 'x', spots: 4, mira: { x: 0, z: -0.35 }, room: 'cozinha' },
      { kind: 'trilho', x: 8.94, z: 4.87, len: 1.38, axis: 'z', spots: 4, mira: { x: -0.25, z: 0 }, room: 'estar' },
      { kind: 'trilho', x: 5.05, z: 3.49, len: 2.04, axis: 'x', spots: 4, mira: { x: 0, z: -0.1 }, room: 'circulacao' },
      { kind: 'pendente', x: 7.78, z: 1.96, drop: 0.45, canopla: { x: 7.26, z: 2.51 }, room: 'jantar' },
      { kind: 'pendente', x: 7.81, z: 4.93, drop: 0.41, room: 'estar' },
      { kind: 'plafon', x: 4.4, z: 0.83, room: 'servico' },
      { kind: 'plafon', x: 1.34, z: 2.37, room: 'banho-suite' },
      { kind: 'plafon', x: 4.0, z: 2.37, room: 'banho-social' },
      { kind: 'plafon', x: 1.82, z: 4.73, room: 'dorm-casal' },
      { kind: 'plafon', x: 5.02, z: 5.7, room: 'dorm-01' },
      { kind: 'plafon', x: 7.9, z: 6.84, room: 'sacada' },
    ],
    fixtures: [
      // Alvenaria e placas: ficam presas. Marcenaria, eletros e bancada são móveis (dá para mover e trocar).
      { id: 'pilar-entrada', kind: 'parede', name: 'Pilar entre a torre e a entrada', x: 8.22, z: 0.06, w: 0.14, d: 0.77, h: 2.7, color: '#f6f4ef' },
      { id: 'coluna-cozinha', kind: 'parede', name: 'Coluna no canto do fogão', x: 5.39, z: 0.06, w: 0.37, d: 0.08, h: 2.7, color: '#f6f4ef' },
      { id: 'azulejo-cozinha', kind: 'azulejo', name: 'Azulejo branco da bancada', x: 5.76, z: 0.06, w: 1.7, d: 0.005, h: 0.95, y: 0.88, color: '#f3f3f0' },
      { id: 'meio-placa', kind: 'placa', name: 'Parede do meio, placas brancas', x: 6.38, z: 1.36, w: 0.05, d: 1.22, h: 2.7, color: '#f1f1ee' },
      { id: 'meio-divisa', kind: 'parede', name: 'Parede do meio, atrás da geladeira', x: 5.39, z: 2.05, w: 0.99, d: 0.1, h: 2.7, color: '#f1f1ee' },
      { id: 'meio-lateral', kind: 'parede', name: 'Parede do meio, lateral do armário', x: 5.39, z: 2.15, w: 0.14, d: 0.43, h: 2.7, color: '#f1f1ee' },
      { id: 'meio-azulejo', kind: 'parede', name: 'Parede do meio, lateral da geladeira', x: 6.27, z: 1.36, w: 0.11, d: 0.69, h: 2.7, color: '#f3f3f0' },
      { id: 'meio-alto', kind: 'parede', name: 'Parede do meio, sobre a geladeira', x: 5.39, z: 1.38, w: 0.88, d: 0.67, h: 0.46, y: 2.24, color: '#f1f1ee' },
      { id: 'meio-verga', kind: 'parede', name: 'Parede do meio, sobre o armário', x: 5.53, z: 2.15, w: 0.85, d: 0.43, h: 0.14, y: 2.56, color: '#f1f1ee' },
      { id: 'pilar-suite', kind: 'parede', name: 'Pilar do box da suíte', x: 0.06, z: 1.72, w: 0.8, d: 0.4, h: 2.7, color: '#f6f4ef' },
      { id: 'churrasqueira', kind: 'parede', name: 'Coluna da churrasqueira', x: 8.75, z: 6.745, w: 0.59, d: 0.735, h: 2.7, color: '#34425e' },
      { id: 'nicho-geladeira', kind: 'painel', name: 'Lateral de madeira da geladeira', x: 5.45, z: 1.36, w: 0.05, d: 0.69, h: 2.24, color: '#9b8470' },
    ],
    // Tudo o que aparece no vídeo 360, cada peça separada. Sala e cozinha medidas no vídeo (erro típico de 3 a 5 cm).
    furniture: [
      { name: 'Balcão da cozinha', kind: 'balcao-gavetoes', width: 2.08, depth: 0.56, height: 0.85, x: 6.43, z: 0.34, rotY: 0, color: '#9b8470', status: 'keep' },
      { name: 'Bancada de granito com cuba', kind: 'bancada-granito', width: 2.08, depth: 0.58, height: 0.03, x: 6.43, z: 0.35, rotY: 0, color: '#24272b', status: 'keep', elevation: 0.85 },
      { name: 'Torneira da cozinha', kind: 'torneira', width: 0.12, depth: 0.2, height: 0.29, x: 7.15, z: 0.2, rotY: 0, color: '#d3d6da', status: 'keep', elevation: 0.88 },
      { name: 'Cooktop de vidro 4 bocas', kind: 'cooktop', width: 0.6, depth: 0.46, height: 0.055, x: 6.02, z: 0.35, rotY: 0, color: '#14171b', status: 'keep', elevation: 0.88 },
      { name: 'Coifa inox', kind: 'coifa', width: 0.6, depth: 0.46, height: 0.95, x: 6.02, z: 0.29, rotY: 0, color: '#cfd2d5', status: 'keep', elevation: 1.67 },
      { name: 'Armário aéreo com vidro branco', kind: 'aereo-vidro', width: 1.01, depth: 0.3, height: 0.84, x: 6.965, z: 0.21, rotY: 0, color: '#9b8470', status: 'keep', elevation: 1.42 },
      { name: 'Torre de madeira dos fornos', kind: 'torre-fornos', width: 0.75, depth: 0.54, height: 2.31, x: 7.845, z: 0.33, rotY: 0, color: '#9b8470', status: 'keep' },
      { name: 'Forno embutido', kind: 'forno', width: 0.64, depth: 0.07, height: 0.58, x: 7.845, z: 0.635, rotY: 0, color: '#d3d6da', status: 'keep', elevation: 0.72 },
      { name: 'Micro-ondas embutido', kind: 'microondas', width: 0.69, depth: 0.07, height: 0.5, x: 7.845, z: 0.635, rotY: 0, color: '#d3d6da', status: 'keep', elevation: 1.34 },
      { name: 'Pote de utensílios', kind: 'utensilios', width: 0.1, depth: 0.1, height: 0.3, x: 5.66, z: 0.24, rotY: 0, color: '#1b1d20', status: 'keep', elevation: 0.88 },
      { name: 'Escorredor com pratos', kind: 'escorredor', width: 0.3, depth: 0.27, height: 0.27, x: 6.7, z: 0.25, rotY: 0, color: '#eceae4', status: 'keep', elevation: 0.88 },
      { name: 'Geladeira inox com ímãs', kind: 'geladeira', width: 0.71, depth: 0.68, height: 1.78, x: 5.885, z: 1.68, rotY: Math.PI, color: '#a7a29b', status: 'keep' },
      { name: 'Armário sobre a geladeira', kind: 'armario-alto', width: 0.77, depth: 0.66, height: 0.4, x: 5.885, z: 1.71, rotY: Math.PI, color: '#9b8470', status: 'keep', elevation: 1.82 },
      { name: 'Armário do corredor (vidro e branco)', kind: 'armario-vidro', width: 0.87, depth: 0.42, height: 2.56, x: 5.965, z: 2.37, rotY: 0, color: '#f0f0ec', status: 'keep' },
      { name: 'Garrafas e copos do armário', kind: 'garrafas', width: 0.74, depth: 0.1, height: 0.23, x: 5.965, z: 2.46, rotY: 0, color: '#0d0f12', status: 'keep', elevation: 2.18 },
      { name: 'Porta-retrato do armário', kind: 'porta-retrato', width: 0.15, depth: 0.04, height: 0.2, x: 5.88, z: 2.38, rotY: 0, color: '#b9914a', status: 'keep', elevation: 0.95 },
      { name: 'Imagem religiosa em concha', kind: 'concha', width: 0.12, depth: 0.06, height: 0.14, x: 6.06, z: 2.38, rotY: 0, color: '#efece4', status: 'keep', elevation: 0.95 },
      { name: 'Difusor de varetas', kind: 'difusor', width: 0.05, depth: 0.05, height: 0.25, x: 6.27, z: 2.38, rotY: 0, color: '#1b1d20', status: 'keep', elevation: 0.95 },
      { name: 'Tapete da cozinha', kind: 'tapete-borda', width: 0.6, depth: 1.8, height: 0.012, x: 6.75, z: 0.98, rotY: Math.PI / 2, color: '#a9adb2', status: 'keep' },
      { name: 'Mesa de jantar', kind: 'mesa-toalha', width: 1.25, depth: 0.84, height: 0.76, x: 7.28, z: 1.95, rotY: Math.PI / 2, color: '#ece6da', status: 'keep' },
      { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 7.9, z: 2.24, rotY: -1.451, color: '#e4decf', status: 'keep' },
      { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 7.72, z: 1.62, rotY: -1.691, color: '#e4decf', status: 'keep' },
      { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 6.8, z: 1.63, rotY: Math.PI / 2, color: '#e4decf', status: 'keep' },
      { name: 'Cadeira de jantar', kind: 'cadeira-concha', width: 0.55, depth: 0.56, height: 0.79, x: 6.8, z: 2.33, rotY: 1.671, color: '#e4decf', status: 'keep' },
      { name: 'Estrela decorativa', kind: 'estrela', width: 0.32, depth: 0.03, height: 0.32, x: 6.447, z: 1.93, rotY: Math.PI / 2, color: '#f4f2ea', status: 'keep', elevation: 1.81 },
      { name: 'Interfone', kind: 'interfone', width: 0.09, depth: 0.05, height: 0.22, x: 6.457, z: 1.44, rotY: Math.PI / 2, color: '#f4f4f2', status: 'keep', elevation: 1.29 },
      { name: 'Espelho grande', kind: 'espelho', width: 0.94, depth: 0.02, height: 1.82, x: 9.33, z: 2.08, rotY: -Math.PI / 2, color: '#d6dde3', status: 'keep', elevation: 0.85 },
      { name: 'Carrinho de metal (sapateira)', kind: 'carrinho-metal', width: 0.79, depth: 0.34, height: 0.74, x: 9.16, z: 2.06, rotY: -Math.PI / 2, color: '#26282b', status: 'keep' },
      { name: 'Árvore de madeira do carrinho', kind: 'arvore-madeira', width: 0.18, depth: 0.03, height: 0.26, x: 9.18, z: 2.14, rotY: -Math.PI / 2, color: '#6d4a36', status: 'keep', elevation: 0.74 },
      { name: 'Arranhador dos gatos', kind: 'arranhador', width: 0.46, depth: 0.46, height: 0.99, x: 9.08, z: 1.33, rotY: 0, color: '#474c59', status: 'keep' },
      { name: 'Arranhador de sisal do pilar', kind: 'arranhador-parede', width: 0.12, depth: 0.06, height: 0.49, x: 8.29, z: 0.87, rotY: 0, color: '#d8c9a4', status: 'keep', elevation: 0.19 },
      { name: 'Alimentador dos gatos', kind: 'alimentador', width: 0.19, depth: 0.19, height: 0.3, x: 9.2, z: 2.985, rotY: 0, color: '#f2f2ef', status: 'keep' },
      { name: 'Fonte de água dos gatos', kind: 'fonte', width: 0.2, depth: 0.2, height: 0.18, x: 8.99, z: 3.17, rotY: 0, color: '#f2f2ef', status: 'keep' },
      { name: 'Tapete dos gatos', kind: 'tapete-borda', width: 0.4, depth: 0.62, height: 0.012, x: 9.1, z: 3.08, rotY: 0, color: '#3d5266', status: 'keep' },
      { name: 'Palmeira em vaso claro', kind: 'palmeira', width: 0.5, depth: 0.5, height: 0.75, x: 9.08, z: 3.53, rotY: 0, color: '#cfcbc3', status: 'keep' },
      { name: 'Mesa lateral redonda', kind: 'mesa-redonda', width: 0.41, depth: 0.41, height: 0.62, x: 8.58, z: 3.64, rotY: 0, color: '#7a4a2c', status: 'keep' },
      { name: 'Árvore de Natal', kind: 'arvore-natal-mesa', width: 0.24, depth: 0.24, height: 0.52, x: 8.63, z: 3.6, rotY: 0, color: '#c4283a', status: 'keep', elevation: 0.62 },
      { name: 'Arranhador cacto', kind: 'cacto', width: 0.3, depth: 0.3, height: 0.58, x: 8.2, z: 3.66, rotY: 0, color: '#3f8f55', status: 'keep' },
      { name: 'Toca preta dos gatos', kind: 'toca', width: 0.55, depth: 0.5, height: 0.28, x: 5.8, z: 3, rotY: 0.4, color: '#232427', status: 'keep' },
      { name: 'Sofá com capa e almofadas', kind: 'sofa-capa', width: 2.04, depth: 1.33, height: 0.9, x: 8.67, z: 4.91, rotY: -Math.PI / 2, color: '#aebccd', status: 'keep' },
      { name: 'Painel de madeira da TV', kind: 'painel-liso', width: 2.02, depth: 0.07, height: 2.25, x: 6.495, z: 5.06, rotY: Math.PI / 2, color: '#87766b', status: 'keep' },
      { name: 'Rack branco', kind: 'rack-sala', width: 2, depth: 0.45, height: 0.45, x: 6.755, z: 4.99, rotY: Math.PI / 2, color: '#f0f0ec', status: 'keep' },
      { name: 'Porta-retrato dourado do rack', kind: 'porta-retrato', width: 0.16, depth: 0.04, height: 0.22, x: 6.64, z: 5.62, rotY: Math.PI / 2, color: '#c9a24a', status: 'keep', elevation: 0.45 },
      { name: 'Planta do rack', kind: 'planta-pequena', width: 0.22, depth: 0.22, height: 0.18, x: 6.75, z: 5.3, rotY: 0, color: '#dfe3e0', status: 'keep', elevation: 0.45 },
      { name: 'TV da sala', kind: 'tv-articulada', width: 1.23, depth: 0.05, height: 0.69, x: 6.556, z: 5.11, rotY: Math.PI / 2, color: '#1b1d20', status: 'keep', elevation: 0.99 },
      { name: 'Prateleira do painel', kind: 'prateleira', width: 1.02, depth: 0.2, height: 0.07, x: 6.63, z: 5.52, rotY: Math.PI / 2, color: '#f0f0ec', status: 'keep', elevation: 1.75 },
      { name: 'Porta-retratos da prateleira', kind: 'quadrinho', width: 0.15, depth: 0.02, height: 0.2, x: 6.62, z: 5.62, rotY: Math.PI / 2, color: '#b9a88f', status: 'keep', elevation: 1.82 },
      { name: 'Quadrinho com frase', kind: 'quadrinho-frase', width: 0.17, depth: 0.02, height: 0.24, x: 6.62, z: 5.35, rotY: Math.PI / 2, color: '#f4f2ee', status: 'keep', elevation: 1.82 },
      { name: 'Planta pendente', kind: 'planta-pendente', width: 0.26, depth: 0.2, height: 0.18, x: 6.64, z: 5.93, rotY: Math.PI / 2, color: '#5d8a55', status: 'keep', elevation: 1.82 },
      { name: 'Ar-condicionado da sala', kind: 'ar', width: 0.85, depth: 0.22, height: 0.29, x: 6.57, z: 4.93, rotY: Math.PI / 2, color: '#f4f4f2', status: 'keep', elevation: 2.32 },
      { name: 'Cortina da sacada', kind: 'cortina-presa', width: 1.88, depth: 0.08, height: 2.5, x: 7.94, z: 5.99, rotY: Math.PI, color: '#b7c0cb', status: 'keep' },
      { name: 'Quadro de fotos', kind: 'quadro-fotos', width: 1.05, depth: 0.03, height: 0.58, x: 5.61, z: 4.035, rotY: Math.PI, color: '#2b2b2d', status: 'keep', elevation: 1.3 },
      { name: 'Peixe de madeira com terço', kind: 'peixe', width: 0.27, depth: 0.03, height: 0.7, x: 8.376, z: 0.37, rotY: Math.PI / 2, color: '#5b3424', status: 'keep', elevation: 1.1 },
      { name: 'Meia da porta', kind: 'meia', width: 0.16, depth: 0.03, height: 0.34, x: 8.7, z: 0.09, rotY: 0, color: '#1d1d20', status: 'keep', elevation: 1.35 },
      { name: 'Quadros de energia', kind: 'quadro-luz', width: 0.6, depth: 0.03, height: 0.4, x: 9.325, z: 0.36, rotY: -Math.PI / 2, color: '#f2f1ec', status: 'keep', elevation: 1.4 },
      { name: 'Câmera da parede', kind: 'camera', width: 0.06, depth: 0.08, height: 0.1, x: 9.3, z: 3.65, rotY: -Math.PI / 2, color: '#222428', status: 'keep', elevation: 1.02 },
      { name: 'Letreiro HO HO HO', kind: 'arandela', width: 0.32, depth: 0.05, height: 0.26, x: 9.315, z: 4.72, rotY: -Math.PI / 2, color: '#5d1f22', status: 'keep', elevation: 1.92 },
      // Sacada, conferida no vídeo
      { name: 'Cadeira giratória', kind: 'cadeira-giratoria', width: 0.54, depth: 0.54, height: 0.91, x: 8.33, z: 7.02, rotY: -Math.PI / 2, color: '#3c3f44', status: 'keep' },
      { name: 'Gabinete com pia da sacada', kind: 'gabinete-pia', width: 0.53, depth: 0.58, height: 0.88, x: 9.05, z: 6.475, rotY: -Math.PI / 2, color: '#f3f3f0', status: 'keep' },
      { name: 'Armário aéreo da sacada', kind: 'aereo-branco', width: 0.53, depth: 0.5, height: 1.08, x: 9.09, z: 6.475, rotY: -Math.PI / 2, color: '#f3f3f0', status: 'keep', elevation: 1.6 },
      { name: 'Porta da churrasqueira', kind: 'churrasqueira-porta', width: 0.56, depth: 0.06, height: 0.72, x: 8.72, z: 7.2, rotY: -Math.PI / 2, color: '#d3d6da', status: 'keep', elevation: 1.04 },
      { name: 'Registro do exaustor', kind: 'registro-exaustor', width: 0.2, depth: 0.05, height: 0.24, x: 8.725, z: 7.22, rotY: -Math.PI / 2, color: '#d3d6da', status: 'keep', elevation: 1.83 },
      { name: 'Condensadora do ar', kind: 'condensadora', width: 0.82, depth: 0.32, height: 0.54, x: 6.63, z: 6.81, rotY: Math.PI / 2, color: '#eef0f1', status: 'keep', elevation: 1.85 },
      { name: 'Caixa de areia', kind: 'caixa-areia', width: 0.55, depth: 0.36, height: 0.18, x: 6.75, z: 7.27, rotY: 0, color: '#8d9196', status: 'keep' },
      { name: 'Tapete da sacada', kind: 'tapete', width: 0.6, depth: 0.42, height: 0.01, x: 7.62, z: 6.88, rotY: 0, color: '#8b8f96', status: 'keep' },
      // Área de serviço
      { name: 'Gabinete do tanque', kind: 'gabinete-tanque', width: 0.76, depth: 0.55, height: 0.83, x: 3.93, z: 0.345, rotY: 0, color: '#6f594b', status: 'keep' },
      { name: 'Bancada da lavanderia com tanque', kind: 'bancada-lavanderia', width: 1.71, depth: 0.6, height: 0.32, x: 4.405, z: 0.37, rotY: 0, color: '#24272b', status: 'keep', elevation: 0.83 },
      { name: 'Máquina de lavar', kind: 'maquina-lavar', width: 0.6, depth: 0.62, height: 0.82, x: 4.81, z: 0.42, rotY: 0, color: '#f0f2f4', status: 'keep' },
      { name: 'Armário aéreo da lavanderia', kind: 'armario-alto', width: 0.88, depth: 0.32, height: 1.32, x: 4.82, z: 0.23, rotY: 0, color: '#6f594b', status: 'keep', elevation: 1.36 },
      { name: 'Varal de teto', kind: 'varal-teto', width: 0.69, depth: 0.72, height: 0.36, x: 3.92, z: 0.48, rotY: 0, color: '#f3f3f1', status: 'keep', elevation: 2.32 },
      { name: 'Armário alto (vassoureiro)', kind: 'armario-alto', width: 0.67, depth: 0.46, height: 2.2, x: 3.885, z: 1.36, rotY: Math.PI, color: '#6f594b', status: 'keep', elevation: 0 },
      { name: 'Passadeira do corredor', kind: 'tapete', width: 0.6, depth: 1.4, height: 0.01, x: 4.49, z: 3.59, rotY: Math.PI / 2, color: '#d3ccc0', status: 'keep' },
      // Banheiros: medidas batidas com o vídeo (espelho, louça e box com erro de 1 a 3 cm)
      { name: 'Vaso do banheiro social', kind: 'vaso-sanitario', width: 0.38, depth: 0.63, height: 0.76, x: 3.91, z: 2.045, rotY: 0, color: '#f3f3f0', status: 'keep' },
      { name: 'Bancada do banheiro social', kind: 'bancada-banheiro', width: 0.95, depth: 0.52, height: 0.44, x: 4.785, z: 1.98, rotY: 0, color: '#f3e6cd', status: 'keep', elevation: 0.56 },
      { name: 'Espelho do banheiro social', kind: 'espelho', width: 0.92, depth: 0.02, height: 1.0, x: 4.8, z: 1.735, rotY: 0, color: '#d6dde3', status: 'keep', elevation: 1.0 },
      { name: 'Box do banheiro social', kind: 'box-vidro', width: 1.27, depth: 0.06, height: 1.86, x: 3.5, z: 2.365, rotY: Math.PI / 2, color: '#dfe2e4', status: 'keep' },
      { name: 'Chuveiro do banheiro social', kind: 'chuveiro', width: 0.24, depth: 0.42, height: 0.6, x: 3.0, z: 2.79, rotY: Math.PI, color: '#f4f4f2', status: 'keep', elevation: 1.6 },
      { name: 'Toalha de rosto do banheiro social', kind: 'toalheiro-argola', width: 0.18, depth: 0.06, height: 0.46, x: 5.23, z: 1.95, rotY: -Math.PI / 2, color: '#c9b79a', status: 'keep', elevation: 1.17 },
      { name: 'Toalha de banho', kind: 'toalheiro-barra', width: 0.5, depth: 0.09, height: 0.75, x: 3.86, z: 2.96, rotY: Math.PI, color: '#e3dac4', status: 'keep', elevation: 1.02 },
      { name: 'Lixeira do banheiro social', kind: 'lixeira-inox', width: 0.19, depth: 0.19, height: 0.26, x: 3.63, z: 1.86, rotY: 0, color: '#d3d6da', status: 'keep' },
      { name: 'Papel do banheiro social', kind: 'porta-papel', width: 0.12, depth: 0.12, height: 0.34, x: 4.19, z: 2.12, rotY: 0, color: '#dde1e5', status: 'keep' },
      { name: 'Tapete do box', kind: 'tapete', width: 0.59, depth: 0.42, height: 0.01, x: 4.45, z: 2.46, rotY: 0, color: '#4a4d52', status: 'keep' },
      { name: 'Vaso da suíte', kind: 'vaso-sanitario', width: 0.38, depth: 0.63, height: 0.76, x: 1.24, z: 2.045, rotY: 0, color: '#f3f3f0', status: 'keep' },
      { name: 'Bancada da suíte', kind: 'bancada-banheiro-e', width: 0.91, depth: 0.52, height: 0.44, x: 2.165, z: 1.98, rotY: 0, color: '#f3e6cd', status: 'keep', elevation: 0.56 },
      { name: 'Espelho da suíte', kind: 'espelho', width: 0.9, depth: 0.02, height: 1.0, x: 2.165, z: 1.735, rotY: 0, color: '#d6dde3', status: 'keep', elevation: 1.0 },
      { name: 'Box da suíte', kind: 'box-vidro', width: 0.88, depth: 0.06, height: 1.8, x: 0.9, z: 2.565, rotY: Math.PI / 2, color: '#dfe2e4', status: 'keep' },
      { name: 'Chuveiro da suíte', kind: 'chuveiro', width: 0.24, depth: 0.42, height: 0.6, x: 0.42, z: 2.33, rotY: 0, color: '#f4f4f2', status: 'keep', elevation: 1.6 },
      { name: 'Toalha de rosto da suíte', kind: 'toalheiro-argola', width: 0.18, depth: 0.06, height: 0.46, x: 2.58, z: 1.95, rotY: -Math.PI / 2, color: '#3f8f80', status: 'keep', elevation: 1.17 },
      { name: 'Barra de toalha da suíte', kind: 'barra-toalha', width: 0.58, depth: 0.07, height: 0.05, x: 1.26, z: 2.97, rotY: Math.PI, color: '#dde1e5', status: 'keep', elevation: 1.29 },
      { name: 'Lixeira da suíte', kind: 'lixeira-inox', width: 0.19, depth: 0.19, height: 0.26, x: 0.955, z: 1.82, rotY: 0, color: '#d3d6da', status: 'keep' },
      { name: 'Papel da suíte', kind: 'porta-papel', width: 0.12, depth: 0.12, height: 0.34, x: 1.54, z: 2.12, rotY: 0, color: '#dde1e5', status: 'keep' },
      // Dormitório 01
      { name: 'Guarda-roupa 4 portas', kind: 'guarda-roupa-canto', width: 1.7, depth: 0.57, height: 2.3, x: 5.485, z: 4.46, rotY: 0, color: '#ece6dc', status: 'keep' },
      { name: 'Cama de solteiro', kind: 'cama-solteiro', width: 0.97, depth: 1.88, height: 0.88, x: 5.395, z: 6.68, rotY: -Math.PI / 2, color: '#a5cbc4', status: 'keep' },
      { name: 'Cama de solteiro com manta', kind: 'cama-solteiro', width: 0.82, depth: 1.85, height: 0.88, x: 5.41, z: 5.56, rotY: -Math.PI / 2, color: '#b3bedb', status: 'keep' },
      { name: 'Painel da cabeceira', kind: 'painel-liso', width: 1.92, depth: 0.04, height: 0.88, x: 5.38, z: 7.205, rotY: Math.PI, color: '#a89d92', status: 'keep' },
      { name: 'Gabinete da impressora', kind: 'gabinete-impressora', width: 0.65, depth: 0.78, height: 0.7, x: 4.045, z: 6.83, rotY: Math.PI, color: '#dccfbe', status: 'keep' },
      { name: 'Impressora', kind: 'impressora', width: 0.42, depth: 0.34, height: 0.19, x: 4.02, z: 6.68, rotY: Math.PI, color: '#26282b', status: 'keep', elevation: 0.7 },
      { name: 'Prateleira da janela', kind: 'prateleira', width: 0.45, depth: 0.18, height: 0.03, x: 4.5, z: 7.135, rotY: Math.PI, color: '#8a7565', status: 'keep', elevation: 1.06 },
      { name: 'TV do quarto', kind: 'tv-prata', width: 0.86, depth: 0.06, height: 0.5, x: 3.745, z: 5.58, rotY: Math.PI / 2, color: '#1b1d20', status: 'keep', elevation: 1.35 },
      { name: 'Painel de folhagem', kind: 'painel-folhagem', width: 0.52, depth: 0.06, height: 0.5, x: 6.31, z: 5.64, rotY: -Math.PI / 2, color: '#4c7a45', status: 'keep', elevation: 1.59 },
      { name: 'Quadro de fotos do quarto', kind: 'quadro-multi', width: 0.3, depth: 0.02, height: 0.62, x: 6.33, z: 6.15, rotY: -Math.PI / 2, color: '#f4f4f2', status: 'keep', elevation: 1.47 },
      { name: 'Quadro pequeno', kind: 'quadro-flores', width: 0.32, depth: 0.02, height: 0.36, x: 3.72, z: 6.3, rotY: Math.PI / 2, color: '#3a2f2b', status: 'keep', elevation: 1.43 },
      { name: 'Ar-condicionado do quarto', kind: 'ar-janela', width: 0.46, depth: 0.2, height: 0.4, x: 5.92, z: 7.13, rotY: Math.PI, color: '#f1f1ee', status: 'keep', elevation: 1.89 },
      // Suíte
      { name: 'Cama box casal', kind: 'cama-casal', width: 1.49, depth: 1.93, height: 0.71, x: 1.655, z: 5.37, rotY: Math.PI, color: '#e9c7d6', status: 'keep' },
      { name: 'Prateleira da cabeceira', kind: 'prateleira-cabeceira', width: 0.94, depth: 0.2, height: 0.27, x: 1.61, z: 6.24, rotY: Math.PI, color: '#f3f2ee', status: 'keep', elevation: 1.54 },
      { name: 'Guarda-roupa de correr', kind: 'guarda-roupa-correr', width: 2.38, depth: 0.6, height: 2.5, x: 3.29, z: 5.145, rotY: -Math.PI / 2, color: '#cab49a', status: 'keep' },
      { name: 'Frigobar com mesinha', kind: 'frigobar-mesa', width: 0.52, depth: 0.52, height: 1.0, x: 0.345, z: 3.48, rotY: Math.PI / 2, color: '#f4f4f2', status: 'keep' },
      { name: 'Cortina da suíte', kind: 'cortina-dupla', width: 2.02, depth: 0.12, height: 1.82, x: 0.14, z: 4.915, rotY: Math.PI / 2, color: '#bdb4a6', status: 'keep', elevation: 0.69 },
      { name: 'Ar-condicionado da suíte', kind: 'ar-janela', width: 0.5, depth: 0.2, height: 0.4, x: 0.165, z: 3.645, rotY: Math.PI / 2, color: '#f1f1ee', status: 'keep', elevation: 1.77 },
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
  if (planId !== 'apto-2q') return furniture;
  const untouchedSketch = furniture.length === 6 && furniture.every((f) => {
    const at = APTO_SKETCH[f.name];
    return at && Math.abs(f.x - at[0]) < 0.02 && Math.abs(f.z - at[1]) < 0.02;
  });
  return untouchedSketch ? APTO_014.furniture.map((f) => ({ ...f })) : modelosFieis(furniture);
}

/** Só troca o modelo genérico pelo fiel, peça por peça: não acrescenta nem tira nada. */
function modelosFieis(furniture) {
  return furniture.map((f) => {
    const old = APTO_OLD_FURNITURE.find((o) => o.name === f.name && o.kind === f.kind);
    if (!old || f.isCustomGlb) return f;
    const targets = APTO_014.furniture.filter((p) => p.name === (old.to || old.name));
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

/** Peça de fábrica da 0.14.0 → a que entra no lugar (null: não aparece no vídeo, sai). As outras mantêm o nome. */
const SUCESSOR = {
  'Carrinho sapateira': 'Carrinho de metal (sapateira)', 'Ventilador de coluna': null, 'Sofá com capa e manta': 'Sofá com capa e almofadas',
  'Mesa lateral': 'Mesa lateral redonda', 'Planta de chão': 'Palmeira em vaso claro', 'Planta do painel': 'Planta pendente',
};
/** Peça nova que só faz sentido sobre (ou junto de) outra: entra só se a de baixo não foi mexida. */
const APOIO = {
  'Árvore de madeira do carrinho': 'Carrinho sapateira', 'Porta-retrato dourado do rack': 'Rack branco', 'Planta do rack': 'Rack branco',
  'Árvore de Natal': 'Mesa lateral',
};
/** Peças fixas que a 0.17.0 criou (as outras já existiam). */
const OBRA_NOVA = /^(pilar-entrada|coluna-cozinha|azulejo-cozinha|meio-|nicho-)/;
const perto = (a, b, tol) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < tol;
const giroIgual = (a, b) => Math.abs(Math.sin((a - b) / 2)) < 0.01;
const intacto = (f, o) => f.name === o.name && f.kind === o.kind && !f.isCustomGlb && perto(f.x, o.x, 0.02) && perto(f.z, o.z, 0.02)
  && giroIgual(f.rotY || 0, o.rotY || 0) && ['width', 'depth', 'height', 'elevation'].every((k) => perto(f[k], o[k], 0.011))
  && String(f.color).toLowerCase() === o.color && (f.status || 'keep') === o.status;

/** Na 0.15.0 a TV saiu de fábrica virada 6 graus no braço: quem não mexeu nela ganha a TV encostada no painel (e o painel, se intacto, no tom do vídeo). */
function encostarTv(lista) {
  const torta = (f) => f.kind === 'tv-articulada' && perto(f.x, 6.64, 0.002) && perto(f.z, 5.11, 0.002) && giroIgual(f.rotY || 0, 1.471);
  if (!lista?.some(torta)) return lista;
  const { x, z, rotY } = PLAN_PRESETS['apto-2q'].furniture.find((f) => f.kind === 'tv-articulada');
  const painel = (f) => f.kind === 'painel-liso' && String(f.color).toLowerCase() === '#66574f' && perto(f.x, 6.495, 0.002) && perto(f.z, 5.06, 0.002);
  return lista.map((f) => (torta(f) ? { ...f, x, z, rotY } : painel(f) ? { ...f, color: '#87766b' } : f));
}

/**
 * Projeto salvo antes da 0.17.0: leva a sala e a cozinha para as medidas e peças do vídeo.
 * Só troca o que está exatamente como saiu de fábrica. Roda uma vez só (marca `rev` na planta). `aviso`:
 *  - 'sala-nova': atualizou;
 *  - 'moveis': não dá para saber o que a pessoa apagou (lista vazia ou curta). Nada muda; fica `salaPendente` e a tela
 *    oferece colocar os móveis (chamar de novo com `forcar`);
 *  - 'planta': paredes, portas ou janelas da sala foram mexidas. Nada muda; a tela oferece abrir a sala nova à parte;
 *  - 'quartos-novos': a sala já era a nova; mudaram os quartos, os banheiros, a lavanderia ou a sacada;
 *  - ausente: nada a fazer.
 */
export function atualizarProjeto(plan, furniture = [], { forcar = false } = {}) {
  if (forcar && plan?.id === 'apto-2q' && plan.salaPendente === 'moveis' && temSalaNova(plan)) {
    const { salaPendente, ...p } = plan;
    return { ...levarQuartos({ ...p, rev: APTO_015.rev }, encostarTv(furniture)), aviso: 'sala-nova' };
  }
  const r = levarSala(plan, furniture, forcar);
  const q = levarQuartos(r.plan, r.furniture);
  return r.aviso ? { ...q, aviso: r.aviso } : q;
}

function levarSala(plan, furniture, forcar) {
  const novo = plan?.id === 'apto-2q' ? APTO_015 : null;
  if (novo) furniture = encostarTv(furniture);
  if (!novo || (plan.rev >= novo.rev && !(forcar && plan.salaPendente))) return { plan, furniture };
  const lista = furniture || [];
  if (intactoDa03(plan, lista)) {
    return { plan: structuredClone(novo), furniture: structuredClone(novo.furniture), aviso: 'sala-nova' };
  }
  const fieis = modelosFieis(lista); // blocos genéricos já com o modelo fiel, no lugar em que estavam
  const adiar = (motivo) => ({ plan: { ...structuredClone(plan), rev: novo.rev, salaPendente: motivo }, furniture: lista, aviso: motivo });
  if (!salaDeFabrica(plan, novo)) return adiar('planta');

  const doEsboco = veioDoEsboco(lista);
  // Da 0.6 em diante eram 41 peças: com menos da metade delas, a pessoa pode ter esvaziado de propósito.
  const conhecidas = APTO_014.furniture.length - faltam(fieis);
  if (!forcar && !doEsboco && conhecidas < APTO_014.furniture.length / 2) return adiar('moveis');

  const p = { ...structuredClone(plan), rev: novo.rev, giroSol: novo.giroSol, foco: { ...novo.foco } };
  delete p.salaPendente;
  const salas = new Set(APTO_014.rooms.map((r) => r.id));
  for (const r of p.rooms) {
    const n = novo.rooms.find((x) => x.id === r.id);
    if (salas.has(r.id)) Object.assign(r, { x: n.x, z: n.z, w: n.w, d: n.d });
    if (n.floor === 'assoalho' && r.floor === 'wood-light' && !r.floorSkin) r.floor = n.floor;
  }
  p.openings = p.openings.map((o) => {
    const mudou = APTO_014.openings.some((v) => v.id === o.id);
    return mudou ? { ...o, ...novo.openings.find((n) => n.id === o.id) } : o;
  });
  // Luzes e peças fixas: só as da sala e da cozinha; as dos outros cômodos podem ter mudado com eles.
  const daSala = (l) => salas.has(l.room) || l.room === 'circulacao';
  const existe = (l) => p.rooms.some((r) => r.id === l.room);
  p.lights = p.lights?.length
    ? [...structuredClone(novo.lights.filter(daSala)), ...p.lights.filter((l) => !daSala(l))]
    : structuredClone(novo.lights.filter(existe)); // a 0.4 não tinha luminárias
  const entram = novo.fixtures.filter((f) => OBRA_NOVA.test(f.id) || (f.x > 6.4 && f.z > 6));
  const saem = new Set([...APTO_014.fixtures, ...entram.map((f) => f.id)]);
  p.fixtures = [...structuredClone(entram), ...(p.fixtures || []).filter((f) => !saem.has(f.id))];
  return { plan: p, furniture: trocarMoveis(p, lista, fieis, novo, doEsboco, forcar), aviso: 'sala-nova' };
}

/** O apê como a 0.16.1 entregava: sala e cozinha de hoje, o resto como era. A sala chega aqui; os quartos vêm no passo seguinte. */
export const APTO_015 = (() => {
  const p = structuredClone(PLAN_PRESETS['apto-2q']);
  const antigos = new Set(QUARTOS_015.furniture.map((f) => comodoDe(f)));
  p.rev = 15;
  for (const r of p.rooms) { delete r.faces; Object.assign(r, QUARTOS_015.pisos[r.id] ? { floor: QUARTOS_015.pisos[r.id] } : {}); }
  Object.assign(p.openings.find((o) => o.id === QUARTOS_015.janela.id), QUARTOS_015.janela);
  p.fixtures = [...p.fixtures.filter((f) => !QUARTOS_015.obra.includes(f.id)), ...QUARTOS_015.fixtures];
  p.furniture = [...p.furniture.filter((f) => !antigos.has(comodoDe(f)) || (comodoDe(f) === 'estar' && f.kind !== 'arandela')), ...QUARTOS_015.furniture];
  return p;
})();

/** Cômodo do preset em que o ponto cai. */
function comodoDe({ x, z }) {
  return PLAN_PRESETS['apto-2q'].rooms.find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)?.id;
}

const mesmoLugar = (r, n) => Boolean(r) && ['x', 'z', 'w', 'd'].every((k) => perto(r[k], n[k], 0.006));
const temSalaNova = (plan) => APTO_014.rooms.every(({ id }) => mesmoLugar(plan.rooms?.find((r) => r.id === id), APTO_015.rooms.find((r) => r.id === id)));

/** Peça da 0.16.1 → a que entra no lugar (as outras mantêm o nome). Fixa que virou móvel: `id` → nome. */
const VIRA_016 = {
  'Arandela de quadrinhos': 'Letreiro HO HO HO', 'Criado-mudo': 'Gabinete da impressora', Frigobar: 'Frigobar com mesinha', 'Mesa do frigobar': null,
  tanque: 'Gabinete do tanque', 'maquina-lavar': 'Máquina de lavar', 'pia-sacada': 'Gabinete com pia da sacada', 'tampo-sacada': null,
  'vaso-suite': 'Vaso da suíte', 'pia-suite': 'Bancada da suíte', 'vaso-social': 'Vaso do banheiro social', 'pia-social': 'Bancada do banheiro social',
};
/** Peças que só existem juntas: se uma ficou, a outra também fica. */
const PARES_016 = [['Mesa do frigobar', 'Frigobar'], ['tanque', 'maquina-lavar'], ['pia-sacada', 'tampo-sacada']];
const comoMovel = (f) => ({ name: f.name, kind: f.kind, x: f.x + f.w / 2, z: f.z + f.d / 2, width: f.w, depth: f.d, height: f.h, elevation: f.y || 0, rotY: 0 });

/**
 * Projeto com a sala nova e os quartos da 0.16.1: cômodo por cômodo, troca as peças que estão como saíram de fábrica.
 * Cômodo com parede, porta ou janela mexida fica inteiro como está; peça mexida fica; o que bateria nela não entra;
 * peça que não existia só entra se a pessoa não tirou nada daquele cômodo.
 */
function levarQuartos(plan, furniture) {
  const novo = plan?.id === 'apto-2q' ? PLAN_PRESETS[plan.id] : null;
  if (!novo || plan.rev >= novo.rev || plan.salaPendente) return { plan, furniture };
  const lista = furniture || [];
  const p = { ...structuredClone(plan), rev: novo.rev };
  const limpo = sanitizePlan(plan);
  const antes = sanitizePlan({ rooms: APTO_015.rooms, openings: APTO_015.openings });
  const abertura = (pl, id) => openingsOfRoom(pl, id).map(({ opening: o }) => ['id', 'kind', 'x', 'z', 'width', 'height', 'sill', 'hinge', 'into'].map((k) => (typeof o[k] === 'number' ? o[k].toFixed(2) : o[k] ?? '')).join()).sort().join('|');
  const mudadosEmCenario = new Set((plan.cenarios || []).flatMap((c) => [...(c.remove || []), ...(c.altera || []).map((a) => a.id)]));
  const intactos = new Set(antes.rooms.map((r) => r.id).filter((id) => id !== 'cozinha' && id !== 'jantar' && !mudadosEmCenario.has(id)
    && mesmoLugar(limpo.rooms.find((r) => r.id === id), antes.rooms.find((r) => r.id === id)) && abertura(limpo, id) === abertura(antes, id)));

  // Fábrica da 0.16.1: móveis e peças fixas que viraram móveis.
  const fixa = new Map((p.fixtures || []).map((f) => [f.id, f]));
  const fabrica = [
    ...QUARTOS_015.furniture.map((o) => ({ chave: o.name, room: comodoDe(o), acha: lista.findIndex((f) => intacto(f, o)), movel: true })),
    ...QUARTOS_015.fixtures.map((o) => {
      const f = fixa.get(o.id);
      const igual = f && f.kind === o.kind && ['x', 'z', 'w', 'd', 'h'].every((k) => perto(f[k], o[k], 0.006)) && String(f.color).toLowerCase() === o.color;
      return { chave: o.id, room: comodoDe(comoMovel(o)), acha: igual ? o.id : -1 };
    }),
  ];
  const troca = fabrica.filter((o) => intactos.has(o.room) && o.acha !== -1);
  const sobra = structuredClone(novo.furniture).filter((f) => intactos.has(comodoDe(f)) && !APTO_015.furniture.some((o) => comodoDe(o) === 'estar' && o.name === f.name));
  for (const o of troca) {
    const nome = o.chave in VIRA_016 ? VIRA_016[o.chave] : o.chave;
    const k = nome ? sobra.findIndex((f) => f.name === nome) : -1;
    o.nova = k < 0 ? null : sobra.splice(k, 1)[0];
    o.sai = !nome;
  }
  // Mexido ou apagado: a versão nova dele não entra, nem as peças que o cômodo não tinha.
  const incompletos = new Set(fabrica.filter((o) => !troca.includes(o)).map((o) => o.room));
  let extras = [
    ...sobra.filter((f) => !incompletos.has(comodoDe(f))).map((f) => ({ f, room: comodoDe(f) })),
    ...novo.fixtures.filter((f) => QUARTOS_015.obra.includes(f.id)).map((obra) => ({ f: comoMovel(obra), obra, room: comodoDe(comoMovel(obra)) })).filter((e) => intactos.has(e.room) && !incompletos.has(e.room)),
  ];

  // O que bater numa peça que fica não entra. As peças coladas na coluna nova só entram com ela.
  const trocadas = () => new Set(troca.filter((o) => !o.fica && o.movel).map((o) => o.acha));
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const par of PARES_016) {
      const os = par.map((c) => troca.find((o) => o.chave === c));
      if (os.some((o) => !o || o.fica)) for (const o of os) if (o && !o.fica) { o.fica = mudou = true; }
    }
    const saem = trocadas();
    const fixasQueFicam = (p.fixtures || []).filter((f) => QUARTOS_015.fixtures.some((o) => o.id === f.id) && !troca.some((o) => !o.fica && o.acha === f.id)).map(comoMovel);
    const paradas = [...lista.filter((_, i) => !saem.has(i)), ...fixasQueFicam];
    const bate = (f) => paradas.some((m) => sobrepostos(m, f));
    for (const o of troca) if (!o.fica && o.nova && bate(o.nova)) { o.fica = mudou = true; }
    const n = extras.length;
    const parcial = new Set(troca.filter((o) => o.fica).map((o) => o.room));
    extras = extras.filter((e) => !parcial.has(e.room) && !bate(e.f));
    const semObra = new Set(novo.fixtures.filter((f) => QUARTOS_015.obra.includes(f.id) && !extras.some((e) => e.obra?.id === f.id)).map((f) => comodoDe(comoMovel(f))));
    extras = extras.filter((e) => !semObra.has(e.room));
    if (extras.length !== n) mudou = true;
  }

  const valem = troca.filter((o) => !o.fica);
  const porIndice = new Map(valem.filter((o) => o.movel).map((o) => [o.acha, o]));
  const saiFixa = new Set(valem.filter((o) => !o.movel).map((o) => o.acha));
  const moveis = lista.flatMap((f, i) => {
    const o = porIndice.get(i);
    return !o ? [f] : o.sai ? [] : o.nova ? [{ ...f, elevation: undefined, ...o.nova, id: f.id }] : [f];
  }).map((f) => { if (f.elevation === undefined) delete f.elevation; if (f.id === undefined) delete f.id; return f; });
  moveis.push(...valem.filter((o) => !o.movel && o.nova).map((o) => o.nova), ...extras.filter((e) => !e.obra).map((e) => e.f));
  p.fixtures = [...(p.fixtures || []).filter((f) => !saiFixa.has(f.id)), ...extras.filter((e) => e.obra).map((e) => structuredClone(e.obra))];

  // Acabamento: só onde a pessoa não escolheu outro.
  for (const r of p.rooms) {
    const n = novo.rooms.find((x) => x.id === r.id);
    const v = APTO_015.rooms.find((x) => x.id === r.id);
    if (!intactos.has(r.id)) continue;
    if (n.faces && !r.faces && r.wall === v.wall) r.faces = structuredClone(n.faces);
    if (n.floor !== v.floor && r.floor === v.floor && !r.floorSkin) r.floor = n.floor;
  }
  if (intactos.has('dorm-casal')) {
    const n = novo.openings.find((o) => o.id === QUARTOS_015.janela.id);
    p.openings = p.openings.map((o) => (o.id === n.id ? { ...o, ...n } : o));
  }
  const mudou = valem.length + extras.length > 0;
  return { plan: p, furniture: moveis, ...(mudou ? { aviso: 'quartos-novos' } : {}) };
}

/** A sala e a cozinha estão com as paredes, portas e janelas de fábrica, e nada novo encosta nelas? */
function salaDeFabrica(plan, novo) {
  const salas = APTO_014.rooms.map((r) => r.id);
  // A limpeza preenche os campos que faltam do mesmo jeito dos dois lados.
  const fabrica = sanitizePlan({ rooms: APTO_014.rooms, openings: APTO_014.openings }).openings;
  const atual = sanitizePlan(plan);
  const igual = (x, v, campos) => x && campos.every((k) => (typeof v[k] === 'number' ? perto(x[k], v[k], 0.006) : (x[k] ?? null) === (v[k] ?? null)));
  const doPreset = new Set(novo.openings.map((o) => o.id));
  return APTO_014.rooms.every((r) => igual(atual.rooms.find((x) => x.id === r.id), r, ['x', 'z', 'w', 'd']))
    && fabrica.every((v) => igual(atual.openings.find((o) => o.id === v.id), v, ['kind', 'x', 'z', 'width', 'height', 'sill', 'hinge', 'into']))
    && atual.rooms.every((r) => novo.rooms.some((n) => n.id === r.id)) // cômodo novo pode estar encostado na sala
    && !salas.some((id) => openingsOfRoom(atual, id).some(({ opening: o }) => !doPreset.has(o.id))) // abertura criada numa parede que andaria
    && !(plan.cenarios || []).some((c) => [...(c.remove || []), ...(c.altera || []).map((a) => a.id)].some((id) => salas.includes(id)));
}

/** Esboço de seis peças (0.4 e 0.5): nenhuma peça estranha e ao menos uma que só ele tinha, com a medida dele. */
function veioDoEsboco(lista) {
  return lista.length > 0 && lista.length <= ESBOCO.length
    && lista.every((f) => ESBOCO.some((e) => e.nomes.includes(f.name)))
    && lista.some((f) => ESBOCO.some((e) => e.so && e.nomes.includes(f.name) && perto(f.width, e.so[0], 0.011) && perto(f.depth, e.so[1], 0.011)));
}

/** Quantas peças de fábrica da 0.14.0 não estão mais na lista (pelo nome). */
function faltam(lista) {
  const nomes = lista.map((f) => f.name);
  return APTO_014.furniture.filter((o) => { const i = nomes.indexOf(o.name); if (i >= 0) nomes.splice(i, 1); return i < 0; }).length;
}

const CONJUNTO = ['Mesa de jantar', 'Cadeira de jantar'];

function trocarMoveis(p, lista, fieis, novo, doEsboco, forcar) {
  const sobra = structuredClone(novo.furniture);
  const pegar = (nome) => { const k = sobra.findIndex((f) => f.name === nome); return k < 0 ? null : sobra.splice(k, 1)[0]; };
  // Fábrica de onde o projeto saiu: o esboço de seis peças ou a lista completa (0.6 em diante).
  const fabrica = doEsboco
    ? ESBOCO.map((e) => ({ nome: e.vira, vira: e.vira, igual: (f) => noLugar(f, e) }))
    : APTO_014.furniture.map((o, k) => ({
      nome: o.name, vira: o.name in SUCESSOR ? SUCESSOR[o.name] : o.name,
      igual: (f) => [o, ...(ANTES_014[k] || []).map((a) => ({ ...o, ...a }))].some((v) => intacto(f, v)),
    }));
  // Cada peça da pessoa: `nova` é a que entra no lugar; sem `nova`, a dela fica (`sai`: não existe no vídeo).
  const usados = new Set();
  const pecas = fieis.map((f, n) => {
    const k = fabrica.findIndex((o, q) => !usados.has(q) && (o.igual(f) || o.igual(lista[n])));
    if (k < 0) return { dela: acomodar(f), mexida: true };
    usados.add(k);
    const nova = fabrica[k].vira && pegar(fabrica[k].vira);
    return { dela: acomodar(f), nova: nova ? { ...f, ...nova, id: f.id } : null, sai: !fabrica[k].vira };
  });
  // O que sobrou da fábrica foi mexido ou apagado: a peça nova equivalente não entra por cima.
  // No pedido da pessoa ("Colocar os móveis"), só fica de fora o que ela já tem.
  const tocados = new Set();
  fabrica.forEach((o, k) => {
    if (usados.has(k)) return;
    const tem = pecas.some((q) => q.mexida && q.dela.name === o.nome);
    if (forcar && !tem) return;
    tocados.add(o.nome);
    if (o.vira) pegar(o.vira);
  });

  // Mesa e cadeiras andam juntas: se a pessoa mexeu em alguma, o conjunto fica onde ela pôs.
  const doConjunto = pecas.filter((q) => CONJUNTO.includes(q.dela.name));
  const mesa = doConjunto.find((q) => q.dela.name === CONJUNTO[0]);
  const semMesa = !doEsboco && doConjunto.length > 0 && !mesa; // apagou a mesa: as cadeiras não andam sozinhas
  if (semMesa || doConjunto.some((q) => q.mexida)) {
    const lugares = mesa?.mexida ? cadeirasEmVolta(mesa.dela, pecas.filter((q) => q.nova && !CONJUNTO.includes(q.dela.name)).map((q) => q.nova)) : [];
    for (const q of doConjunto) {
      if (q.mexida || q === mesa) { q.nova = null; continue; }
      const v = lugares.shift();
      q.nova = null;
      if (v) q.dela = { ...q.dela, x: v.x, z: v.z, rotY: v.rotY };
    }
    while (pegar(CONJUNTO[1]));
    // O esboço não tinha cadeiras: entram em volta de onde a mesa está.
    if (doEsboco && mesa) pecas.push(...lugares.map((v) => ({ dela: v, mexida: true })));
  }

  // Peça nova que bateria numa que ficou: a pessoa continua com a dela, no lugar em que estava.
  const fica = (q) => !q.nova && !q.sai;
  for (let mudou = true; mudou;) {
    mudou = false;
    const paradas = pecas.filter(fica).map((q) => q.dela);
    for (const q of pecas) {
      if (q.nova && paradas.some((m) => sobrepostos(m, q.nova))) { q.nova = null; mudou = true; }
    }
  }
  const paradas = pecas.filter(fica).map((q) => q.dela);
  const cabe = (f) => p.rooms.some((r) => f.x > r.x && f.x < r.x + r.w && f.z > r.z && f.z < r.z + r.d);
  const entram = sobra.filter((f) => {
    const cozinha = f.x > 5.33 && f.z < 2.6 && f.x < 8.3 && !CONJUNTO.includes(f.name); // eram peças fixas: sempre entram
    return cozinha || (cabe(f) && !tocados.has(APOIO[f.name]) && !paradas.some((m) => sobrepostos(m, f)));
  });
  return [...pecas.filter((q) => !q.sai).map((q) => q.nova || q.dela), ...entram];
}

const noLugar = (f, e) => e.nomes.includes(f.name) && !f.isCustomGlb && perto(f.x, e.x, 0.02) && perto(f.z, e.z, 0.02)
  && giroIgual(f.rotY || 0, e.rotY) && (f.status || 'keep') === 'keep' && CORES_ESBOCO.has(String(f.color).toLowerCase());
/** Cores com que o esboço saía, antes e depois da troca pelos modelos fiéis. */
const CORES_ESBOCO = new Set(['#d9d4cc', '#f1f0ec', '#c4aa8c', '#d8d2c8', '#e7e4df', '#c8b69d', ...APTO_014.furniture.map((f) => f.color)]);

function intactoDa03(plan, lista) {
  const r = plan.rooms || [];
  return r.length === PLANTA_03.rooms.length && lista.length === PLANTA_03.furniture.length
    && PLANTA_03.rooms.every(([id, x, z, w, d]) => r.some((q) => q.id === id && perto(q.x, x, 0.006) && perto(q.z, z, 0.006) && perto(q.w, w, 0.006) && perto(q.d, d, 0.006)))
    && PLANTA_03.furniture.every(([nome, x, z]) => lista.some((f) => f.name === nome && perto(f.x, x, 0.02) && perto(f.z, z, 0.02)));
}

/** Quatro cadeiras nos lados compridos da mesa; mais para baixo do tampo quando esbarrariam em algo. */
function cadeirasEmVolta(mesa, obstaculos) {
  const cadeira = PLAN_PRESETS['apto-2q'].furniture.find((f) => f.name === 'Cadeira de jantar');
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const c = Math.cos(mesa.rotY || 0);
  const s = Math.sin(mesa.rotY || 0);
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
    const x = a * mesa.width * 0.24;
    const em = (folga) => {
      const z = b * (mesa.depth / 2 + folga);
      return { ...cadeira, x: r3(mesa.x + x * c + z * s), z: r3(mesa.z - x * s + z * c), rotY: r3((mesa.rotY || 0) + (b < 0 ? 0 : Math.PI)) };
    };
    return [0.12, 0.06, 0].map(em).find((v) => !obstaculos.some((o) => sobrepostos(v, o))) || em(0.12);
  });
}

/** Peça que a pessoa mexeu: fica onde está; só acompanha a parede que mudou de lugar (sala mais estreita, sacada adiante). */
function acomodar(f) {
  const s = Math.abs(Math.sin(f.rotY || 0));
  const c = Math.abs(Math.cos(f.rotY || 0));
  const meia = ((f.width || 0) * c + (f.depth || 0) * s) / 2;
  if (!(f.x > 6.4 && f.z < 7.54)) return f;
  const x = f.x + meia > 9.34 ? Math.round((9.34 - meia) * 1000) / 1000 : f.x;
  const z = f.z > 6 ? Math.round((f.z + 0.14) * 1000) / 1000 : f.z;
  return x === f.x && z === f.z ? f : { ...f, x, z };
}

/** Medidas que ainda precisam de trena. */
export const PLAN_PENDING = {
  'apto-2q': [
    'Largura da sala, da parede da TV à do sofá: usei 2,88 m (vídeo). A planta tem duas cadeias de cotas que diferem 24 cm; a outra daria 3,14 m.',
    'Comprimento, da frente da bancada até a porta da sacada: usei 5,44 m (vídeo); pela planta daria 5,30 m.',
    'Sacada: 2,28 × 1,34 m mais o nicho da pia à direita (incluí o nicho na sacada).',
  ],
};
