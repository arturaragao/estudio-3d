/** No celular, põe o desenho no meio do espaço livre entre as barras (só a câmera se move). */

/** Quanto afastar (fator) e deslocar (px) para a caixa `b` caber, centrada, na área `a`. */
export function ajuste(b, a) {
  const fator = Math.max((b.maxX - b.minX) / (a.maxX - a.minX), (b.maxY - b.minY) / (a.maxY - a.minY));
  return { fator, dx: (b.minX + b.maxX) / 2 - (a.minX + a.maxX) / 2, dy: (b.minY + b.maxY) / 2 - (a.minY + a.maxY) / 2 };
}

export function iniciarEnquadramento(engine, canvas, plano) {
  function enquadrar() {
    const planta = plano();
    if (innerWidth >= 900 || engine.envMode !== 'house' || engine.cameraMode === 'walk' || !planta?.rooms?.length) return;
    const { camera, controls } = engine;
    const alto = engine.cameraMode === 'top' ? 0 : 2.2;
    const cantos = planta.rooms.flatMap((r) => [r.x, r.x + r.w].flatMap((x) => [r.z, r.z + r.d].flatMap((z) => [[x, 0, z], [x, alto, z]])));
    const topo = document.querySelector('.topbar').getBoundingClientRect().bottom;
    const base = document.querySelector('.tabbar').getBoundingClientRect().top;
    // Em pé, a largura é o que limita: deixa as pontas passarem um pouco para o desenho não ficar miúdo.
    const folga = engine.cameraMode === 'top' ? -6 : 28;
    const area = { minX: -folga, maxX: innerWidth + folga, minY: topo + 12, maxY: base - 12 };
    for (let volta = 0; volta < 4; volta++) {
      camera.updateMatrixWorld();
      const r = canvas.getBoundingClientRect();
      const b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      for (const [x, y, z] of cantos) {
        const v = camera.position.clone().set(x, y, z).project(camera);
        const px = r.left + ((v.x + 1) / 2) * r.width;
        const py = r.top + ((1 - v.y) / 2) * r.height;
        b.minX = Math.min(b.minX, px); b.maxX = Math.max(b.maxX, px);
        b.minY = Math.min(b.minY, py); b.maxY = Math.max(b.maxY, py);
      }
      const { fator, dx, dy } = ajuste(b, area);
      const dist = camera.position.distanceTo(controls.target);
      const porPx = (2 * dist * Math.tan((camera.fov * Math.PI) / 360)) / r.height;
      // Desloca câmera e alvo no plano da tela; depois aproxima ou afasta em volta do alvo.
      const lado = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(dx * porPx);
      const cima = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(-dy * porPx);
      const passo = lado.add(cima);
      camera.position.add(passo);
      controls.target.add(passo);
      controls.maxDistance = Math.max(controls.maxDistance, dist * fator + 1);
      camera.position.sub(controls.target).multiplyScalar(fator).add(controls.target);
      controls.update();
    }
  }
  const depois = () => setTimeout(enquadrar, 500);
  document.querySelectorAll('[data-cam], [data-plan]').forEach((b) => b.addEventListener('click', depois));
  document.querySelector('.tabbar [data-tab="plan"]').addEventListener('click', depois);
  window.addEventListener('resize', depois);
  setTimeout(enquadrar, 900);
}
