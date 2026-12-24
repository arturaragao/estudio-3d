/**
 * Funções geométricas puras, ergonomia, estimativa de reforma, cálculo solar,
 * terraplanagem e serialização para o Estúdio 3D.
 * Todas as medidas são em metros, sistema Y-up (padrão Three.js / glTF / SPZ).
 */

export const CITIES = {
  blumenau: { name: 'Blumenau', lat: -26.9194, lon: -49.0661 },
  itajai: { name: 'Itajaí', lat: -26.9078, lon: -48.6619 },
};

export const REFORM_STATUS = {
  keep: { label: 'Manter', color: '#7da1b8', badge: 'ok' },
  demolish: { label: 'Demolir', color: '#c4727e', badge: 'bad' },
  build: { label: 'Novo', color: '#6b9d86', badge: 'warn' },
};

export const WALL_FINISHES = [
  { id: 'neve', name: 'Branco Neve', color: '#f6f4ef' },
  { id: 'ice', name: 'Branco Gelo', color: '#f3f4f6' },
  { id: 'nevoa', name: 'Névoa Suave', color: '#dce6ee' },
  { id: 'areia', name: 'Areia Quente', color: '#ebe2d5' },
  { id: 'salvia', name: 'Sálvia Claro', color: '#dce6dd' },
  { id: 'pedra', name: 'Pedra Clara', color: '#e2e0dc' },
  { id: 'fendi', name: 'Fendi Claro', color: '#d9d0c4' },
  { id: 'rosado', name: 'Rosa Algodão', color: '#ecd9d6' },
  { id: 'lavanda', name: 'Lavanda Sonho', color: '#e2dcec' },
  { id: 'marinho', name: 'Azul Marinho', color: '#34425e' },
];

export const FLOOR_FINISHES = [
  { id: 'wood-light', name: 'Madeira Clara', type: 'wood', color: '#d6c1a5' },
  { id: 'assoalho', name: 'Assoalho', type: 'assoalho', color: '#9b7961' },
  { id: 'wood-walnut', name: 'Nogueira', type: 'wood', color: '#9c7858' },
  { id: 'porcelain', name: 'Porcelanato Areia', type: 'tile', color: '#e6e1d8' },
  { id: 'concrete', name: 'Cimento Queimado', type: 'concrete', color: '#c7c9cc' },
];

/** Móveis fiéis feitos no Claude 3D Builds; `tint` é a cor (sem #) da parte que muda com a cor do móvel. */
export const REAL_MODELS = {
  'sofa-capa': { file: 'assets/moveis/sofa-capa.glb', fallback: 'sofa-3', tint: 'aebccd' },
  'rack-nicho': { file: 'assets/moveis/rack-sala.glb', fallback: 'rack', tint: 'efeeeb' },
  'mesa-toalha': { file: 'assets/moveis/mesa-toalha.glb', fallback: 'mesa-centro', tint: 'ece6da' },
  'cadeira-concha': { file: 'assets/moveis/cadeira-concha.glb', fallback: 'cadeira', tint: 'e4decf' },
  // Suíte
  'cama-casal': { file: 'assets/moveis/cama-casal-suite.glb', fallback: 'cama-casal', tint: 'e9c7d6' },
  'guarda-roupa-correr': { file: 'assets/moveis/guarda-roupa-correr.glb', fallback: 'guarda-roupa', tint: 'cab49a' },
  'frigobar-mesa': { file: 'assets/moveis/frigobar-mesa.glb', fallback: 'box', tint: 'f4f4f2' },
  'prateleira-cabeceira': { file: 'assets/moveis/prateleira-cabeceira.glb', fallback: 'prateleira', tint: 'f3f2ee' },
  // Dormitório 01 e sacada
  'guarda-roupa-4p': { file: 'assets/moveis/guarda-roupa-4p.glb', fallback: 'guarda-roupa', tint: 'ece6dc' },
  'cama-solteiro': { file: 'assets/moveis/cama-solteiro-d01.glb', fallback: 'cama-solteiro', tint: '9fb3c8', junto: '7e9db0' },
  'criado': { file: 'assets/moveis/criado-mudo-d01.glb', fallback: 'criado', tint: 'dccfbe' },
  'cadeira-giratoria': { file: 'assets/moveis/cadeira-giratoria.glb', fallback: 'cadeira', tint: '3c3f44' },
  // Sala e jantar
  'carrinho-metal': { file: 'assets/moveis/carrinho-sapateira.glb', fallback: 'carrinho-metal', tint: '26282b' },
  'arranhador': { file: 'assets/moveis/arranhador-gatos.glb', fallback: 'arranhador', tint: '474c59' },
  'mesa-redonda': { file: 'assets/moveis/mesa-lateral-sala.glb', fallback: 'mesa-redonda', tint: '7a4a2c' },
  'espelho': { file: 'assets/moveis/espelho-moldura.glb', fallback: 'espelho', tint: 'd6dde3' },
  'ar': { file: 'assets/moveis/ar-condicionado-split.glb', fallback: 'ar', tint: 'f4f4f2' },
  'tv-articulada': { file: 'assets/moveis/tv-painel-sala.glb', fallback: 'tv-articulada', tint: '181a1e' },
  'armario-vidro': { file: 'assets/moveis/armario-vidro-corredor.glb', fallback: 'armario-vidro', tint: 'f0f0ec' },
  // Plantas, decoração e iluminação
  'palmeira': { file: 'assets/moveis/palmeira-vaso.glb', fallback: 'palmeira', tint: 'cfcbc3' },
  'cacto': { file: 'assets/moveis/cacto-arranhador.glb', fallback: 'cacto', tint: '3f8f55' },
  'arvore-natal-mesa': { file: 'assets/moveis/arvore-natal-mesa.glb', fallback: 'arvore-natal-mesa', tint: 'c4283a' },
  'alimentador': { file: 'assets/moveis/alimentador-gatos.glb', fallback: 'alimentador', tint: 'f2f2ef' },
  'ventilador': { file: 'assets/moveis/ventilador-coluna.glb', fallback: 'ventilador', tint: '23262b' },
  'luminaria-trilho-4spots': { file: 'assets/moveis/luminaria-trilho-4spots.glb', fallback: 'box', tint: '1d1f23' },
  'pendente-ambar': { file: 'assets/moveis/pendente-ambar.glb', fallback: 'box', tint: 'd49440' },
  // Cozinha, lavanderia e banheiros
  'geladeira': { file: 'assets/moveis/geladeira-inox.glb', fallback: 'geladeira', tint: 'a7a29b' },
  'torre-fornos': { file: 'assets/moveis/torre-forno-micro.glb', fallback: 'torre-fornos', tint: '9b8470' },
  'cooktop': { file: 'assets/moveis/cooktop-4bocas.glb', fallback: 'cooktop', tint: '14171b' },
  'coifa': { file: 'assets/moveis/coifa-inox.glb', fallback: 'coifa', tint: 'cfd2d5' },
  'aereo-vidro': { file: 'assets/moveis/aereo-vidro-cozinha.glb', fallback: 'aereo-vidro', tint: '9b8470' },
  'torneira': { file: 'assets/moveis/torneira-cozinha.glb', fallback: 'torneira', tint: 'd3d6da' },
  'balcao-cozinha-cuba': { file: 'assets/moveis/balcao-cozinha-cuba.glb', fallback: 'balcao-gavetoes', tint: '9b8470' },
  'maquina-lavar': { file: 'assets/moveis/maquina-lavar.glb', fallback: 'box', tint: 'f0f2f4' },
  'tanque-lavanderia': { file: 'assets/moveis/tanque-lavanderia.glb', fallback: 'box', tint: 'e9ebee' },
  'gabinete-banheiro': { file: 'assets/moveis/gabinete-banheiro.glb', fallback: 'box', tint: '9a7757' },
  'vaso-sanitario': { file: 'assets/moveis/vaso-sanitario.glb', fallback: 'box', tint: 'f3f3f0' },
  // Área externa e paisagismo
  'mesa-gourmet-bancos': { file: 'assets/moveis/mesa-gourmet-bancos.glb', fallback: 'mesa-6', tint: '8f5d38' },
  'espreguicadeira-piscina': { file: 'assets/moveis/espreguicadeira-piscina.glb', fallback: 'box', tint: 'e8e1d5' },
  'pergolado-madeira': { file: 'assets/moveis/pergolado-madeira.glb', fallback: 'box', tint: '8f5d38' },
  'arvore-ipe-florido': { file: 'assets/moveis/arvore-ipe-florido.glb', fallback: 'planta', tint: 'f0c420' },
  'arvore-citrica': { file: 'assets/moveis/arvore-citrica.glb', fallback: 'planta', tint: '3c7338' },
  'palmeira-imperial': { file: 'assets/moveis/palmeira-imperial.glb', fallback: 'palmeira', tint: '427c3d' },
  // Casa do Sítio (interior, gourmet, jardim e árvores)
  'lareira-sitio': { file: 'assets/moveis/lareira-sitio.glb', fallback: 'box', tint: '777b79' },
  'sofa-rustico-sitio': { file: 'assets/moveis/sofa-rustico-sitio.glb', fallback: 'sofa-3', tint: 'a59eab' },
  'mesa-jantar-sitio': { file: 'assets/moveis/mesa-jantar-sitio.glb', fallback: 'mesa-6', tint: 'a56e3b' },
  'balcao-cozinha-sitio': { file: 'assets/moveis/balcao-cozinha-sitio.glb', fallback: 'balcao-gavetoes', tint: 'c6a77e' },
  'cristaleira-rustica-sitio': { file: 'assets/moveis/cristaleira-rustica-sitio.glb', fallback: 'armario', tint: '4f3021' },
  'cama-casal-madeira-sitio': { file: 'assets/moveis/cama-casal-madeira-sitio.glb', fallback: 'cama-casal', tint: '523625' },
  'guarda-roupa-madeira-sitio': { file: 'assets/moveis/guarda-roupa-madeira-sitio.glb', fallback: 'guarda-roupa', tint: '3e2618' },
  'banco-jardim-vermelho': { file: 'assets/moveis/banco-jardim-vermelho.glb', fallback: 'cadeira', tint: 'a83232' },
  'comedouro-passaros-madeira': { file: 'assets/moveis/comedouro-passaros-madeira.glb', fallback: 'box', tint: '625345' },
  'floreira-toras': { file: 'assets/moveis/floreira-toras.glb', fallback: 'planta', tint: '7a6c54' },
  'churrasqueira-tijolo': { file: 'assets/moveis/churrasqueira-tijolo.glb', fallback: 'box', tint: 'b68c56' },
  'mesa-octogonal-ripas': { file: 'assets/moveis/mesa-octogonal-ripas.glb', fallback: 'mesa-6', tint: '7b5c40' },
  'cadeira-ripa-madeira': { file: 'assets/moveis/cadeira-ripa-madeira.glb', fallback: 'cadeira', tint: '7b5c40' },
  'banco-roda-carroca': { file: 'assets/moveis/banco-roda-carroca.glb', fallback: 'sofa-3', tint: '554538' },
  'tripe-fogueira-caldeirao': { file: 'assets/moveis/tripe-fogueira-caldeirao.glb', fallback: 'box', tint: '8a806f' },
  'jabuticabeira': { file: 'assets/moveis/jabuticabeira.glb', fallback: 'planta', tint: '4c803d' },
  'flamboyant': { file: 'assets/moveis/flamboyant.glb', fallback: 'planta', tint: 'e8521c' },
  'buganvilia-magenta': { file: 'assets/moveis/buganvilia-magenta.glb', fallback: 'planta', tint: 'd44684' },
  'cipreste-italiano': { file: 'assets/moveis/cipreste-italiano.glb', fallback: 'planta', tint: '3f643b' },
  'palmeira-fenix': { file: 'assets/moveis/palmeira-fenix.glb', fallback: 'palmeira', tint: '4b863e' },
};

