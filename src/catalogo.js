/** Categorias, busca e medida curta do catálogo (funções puras, testadas no Node). */
export const CATEGORIAS = [
  ['todos', 'Todos'], ['sala', 'Sala'], ['quarto', 'Quarto'], ['cozinha', 'Cozinha'],
  ['escritorio', 'Escritório'], ['decoracao', 'Decoração'], ['gatos', 'Gatos'], ['banho', 'Banho e lavanderia'], ['externa', 'Área externa'],
];

const GRUPOS = {
  sala: 'sofa-capa rack-nicho sofa-3 poltrona mesa-centro tv painel-tv rack painel-liso rack-sala tv-articulada estante mesa-redonda luminaria poltrona-reclinavel poltrona-madeira mesa-manta mesa-vidro pufe aparador-rustico cortina-xadrez sofa-cama-listrado',
  quarto: 'cama-casal cama-solteiro criado guarda-roupa guarda-roupa-4p guarda-roupa-correr prateleira-cabeceira frigobar-mesa comoda armario guarda-roupa-canto tv-prata cortina-dupla ar-janela cama-estofada cama-cabeceira-madeira cabideiro',
  cozinha: 'mesa-toalha cadeira-concha mesa-6 cadeira banqueta carrinho balcao-gavetoes bancada-granito torneira cooktop coifa aereo-vidro torre-fornos forno microondas utensilios escorredor geladeira armario-alto armario-vidro gabinete-pia aereo-branco garrafas carrinho-metal balcao-cozinha-cuba mesa-renda mesa-xadrez banco-canto banco-ripa bancada-bar prateleira-potes adega-nichos fogao-lenha',
  escritorio: 'escrivaninha prateleira cadeira-giratoria gabinete-impressora impressora',
  gatos: 'arranhador arranhador-parede alimentador fonte cacto toca caixa-areia', banho: 'maquina-lavar tanque-lavanderia gabinete-banheiro vaso-sanitario bancada-banheiro bancada-banheiro-e box-vidro chuveiro toalheiro-argola toalheiro-barra barra-toalha lixeira-inox porta-papel gabinete-tanque bancada-lavanderia varal-teto',
  externa: 'mesa-gourmet-bancos espreguicadeira-piscina pergolado-madeira churrasqueira-porta registro-exaustor condensadora arvore-ipe-florido arvore-citrica palmeira-imperial',
};
const DE = new Map(Object.entries(GRUPOS).flatMap(([c, ids]) => ids.split(' ').map((id) => [id, c])));

export const categoriaDe = (id) => DE.get(id) || 'decoracao';

const simples = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function passaNoFiltro(item, categoria = 'todos', busca = '') {
  if (busca.trim()) return simples(item.name).includes(simples(busca));
  return categoria === 'todos' || (item.categoria || categoriaDe(item.id)) === categoria;
}

const n = (v) => v.toFixed(2).replace('.', ',');
export const medidaCurta = (item) => `${n(item.width)} × ${n(item.depth)} m`;
