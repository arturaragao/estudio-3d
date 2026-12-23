/**
 * Painel da aba Planta para andares e cenários de ampliação:
 * seletor Térreo / Superior / Os dois, seletor de cenário ("Atual" + cada cenário da planta),
 * "mostrar diferença" e o cartão de comparação (áreas, cômodos e custo estimado).
 * A lógica fica em scenarios.js; aqui é só tela.
 */
import { andarDe } from './floorplan.js?v=0.18.1';
import { CUSTO_M2_PADRAO, VISTA_PADRAO, compararCenario, findScenario } from './scenarios.js?v=0.18.1';

const CHAVE_CUSTO = 'estudio3d-custo-m2';
const ANDARES = [['terreo', 'Térreo'], ['superior', 'Superior'], ['ambos', 'Os dois']];

const fmt = (n, d = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const real = (n) => Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function lerCusto() {
  try {
    const v = Number(localStorage.getItem(CHAVE_CUSTO));
    return Number.isFinite(v) && v > 0 ? v : CUSTO_M2_PADRAO;
  } catch {
    return CUSTO_M2_PADRAO;
  }
}

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  n.append(...kids.filter(Boolean));
  return n;
}

/** Tem algo no andar de cima (na planta ou em algum cenário)? */
export function temSuperior(plan) {
  if (!plan) return false;
  if (plan.rooms.some((r) => andarDe(r) === 1)) return true;
  return (plan.cenarios || []).some((c) => c.adiciona.some((r) => andarDe(r) === 1) || c.altera.some((a) => a.andar === 1));
}

/**
 * root: elemento vazio onde o painel é desenhado. onVista(vista) é chamado a cada troca.
 * Devolve { render(plan), vista() }.
 */
export function criarPainelCenarios(root, onVista) {
  const vista = { ...VISTA_PADRAO };
  let custoM2 = lerCusto();
  let planAtual = null;

  const mudar = (parcial) => {
    Object.assign(vista, parcial);
    onVista({ ...vista });
    render(planAtual);
  };

  function cartao(plan, cen) {
    const c = compararCenario(plan, cen, custoM2);
    const linha = (rotulo, a, b) => el('tr', {}, el('th', { scope: 'row', text: rotulo }), el('td', { class: 'num', text: a }), el('td', { class: 'num', text: b }));
    const tabela = el('table', { class: 'cen-tabela' },
      el('thead', {}, el('tr', {}, el('th', { text: '' }), el('th', { text: 'Atual' }), el('th', { text: cen.nome }))),
      el('tbody', {},
        linha('Térreo (m²)', fmt(c.antes.area.terreo), fmt(c.depois.area.terreo)),
        linha('Superior (m²)', fmt(c.antes.area.superior), fmt(c.depois.area.superior)),
        linha('Total (m²)', fmt(c.antes.area.total), fmt(c.depois.area.total)),
        linha('Quartos', String(c.antes.quartos), String(c.depois.quartos)),
        linha('Suítes', String(c.antes.suites), String(c.depois.suites)),
        linha('Banheiros', String(c.antes.banheiros), String(c.depois.banheiros)),
      ));
    const campo = el('input', {
      type: 'number', min: '0', step: '100', value: String(custoM2), class: 'num', 'aria-label': 'Valor por m² em reais',
      onchange: (e) => {
        const v = Number(e.target.value);
        if (!Number.isFinite(v) || v <= 0) return;
        custoM2 = v;
        try {
          localStorage.setItem(CHAVE_CUSTO, String(v));
        } catch { /* sem armazenamento: vale só agora */ }
        render(planAtual);
      },
    });
    return el('div', { class: 'group cen-cartao' },
      cen.descricao ? el('p', { class: 't-foot', text: cen.descricao }) : null,
      tabela,
      el('p', { class: 't-foot', text: `${fmt(c.m2Novos)} m² novos${c.removidos ? ` · ${c.removidos} cômodo(s) saem` : ''}` }),
      el('div', { class: 'field-compact' }, el('label', { text: 'Valor por m² (R$)' }), campo),
      el('p', { class: 'cen-custo', text: `Estimativa: ${real(c.custo)}` }),
      el('p', { class: 't-foot muted', text: 'Estimativa grosseira (m² novos × valor por m²), sem acabamento fino, projeto nem demolição. Estrutura de segundo andar (laje, pilares, fundação) precisa de engenheiro.' }),
    );
  }

  function render(plan) {
    planAtual = plan;
    root.replaceChildren();
    if (!plan) return;
    const cens = plan.cenarios || [];
    if (vista.cenario !== 'atual' && !findScenario(plan, vista.cenario)) vista.cenario = 'atual';
    const superior = temSuperior(plan);
    if (!superior && vista.andar !== 'ambos') vista.andar = 'ambos';
    if (!superior && !cens.length) return;

    if (superior) {
      root.append(el('div', { class: 'seg', role: 'group', 'aria-label': 'Andar mostrado' },
        ...ANDARES.map(([id, nome]) => el('button', {
          type: 'button', 'aria-pressed': String(vista.andar === id), 'aria-selected': String(vista.andar === id), text: nome, onclick: () => mudar({ andar: id }),
        }))));
      window.kitui?.init(root); // o kit só monta o trilho nos .seg que já existiam na abertura
    }
    if (cens.length) {
      const sel = el('select', { 'aria-label': 'Cenário', onchange: (e) => mudar({ cenario: e.target.value }) },
        el('option', { value: 'atual', text: 'Atual' }),
        ...cens.map((c) => el('option', { value: c.id, text: c.nome })));
      sel.value = vista.cenario;
      const dif = el('input', { type: 'checkbox', onchange: (e) => mudar({ diferenca: e.target.checked }) });
      dif.checked = vista.diferenca;
      root.append(
        el('div', { class: 'field-compact' }, el('label', { text: 'Cenário' }), sel),
        el('label', { class: 'cen-dif t-foot' }, dif, ' Mostrar diferença (o que sai em vermelho)'),
      );
      const cen = findScenario(plan, vista.cenario);
      if (cen) root.append(el('p', { class: 't-foot muted', text: 'Verde: cômodo novo ou alterado. Para mudar o cenário, edite o arquivo da planta; os cômodos novos não se arrastam na tela.' }), cartao(plan, cen));
    }
  }

  return { render, vista: () => ({ ...vista }) };
}