/**
 * Peças da sala e da cozinha do apê em que o modelo desenhado (aprovado na 0.15.1) ficou melhor que o .glb.
 * Vale pelo nome de fábrica, então projeto já salvo também volta, sem mexer na peça; o catálogo segue com o .glb.
 */
export const PECAS_APROVADAS = {
  geladeira: 'Geladeira inox com ímãs', coifa: 'Coifa inox', 'torre-fornos': 'Torre de madeira dos fornos', 'aereo-vidro': 'Armário aéreo com vidro branco',
  'carrinho-metal': 'Carrinho de metal (sapateira)', palmeira: 'Palmeira em vaso claro', 'mesa-redonda': 'Mesa lateral redonda',
  cacto: 'Arranhador cacto', alimentador: 'Alimentador dos gatos', 'armario-vidro': 'Armário do corredor (vidro e branco)',
};
export const usaModeloReal = (spec) => Boolean(REAL_MODELS[spec.kind]) && PECAS_APROVADAS[spec.kind] !== spec.name;

/** Altura padrão da base das peças de parede ou de bancada (m). */
export const WALL_LIFT = {
  tv: 1.05, quadro: 1.35, espelho: 0.8,
  'bancada-granito': 0.85, torneira: 0.88, cooktop: 0.88, coifa: 1.67, 'aereo-vidro': 1.42, forno: 0.72,
  microondas: 1.34, utensilios: 0.88, escorredor: 0.88, 'armario-alto': 1.82, garrafas: 2.18, 'porta-retrato': 0.95,
  concha: 0.95, difusor: 0.95, estrela: 1.81, interfone: 1.29, 'arvore-madeira': 0.74, 'arranhador-parede': 0.19,
  'arvore-natal-mesa': 0.62, 'planta-pequena': 0.45, 'tv-articulada': 0.99, prateleira: 1.75, quadrinho: 1.82, 'quadrinho-frase': 1.82,
  'planta-pendente': 1.82, ar: 2.32, 'quadro-fotos': 1.3, peixe: 1.1, meia: 1.35, 'quadro-luz': 1.4,
  camera: 1.02, arandela: 1.98, 'prateleira-cabeceira': 1.25, 'luminaria-trilho-4spots': 2.52, 'pendente-ambar': 1.95,
  'bancada-banheiro': 0.56, 'bancada-banheiro-e': 0.56, chuveiro: 1.6, 'toalheiro-argola': 1.17, 'toalheiro-barra': 1.02, 'barra-toalha': 1.29, 'bancada-lavanderia': 0.83, 'varal-teto': 2.32, 'aereo-branco': 1.6, 'churrasqueira-porta': 1.04, 'registro-exaustor': 1.83, condensadora: 1.85, impressora: 0.7, 'tv-prata': 1.35, 'painel-folhagem': 1.59, 'quadro-multi': 1.47, 'quadro-flores': 1.43, 'ar-janela': 1.8, 'cortina-dupla': 0.69, 'quadro-paisagem': 1.35, 'disco-parede': 1.45, 'escudo-redondo': 1.3, 'bancada-bar': 1.05, crucifixo: 1.5, chapeus: 1.35, cabideiro: 0.85, persiana: 0.85, lustre: 1.95, 'lustre-roda': 1.85,
};

