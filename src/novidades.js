// Selo de versão e folha "O que há de novo". A versão mostrada é a do código realmente carregado (?v= deste módulo).
export const versaoAberta = new URL(import.meta.url).searchParams.get('v') || 'local';

/** Compara versões "a.b.c": > 0 se a for mais nova que b. */
export function comparaVersao(a, b) {
  const p = String(a).split('.').map(Number), q = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (p[i] || 0) - (q[i] || 0); if (d) return d; }
  return 0;
}

const el = (tag, cls, txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt) n.textContent = txt; return n; };
const lerJson = async (nome) => {
  const r = await fetch(`${nome}?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

export function iniciarNovidades() {
  const selo = document.getElementById('btn-versao'), corpo = document.getElementById('novidades-corpo');
  const estado = document.getElementById('versao-estado'), atualizar = document.getElementById('btn-atualizar');
  if (!selo || !corpo) return;
  selo.textContent = `v${versaoAberta}`;

  async function conferir() {
    try {
      const { version } = await lerJson('version.json');
      const nova = versaoAberta !== 'local' && comparaVersao(version, versaoAberta) > 0;
      selo.textContent = nova ? `v${versaoAberta} · atualizar` : `v${versaoAberta}`;
      selo.classList.toggle('nova', nova);
      atualizar.hidden = !nova;
      estado.textContent = nova ? `Você está na ${versaoAberta}. Já saiu a ${version}.` : `Versão ${versaoAberta}. É a mais nova.`;
    } catch { estado.textContent = `Versão ${versaoAberta}. Sem internet para conferir se há outra.`; }
  }

  async function listar() {
    try {
      const d = await lerJson('novidades.json');
      const nos = [];
      for (const v of d.versoes) {
        nos.push(el('div', 't-foot muted', `${v.v} · ${v.data}`));
        const ul = el('ul', 'novidades');
        for (const i of v.itens) { const li = el('li'); li.append(el('b', '', i.t), el('span', 't-sub muted', i.como)); ul.append(li); }
        nos.push(ul);
      }
      nos.push(el('div', 't-foot muted', 'Em construção, ainda não está no site'));
      const ul = el('ul', 'novidades obra');
      for (const t of d.emConstrucao) ul.append(el('li', 't-sub', t));
      nos.push(ul);
      corpo.replaceChildren(...nos);
    } catch { corpo.textContent = 'Não foi possível carregar a lista agora.'; }
  }

  selo.addEventListener('click', (e) => { window.kitui?.sheet('sheet-novidades', true, e); conferir(); listar(); });
  atualizar.addEventListener('click', () => { const u = new URL(location.href); u.searchParams.set('r', Date.now()); location.replace(u); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) conferir(); });
  conferir();
}
