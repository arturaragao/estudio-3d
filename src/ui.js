/**
 * Casca da tela: menus suspensos, "Mais" do celular, recolher a barra de baixo, esconder os painéis (tecla H)
 * e a hora no botão do sol. Os controles continuam ligados pelo app.js; aqui só se abre e fecha.
 */
export function iniciarCasca() {
  const corpo = document.body;
  const menus = [...document.querySelectorAll('details.menu')];
  const fechar = (menos) => menus.forEach((m) => { if (m !== menos) m.open = false; });
  menus.forEach((m) => m.addEventListener('toggle', () => { if (m.open) fechar(m); }));
  document.addEventListener('pointerdown', (e) => fechar(e.target.closest?.('details.menu')), true);
  // Ação escolhida no menu fecha o menu (opções de segmentado e listas ficam abertas).
  document.addEventListener('click', (e) => {
    if (e.target.closest('details.menu [data-fecha]')) fechar();
  });

  const mais = document.getElementById('btn-mais');
  const abrirMais = (on) => {
    corpo.classList.toggle('mais', on);
    mais.setAttribute('aria-expanded', String(on));
  };
  mais.addEventListener('click', () => abrirMais(!corpo.classList.contains('mais')));
  document.querySelectorAll('.tabbar .tab[data-tab]').forEach((b) => b.addEventListener('click', () => {
    abrirMais(false);
    corpo.classList.remove('barra-recolhida');
  }));

  const recolher = document.getElementById('btn-barra');
  recolher.addEventListener('click', () => {
    const on = corpo.classList.toggle('barra-recolhida');
    recolher.textContent = on ? 'Mostrar catálogo' : 'Recolher';
    recolher.setAttribute('aria-expanded', String(!on));
  });

  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') { fechar(); abrirMais(false); corpo.classList.remove('limpo'); }
    if (e.key.toLowerCase() === 'h') corpo.classList.toggle('limpo');
  });
  document.getElementById('btn-limpo').addEventListener('click', () => corpo.classList.add('limpo'));
  document.getElementById('btn-voltar-paineis').addEventListener('click', () => corpo.classList.remove('limpo'));

  // A altura da barra de baixo muda com o conteúdo: o painel da direita para acima dela.
  const barra = document.getElementById('barra-mobiliar');
  new ResizeObserver(() => corpo.style.setProperty('--barra-h', `${barra.offsetHeight}px`)).observe(barra);

  const hora = document.getElementById('sun-hour-val');
  const rotulo = document.getElementById('sun-btn-hora');
  const copiar = () => { rotulo.textContent = hora.textContent; };
  new MutationObserver(copiar).observe(hora, { childList: true, characterData: true, subtree: true });
  copiar();
}