export const FURNITURE_CATALOG = [
  { id: 'sofa-capa', kind: 'sofa-capa', name: 'Sofá com capa e manta', width: 2.2, depth: 0.95, height: 0.9, color: '#aebccd' },
  { id: 'rack-nicho', kind: 'rack-nicho', name: 'Rack branco com nicho', width: 2.0, depth: 0.4, height: 0.4, color: '#efeeeb' },
  { id: 'mesa-toalha', kind: 'mesa-toalha', name: 'Mesa com toalha', width: 1.47, depth: 0.87, height: 0.76, color: '#ece6da' },
  { id: 'cadeira-concha', kind: 'cadeira-concha', name: 'Cadeira concha', width: 0.55, depth: 0.56, height: 0.79, color: '#e4decf' },
  { id: 'sofa-3', kind: 'sofa-3', name: 'Sofá 3 lugares', width: 2.1, depth: 0.9, height: 0.85, color: '#8fa6bc' },
  { id: 'poltrona', kind: 'poltrona', name: 'Poltrona', width: 0.85, depth: 0.85, height: 0.82, color: '#9ab4a0' },
  { id: 'mesa-6', kind: 'mesa-6', name: 'Mesa 6 lugares', width: 1.8, depth: 1.6, height: 0.76, color: '#c4aa8c' },
  { id: 'cama-casal', kind: 'cama-casal', name: 'Cama Casal', width: 1.58, depth: 1.98, height: 0.55, color: '#b5a8c4' },
  { id: 'escrivaninha', kind: 'escrivaninha', name: 'Escrivaninha', width: 1.4, depth: 0.65, height: 0.75, color: '#c8b69d' },
  { id: 'armario', kind: 'armario', name: 'Armário', width: 1.6, depth: 0.6, height: 2.2, color: '#d8dce0' },
  { id: 'mesa-centro', kind: 'mesa-centro', name: 'Mesa de centro', width: 1.1, depth: 0.6, height: 0.38, color: '#bfa68a' },
  { id: 'luminaria', kind: 'luminaria', name: 'Luminária piso', width: 0.4, depth: 0.4, height: 1.65, color: '#e6dfd3' },
  { id: 'tv', kind: 'tv', name: 'TV de parede', width: 1.25, depth: 0.06, height: 0.72, color: '#7f8c9a' },
  { id: 'painel-tv', kind: 'painel-tv', name: 'Painel de TV', width: 1.8, depth: 0.25, height: 1.4, color: '#ccb8a0' },
  { id: 'rack', kind: 'rack', name: 'Rack TV', width: 1.6, depth: 0.42, height: 0.52, color: '#cbb9a6' },
  { id: 'cadeira', kind: 'cadeira', name: 'Cadeira', width: 0.46, depth: 0.5, height: 0.84, color: '#9ab0bf' },
  { id: 'banqueta', kind: 'banqueta', name: 'Banqueta alta', width: 0.4, depth: 0.4, height: 0.74, color: '#c9a9a6' },
  { id: 'cama-solteiro', kind: 'cama-solteiro', name: 'Cama Solteiro', width: 0.9, depth: 1.9, height: 0.5, color: '#a8b8c8' },
  { id: 'criado', kind: 'criado', name: 'Criado-mudo', width: 0.48, depth: 0.4, height: 0.52, color: '#d4c6b5' },
  { id: 'guarda-roupa', kind: 'guarda-roupa', name: 'Guarda-roupa', width: 1.8, depth: 0.58, height: 2.2, color: '#cfd5dc' },
  { id: 'comoda', kind: 'comoda', name: 'Cômoda', width: 0.9, depth: 0.46, height: 0.92, color: '#d8ccd4' },
  { id: 'estante', kind: 'estante', name: 'Estante', width: 0.9, depth: 0.35, height: 1.85, color: '#c7b8a3' },
  { id: 'carrinho', kind: 'carrinho', name: 'Carrinho bar', width: 0.75, depth: 0.42, height: 0.82, color: '#d8c5b4' },
  { id: 'planta', kind: 'planta', name: 'Planta', width: 0.4, depth: 0.4, height: 1.1, color: '#c8a992' },
  { id: 'arvore-natal', kind: 'arvore-natal', name: 'Árvore de Natal', width: 0.9, depth: 0.9, height: 1.8, color: '#ecd174' },
  { id: 'quadro', kind: 'quadro', name: 'Quadro', width: 0.6, depth: 0.03, height: 0.45, color: '#b8a99a' },
  { id: 'espelho', kind: 'espelho', name: 'Espelho', width: 0.6, depth: 0.04, height: 1.2, color: '#c9c4bc' },
  { id: 'tapete', kind: 'tapete', name: 'Tapete', width: 2.0, depth: 1.4, height: 0.01, color: '#d5cdc0' },
  { id: 'cortina', kind: 'cortina', name: 'Cortina', width: 1.6, depth: 0.12, height: 2.5, color: '#e6dfd5' },
  { id: 'ventilador', kind: 'ventilador', name: 'Ventilador', width: 0.42, depth: 0.39, height: 1.25, color: '#23262b' },
  { id: 'balcao-gavetoes', kind: 'balcao-gavetoes', name: 'Balcão com gavetões', width: 2.08, depth: 0.56, height: 0.85, color: '#9b8470' },
  { id: 'bancada-granito', kind: 'bancada-granito', name: 'Bancada de granito com cuba', width: 2.08, depth: 0.58, height: 0.03, color: '#24272b' },
  { id: 'torneira', kind: 'torneira', name: 'Torneira alta', width: 0.12, depth: 0.2, height: 0.29, color: '#d3d6da' },
  { id: 'cooktop', kind: 'cooktop', name: 'Cooktop de vidro 4 bocas', width: 0.6, depth: 0.46, height: 0.055, color: '#14171b' },
  { id: 'coifa', kind: 'coifa', name: 'Coifa de chaminé inox', width: 0.6, depth: 0.46, height: 0.95, color: '#cfd2d5' },
  { id: 'aereo-vidro', kind: 'aereo-vidro', name: 'Armário aéreo com vidro', width: 1.01, depth: 0.3, height: 0.84, color: '#9b8470' },
  { id: 'torre-fornos', kind: 'torre-fornos', name: 'Torre para fornos', width: 0.75, depth: 0.54, height: 2.31, color: '#9b8470' },
  { id: 'forno', kind: 'forno', name: 'Forno embutido', width: 0.64, depth: 0.07, height: 0.58, color: '#d3d6da' },
  { id: 'microondas', kind: 'microondas', name: 'Micro-ondas embutido', width: 0.69, depth: 0.07, height: 0.5, color: '#d3d6da' },
  { id: 'utensilios', kind: 'utensilios', name: 'Pote de utensílios', width: 0.1, depth: 0.1, height: 0.3, color: '#1b1d20' },
  { id: 'escorredor', kind: 'escorredor', name: 'Escorredor com pratos', width: 0.3, depth: 0.27, height: 0.27, color: '#eceae4' },
  { id: 'geladeira', kind: 'geladeira', name: 'Geladeira com ímãs', width: 0.71, depth: 0.68, height: 1.78, color: '#a7a29b' },
  { id: 'armario-alto', kind: 'armario-alto', name: 'Armário alto (sobre a geladeira)', width: 0.77, depth: 0.66, height: 0.4, color: '#9b8470' },
  { id: 'armario-vidro', kind: 'armario-vidro', name: 'Armário com portas de vidro', width: 0.87, depth: 0.42, height: 2.56, color: '#f0f0ec' },
  { id: 'garrafas', kind: 'garrafas', name: 'Garrafas e copos', width: 0.74, depth: 0.1, height: 0.23, color: '#0d0f12' },
  { id: 'porta-retrato', kind: 'porta-retrato', name: 'Porta-retrato', width: 0.15, depth: 0.04, height: 0.2, color: '#b9914a' },
  { id: 'concha', kind: 'concha', name: 'Imagem religiosa em concha', width: 0.12, depth: 0.06, height: 0.14, color: '#efece4' },
  { id: 'difusor', kind: 'difusor', name: 'Difusor de varetas', width: 0.05, depth: 0.05, height: 0.25, color: '#1b1d20' },
  { id: 'tapete-borda', kind: 'tapete-borda', name: 'Tapete com borda', width: 0.6, depth: 1.8, height: 0.012, color: '#a9adb2' },
  { id: 'estrela', kind: 'estrela', name: 'Estrela decorativa', width: 0.32, depth: 0.03, height: 0.32, color: '#f4f2ea' },
  { id: 'interfone', kind: 'interfone', name: 'Interfone', width: 0.09, depth: 0.05, height: 0.22, color: '#f4f4f2' },
  { id: 'carrinho-metal', kind: 'carrinho-metal', name: 'Carrinho de metal', width: 0.79, depth: 0.34, height: 0.74, color: '#26282b' },
  { id: 'arvore-madeira', kind: 'arvore-madeira', name: 'Árvore de madeira', width: 0.18, depth: 0.03, height: 0.26, color: '#6d4a36' },
  { id: 'arranhador', kind: 'arranhador', name: 'Arranhador de gatos', width: 0.46, depth: 0.46, height: 0.99, color: '#474c59' },
  { id: 'arranhador-parede', kind: 'arranhador-parede', name: 'Arranhador de sisal', width: 0.12, depth: 0.06, height: 0.49, color: '#d8c9a4' },
  { id: 'alimentador', kind: 'alimentador', name: 'Alimentador de gatos', width: 0.19, depth: 0.19, height: 0.3, color: '#f2f2ef' },
  { id: 'fonte', kind: 'fonte', name: 'Fonte de água para gatos', width: 0.2, depth: 0.2, height: 0.18, color: '#f2f2ef' },
  { id: 'palmeira', kind: 'palmeira', name: 'Palmeira em vaso', width: 0.5, depth: 0.5, height: 0.75, color: '#cfcbc3' },
  { id: 'mesa-redonda', kind: 'mesa-redonda', name: 'Mesa redonda de madeira', width: 0.41, depth: 0.41, height: 0.62, color: '#7a4a2c' },
  { id: 'arvore-natal-mesa', kind: 'arvore-natal-mesa', name: 'Árvore de Natal de mesa', width: 0.24, depth: 0.24, height: 0.52, color: '#c4283a' },
  { id: 'cacto', kind: 'cacto', name: 'Cacto arranhador', width: 0.3, depth: 0.3, height: 0.58, color: '#3f8f55' },
  { id: 'toca', kind: 'toca', name: 'Toca de gatos', width: 0.55, depth: 0.5, height: 0.28, color: '#232427' },
  { id: 'painel-liso', kind: 'painel-liso', name: 'Painel de madeira lisa', width: 2.02, depth: 0.07, height: 2.25, color: '#66574f' },
  { id: 'rack-sala', kind: 'rack-sala', name: 'Rack branco com base', width: 2, depth: 0.45, height: 0.45, color: '#f0f0ec' },
  { id: 'planta-pequena', kind: 'planta-pequena', name: 'Planta pequena', width: 0.22, depth: 0.22, height: 0.18, color: '#dfe3e0' },
  { id: 'tv-articulada', kind: 'tv-articulada', name: 'TV em braço articulado', width: 1.23, depth: 0.05, height: 0.69, color: '#1b1d20' },
  { id: 'prateleira', kind: 'prateleira', name: 'Prateleira', width: 1.02, depth: 0.2, height: 0.07, color: '#f0f0ec' },
  { id: 'quadrinho', kind: 'quadrinho', name: 'Quadrinho', width: 0.15, depth: 0.02, height: 0.2, color: '#b9a88f' },
  { id: 'quadrinho-frase', kind: 'quadrinho-frase', name: 'Quadrinho com frase', width: 0.17, depth: 0.02, height: 0.24, color: '#f4f2ee' },
  { id: 'planta-pendente', kind: 'planta-pendente', name: 'Planta pendente', width: 0.26, depth: 0.2, height: 0.18, color: '#5d8a55' },
  { id: 'ar', kind: 'ar', name: 'Ar-condicionado', width: 0.85, depth: 0.22, height: 0.29, color: '#f4f4f2' },
  { id: 'cortina-presa', kind: 'cortina-presa', name: 'Cortina presa com flores', width: 1.95, depth: 0.08, height: 2.5, color: '#b7c0cb' },
  { id: 'quadro-fotos', kind: 'quadro-fotos', name: 'Quadro de fotos', width: 1.05, depth: 0.03, height: 0.58, color: '#2b2b2d' },
  { id: 'peixe', kind: 'peixe', name: 'Peixe de madeira', width: 0.27, depth: 0.03, height: 0.7, color: '#5b3424' },
  { id: 'meia', kind: 'meia', name: 'Meia da porta', width: 0.16, depth: 0.03, height: 0.34, color: '#1d1d20' },
  { id: 'quadro-luz', kind: 'quadro-luz', name: 'Quadros de energia', width: 0.6, depth: 0.03, height: 0.4, color: '#f2f1ec' },
  { id: 'camera', kind: 'camera', name: 'Câmera da parede', width: 0.06, depth: 0.08, height: 0.1, color: '#222428' },
  { id: 'arandela', kind: 'arandela', name: 'Letreiro HO HO HO', width: 0.32, depth: 0.05, height: 0.26, color: '#5d1f22' },
  { id: 'guarda-roupa-correr', kind: 'guarda-roupa-correr', name: 'Guarda-roupa de correr (espelho)', width: 2.2, depth: 0.6, height: 2.4, color: '#cab49a' },
  { id: 'guarda-roupa-4p', kind: 'guarda-roupa-4p', name: 'Guarda-roupa 4 portas (nichos)', width: 2.1, depth: 0.58, height: 2.4, color: '#ece6dc' },
  { id: 'frigobar-mesa', kind: 'frigobar-mesa', name: 'Frigobar com mesinha', width: 0.52, depth: 0.52, height: 1.0, color: '#f4f4f2' },
  { id: 'prateleira-cabeceira', kind: 'prateleira-cabeceira', name: 'Prateleira decorada', width: 1.15, depth: 0.2, height: 0.27, color: '#f3f2ee' },
  { id: 'cadeira-giratoria', kind: 'cadeira-giratoria', name: 'Cadeira giratória', width: 0.54, depth: 0.54, height: 0.91, color: '#3c3f44' },
  { id: 'balcao-cozinha-cuba', kind: 'balcao-cozinha-cuba', name: 'Balcão cozinha com cuba', width: 2.08, depth: 0.58, height: 0.92, color: '#9b8470' },
  { id: 'maquina-lavar', kind: 'maquina-lavar', name: 'Máquina de lavar frontal', width: 0.6, depth: 0.62, height: 0.85, color: '#f0f2f4' },
  { id: 'tanque-lavanderia', kind: 'tanque-lavanderia', name: 'Tanque com gabinete', width: 0.58, depth: 0.55, height: 0.88, color: '#e9ebee' },
  { id: 'gabinete-banheiro', kind: 'gabinete-banheiro', name: 'Gabinete de banheiro com cuba', width: 0.6, depth: 0.45, height: 0.85, color: '#9a7757' },
  { id: 'vaso-sanitario', kind: 'vaso-sanitario', name: 'Vaso sanitário', width: 0.38, depth: 0.62, height: 0.76, color: '#f3f3f0' },
  { id: 'bancada-banheiro', kind: 'bancada-banheiro', name: 'Bancada de banheiro (cuba ao centro)', width: 0.95, depth: 0.52, height: 0.44, color: '#f3e6cd' },
  { id: 'bancada-banheiro-e', kind: 'bancada-banheiro-e', name: 'Bancada de banheiro (cuba à esquerda)', width: 0.91, depth: 0.52, height: 0.44, color: '#f3e6cd' },
  { id: 'box-vidro', kind: 'box-vidro', name: 'Box de vidro', width: 1.27, depth: 0.06, height: 1.86, color: '#dfe2e4' },
  { id: 'chuveiro', kind: 'chuveiro', name: 'Chuveiro', width: 0.24, depth: 0.42, height: 0.6, color: '#f4f4f2' },
  { id: 'toalheiro-argola', kind: 'toalheiro-argola', name: 'Toalha de rosto', width: 0.18, depth: 0.06, height: 0.46, color: '#c9b79a' },
  { id: 'toalheiro-barra', kind: 'toalheiro-barra', name: 'Toalha de banho', width: 0.5, depth: 0.09, height: 0.75, color: '#e3dac4' },
  { id: 'barra-toalha', kind: 'barra-toalha', name: 'Barra de toalha', width: 0.6, depth: 0.07, height: 0.05, color: '#dde1e5' },
  { id: 'lixeira-inox', kind: 'lixeira-inox', name: 'Lixeira de inox', width: 0.19, depth: 0.19, height: 0.26, color: '#d3d6da' },
  { id: 'porta-papel', kind: 'porta-papel', name: 'Porta-papel de chão', width: 0.12, depth: 0.12, height: 0.34, color: '#dde1e5' },
  { id: 'gabinete-tanque', kind: 'gabinete-tanque', name: 'Gabinete do tanque', width: 0.76, depth: 0.55, height: 0.83, color: '#6f594b' },
  { id: 'bancada-lavanderia', kind: 'bancada-lavanderia', name: 'Bancada de lavanderia com tanque', width: 1.71, depth: 0.6, height: 0.32, color: '#24272b' },
  { id: 'varal-teto', kind: 'varal-teto', name: 'Varal de teto', width: 0.69, depth: 0.72, height: 0.36, color: '#f3f3f1' },
  { id: 'gabinete-pia', kind: 'gabinete-pia', name: 'Gabinete com pia', width: 0.53, depth: 0.58, height: 0.88, color: '#f3f3f0' },
  { id: 'aereo-branco', kind: 'aereo-branco', name: 'Armário aéreo branco', width: 0.53, depth: 0.5, height: 1.08, color: '#f3f3f0' },
  { id: 'churrasqueira-porta', kind: 'churrasqueira-porta', name: 'Porta de churrasqueira', width: 0.56, depth: 0.06, height: 0.72, color: '#d3d6da' },
  { id: 'registro-exaustor', kind: 'registro-exaustor', name: 'Registro do exaustor', width: 0.2, depth: 0.05, height: 0.24, color: '#d3d6da' },
  { id: 'condensadora', kind: 'condensadora', name: 'Condensadora do ar', width: 0.82, depth: 0.32, height: 0.54, color: '#eef0f1' },
  { id: 'caixa-areia', kind: 'caixa-areia', name: 'Caixa de areia', width: 0.55, depth: 0.36, height: 0.18, color: '#8d9196' },
  { id: 'guarda-roupa-canto', kind: 'guarda-roupa-canto', name: 'Guarda-roupa com nichos na ponta', width: 1.7, depth: 0.57, height: 2.3, color: '#ece6dc' },
  { id: 'gabinete-impressora', kind: 'gabinete-impressora', name: 'Gabinete da impressora', width: 0.65, depth: 0.78, height: 0.7, color: '#dccfbe' },
  { id: 'impressora', kind: 'impressora', name: 'Impressora', width: 0.42, depth: 0.34, height: 0.19, color: '#26282b' },
  { id: 'tv-prata', kind: 'tv-prata', name: 'TV com moldura prata', width: 0.86, depth: 0.06, height: 0.5, color: '#1b1d20' },
  { id: 'painel-folhagem', kind: 'painel-folhagem', name: 'Painel de folhagem', width: 0.52, depth: 0.06, height: 0.5, color: '#4c7a45' },
  { id: 'quadro-multi', kind: 'quadro-multi', name: 'Quadro com dez fotos', width: 0.3, depth: 0.02, height: 0.62, color: '#f4f4f2' },
  { id: 'quadro-flores', kind: 'quadro-flores', name: 'Quadro de flores', width: 0.32, depth: 0.02, height: 0.36, color: '#3a2f2b' },
  { id: 'ar-janela', kind: 'ar-janela', name: 'Ar-condicionado de janela', width: 0.5, depth: 0.2, height: 0.4, color: '#f1f1ee' },
  { id: 'cortina-dupla', kind: 'cortina-dupla', name: 'Cortina de ilhós curta', width: 2.02, depth: 0.12, height: 1.82, color: '#a89d86' },
  { id: 'luminaria-trilho-4spots', kind: 'luminaria-trilho-4spots', name: 'Luminária trilho 4 spots', width: 1.8, depth: 0.14, height: 0.18, color: '#1d1f23' },
  { id: 'pendente-ambar', kind: 'pendente-ambar', name: 'Pendente de vidro âmbar', width: 0.24, depth: 0.24, height: 0.7, color: '#d49440' },
  { id: 'mesa-gourmet-bancos', kind: 'mesa-gourmet-bancos', name: 'Mesa gourmet com bancos', width: 2.2, depth: 1.65, height: 0.78, color: '#8f5d38' },
  { id: 'espreguicadeira-piscina', kind: 'espreguicadeira-piscina', name: 'Espreguiçadeira de piscina', width: 0.72, depth: 1.95, height: 0.72, color: '#e8e1d5' },
  { id: 'pergolado-madeira', kind: 'pergolado-madeira', name: 'Pergolado de madeira', width: 3.6, depth: 3.0, height: 2.65, color: '#8f5d38' },
  { id: 'arvore-ipe-florido', kind: 'arvore-ipe-florido', name: 'Ipê amarelo florido', width: 3.4, depth: 3.4, height: 5.2, color: '#f0c420' },
  { id: 'arvore-citrica', kind: 'arvore-citrica', name: 'Árvore cítrica com frutos', width: 2.0, depth: 2.0, height: 2.8, color: '#3c7338' },
  { id: 'palmeira-imperial', kind: 'palmeira-imperial', name: 'Palmeira imperial', width: 2.6, depth: 2.6, height: 6.5, color: '#427c3d' },
  { id: 'lareira-sitio', kind: 'lareira-sitio', name: 'Lareira de pedra c/ coifa', width: 1.32, depth: 0.66, height: 2.6, color: '#777b79' },
  { id: 'sofa-rustico-sitio', kind: 'sofa-rustico-sitio', name: 'Sofá 3 lugares rústico', width: 2.17, depth: 1.02, height: 0.9, color: '#a59eab' },
  { id: 'mesa-jantar-sitio', kind: 'mesa-jantar-sitio', name: 'Mesa jantar madeira maciça', width: 2.2, depth: 1.0, height: 0.88, color: '#a56e3b' },
  { id: 'balcao-cozinha-sitio', kind: 'balcao-cozinha-sitio', name: 'Balcão cozinha c/ cuba (sítio)', width: 2.1, depth: 0.62, height: 1.21, color: '#c6a77e' },
  { id: 'cristaleira-rustica-sitio', kind: 'cristaleira-rustica-sitio', name: 'Cristaleira escura c/ vidro', width: 1.05, depth: 0.46, height: 1.95, color: '#4f3021' },
  { id: 'cama-casal-madeira-sitio', kind: 'cama-casal-madeira-sitio', name: 'Cama casal de madeira', width: 1.61, depth: 2.05, height: 1.11, color: '#523625' },
  { id: 'guarda-roupa-madeira-sitio', kind: 'guarda-roupa-madeira-sitio', name: 'Guarda-roupa madeira almofadado', width: 1.85, depth: 0.58, height: 2.25, color: '#3e2618' },
  { id: 'banco-jardim-vermelho', kind: 'banco-jardim-vermelho', name: 'Banco vermelho do pátio', width: 1.45, depth: 0.57, height: 0.87, color: '#a83232' },
  { id: 'comedouro-passaros-madeira', kind: 'comedouro-passaros-madeira', name: 'Comedouro de pássaros', width: 0.53, depth: 0.53, height: 1.48, color: '#625345' },
  { id: 'floreira-toras', kind: 'floreira-toras', name: 'Floreira de toras c/ flores', width: 1.25, depth: 0.45, height: 0.5, color: '#7a6c54' },
  { id: 'churrasqueira-tijolo', kind: 'churrasqueira-tijolo', name: 'Churrasqueira de tijolo aparente', width: 1.25, depth: 0.72, height: 2.65, color: '#b68c56' },
  { id: 'mesa-octogonal-ripas', kind: 'mesa-octogonal-ripas', name: 'Mesa octogonal ripada', width: 1.35, depth: 1.35, height: 0.76, color: '#7b5c40' },
  { id: 'cadeira-ripa-madeira', kind: 'cadeira-ripa-madeira', name: 'Cadeira dobrável ripada', width: 0.52, depth: 0.56, height: 0.88, color: '#7b5c40' },
  { id: 'banco-roda-carroca', kind: 'banco-roda-carroca', name: 'Banco rodas de carroça', width: 1.65, depth: 0.62, height: 0.94, color: '#554538' },
  { id: 'cama-estofada', kind: 'cama-estofada', name: 'Cama casal com cabeceira estofada', width: 1.6, depth: 2.05, height: 1.15, color: '#7d9c6f' },
  { id: 'cama-cabeceira-madeira', kind: 'cama-cabeceira-madeira', name: 'Cama com cabeceira de madeira', width: 1.45, depth: 1.95, height: 1.0, color: '#ecebe6' },
  { id: 'poltrona-reclinavel', kind: 'poltrona-reclinavel', name: 'Poltrona reclinável de couro', width: 1.0, depth: 0.98, height: 1.05, color: '#5b3b28' },
  { id: 'poltrona-madeira', kind: 'poltrona-madeira', name: 'Poltrona de madeira com almofadas', width: 0.72, depth: 0.78, height: 0.96, color: '#6b4126' },
  { id: 'banco-canto', kind: 'banco-canto', name: 'Banco de canto alemão', width: 1.6, depth: 1.5, height: 0.98, color: '#4f2e1c' },
  { id: 'banco-ripa', kind: 'banco-ripa', name: 'Banco de madeira', width: 1.3, depth: 0.32, height: 0.45, color: '#7a4a2a' },
  { id: 'bau-banco', kind: 'bau-banco', name: 'Baú de madeira', width: 1.0, depth: 0.45, height: 0.48, color: '#5a331f' },
  { id: 'mesa-renda', kind: 'mesa-renda', name: 'Mesa oval com toalha de renda', width: 1.5, depth: 1.05, height: 0.77, color: '#4b2b1b' },
  { id: 'mesa-xadrez', kind: 'mesa-xadrez', name: 'Mesa com toalha xadrez', width: 0.9, depth: 1.6, height: 0.76, color: '#7a4a2a' },
  { id: 'cortina-xadrez', kind: 'cortina-xadrez', name: 'Cortina xadrez', width: 1.6, depth: 0.12, height: 1.4, color: '#9a5a3e' },
  { id: 'sofa-cama-listrado', kind: 'sofa-cama-listrado', name: 'Sofá-cama listrado', width: 1.65, depth: 0.85, height: 0.8, color: '#b5aa9b' },
  { id: 'fogao-lenha', kind: 'fogao-lenha', name: 'Fogão a lenha esmaltado', width: 1.0, depth: 0.5, height: 0.8, color: '#5a2a20' },
  { id: 'mesa-manta', kind: 'mesa-manta', name: 'Mesa de centro com pano', width: 0.9, depth: 0.55, height: 0.46, color: '#5a331f' },
  { id: 'mesa-vidro', kind: 'mesa-vidro', name: 'Mesa de centro de vidro', width: 0.75, depth: 1.05, height: 0.42, color: '#6b4126' },
  { id: 'pufe', kind: 'pufe', name: 'Puff estofado', width: 0.48, depth: 0.45, height: 0.44, color: '#a9c6d8' },
  { id: 'aparador-rustico', kind: 'aparador-rustico', name: 'Aparador rústico com gavetas', width: 1.4, depth: 0.45, height: 0.85, color: '#a5662f' },
  { id: 'bancada-bar', kind: 'bancada-bar', name: 'Balcão alto de madeira', width: 1.5, depth: 0.32, height: 0.07, color: '#4f2a1a' },
  { id: 'prateleira-potes', kind: 'prateleira-potes', name: 'Prateleira com potes', width: 0.36, depth: 0.28, height: 1.85, color: '#e9e2cf' },
  { id: 'adega-nichos', kind: 'adega-nichos', name: 'Torre adega de madeira', width: 0.45, depth: 0.45, height: 1.9, color: '#c6a77e' },
  { id: 'tapete-retalhos', kind: 'tapete-retalhos', name: 'Tapete de couro em retalhos', width: 1.75, depth: 1.7, height: 0.01, color: '#d9d2c6' },
  { id: 'quadro-paisagem', kind: 'quadro-paisagem', name: 'Quadro de paisagem', width: 0.8, depth: 0.04, height: 0.55, color: '#8a5a30' },
  { id: 'disco-parede', kind: 'disco-parede', name: 'Prato de parede', width: 0.34, depth: 0.04, height: 0.34, color: '#b9a37a' },
  { id: 'escudo-redondo', kind: 'escudo-redondo', name: 'Escudo redondo de parede', width: 0.55, depth: 0.04, height: 0.55, color: '#1d2233' },
  { id: 'crucifixo', kind: 'crucifixo', name: 'Crucifixo', width: 0.26, depth: 0.05, height: 0.48, color: '#4b2b1b' },
  { id: 'chapeus', kind: 'chapeus', name: 'Chapéus na parede', width: 0.8, depth: 0.1, height: 0.7, color: '#6b5236' },
  { id: 'cabideiro', kind: 'cabideiro', name: 'Cabideiro com roupas', width: 0.9, depth: 0.14, height: 0.95, color: '#6f7478' },
  { id: 'persiana', kind: 'persiana', name: 'Persiana de madeira', width: 1.2, depth: 0.06, height: 1.4, color: '#8a5a30' },
  { id: 'lustre', kind: 'lustre', name: 'Lustre de cinco braços', width: 0.6, depth: 0.6, height: 0.6, color: '#3a2c22' },
  { id: 'lustre-roda', kind: 'lustre-roda', name: 'Lustre roda de carroça', width: 0.9, depth: 0.9, height: 0.7, color: '#5a331f' },
  { id: 'tripe-fogueira-caldeirao', kind: 'tripe-fogueira-caldeirao', name: 'Tripé de fogueira c/ caldeirão', width: 1.3, depth: 1.3, height: 1.65, color: '#8a806f' },
  { id: 'jabuticabeira', kind: 'jabuticabeira', name: 'Jabuticabeira (frutos no tronco)', width: 3.6, depth: 3.6, height: 3.2, color: '#4c803d' },
  { id: 'flamboyant', kind: 'flamboyant', name: 'Flamboyant em guarda-chuva', width: 6.8, depth: 6.8, height: 5.8, color: '#e8521c' },
  { id: 'buganvilia-magenta', kind: 'buganvilia-magenta', name: 'Buganvília magenta', width: 4.2, depth: 3.8, height: 3.6, color: '#d44684' },
  { id: 'cipreste-italiano', kind: 'cipreste-italiano', name: 'Cipreste italiano', width: 0.75, depth: 0.75, height: 4.8, color: '#3f643b' },
  { id: 'palmeira-fenix', kind: 'palmeira-fenix', name: 'Palmeira-fênix', width: 3.4, depth: 3.4, height: 3.6, color: '#4b863e' },
];

