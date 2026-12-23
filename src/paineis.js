/**
 * Catálogo (categorias e busca), "Trocar por" com miniaturas, fita do sol e nome do projeto no Sítio.
 * Tudo aciona os controles que o app.js já liga.
 */
import { CATEGORIAS, categoriaDe, passaNoFiltro } from './catalogo.js?v=0.17.0';
import { mostrarMiniaturas } from './miniaturas.js?v=0.17.0';
import { FURNITURE_CATALOG } from './geometry.js?v=0.17.0';

const $ = (id) => document.getElementById(id);

function catalogo() {
  const grade = $('catalog-grid');
  const busca = $('cat-busca');
  const abas = $('cat-abas');
  let atual = 'todos';
  const filtrar = () => {
    let n = 0;
    for (const b of grade.children) {
      b.hidden = !passaNoFiltro(FURNITURE_CATALOG.find((i) => i.id === b.dataset.id), atual, busca.value);
      if (!b.hidden) n++;
    }
    $('cat-vazio').hidden = n > 0;
    grade.scrollLeft = 0;
  };
  for (const [id, nome] of CATEGORIAS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = nome;
    b.dataset.categoria = id;
    b.setAttribute('aria-pressed', String(id === atual));
    b.addEventListener('click', () => {
      atual = id;
      busca.value = '';
      for (const x of abas.children) x.setAttribute('aria-pressed', String(x === b));
      filtrar();
    });
    abas.append(b);
  }
  busca.addEventListener('input', filtrar);
  grade.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { grade.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  mostrarMiniaturas(grade);
}

function trocarPor(engine) {
  const caixa = $('trocar-minis');
  const todos = $('btn-trocar-todos');
  let aberto = false;
  const montar = () => {
    const sel = engine.getSelectedFurniture();
    if (!sel) return;
    const cat = categoriaDe(sel.kind);
    const outros = FURNITURE_CATALOG.filter((i) => i.kind !== sel.kind);
    const perto = (i) => (categoriaDe(i.id) === cat ? 0 : 1);
    const lista = [...outros].sort((a, b) => perto(a) - perto(b));
    caixa.replaceChildren(...lista.slice(0, aberto ? lista.length : 4).map((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = item.name;
      b.setAttribute('aria-label', `Trocar por ${item.name}`);
      b.innerHTML = `<img data-mini="${item.id}" alt="" width="64" height="45">${aberto ? `<span>${item.name}</span>` : ''}`;
      b.addEventListener('click', () => {
        const s = $('sel-swap');
        s.value = item.id;
        s.dispatchEvent(new Event('change'));
      });
      return b;
    }));
    caixa.classList.toggle('aberto', aberto);
    todos.textContent = aberto ? 'Ver menos' : `Ver ${lista.length}`;
    todos.setAttribute('aria-expanded', String(aberto));
    mostrarMiniaturas(caixa);
  };
  todos.addEventListener('click', () => { aberto = !aberto; montar(); });
  // O app escreve o nome a cada seleção ou troca.
  new MutationObserver(() => { aberto = false; montar(); }).observe($('sel-name'), { childList: true });
}

function fitaDoSol() {
  const hora = $('sun-hour');
  const mes = $('sun-month');
  const tocar = $('btn-sol-tocar');
  let relogio = 0;
  const por = (el, v) => { el.value = v; el.dispatchEvent(new Event('input')); };
  const parar = () => {
    clearInterval(relogio);
    relogio = 0;
    tocar.setAttribute('aria-pressed', 'false');
  };
  tocar.addEventListener('click', () => {
    if (relogio) return parar();
    tocar.setAttribute('aria-pressed', 'true');
    relogio = setInterval(() => {
      if (!$('sec-sun').classList.contains('ativa')) return parar();
      por(hora, (Number(hora.value) + 0.5) % 24);
    }, 350);
  });
  hora.addEventListener('pointerdown', parar);
  $('btn-sol-agora').addEventListener('click', () => {
    parar();
    const d = new Date();
    por(mes, d.getMonth() + 1);
    por(hora, Math.min(23.5, Math.round((d.getHours() + d.getMinutes() / 60) * 2) / 2));
  });
  $('btn-sol-fechar').addEventListener('click', () => { parar(); $('btn-sun-panel').click(); });
  const nome = $('sun-month-val');
  const rotulo = $('sol-data-mes');
  const copiar = () => { rotulo.textContent = nome.textContent; };
  new MutationObserver(copiar).observe(nome, { childList: true });
  copiar();
}

function nomeDoSitio() {
  const lista = $('nuvem-lista');
  const rotulo = $('scene-sitio');
  new MutationObserver(() => {
    rotulo.textContent = lista.querySelector('[aria-current="true"] .cell-t')?.textContent.trim() || 'Sítio';
  }).observe(lista, { childList: true, subtree: true, attributes: true });
}

export function iniciarPaineis(engine) {
  catalogo();
  trocarPor(engine);
  fitaDoSol();
  nomeDoSitio();
}
