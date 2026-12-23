/**
 * Distâncias ao vivo ao arrastar um móvel: folga livre nos quatro lados até a parede ou o vizinho.
 * A conta é pura (testada no Node); o desenho usa um SVG por cima da cena, sem mexer na renderização.
 */
import { getOrientedFootprintBox } from './geometry.js?v=0.18.0';

export const PASSAGEM_MINIMA = 0.6;
const ALCANCE = 2.5;

/** Folga de `item` em cada lado: { lado, dist, de: {x,z}, ate: {x,z}, apertado }. Só lados com algo até 2,5 m. */
export function folgasLivres(item, { faces = [], others = [] } = {}) {
  const b = getOrientedFootprintBox(item);
  const out = [];
  for (const [axis, sinal] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) {
    const A = axis.toUpperCase();
    const t = axis === 'x' ? 'z' : 'x';
    const T = t.toUpperCase();
    const borda = sinal < 0 ? b[`min${A}`] : b[`max${A}`];
    let melhor = null;
    const tentar = (pos, from, to) => {
      const lo = Math.max(b[`min${T}`], from);
      const hi = Math.min(b[`max${T}`], to);
      const dist = (pos - borda) * sinal;
      if (hi - lo <= 0.05 || dist < -0.005 || dist > ALCANCE) return;
      if (!melhor || dist < melhor.dist) melhor = { dist: Math.max(0, dist), pos, meio: (lo + hi) / 2 };
    };
    for (const f of faces) if (f.axis === axis && f.sinal === -sinal) tentar(f.pos, f.from, f.to);
    for (const o of others) {
      const c = getOrientedFootprintBox(o);
      tentar(sinal < 0 ? c[`max${A}`] : c[`min${A}`], c[`min${T}`], c[`max${T}`]);
    }
    // Encostado (menos de 2 cm) não é passagem.
    if (!melhor || melhor.dist < 0.02) continue;
    out.push({
      lado: `${sinal < 0 ? '-' : '+'}${axis}`,
      dist: melhor.dist,
      de: { [axis]: borda, [t]: melhor.meio },
      ate: { [axis]: melhor.pos, [t]: melhor.meio },
      apertado: melhor.dist < PASSAGEM_MINIMA - 1e-9,
    });
  }
  return out;
}

export const textoFolga = (m) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2).replace('.', ',')} m`);

/** Liga o desenho: enquanto o ponteiro arrasta a peça selecionada, mostra as folgas; ao soltar, somem. */
export function iniciarDistancias(engine, canvas) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'distancias';
  svg.setAttribute('aria-hidden', 'true');
  document.body.append(svg);
  let quadro = 0;
  let inicio = new Map();

  const tela = (x, y, z) => {
    const v = engine.camera.position.clone().set(x, y, z).project(engine.camera);
    const r = canvas.getBoundingClientRect();
    return v.z > 1 ? null : [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  };
  const no = (nome, attrs, pai = svg) => {
    const el = document.createElementNS(NS, nome);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    pai.append(el);
    return el;
  };

  function desenhar() {
    quadro = requestAnimationFrame(desenhar);
    const item = engine.furnitureItems.find((i) => i.id === engine.selectedFurnitureId);
    const antes = item && inicio.get(item.id);
    svg.replaceChildren();
    if (!antes || Math.hypot(item.x - antes[0], item.z - antes[1]) < 0.01) return;
    const y = (Number(item.y) || 0) + 0.05;
    for (const f of folgasLivres(item, engine._snapContext(item.id))) {
      const a = tela(f.de.x, y, f.de.z);
      const b = tela(f.ate.x, y, f.ate.z);
      if (!a || !b) continue;
      const g = no('g', { class: f.apertado ? 'folga apertada' : 'folga' });
      no('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, g);
      const texto = textoFolga(f.dist);
      const mx = (a[0] + b[0]) / 2;
      const my = (a[1] + b[1]) / 2;
      const larg = texto.length * 7.5 + 14;
      no('rect', { x: mx - larg / 2, y: my - 11, width: larg, height: 22, rx: 6 }, g);
      no('text', { x: mx, y: my + 4 }, g).textContent = texto;
    }
  }
  const parar = () => {
    cancelAnimationFrame(quadro);
    quadro = 0;
    svg.replaceChildren();
  };
  // Na janela e na captura: vale mesmo que o arraste trate o evento antes.
  window.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    parar();
    inicio = new Map(engine.furnitureItems.map((i) => [i.id, [i.x, i.z]]));
    quadro = requestAnimationFrame(desenhar);
  }, true);
  window.addEventListener('pointerup', parar, true);
  window.addEventListener('pointercancel', parar, true);
}