export function snapValue(v, step = 0.1) {
  if (!step || step <= 0) return v;
  return Math.round(v / step) * step;
}

export function snapAngleRad(rad, degStep = 15) {
  const stepRad = (degStep * Math.PI) / 180;
  return Math.round(rad / stepRad) * stepRad;
}

export function distance3D(a, b) {
  if (!a || !b) return 0;
  return Math.hypot(
    Number(b.x) - Number(a.x),
    Number(b.y) - Number(a.y),
    Number(b.z) - Number(a.z)
  );
}

export function polygonArea3D(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    nx += (curr.y - next.y) * (curr.z + next.z);
    ny += (curr.z - next.z) * (curr.x + next.x);
    nz += (curr.x - next.x) * (curr.y + next.y);
  }
  return 0.5 * Math.hypot(nx, ny, nz);
}

export function getOrientedFootprintBox(item) {
  const w = Number(item.width) || 0.5;
  const d = Number(item.depth) || 0.5;
  const h = Number(item.height) || 0.5;
  const rot = Number(item.rotY) || 0;
  const cos = Math.abs(Math.cos(rot));
  const sin = Math.abs(Math.sin(rot));
  const effW = w * cos + d * sin;
  const effD = w * sin + d * cos;
  const x = Number(item.x) || 0;
  const y = Number(item.y) || 0;
  const z = Number(item.z) || 0;
  return {
    minX: x - effW / 2,
    maxX: x + effW / 2,
    minY: y,
    maxY: y + h,
    minZ: z - effD / 2,
    maxZ: z + effD / 2,
    effW,
    effD,
  };
}

