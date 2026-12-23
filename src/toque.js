/**
 * Toque duplo (função pura): selecionar pede dois cliques ou toques seguidos no mesmo lugar; um só deixa a vista em paz.
 * `antes` e `agora`: { x, y, t } em pixels e milissegundos. `dedo`: folga maior para o toque.
 */
export const ESPERA_DUPLO = 420;
export function toqueDuplo(antes, agora, dedo = false) {
  return Boolean(antes) && agora.t - antes.t <= ESPERA_DUPLO && Math.hypot(agora.x - antes.x, agora.y - antes.y) <= (dedo ? 28 : 8);
}