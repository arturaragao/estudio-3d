/** Próximo nível depois de um quadro que levou `dt` ms: só cai, e só com lentidão seguida (não por um engasgo). */
export function ajustarNivel(e, dt) {
  if (dt > 250) return e; // aba parada ou carga: não conta
  const media = e.media + (dt - e.media) * 0.08;
  const lentos = media > 24.5 ? e.lentos + 1 : 0;
  return lentos > 45 && e.nivel > 0 ? { nivel: e.nivel - 1, media: 16, lentos: 0 } : { nivel: e.nivel, media, lentos };
}