export function clampFurnitureToRoom(item, roomBounds) {
  if (!roomBounds) return { ...item };
  const box = getOrientedFootprintBox(item);
  const halfW = box.effW / 2;
  const halfD = box.effD / 2;

  const minCenterX = roomBounds.minX + halfW;
  const maxCenterX = roomBounds.maxX - halfW;
  const minCenterZ = roomBounds.minZ + halfD;
  const maxCenterZ = roomBounds.maxZ - halfD;

  const clampedX =
    minCenterX <= maxCenterX
      ? Math.min(Math.max(item.x, minCenterX), maxCenterX)
      : (roomBounds.minX + roomBounds.maxX) / 2;
  const clampedZ =
    minCenterZ <= maxCenterZ
      ? Math.min(Math.max(item.z, minCenterZ), maxCenterZ)
      : (roomBounds.minZ + roomBounds.maxZ) / 2;

  return { ...item, x: clampedX, z: clampedZ };
}

/** Cadeira encaixada sob a mesa de jantar é uso normal, não batida (vale só com o centro dela fora do tampo). */
export function isTuckedChair(a, b) {
  const chair = [a, b].find((f) => /^cadeira/.test(f.kind || ''));
  const table = [a, b].find((f) => /^mesa-(6|toalha|renda|xadrez)$/.test(f.kind || ''));
  if (!chair || !table) return false;
  const t = getOrientedFootprintBox(table);
  return chair.x < t.minX || chair.x > t.maxX || chair.z < t.minZ || chair.z > t.maxZ;
}

