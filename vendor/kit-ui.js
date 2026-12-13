/* Kit UI v2.1 — comportamento mínimo, sem dependência. Incluir no fim do <body>.
   .seg                    controle segmentado; evento 'seg' com detail = índice
   [data-open="id"]        abre a .sheet com esse id (.sheet.modal escurece o fundo); [data-close], véu e Esc fecham;
                           arrastar a folha para baixo fecha (distância > 30% ou velocidade > 0,11 px/ms); foco preso e devolvido
   kitui.toast(msg, acao, fn)   aviso de 4 s com "Desfazer"
   kitui.go(fn)            troca de tela com View Transition quando houver
   kitui.animar(lista)     anima entrada/saída de itens (auto-animate 0.11.0 do CDN; sem rede, segue sem animar)
   kitui.vibrar()          toque leve (só Android; iOS ignora)
   .nav                    ganha .rolou quando a página rola (vidro + linha só quando há conteúdo por baixo) */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const FOCAVEL = 'a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])';

  const seg = el => {
    const bs = $$(':scope > button', el);
    let th = el.querySelector('.seg-thumb');
    if (!th) { th = document.createElement('span'); th.className = 'seg-thumb'; el.prepend(th); }
    el.setAttribute('role', 'tablist');
    el.style.setProperty('--n', bs.length);
    const set = (i, avisa) => {
      el.style.setProperty('--i', i);
      bs.forEach((b, j) => { b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', j === i); });
      if (avisa) el.dispatchEvent(new CustomEvent('seg', { detail: i }));
    };
    bs.forEach((b, i) => b.addEventListener('click', () => set(i, true)));
    set(Math.max(0, bs.findIndex(b => b.getAttribute('aria-selected') === 'true')), false);
  };

  let scrim, origem = null;
  const sheet = (id, on, ev) => {
    const s = document.getElementById(id); if (!s) return;
    if (!scrim) { scrim = document.createElement('div'); scrim.className = 'scrim'; document.body.append(scrim); scrim.addEventListener('click', fecharTudo); }
    if (on) {
      origem = document.activeElement;
      if (ev && ev.clientX) { s.style.setProperty('--ox', ev.clientX + 'px'); s.style.setProperty('--oy', ev.clientY + 'px'); }
      s.style.removeProperty('--arrasto');
    }
    s.classList.toggle('on', on);
    s.setAttribute('aria-hidden', !on);
    scrim.classList.toggle('on', on && s.classList.contains('modal'));
    if (on) (s.querySelector('[autofocus]') || s.querySelector(FOCAVEL) || s).focus({ preventScroll: true });
    else if (origem && origem.focus) origem.focus({ preventScroll: true });
  };
  const fecharTudo = () => $$('.sheet.on').forEach(s => sheet(s.id, false));

  const arrastavel = s => {
    let y0 = 0, t0 = 0, dy = 0, ativo = false;
    s.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || s.scrollTop > 0 || e.target.closest('input,textarea,select,.seg')) return;
      ativo = true; y0 = e.clientY; t0 = performance.now(); dy = 0;
    });
    s.addEventListener('pointermove', e => {
      if (!ativo) return;
      dy = Math.max(0, e.clientY - y0);
      if (dy > 10) { s.classList.add('arrastando'); s.style.setProperty('--arrasto', dy + 'px'); }
    });
    const solta = () => {
      if (!ativo) return; ativo = false; s.classList.remove('arrastando');
      const v = dy / Math.max(1, performance.now() - t0);
      if (dy > s.offsetHeight * .3 || v > .11) sheet(s.id, false); else s.style.setProperty('--arrasto', '0px');
    };
    s.addEventListener('pointerup', solta); s.addEventListener('pointercancel', solta);
  };

  let tEl, tTimer;
  const toast = (msg, acao, fn) => {
    if (!tEl) { tEl = document.createElement('div'); tEl.className = 'toast'; tEl.setAttribute('role', 'status'); document.body.append(tEl); }
    tEl.replaceChildren();
    const sp = document.createElement('span'); sp.textContent = msg; tEl.append(sp);
    if (acao) { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = acao; b.onclick = () => { fn && fn(); tEl.classList.remove('on'); }; tEl.append(b); }
    tEl.classList.remove('on'); void tEl.offsetWidth; tEl.classList.add('on');
    clearTimeout(tTimer); tTimer = setTimeout(() => tEl.classList.remove('on'), 4000);
  };

  const go = fn => (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) ? document.startViewTransition(fn) : fn();
  const animar = async el => { try { const m = await import('https://cdn.jsdelivr.net/npm/@formkit/auto-animate@0.11.0/+esm'); m.default(el, { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' }); } catch (_) {} };
  const vibrar = (ms = 8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (_) {} };

  const navs = () => { const r = scrollY > 4; $$('.nav').forEach(n => n.classList.toggle('rolou', r)); };

  const init = (r = document) => {
    $$('.seg', r).forEach(seg);
    $$('.sheet', r).forEach(s => { s.setAttribute('aria-hidden', !s.classList.contains('on')); if (!s.getAttribute('role')) s.setAttribute('role', 'dialog'); arrastavel(s); });
    $$('[data-open]', r).forEach(b => b.addEventListener('click', e => sheet(b.dataset.open, true, e)));
    $$('[data-close]', r).forEach(b => b.addEventListener('click', fecharTudo));
    navs();
  };
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharTudo();
    if (e.key === 'Tab') { const s = document.querySelector('.sheet.on.modal'); if (!s) return;
      const f = $$(FOCAVEL, s); if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  addEventListener('scroll', navs, { passive: true });
  window.kitui = { init, sheet, fecharTudo, toast, go, animar, vibrar };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', () => init()) : init();
})();
