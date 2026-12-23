/**
 * No celular, mantém o desenho no espaço livre entre as barras (só a câmera se move):
 * enquadra a planta ao trocar de vista (no 2D, também quando um painel abre) e traz a peça escolhida
 * para cima do painel.
 */

/** Quanto afastar (fator) e deslocar (px) para a caixa `b` caber, centrada, na área `a`. */
export function ajuste(b, a) {
  const fator = Math.max((b.maxX - b.minX) / (a.maxX - a.minX), (b.maxY - b.minY) / (a.maxY - a.minY));
  return { fator, dx: (b.minX + b.maxX) / 2 - (a.minX + a.maxX) / 2, dy: (b.minY + b.maxY) / 2 - (a.minY + a.maxY) / 2 };
}

export function iniciarEnquadramento(engine, canvas, plano) {
  const naTela = ([x, y, z]) => {
    const r = canvas.getBoundingClientRect();
    const v = engine.camera.position.clone().set(x, y, z).project(engine.camera);
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  };

  /** Faixa livre entre a barra de cima e o que estiver aberto embaixo. */
  function areaLivre() {
    const topo = Math.max(...[...document.querySelectorAll('.topbar, .tool-hint')].filter((x) => x.textContent.trim()).map((x) => x.getBoundingClientRect().bottom));
    const bases = [...document.querySelectorAll('.tabbar, .studio-panel:not(.recolhido), .barra-mobiliar')]
      .filter((e) => e.checkVisibility({ visibilityProperty: true }))
      // A posição final (sem contar a animação de entrada) vem do estilo, não do retângulo na tela.
      .map((e) => innerHeight - (parseFloat(getComputedStyle(e).bottom) || 0) - e.offsetHeight);
    return { minY: topo + 12, maxY: Math.min(innerHeight, ...bases) - 12 };
  }

  /** Desloca câmera e alvo no plano da tela, levando o que está em (dx, dy) px do meio para o meio. */
  function deslocar(dx, dy) {
    const { camera, controls } = engine;
    camera.updateMatrixWorld();
    const porPx = (2 * camera.position.distanceTo(controls.target) * Math.tan((camera.fov * Math.PI) / 360)) / canvas.getBoundingClientRect().height;
    const lado = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(dx * porPx);
    const passo = camera.position.clone().setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(-dy * porPx).add(lado);
    camera.position.add(passo);
    controls.target.add(passo);
  }

  function planta() {
    const { camera, controls } = engine;
    const rooms = plano()?.rooms;
    if (!rooms?.length) return;
    const emCima = engine.cameraMode === 'top';
    const cantos = rooms.flatMap((r) => [r.x, r.x + r.w].flatMap((x) => [r.z, r.z + r.d].flatMap((z) => (emCima ? [[x, 0, z]] : [[x, 0, z], [x, 2.2, z]]))));
    // Em pé, a largura é o que limita: em 3D as pontas passam um pouco; no 2D a planta fica inteira.
    const folga = emCima ? -10 : 28;
    const area = { minX: -folga, maxX: innerWidth + folga, ...areaLivre() };
    for (let volta = 0; volta < 4; volta++) {
      camera.updateMatrixWorld();
      const pontos = cantos.map(naTela);
      const xs = pontos.map((p) => p[0]);
      const ys = pontos.map((p) => p[1]);
      const { fator, dx, dy } = ajuste({ minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }, area);
      deslocar(dx, dy);
      controls.maxDistance = Math.max(controls.maxDistance, camera.position.distanceTo(controls.target) * fator + 1);
      camera.position.sub(controls.target).multiplyScalar(fator).add(controls.target);
      controls.update();
    }
    engine.invalidar();
  }

  function peca() {
    const item = engine.getSelectedFurniture();
    if (!item) return;
    const area = areaLivre();
    const meio = [item.x, (Number(item.y) || 0) + (Number(item.elevation) || 0) + item.height / 2, item.z];
    for (let volta = 0; volta < 3; volta++) {
      engine.camera.updateMatrixWorld();
      const [x, y] = naTela(meio);
      if (volta === 0 && x > 40 && x < innerWidth - 40 && y > area.minY + 30 && y < area.maxY - 40) return;
      deslocar(x - innerWidth / 2, y - (area.minY + area.maxY) / 2);
      engine.controls.update();
    }
    engine.invalidar();
  }

  let vista = '';
  let escolhida = '';
  let espera = 0;
  // Só age quando algo muda, para não desfazer o zoom que a pessoa deu.
  setInterval(() => {
    if (innerWidth >= 900 || engine.envMode !== 'house' || engine.cameraMode === 'walk') { vista = ''; return; }
    const base = Math.round(areaLivre().maxY);
    const v = `${engine.cameraMode} ${innerWidth}x${innerHeight} ${plano()?.id} ${engine.cameraMode === 'top' ? base : ''}`;
    const s = engine.selectedFurnitureId ? `${engine.selectedFurnitureId} ${base}` : '';
    if (v === vista && s === escolhida) return;
    const mudouVista = v !== vista;
    vista = v;
    escolhida = s;
    clearTimeout(espera);
    espera = setTimeout(() => { if (mudouVista) planta(); if (s) peca(); }, 350);
  }, 250);
}