/** Objetos que moram dentro do nicho do armário de vidro. */
const NO_NICHO = ['garrafas', 'porta-retrato', 'concha', 'difusor', 'quadrinho', 'quadrinho-frase'];
/** Peças feitas para ocupar o mesmo lugar: mesa no banco em L e forno embutido no balcão. */
const ENCAIXA = { 'banco-canto': /^mesa-/, 'balcao-gavetoes': /^forno$/ };
const base = (f) => Number(f.elevation ?? WALL_LIFT[f.kind] ?? 0);

/** Os dois móveis ocupam o mesmo espaço? Tapete, peça acima da outra, cadeira sob a mesa e objeto no nicho não contam. */
export function sobrepostos(a, b) {
  if (a.height <= 0.03 || b.height <= 0.03) return false;
  if (base(a) >= base(b) + b.height - 0.01 || base(b) >= base(a) + a.height - 0.01) return false;
  if (isTuckedChair(a, b)) return false;
  if ([[a, b], [b, a]].some(([x, y]) => ENCAIXA[x.kind]?.test(y.kind))) return false;
  if ([[a, b], [b, a]].some(([x, y]) => x.kind === 'armario-vidro' && NO_NICHO.includes(y.kind))) return false;
  return checkCollision(getOrientedFootprintBox(a), getOrientedFootprintBox(b));
}

