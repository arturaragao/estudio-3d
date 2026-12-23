/**
 * Cenários de ampliação (funções puras, sem Three.js, testáveis no Node).
 * Um cenário descreve, sobre a planta atual, os cômodos que adiciona, remove e altera:
 * { id, nome, descricao, adiciona: [cômodos], remove: [ids], altera: [{ id, ...campos }] }.
 */
import { andarDe, cleanRoom, roomArea } from './floorplan.js?v=0.18.0';

export const CUSTO_M2_PADRAO = 3000;
export const VISTA_PADRAO = Object.freeze({ andar: 'ambos', cenario: 'atual', diferenca: false });

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Planta com o cenário aplicado. Marca status nos cômodos: 'construir' (novo), 'alterado'
 * e, com { diferenca: true }, mantém os removidos marcados 'remover' (só para desenhar).
 */
export function applyScenario(plan, scenario, { diferenca = false } = {}) {
  const next = structuredClone(plan);
  delete next.cenarios;
  if (!scenario) return next;
  const remove = new Set(scenario.remove || []);
  const altera = new Map((scenario.altera || []).map((a) => [a.id, a]));
  const ids = new Set();
  const rooms = [];
  next.rooms.forEach((room, i) => {
    if (remove.has(room.id)) {
      if (diferenca) rooms.push({ ...room, status: 'remover' });
      ids.add(room.id);
      return;
    }
    const a = altera.get(room.id);
    if (!a) {
      ids.add(room.id);
      rooms.push(room);
      return;
    }
    const merged = { ...room, ...a, id: room.id };
    // Cor ou piso trocado pelo cenário vale sobre o que foi pintado face a face na planta atual.
    if ('wall' in a) delete merged.faces;
    if ('floor' in a) delete merged.floorSkin;
    if (!('andar' in a) && room.andar) merged.andar = room.andar;
    if ('andar' in a && !a.andar) delete merged.andar;
    rooms.push({ ...cleanRoom(merged, i, ids), status: 'alterado' });
  });
  (scenario.adiciona || []).forEach((r, j) => rooms.push({ ...cleanRoom(r, next.rooms.length + j, ids), status: 'construir' }));
  next.rooms = rooms;
  return next;
}

/** Cenário pelo id dentro da planta (null = planta atual). */
export function findScenario(plan, id) {
  return (plan?.cenarios || []).find((c) => c.id === id) || null;
}

/**
 * O que a tela mostra: cenário escolhido aplicado e só o andar escolhido
 * (andar: 'terreo' | 'superior' | 'ambos'). Nunca devolve planta sem cômodos.
 */
export function planParaVista(plan, vista = VISTA_PADRAO) {
  const v = { ...VISTA_PADRAO, ...vista };
  const shown = applyScenario(plan, findScenario(plan, v.cenario), { diferenca: v.diferenca });
  if (v.andar === 'terreo' || v.andar === 'superior') {
    const alvo = v.andar === 'superior' ? 1 : 0;
    const so = (list) => (list || []).filter((o) => andarDe(o) === alvo);
    const rooms = so(shown.rooms);
    if (rooms.length) {
      shown.rooms = rooms;
      shown.openings = so(shown.openings);
      shown.lights = so(shown.lights);
      shown.fixtures = so(shown.fixtures);
    }
  }
  return shown;
}

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Conta pelos nomes: quartos (suítes incluídas), suítes e banheiros. */
export function contarComodos(rooms) {
  let quartos = 0;
  let suites = 0;
  let banheiros = 0;
  for (const r of rooms || []) {
    const n = semAcento(r.name);
    if (/banh|lavabo|\bwc\b/.test(n)) {
      banheiros++;
      continue;
    }
    if (/suite/.test(n)) {
      suites++;
      quartos++;
    } else if (/quarto|dormit/.test(n)) {
      quartos++;
    }
  }
  return { quartos, suites, banheiros };
}

/** Área de cômodos por andar (m², pelo eixo das paredes). */
export function areaPorAndar(rooms) {
  const out = { terreo: 0, superior: 0 };
  for (const r of rooms || []) out[andarDe(r) ? 'superior' : 'terreo'] += roomArea(r);
  return { terreo: r2(out.terreo), superior: r2(out.superior), total: r2(out.terreo + out.superior) };
}

/**
 * Números do cartão de comparação de um cenário contra a planta atual.
 * m² novos = cômodos novos + o que os alterados cresceram (encolher não devolve dinheiro).
 */
export function compararCenario(plan, scenario, custoM2 = CUSTO_M2_PADRAO) {
  const depois = applyScenario(plan, scenario);
  const antes = new Map(plan.rooms.map((r) => [r.id, r]));
  let novos = 0;
  for (const r of depois.rooms) {
    if (r.status === 'construir') novos += roomArea(r);
    else if (r.status === 'alterado') {
      const o = antes.get(r.id);
      const cresceu = roomArea(r) - roomArea(o);
      const mudouAndar = andarDe(r) !== andarDe(o);
      novos += mudouAndar ? roomArea(r) : Math.max(0, cresceu);
    }
  }
  const valor = Number.isFinite(Number(custoM2)) && Number(custoM2) >= 0 ? Number(custoM2) : CUSTO_M2_PADRAO;
  return {
    antes: { area: areaPorAndar(plan.rooms), ...contarComodos(plan.rooms) },
    depois: { area: areaPorAndar(depois.rooms), ...contarComodos(depois.rooms) },
    m2Novos: r2(novos),
    custo: Math.round(novos * valor),
    custoM2: valor,
    removidos: (scenario?.remove || []).filter((id) => antes.has(id)).length,
  };
}