export function checkCollision(boxA, boxB, margin = 0.005) {
  if (!boxA || !boxB) return false;
  return (
    boxA.minX < boxB.maxX - margin &&
    boxA.maxX > boxB.minX + margin &&
    boxA.minY < boxB.maxY - margin &&
    boxA.maxY > boxB.minY + margin &&
    boxA.minZ < boxB.maxZ - margin &&
    boxA.maxZ > boxB.minZ + margin
  );
}

/**
 * Distância horizontal mínima entre duas caixas AABB no plano XZ (0 se sobrepostas).
 */
function horizontalGap(boxA, boxB) {
  const dx = Math.max(0, boxA.minX - boxB.maxX, boxB.minX - boxA.maxX);
  const dz = Math.max(0, boxA.minZ - boxB.maxZ, boxB.minZ - boxA.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * Checagens automáticas de ergonomia (estilo Floorcery):
 * - Colisões entre móveis
 * - Móvel invadindo o arco de abertura da porta
 * - Passagem estreita (< 0,60 m) entre móveis próximos
 */
export function runErgonomicsChecks(furnitureItems = [], roomBounds = null, doorSwing = null) {
  const findings = [];
  const active = furnitureItems.filter((f) => f.status !== 'demolish');
  const boxes = active.map((f) => ({ item: f, box: getOrientedFootprintBox(f) }));

  // 1. Colisões e passagens estreitas
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (isTuckedChair(a.item, b.item)) continue;
      if (sobrepostos(a.item, b.item)) {
        findings.push({
          severity: 'bad',
          title: `Sobreposição: ${a.item.name} e ${b.item.name}`,
          detail: 'Os dois móveis estão ocupando o mesmo espaço.',
          itemId: a.item.id,
        });
      } else if ([a.item, b.item].every((f) => base(f) < 0.1 && f.height > 0.3)) { // passagem é entre peças do chão
        const gap = horizontalGap(a.box, b.box);
        if (gap > 0.02 && gap < 0.6) {
          findings.push({
            severity: 'warn',
            title: `Passagem estreita (${(gap * 100).toFixed(0)} cm)`,
            detail: `Entre ${a.item.name} e ${b.item.name}. Recomendado mínimo de 60 cm.`,
            itemId: a.item.id,
          });
        }
      }
    }

    // 2. Arco da porta
    if (doorSwing) {
      const b = boxes[i].box;
      const closestX = Math.max(b.minX, Math.min(doorSwing.x, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(doorSwing.z, b.maxZ));
      const dist = Math.hypot(closestX - doorSwing.x, closestZ - doorSwing.z);
      if (dist < doorSwing.radius) {
        findings.push({
          severity: 'bad',
          title: `Porta bloqueada por ${boxes[i].item.name}`,
          detail: `Invade a área de abertura da porta (${doorSwing.radius.toFixed(2)} m).`,
          itemId: boxes[i].item.id,
        });
      }
    }

    // 3. Limite do cômodo
    if (roomBounds) {
      const b = boxes[i].box;
      if (
        b.minX < roomBounds.minX - 0.01 ||
        b.maxX > roomBounds.maxX + 0.01 ||
        b.minZ < roomBounds.minZ - 0.01 ||
        b.maxZ > roomBounds.maxZ + 0.01
      ) {
        findings.push({
          severity: 'bad',
          title: `${boxes[i].item.name} fora da parede`,
          detail: 'Ajuste a posição para caber no cômodo.',
          itemId: boxes[i].item.id,
        });
      }
    }
  }

  return findings;
}

/**
 * Estimador automático de materiais e resumo de reforma para o cômodo.
 */
export function computeRenovationEstimate(roomMeta = {}, furnitureItems = []) {
  const width = Number(roomMeta.width) || 5.2;
  const depth = Number(roomMeta.depth) || 4.1;
  const height = Number(roomMeta.height) || 2.7;

  const floorAreaM2 = width * depth;
  const perimeterM = 2 * (width + depth);
  // Desconta porta padrão (1.68 m²) e janela padrão (2.34 m²)
  const openingsM2 = 1.68 + 2.34;
  const wallAreaM2 = Math.max(0, perimeterM * height - openingsM2);

  // Piso: +10% de perda, caixas de 2,0 m²
  const floorBoxes = Math.ceil((floorAreaM2 * 1.1) / 2.0);
  // Tinta: 2 demãos, rendimento 10 m²/L
  const paintLiters = Math.ceil((wallAreaM2 * 2) / 10);

  const counts = { keep: 0, demolish: 0, build: 0 };
  for (const f of furnitureItems) {
    if (f.status === 'keep') counts.keep++;
    else if (f.status === 'demolish') counts.demolish++;
    else counts.build++;
  }

  return {
    floorAreaM2: Number(floorAreaM2.toFixed(2)),
    perimeterM: Number(perimeterM.toFixed(2)),
    wallAreaM2: Number(wallAreaM2.toFixed(2)),
    floorBoxes,
    paintLiters,
    counts,
  };
}

/**
 * Modelo de terreno de exemplo para o Sítio (60 × 60 m, encosta suave ~6 m de desnível).
 */
export function sampleTerrainHeight(x, z) {
  const slope = 0.08 * x + 0.05 * z;
  const undulation = 0.9 * Math.sin(x * 0.11) * Math.cos(z * 0.09) + 0.45 * Math.cos((x + z) * 0.07);
  return 3.2 + slope + undulation;
}

/**
 * Calcula volumes de corte, aterro e saldo em m³ para um platô retangular sobre o terreno.
 */
export function computeCutFillVolume(plateau, heightFn = sampleTerrainHeight, step = 1.0) {
  const px = Number(plateau?.x) || 0;
  const pz = Number(plateau?.z) || 0;
  const w = Math.max(2, Number(plateau?.w) || 12);
  const d = Math.max(2, Number(plateau?.d) || 10);
  const elev = Number(plateau?.elevation ?? 3.5);

  let cutM3 = 0;
  let fillM3 = 0;
  let samples = 0;
  let minH = Infinity;
  let maxH = -Infinity;
  const cellArea = step * step;

  for (let dx = -w / 2 + step / 2; dx < w / 2; dx += step) {
    for (let dz = -d / 2 + step / 2; dz < d / 2; dz += step) {
      const h = heightFn(px + dx, pz + dz);
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
      const diff = h - elev;
      if (diff > 0) cutM3 += diff * cellArea;
      else fillM3 += -diff * cellArea;
      samples++;
    }
  }

  const netM3 = cutM3 - fillM3;
  const totalMoved = cutM3 + fillM3;
  const trucks12m3 = Math.ceil(Math.max(cutM3, fillM3) / 12);
  const span = Math.max(w, d);
  const avgSlopePct = samples > 0 ? ((maxH - minH) / span) * 100 : 0;

  return {
    cutM3: Number(cutM3.toFixed(1)),
    fillM3: Number(fillM3.toFixed(1)),
    netM3: Number(netM3.toFixed(1)),
    totalMoved: Number(totalMoved.toFixed(1)),
    trucks12m3,
    avgSlopePct: Number(avgSlopePct.toFixed(1)),
  };
}

/** Sol na hora local. `giro`: azimute (graus) para onde aponta o -z da planta; 0 = norte no alto. */
export function computeSunPosition(lat, lon, month, hour, giro = 0) {
  const rad = Math.PI / 180;
  const m = Math.min(12, Math.max(1, Number(month) || 6));
  const h = Math.min(24, Math.max(0, Number(hour) || 12));
  const dayOfYear = Math.round((m - 1) * 30.4 + 15);
  const decl = 23.45 * Math.sin(rad * (360 / 365) * (dayOfYear - 81));
  const lstm = -45;
  const solarTime = h + (lon - lstm) / 15;
  const hourAngle = 15 * (solarTime - 12);

  const latR = lat * rad;
  const declR = decl * rad;
  const haR = hourAngle * rad;

  const sinElev =
    Math.sin(latR) * Math.sin(declR) +
    Math.cos(latR) * Math.cos(declR) * Math.cos(haR);
  const elevR = Math.asin(Math.min(1, Math.max(-1, sinElev)));
  const elevDeg = elevR / rad;

  const cosAz =
    (Math.sin(declR) - Math.sin(latR) * sinElev) /
    (Math.cos(latR) * Math.cos(elevR) + 1e-6);
  let azDeg = Math.acos(Math.min(1, Math.max(-1, cosAz))) / rad;
  if (hourAngle > 0) azDeg = 360 - azDeg;

  const azR = (azDeg - (Number(giro) || 0)) * rad;
  const cosEl = Math.cos(elevR);
  const x = cosEl * Math.sin(azR);
  const y = Math.sin(elevR);
  const z = -cosEl * Math.cos(azR);

  return {
    elevationDeg: Number(elevDeg.toFixed(1)),
    azimuthDeg: Number(azDeg.toFixed(1)),
    isDaylight: elevDeg > 1,
    direction: { x, y, z },
  };
}

export function serializeProject(state) {
  const payload = {
    schema: 'estudio-3d/v1',
    version: '0.14.1',
    savedAt: new Date().toISOString(),
    sceneName: String(state.sceneName || 'Sala Exemplo'),
    city: state.city === 'itajai' ? 'itajai' : 'blumenau',
    sunMonth: Number(state.sunMonth) || 6,
    sunHour: Number(state.sunHour) || 10,
    wallFinish: String(state.wallFinish || 'nevoa'),
    floorFinish: String(state.floorFinish || 'wood-light'),
    measurements: Array.isArray(state.measurements) ? state.measurements : [],
    clipBoxes: Array.isArray(state.clipBoxes) ? state.clipBoxes : [],
    furniture: Array.isArray(state.furniture) ? state.furniture : [],
    bookmarks: Array.isArray(state.bookmarks) ? state.bookmarks : [],
    plateau: state.plateau || { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 },
    plan: state.plan && typeof state.plan === 'object' ? state.plan : null,
    splat: state.splat && typeof state.splat === 'object' ? state.splat : null,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProject(raw) {
  let data;
  try {
    data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    throw new Error('Arquivo JSON inválido.');
  }
  if (!data || typeof data !== 'object' || data.schema !== 'estudio-3d/v1') {
    throw new Error('Formato não reconhecido (esperado estudio-3d/v1).');
  }
  return {
    sceneName: String(data.sceneName || 'Projeto'),
    city: data.city === 'itajai' ? 'itajai' : 'blumenau',
    sunMonth: Math.min(12, Math.max(1, Number(data.sunMonth) || 6)),
    sunHour: Math.min(20, Math.max(5, Number(data.sunHour) || 10)),
    wallFinish: String(data.wallFinish || 'nevoa'),
    floorFinish: String(data.floorFinish || 'wood-light'),
    measurements: Array.isArray(data.measurements) ? data.measurements : [],
    clipBoxes: Array.isArray(data.clipBoxes) ? data.clipBoxes : [],
    furniture: Array.isArray(data.furniture) ? data.furniture : [],
    bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : [],
    plateau: data.plateau && typeof data.plateau === 'object'
      ? {
          x: Number(data.plateau.x) || 0,
          z: Number(data.plateau.z) || 0,
          w: Math.max(2, Number(data.plateau.w) || 12),
          d: Math.max(2, Number(data.plateau.d) || 10),
          elevation: Number(data.plateau.elevation ?? 3.5),
        }
      : { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 },
    plan: data.plan && typeof data.plan === 'object' ? data.plan : null,
    splat: data.splat && typeof data.splat === 'object' ? data.splat : null,
  };
}
