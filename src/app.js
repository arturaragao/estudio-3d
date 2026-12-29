import { iniciarNovidades, versaoAberta } from './novidades.js?v=0.23.2';
import { iniciarCasca } from './ui.js?v=0.23.2';
import { iniciarDistancias } from './distancias.js?v=0.23.2';
import { medidaCurta } from './catalogo.js?v=0.23.2';
import { iniciarPaineis } from './paineis.js?v=0.23.2';
import { iniciarEnquadramento } from './enquadrar.js?v=0.23.2';
import {
  FLOOR_FINISHES,
  FURNITURE_CATALOG,
  REFORM_STATUS,
  WALL_FINISHES,
  computeCutFillVolume,
  computeRenovationEstimate,
  parseProject,
  runErgonomicsChecks,
  serializeProject,
} from './geometry.js?v=0.23.2';
import { StudioEngine } from './studio-engine.js?v=0.23.2';
import { gravarAjustes, guardarCopia, listarCopias } from './copias.js?v=0.23.2';
import { criarCasaPendente } from './casa-conta.js?v=0.23.2';
import { PLAN_PENDING, PLAN_PRESETS, atualizarProjeto } from './plan-presets.js?v=0.23.2';
import { addOpening, findOverlaps, openingsOfRoom, removeOpening, sanitizePlan, setRoomRect, suggestNewRoom } from './floorplan.js?v=0.23.2';
import { heightAtLocal, lotStats, parsePack, polygonArea } from './site-pack.js?v=0.23.2';
import { buildPlan } from './plan-builder.js?v=0.23.2';
import { planParaVista } from './scenarios.js?v=0.23.2';
import { criarPainelCenarios } from './cenarios-ui.js?v=0.23.2';
import { SURFACE_MATERIALS, setSurface, surfaceMaterial } from './surfaces.js?v=0.23.2';
import { planta2dSVG } from './planta2d.js?v=0.23.2';
import { ESPERA_SUBIDA_MS, esperaReenvio, INTERVALO_VERSAO_MS, LIMITE_SCAN, NOME_SCAN, arquivosDoSitio, ehVersao, nomeVersao, arquivosMudados, criarNuvem, decidirScan, escolherProjeto, prepararLogin, quandoFoi, validarScan } from './nuvem.js?v=0.23.2';
import { NOME_CAMADAS, camadasIniciais, decidirCamadasNuvem } from './site-layers.js?v=0.23.2';
import { TIPO_PROJETO, CHAVE_PROJETO, criarGuarda, ligarSincronia, marcarFabrica } from './sincronia.js?v=0.23.2';
import { criarEditorSitio } from './site-editor.js?v=0.23.2';
import { criarModeloUI } from './modelo-ui.js?v=0.23.2';
import { criarJardimUI } from './jardim-ui.js?v=0.23.2';
import { TIPO_JARDIM } from './jardim-dados.js?v=0.23.2';

// Kit UI v3: o trilho do controle segmentado (.seg) só anda no clique. Este observador o acompanha
// também quando o código troca a opção (link com ?luz=, ?camera=, restauração do projeto).
function sincronizarSeg(seg) {
  const bs = [...seg.querySelectorAll(':scope > button')];
  const i = bs.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
  if (i < 0) return;
  seg.style.setProperty('--i', i);
  bs.forEach((b, n) => b.setAttribute('aria-selected', String(n === i)));
}
new MutationObserver((muts) => {
  for (const m of muts) {
    const seg = m.target.parentElement;
    if (seg?.classList.contains('seg') && m.target.getAttribute('aria-pressed') === 'true') sincronizarSeg(seg);
  }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
window.addEventListener('load', () => document.querySelectorAll('.seg').forEach(sincronizarSeg));

const STORAGE_KEY = 'estudio3d_projeto_v1';
let avisouSemCopia = false;
let sincronia = null; // apartamento salvo na conta (src/sincronia.js)
const guarda = criarGuarda(localStorage); // nunca grava por cima de versão mais nova sem cópia
const abriuSemProjeto = !localStorage.getItem(STORAGE_KEY);
let semGravar = false; // mostrando o que outra janela gravou: não regravar
const THEME_KEY = 'estudio3d_tema';
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const canvas = document.getElementById('studio-canvas');
const labelsEl = document.getElementById('labels-overlay');
const sceneTitleEl = document.getElementById('scene-title');
const panelEl = document.getElementById('studio-panel');
const panelTitleEl = document.getElementById('panel-title');
const reopenBtn = document.getElementById('btn-reopen-panel');
const toolHintEl = document.getElementById('tool-hint');
const undoBtn = document.getElementById('btn-undo');

let currentTab = 'explore';
let measureMode = 'line';
let sunOpen = false;
let envMode = 'house';
const ehPraia = (id) => /praia/i.test(id || '');
let abaQuerida = null; // aba de terreno pedida antes de a lista da conta chegar
let sitePack = null; // pacote do sítio (terreno real)
let siteFiles = null; // arquivos do sítio aplicados agora ({ terreno, orto, planta, nuvem: { projeto, shas } })
let sitePlanId = null; // id da planta que veio no casa.json do sítio (editar ela sobe para a nuvem)
let plantaSitioSuja = false; // a planta do sítio mudou no modo Casa; reaplicar ao voltar ao Sítio
let plantaSitioUltimo = null; // texto da planta do sítio visto por último; só mudanças depois dele sobem
let casaId = null; // id da planta do sítio enquanto a pessoa está dentro da casa
let antesDaCasa = null; // projeto que estava aberto antes de entrar (reserva se o navegador não guardou)
let casaArquivo = 'casa.json'; // arquivo do sítio aberto na casa: a planta de hoje ou uma versão (versao-<id>.json)
let cartaoCasa = null; // aviso de duas versões da casa
const nuvem = criarNuvem(); // conta Google + servidor do Estúdio (src/nuvem.js)
let cityKey = 'blumenau';
let sunMonth = 6;
let sunHour = 10;
let wallFinish = 'nevoa';
let floorFinish = 'wood-light';
let sceneName = 'Sala Exemplo';
let bookmarks = [];
let plateau = { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 };
let currentPlan = null; // planta de vários cômodos ativa (null = Sala Exemplo ou scan)

const redoBtn = document.getElementById('btn-redo');
const undoStack = [];
const redoStack = [];
let isRestoringHistory = false;

let engine;
try {
  engine = new StudioEngine(canvas, {
    labelsEl,
    onStateChange: () => {
      if (!isRestoringHistory) pushHistorySnapshot();
      refreshAllPanels();
      saveToLocal();
    },
    onSaveOnly: () => {
      saveToLocal();
    },
    onSelectionChange: (item) => {
      updateSelectedCard(item);
    },
    onFurniturePick: () => {
      switchTab('furnish');
      panelEl.querySelector('.panel-section.ativa')?.parentElement.scrollTo(0, 0);
    },
    onSurfacePick: (sel) => openSurface(sel),
    onPlanSelect: (id) => {
      if (!currentPlan) return;
      selectedRoomId = id;
      renderRoomList();
      renderRoomCard();
    },
    onPlanEdit: ({ roomId, mode, orig, rect }) => {
      if (!currentPlan) return;
      if (mode === 'move') engine.moveFurnitureInRect(orig, rect.x - orig.x, rect.z - orig.z);
      rebuildPlan(setRoomRect(currentPlan, roomId, rect));
    },
    onMeasureProgress: (count) => {
      if (currentTab === 'measure' && measureMode === 'area') {
        toolHintEl.textContent =
          count === 0
            ? 'Clique nos cantos para marcar a área'
            : `${count} ponto(s) marcados — clique em Fechar área quando terminar`;
      }
    },
  });
} catch {
  toolHintEl.textContent = 'WebGL2 não disponível neste navegador. Ative a aceleração gráfica.';
  throw new Error('Falha ao inicializar WebGL2');
}

function getCurrentSnapshot() {
  return serializeProject(
    engine.exportState({
      sceneName,
      city: cityKey,
      sunMonth,
      sunHour,
      wallFinish,
      floorFinish,
      bookmarks,
      plateau,
    })
  );
}

function atualizarHistorico() {
  undoBtn.disabled = undoStack.length <= 1;
  redoBtn.disabled = redoStack.length === 0;
}

/** O horário de gravação não conta: sem isso toda foto do projeto parece nova. */
const semHora = (snap) => snap.replace(/"savedAt": "[^"]*",?/, '');

function pushHistorySnapshot() {
  const snap = getCurrentSnapshot();
  if (undoStack.length > 0 && semHora(undoStack[undoStack.length - 1]) === semHora(snap)) return;
  undoStack.push(snap);
  redoStack.length = 0;
  if (undoStack.length > 25) undoStack.shift();
  atualizarHistorico();
}

function restaurar(snap, aviso) {
  isRestoringHistory = true;
  try {
    applyLoadedProject(parseProject(snap), { atualizar: false });
    saveToLocal();
    window.kitui?.toast(aviso);
  } finally {
    isRestoringHistory = false;
    atualizarHistorico();
  }
}

function performUndo() {
  if (undoStack.length <= 1) return;
  redoStack.push(undoStack.pop());
  restaurar(undoStack[undoStack.length - 1], 'Ação desfeita');
}

function performRedo() {
  if (redoStack.length === 0) return;
  const snap = redoStack.pop();
  undoStack.push(snap);
  restaurar(snap, 'Ação refeita');
}

undoBtn.addEventListener('click', performUndo);
redoBtn.addEventListener('click', performRedo);

// ---------- TEMA CLARO / ESCURO ----------
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const isDark = theme === 'dark';
  engine.setTheme(isDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0e1318' : '#f2f2f7');
  localStorage.setItem(THEME_KEY, theme);
}

const savedTheme =
  localStorage.getItem(THEME_KEY) ||
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
applyTheme(savedTheme);

document.getElementById('btn-theme').addEventListener('click', () => {
  const next =
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
});

// ---------- AMBIENTE CASA / SÍTIO & ANTES / PROPOSTA ----------
document.querySelectorAll('[data-env]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    sairDaCasa(); // trocar de ambiente fecha a casa do sítio e devolve o projeto que estava aberto
    const aba = btn.dataset.env; // house | site | praia (a praia é um terreno como o sítio)
    envMode = aba === 'praia' ? 'site' : aba;
    // Toque de verdade (ou o endereço) escolhe o terreno da aba; cliques do próprio código só trocam o modo.
    const trocaTerreno = envMode === 'site' && (e.isTrusted || abaQuerida === aba);
    document.querySelectorAll('[data-env]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.env === aba));
    });
    if (!trocaTerreno) marcarAbas();
    const isSite = envMode === 'site';
    document.getElementById('compare-wrap').style.display = isSite ? 'none' : 'flex';
    document.getElementById('house-reform-view').style.display = isSite ? 'none' : 'flex';
    document.getElementById('site-plateau-view').style.display = isSite ? 'flex' : 'none';
    document.getElementById('tab-reform-label').textContent = isSite ? 'Terreno' : 'Reforma';

    if (isSite) {
      cityKey = 'itajai';
      document.querySelectorAll('[data-city]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.city === 'itajai'));
      });
      refreshSun();
      switchTab('reform');
    } else {
      switchTab('explore');
    }
    engine.setEnvironmentMode(envMode, plateau);
    if (engine.activeTool === 'explore') toolHintEl.textContent = dicaExplorar(); // a dica é só da casa
    document.getElementById('btn-site-measure').disabled = !isSite;
    if (isSite) fitPlateauRanges();
    else setSiteMeasure(false);
    if (!isSite) atualizarScan();
    modeloSitio.atualizar();
    if (isSite && plantaSitioSuja && siteFiles) {
      plantaSitioSuja = false;
      applySiteFiles(siteFiles, { save: false }).catch((err) => registrarErro('planta do sítio', err));
    }
    refreshCutFill();
    botoesCasa();
    if (trocaTerreno) abrirAbaTerreno(aba);
  });
});

document.querySelectorAll('[data-compare]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.compare;
    document.querySelectorAll('[data-compare]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.compare === mode));
    });
    engine.setComparisonMode(mode);
    window.kitui?.toast(mode === 'before' ? 'Mostrando estado original' : 'Mostrando proposta');
  });
});

document.getElementById('btn-snapshot').addEventListener('click', () => {
  const dataUrl = engine.captureScreenshot();
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'estudio-3d'}.png`;
  a.click();
  window.kitui?.toast('Foto PNG salva');
});

// ---------- NAVEGAÇÃO DE ABAS E PAINEL ----------
const TAB_TITLES = {
  plan: 'Planta',
  explore: 'Explorar',
  measure: 'Medir em metros',
  clip: 'Recortar scan',
  furnish: 'Mobiliar',
  reform: 'Reforma & Ergonomia',
  sun: 'Simulador Solar',
  paint: 'Pintar',
  layers: 'Camadas',
  jardim: 'Jardim',
};

function switchTab(tab) {
  sunOpen = false;
  document.getElementById('btn-sun-panel').setAttribute('aria-pressed', 'false');
  currentTab = tab;

  document.querySelectorAll('.tabbar .tab').forEach((btn) => {
    btn.setAttribute('aria-current', btn.dataset.tab === tab ? 'page' : 'false');
  });

  showPanelSection(tab);
  openPanel();
  engine.setGridVisible(tab === 'plan' || document.getElementById('chk-grid').checked);

  if (tab === 'measure') {
    engine.setTool(measureMode === 'area' ? 'measure-area' : 'measure-line');
    toolHintEl.textContent =
      measureMode === 'area'
        ? 'Clique nos cantos para medir área (m²)'
        : 'Clique em 2 pontos na sala para medir';
  } else if (tab === 'furnish') {
    engine.setTool('furnish');
    toolHintEl.textContent = matchMedia('(pointer: coarse)').matches ? 'Dois toques num móvel para selecionar' : 'Dois cliques num móvel para selecionar';
  } else if (tab === 'clip') {
    engine.setTool('clip');
    toolHintEl.textContent = 'Use as setas 3D para ajustar a caixa de recorte';
  } else if (tab === 'plan') {
    engine.setTool('plan');
    if (currentPlan && engine.cameraMode !== 'top') setCamera('top');
    toolHintEl.textContent = currentPlan
      ? `Dois ${matchMedia('(pointer: coarse)').matches ? 'toques' : 'cliques'} num cômodo; depois arraste para mover ou puxe as bolinhas`
      : '';
  } else {
    engine.setTool('explore');
    toolHintEl.textContent = dicaExplorar();
  }

  if (tab === 'reform') {
    renderReformPanel();
    refreshCutFill();
  }
}

function showPanelSection(key) {
  if (key !== 'surface') engine.selectSurface(null);
  const title = key === 'surface' ? 'Acabamento' : key === 'reform' && envMode === 'site' ? 'Platô & Terraplanagem' : TAB_TITLES[key];
  panelTitleEl.textContent = title || 'Estúdio';
  document.querySelectorAll('.panel-section').forEach((sec) => {
    sec.classList.toggle('ativa', sec.id === `sec-${key}`);
  });
}

function openPanel() {
  panelEl.classList.remove('recolhido');
  panelEl.removeAttribute('inert');
  panelEl.setAttribute('aria-hidden', 'false');
  reopenBtn.classList.remove('visivel');
}

function collapsePanel() {
  panelEl.classList.add('recolhido');
  panelEl.setAttribute('inert', '');
  panelEl.setAttribute('aria-hidden', 'true');
  reopenBtn.classList.add('visivel');
}

document.querySelectorAll('.tabbar .tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.getElementById('btn-collapse-panel').addEventListener('click', collapsePanel);
reopenBtn.addEventListener('click', openPanel);

document.getElementById('btn-sun-panel').addEventListener('click', (e) => {
  sunOpen = !sunOpen;
  e.currentTarget.setAttribute('aria-pressed', String(sunOpen));
  if (sunOpen) {
    showPanelSection('sun');
    openPanel();
    engine.setTool('explore');
    toolHintEl.textContent = dicaExplorar();
  } else {
    switchTab(currentTab);
  }
});

// ---------- EXPLORAR / CÂMERA / ACABAMENTOS / VISTAS ----------
const CAM_NAMES = { orbit: 'Órbita livre', walk: '1ª pessoa (WASD)', top: 'Planta de topo' };

function setCamera(mode) {
  engine.setCameraMode(mode);
  document.getElementById('cam-label').textContent = CAM_NAMES[mode] || mode;
  document.querySelectorAll('[data-cam]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.cam === mode));
  });
}

document.querySelectorAll('[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => setCamera(btn.dataset.cam));
});

document.getElementById('chk-cutaway').addEventListener('change', (e) => {
  engine.setAutoCutaway(e.target.checked);
});

document.getElementById('chk-splat').addEventListener('change', (e) => {
  engine.setSplatVisible(e.target.checked);
  refreshSplatPanel();
});

document.querySelectorAll('[data-mesh]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mesh;
    engine.setMeshMode(mode);
    refreshSplatPanel();
  });
});

// Com o scan da planta aberto: escolha de um toque entre scan e planta.
const VISTAS_SCAN = { scan: ['hidden', true], paredes: ['ghost', true], planta: ['solid', false] };
document.querySelectorAll('[data-scan-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const [malha, visivel] = VISTAS_SCAN[btn.dataset.scanView];
    engine.setSplatVisible(visivel);
    engine.setMeshMode(malha);
    refreshSplatPanel();
  });
});

document.getElementById('chk-grid').addEventListener('change', (e) => {
  engine.setGridVisible(e.target.checked);
});

/** Cor ou piso em todos os cômodos; o que foi escolhido face a face sai, porque a última escolha vale. */
function aplicarEmTudo({ wall, floor }) {
  const campo = wall ? 'faces' : 'floorSkin';
  if (currentPlan?.rooms.some((r) => r[campo])) {
    const next = structuredClone(currentPlan);
    for (const r of next.rooms) {
      delete r[campo];
      if (wall) r.wall = wall;
      else r.floor = floor;
    }
    rebuildPlan(next);
  } else {
    engine.setRoomFinishes(wall, floor);
  }
}

/** Uma mudança num cômodo da planta base (reconstrói e entra no desfazer). */
function mudarComodo(roomId, fn) {
  const next = structuredClone(currentPlan);
  fn(next.rooms.find((r) => r.id === roomId));
  rebuildPlan(next);
}

// ---------- ACABAMENTO DE UMA FACE DE PAREDE OU DE UM PISO ----------
const SIDE_FACE = { n: 'parede de cima', s: 'parede de baixo', w: 'parede da esquerda', e: 'parede da direita', piso: 'piso' };

function openSurface(sel) {
  if (!sel) {
    if (engine.surfaceSel) switchTab(currentTab);
    return;
  }
  if (!currentPlan?.rooms.some((r) => r.id === sel.roomId)) {
    window.kitui?.toast('Cômodo que só existe no cenário: troque para a planta atual para pintar.');
    return;
  }
  sunOpen = false;
  document.getElementById('btn-sun-panel').setAttribute('aria-pressed', 'false');
  engine.selectSurface(sel);
  showPanelSection('surface');
  openPanel();
  renderSurface();
}

function renderSurface() {
  const sel = engine.surfaceSel;
  const room = sel && currentPlan?.rooms.find((r) => r.id === sel.roomId);
  if (!room) {
    if (sel) switchTab(currentTab);
    return;
  }
  const atual = sel.side === 'piso' ? room.floorSkin : room.faces?.[sel.side];
  const aplicar = (surface) => rebuildPlan(setSurface(currentPlan, sel.roomId, sel.side, surface));
  document.getElementById('surface-name').textContent = `${room.name}: ${SIDE_FACE[sel.side]}`;
  document.getElementById('surface-materials').replaceChildren(...SURFACE_MATERIALS.map((mat) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = mat.name;
    b.dataset.material = mat.id;
    b.setAttribute('aria-pressed', String(mat.id === atual?.m));
    b.addEventListener('click', () => aplicar({ m: mat.id, c: mat.colors.includes(atual?.c) ? atual.c : mat.colors[0] }));
    return b;
  }));
  const material = surfaceMaterial(atual?.m) || SURFACE_MATERIALS[0];
  document.getElementById('surface-colors').replaceChildren(...material.colors.map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.title = c;
    b.dataset.color = c;
    b.setAttribute('aria-label', `${material.name} ${c}`);
    b.setAttribute('aria-pressed', String(c === atual?.c));
    b.addEventListener('click', () => aplicar({ m: material.id, c }));
    return b;
  }));
  const custom = document.getElementById('surface-color');
  custom.value = atual?.c || material.colors[0];
  custom.onchange = () => {
    aplicar({ m: material.id, c: custom.value });
    custom.blur(); // com o foco no campo o Ctrl+Z seria ignorado
  };
  const reset = document.getElementById('btn-surface-reset');
  reset.disabled = !atual;
  reset.onclick = () => aplicar(null);
}

document.getElementById('btn-surface-close').addEventListener('click', () => switchTab(currentTab));

// ---------- PLANTA BAIXA 2D ----------
let planta2d = null;

function baixar(blob, ext) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'planta'}-2d.${ext}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Também no painel Explorar: no computador a barra de abas fica escondida (só Ctrl+K leva à aba Planta).
function abrirPlanta2d(e) {
  if (!currentPlan) return;
  const shown = planParaVista(currentPlan, { ...engine.planView, andar: 'ambos', diferenca: false });
  planta2d = planta2dSVG(shown, engine.furnitureItems);
  document.getElementById('planta2d-view').innerHTML = planta2d.svg;
  window.kitui?.sheet('sheet-planta2d', true, e);
}
document.getElementById('btn-plan-2d').addEventListener('click', abrirPlanta2d);
document.getElementById('btn-plan-2d-explorar').addEventListener('click', abrirPlanta2d);

document.getElementById('btn-2d-svg').addEventListener('click', () => {
  if (!planta2d) return;
  baixar(new Blob([planta2d.svg], { type: 'image/svg+xml' }), 'svg');
  window.kitui?.toast('Planta em SVG salva');
});

document.getElementById('btn-2d-png').addEventListener('click', () => {
  if (!planta2d) return;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([planta2d.svg], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => {
    const k = Math.min(2, 4096 / Math.max(planta2d.width, planta2d.height));
    const c = document.createElement('canvas');
    c.width = Math.round(planta2d.width * k);
    c.height = Math.round(planta2d.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    c.toBlob((blob) => {
      baixar(blob, 'png');
      window.kitui?.toast('Planta em PNG salva');
    }, 'image/png');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    window.kitui?.toast('Não foi possível gerar o PNG');
  };
  img.src = url;
});

function buildFinishesUI() {
  const swWrap = document.getElementById('wall-swatches');
  swWrap.innerHTML = '';
  for (const wf of WALL_FINISHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'swatch';
    btn.style.background = wf.color;
    btn.title = wf.name;
    btn.setAttribute('aria-label', `Parede ${wf.name}`);
    btn.setAttribute('aria-pressed', String(wf.id === wallFinish));
    btn.addEventListener('click', () => {
      wallFinish = wf.id;
      aplicarEmTudo({ wall: wallFinish });
      swWrap.querySelectorAll('.swatch').forEach((s) => {
        s.setAttribute('aria-pressed', String(s === btn));
      });
      if (currentPlan) renderRoomList();
      pushHistorySnapshot();
      saveToLocal();
    });
    swWrap.appendChild(btn);
  }

  const flWrap = document.getElementById('floor-chips');
  flWrap.innerHTML = '';
  for (const ff of FLOOR_FINISHES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = ff.name;
    btn.setAttribute('aria-pressed', String(ff.id === floorFinish));
    btn.addEventListener('click', () => {
      floorFinish = ff.id;
      aplicarEmTudo({ floor: floorFinish });
      flWrap.querySelectorAll('.chip').forEach((c) => {
        c.setAttribute('aria-pressed', String(c === btn));
      });
      pushHistorySnapshot();
      saveToLocal();
    });
    flWrap.appendChild(btn);
  }
}
buildFinishesUI();

document.getElementById('btn-add-bookmark').addEventListener('click', () => {
  const pose = engine.getCameraPose();
  bookmarks.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name: `Vista ${bookmarks.length + 1}`,
    ...pose,
  });
  renderBookmarks();
  saveToLocal();
  window.kitui?.toast('Ângulo salvo');
});

function renderBookmarks() {
  const list = document.getElementById('bookmark-list');
  list.innerHTML = '';
  if (bookmarks.length === 0) {
    list.innerHTML = '<div class="t-foot muted" style="padding:var(--s2) var(--s4)">Nenhum ângulo salvo ainda.</div>';
    return;
  }
  for (const b of bookmarks) {
    const row = document.createElement('div');
    row.className = 'item-row';
    const goBtn = document.createElement('button');
    goBtn.className = 'btn sm plain wide';
    goBtn.style.justifyContent = 'flex-start';
    goBtn.type = 'button';
    goBtn.textContent = b.name;
    const delBtn = document.createElement('button');
    delBtn.className = 'btn sm plain';
    delBtn.type = 'button';
    delBtn.textContent = 'Apagar';
    delBtn.setAttribute('aria-label', `Apagar ${b.name}`);
    row.append(goBtn, delBtn);
    goBtn.addEventListener('click', () => engine.goToCameraPose(b));
    delBtn.addEventListener('click', () => {
      bookmarks = bookmarks.filter((x) => x.id !== b.id);
      renderBookmarks();
      saveToLocal();
    });
    list.appendChild(row);
  }
}

document.getElementById('btn-reset-demo').addEventListener('click', () => {
  selectPlan('demo');
});

// ---------- LUZ E FOTO REALISTA ----------
const LIGHT_LABELS = {
  dia: 'Dia, com o sol do simulador',
  tarde: 'Sol baixo e luzes acesas pela metade',
  noite: 'Só as luminárias do apê acesas',
};
let lightMode = 'dia';

function setLightMode(mode) {
  lightMode = LIGHT_LABELS[mode] ? mode : 'dia';
  engine.setLightingMode(lightMode);
  document.querySelectorAll('[data-light]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.light === lightMode));
  });
  document.getElementById('light-label').textContent = LIGHT_LABELS[lightMode];
}

document.querySelectorAll('[data-light]').forEach((btn) => {
  btn.addEventListener('click', () => setLightMode(btn.dataset.light));
});

const ptPanel = document.getElementById('pt-panel');
const ptStatus = document.getElementById('pt-status');
const ptBar = document.getElementById('pt-bar');
const ptSave = document.getElementById('btn-pt-save');
let ptImage = null;

document.getElementById('btn-pt').addEventListener('click', async () => {
  ptImage = null;
  ptSave.disabled = true;
  ptBar.style.width = '0%';
  ptStatus.textContent = 'Preparando a cena… pode levar alguns segundos.';
  ptPanel.hidden = false;
  collapsePanel();
  try {
    await engine.startRealisticRender({
      samples: 160,
      onProgress: (n, total) => {
        ptStatus.textContent = `Calculando a luz: ${n} de ${total} passadas`;
        ptBar.style.width = `${Math.round((n / total) * 100)}%`;
      },
      onDone: (img) => {
        ptImage = img;
        ptSave.disabled = false;
        ptStatus.textContent = 'Pronta. Salve a foto ou volte ao 3D.';
      },
    });
  } catch (err) {
    engine.stopRealisticRender();
    ptStatus.textContent = `Não deu para renderizar neste aparelho: ${err.message}`;
  }
});

ptSave.addEventListener('click', () => {
  if (!ptImage) return;
  const a = document.createElement('a');
  a.href = ptImage;
  a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'estudio'}-foto-realista.png`;
  a.click();
});

document.getElementById('btn-pt-close').addEventListener('click', () => {
  engine.stopRealisticRender();
  ptPanel.hidden = true;
  openPanel();
});

// ---------- ENCAIXE DO SCAN ----------
const SP_FIELDS = { x: 'sp-x', y: 'sp-y', z: 'sp-z', rot: 'sp-rot', scale: 'sp-scale' };

function refreshSplatPanel() {
  const has = Boolean(engine.splatMesh);
  document.getElementById('splat-group').hidden = !has;
  // Sem scan na tela estes controles só confundem. Com a planta escondida ou em grade, ficam para dar a volta.
  document.getElementById('cel-splat').hidden = !has;
  document.getElementById('cel-malha').hidden = !has && !engine.loadedMeshRoot && engine.meshMode === 'solid';
  document.getElementById('scan-view').hidden = !engine.splatPlanId;
  document.getElementById('chk-splat').checked = engine.splatVisible;
  document.querySelectorAll('[data-mesh]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.mesh === engine.meshMode));
  });
  document.querySelectorAll('[data-scan-view]').forEach((b) => {
    const [malha, visivel] = VISTAS_SCAN[b.dataset.scanView];
    b.setAttribute('aria-pressed', String(malha === engine.meshMode && visivel === engine.splatVisible));
  });
  if (!has) return;
  const t = engine.splatTransform || { x: 0, y: 0, z: 0, rot: 0, scale: 1 };
  for (const [k, id] of Object.entries(SP_FIELDS)) document.getElementById(id).value = String(t[k]);
}

for (const [k, id] of Object.entries(SP_FIELDS)) {
  document.getElementById(id).addEventListener('change', (e) => {
    const v = Number(String(e.target.value).replace(',', '.'));
    if (!Number.isFinite(v)) return;
    engine.setSplatTransform({ [k]: v });
    guardarAjuste();
    refreshSplatPanel();
    pushHistorySnapshot();
    saveToLocal();
  });
}

document.getElementById('btn-sp-scale').addEventListener('click', () => {
  const meas = Number(String(document.getElementById('sp-meas').value).replace(',', '.'));
  const real = Number(String(document.getElementById('sp-real').value).replace(',', '.'));
  if (!(meas > 0) || !(real > 0)) {
    window.kitui?.toast('Digite as duas medidas em metros.');
    return;
  }
  const cur = engine.splatTransform?.scale || 1;
  engine.setSplatTransform({ scale: Number((cur * (real / meas)).toFixed(4)) });
  guardarAjuste();
  refreshSplatPanel();
  pushHistorySnapshot();
  saveToLocal();
  window.kitui?.toast(`Escala corrigida em ${((real / meas - 1) * 100).toFixed(1).replace('.', ',')}%`);
});

// O estado guarda um encaixe só; o ajuste de cada scan da nuvem fica também por planta.
const chaveAjuste = (planId) => `estudio3d_encaixe:${planId}`;
function guardarAjuste() {
  const t = engine.splatTransform;
  const id = engine.splatPlanId;
  if (!id || t?.planta !== id) return;
  try {
    if (t.auto) localStorage.removeItem(chaveAjuste(id));
    else localStorage.setItem(chaveAjuste(id), JSON.stringify(t));
  } catch { /* cota cheia ou modo privado */ }
}
function lerAjuste(planId) {
  try {
    return JSON.parse(localStorage.getItem(chaveAjuste(planId)) || 'null');
  } catch {
    return null;
  }
}

// ---------- PLANTA DE VÁRIOS CÔMODOS ----------
const fmt = (n, d = 2) => Number(n).toFixed(d).replace('.', ',');
const SIDE_NAMES = { n: 'Em cima', s: 'Embaixo', w: 'Esquerda', e: 'Direita' };
const KIND_NAMES = { porta: 'Porta', janela: 'Janela', vao: 'Vão aberto', 'porta-vidro': 'Porta de vidro' };
let selectedRoomId = null;

const wallT = () => currentPlan?.wallT ?? 0.12;
const inner = (v) => Math.max(0, v - wallT());
// Andar e cenário mostrados; no Sítio a casa segue a mesma escolha ao voltar para lá.
const painelCenarios = criarPainelCenarios(document.getElementById('cenarios-painel'), (vista) => {
  engine.setPlanView(vista);
  if (siteFiles?.planta) plantaSitioSuja = true;
});

function updatePlanUI() {
  queueMicrotask(atualizarScan); // trocou a planta: confere o scan da casa (nuvem)
  const active = currentPlan ? currentPlan.id : 'demo';
  document.querySelectorAll('[data-plan]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.plan === active));
  });
  document.getElementById('plan-editor').hidden = !currentPlan;
  document.getElementById('btn-telhado').hidden = !currentPlan?.telhados?.length;
  document.getElementById('btn-plan-2d-explorar').hidden = !currentPlan;
  document.getElementById('plan-empty').hidden = Boolean(currentPlan);
  const area = currentPlan ? currentPlan.rooms.reduce((a, r) => a + inner(r.w) * inner(r.d), 0) : 0;
  document.getElementById('plan-label').textContent = currentPlan
    ? `${currentPlan.rooms.length} cômodos · ${fmt(area, 1)} m² úteis`
    : 'Um cômodo de exemplo';
  document.getElementById('wall-swatch-title').textContent = currentPlan
    ? 'Cor das paredes (todos os cômodos)'
    : 'Cor das paredes';
  if (currentPlan && !currentPlan.rooms.some((r) => r.id === selectedRoomId)) selectedRoomId = null;
  painelCenarios.render(currentPlan);
  if (engine.surfaceSel) renderSurface();
  // Desfazer até a Sala Exemplo apaga a seleção: o painel Acabamento não pode sobrar sem planta.
  else if (document.getElementById('sec-surface').classList.contains('ativa')) switchTab(currentTab);
  if (currentPlan) {
    renderPlanNote();
    renderRoomList();
    renderRoomCard();
  }
}

// Telhado: mostra ou esconde na Órbita (de cima nunca aparece; no Passeio sempre).
document.getElementById('btn-telhado').addEventListener('click', (e) => {
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
  e.currentTarget.setAttribute('aria-pressed', String(on));
  engine.setTelhado(on);
});

function selectPlan(id) {
  if (naCasaSitio()) {
    sairDaCasa();
    if (currentPlan?.id === id) return; // já era o projeto aberto: não volta ao de fábrica
  }
  if (id === 'demo' || !PLAN_PRESETS[id]) {
    currentPlan = null;
    selectedRoomId = null;
    const meta = engine.loadDemoRoom({ clearAll: true, wallFinish, floorFinish });
    sceneName = 'Sala Exemplo';
    sceneTitleEl.textContent = sceneName;
    updatePlanUI();
    pushHistorySnapshot();
    saveToLocal();
    marcarFabrica(localStorage);
    window.kitui?.toast(`Carregado: ${meta.name}`);
    return;
  }
  const preset = PLAN_PRESETS[id];
  currentPlan = sanitizePlan(structuredClone(preset));
  selectedRoomId = null;
  engine.suppressStateChange = true;
  try {
    engine.loadPlan(currentPlan, { clearAll: true });
    engine.addFurnitureMany(preset.furniture || []);
    engine.selectFurniture(null);
  } finally {
    engine.suppressStateChange = false;
  }
  sceneName = currentPlan.name;
  sceneTitleEl.textContent = sceneName;
  updatePlanUI();
  refreshAllPanels();
  pushHistorySnapshot();
  saveToLocal();
  marcarFabrica(localStorage);
  window.kitui?.toast(`Carregado: ${currentPlan.name}`);
}

/** Reconstrói a planta mantendo móveis, medidas, câmera e o cômodo selecionado. */
function rebuildPlan(next) {
  try {
    currentPlan = sanitizePlan(next);
  } catch (err) {
    window.kitui?.toast(err.message);
    return;
  }
  engine.loadPlan(currentPlan, { keepCamera: true });
  if (selectedRoomId) engine.selectPlanRoom(selectedRoomId);
  updatePlanUI();
  pushHistorySnapshot();
  saveToLocal();
}

function selectRoom(id) {
  selectedRoomId = id;
  if (engine.planSelectedId !== id) engine.selectPlanRoom(id);
  renderRoomList();
  renderRoomCard();
}

function renderPlanNote() {
  const note = document.getElementById('plan-note');
  const overlaps = findOverlaps(currentPlan);
  const names = Object.fromEntries(currentPlan.rooms.map((r) => [r.id, r.name]));
  note.textContent = overlaps.length
    ? `Atenção: ${overlaps.map(([a, b]) => `${names[a]} e ${names[b]}`).join('; ')} estão se sobrepondo.`
    : currentPlan.note || '';
  note.classList.toggle('aviso', overlaps.length > 0);
  const pend = PLAN_PENDING[currentPlan.id] || [];
  const box = document.getElementById('plan-pending');
  box.hidden = pend.length === 0;
  document.getElementById('plan-pending-list').replaceChildren(...pend.map((t) => {
    const li = document.createElement('li');
    li.textContent = t;
    return li;
  }));
}

function renderRoomList() {
  const list = document.getElementById('room-list');
  list.replaceChildren();
  for (const room of currentPlan.rooms) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'room-row';
    btn.setAttribute('aria-pressed', String(room.id === selectedRoomId));
    const sw = document.createElement('span');
    sw.className = 'room-swatch';
    sw.style.background = (WALL_FINISHES.find((f) => f.id === room.wall) || WALL_FINISHES[0]).color;
    const nm = document.createElement('span');
    nm.className = 'room-name';
    nm.textContent = room.name;
    const dm = document.createElement('small');
    dm.className = 'num';
    dm.textContent = `${fmt(inner(room.w))} × ${fmt(inner(room.d))} m`;
    btn.append(sw, nm, dm);
    btn.addEventListener('click', () => selectRoom(room.id));
    list.appendChild(btn);
  }
}

function numField(label, value, onChange, step = '0.05') {
  const wrap = document.createElement('div');
  wrap.className = 'field-compact';
  const id = `f-${Math.random().toString(36).slice(2, 9)}`;
  const lab = document.createElement('label');
  lab.htmlFor = id;
  lab.textContent = label;
  const input = document.createElement('input');
  input.id = id;
  input.type = 'number';
  input.inputMode = 'decimal';
  input.step = step;
  input.value = Number(value).toFixed(2);
  input.addEventListener('change', () => {
    const v = Number(String(input.value).replace(',', '.'));
    if (!Number.isFinite(v)) {
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    input.removeAttribute('aria-invalid');
    onChange(v);
  });
  wrap.append(lab, input);
  return wrap;
}

function selectField(label, options, value) {
  const wrap = document.createElement('div');
  wrap.className = 'field-compact';
  const lab = document.createElement('label');
  lab.textContent = label;
  const sel = document.createElement('select');
  sel.id = `s-${Math.random().toString(36).slice(2, 9)}`;
  lab.htmlFor = sel.id;
  for (const [id, name] of options) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = name;
    opt.selected = id === value;
    sel.appendChild(opt);
  }
  wrap.append(lab, sel);
  return { wrap, sel };
}

function renderRoomCard() {
  const card = document.getElementById('room-card');
  const room = currentPlan?.rooms.find((r) => r.id === selectedRoomId);
  card.hidden = !room;
  document.getElementById('room-hint').hidden = Boolean(room);
  if (!room) return;
  const body = document.getElementById('room-card-body');
  body.replaceChildren();

  const nameWrap = document.createElement('div');
  nameWrap.className = 'field-compact';
  const nameLab = document.createElement('label');
  nameLab.textContent = 'Nome';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.maxLength = 40;
  nameInput.value = room.name;
  nameLab.htmlFor = nameInput.id = `n-${room.id}`;
  nameInput.addEventListener('change', () => {
    const next = structuredClone(currentPlan);
    next.rooms.find((r) => r.id === room.id).name = nameInput.value.trim() || room.name;
    rebuildPlan(next);
  });
  nameWrap.append(nameLab, nameInput);

  const dims = document.createElement('div');
  dims.className = 'grid-2';
  dims.append(
    numField('Largura útil (m)', inner(room.w), (v) => rebuildPlan(setRoomRect(currentPlan, room.id, { ...room, w: v + wallT() }))),
    numField('Profundidade útil (m)', inner(room.d), (v) => rebuildPlan(setRoomRect(currentPlan, room.id, { ...room, d: v + wallT() }))),
  );
  const area = document.createElement('p');
  area.className = 't-foot muted room-area';
  area.textContent = `Área útil ${fmt(inner(room.w) * inner(room.d))} m² · arraste o cômodo na planta para mover, ou as bolinhas para mudar o tamanho.`;

  const colorsH = document.createElement('div');
  colorsH.className = 't-foot room-sub';
  colorsH.textContent = 'Cor da parede';
  const swRow = document.createElement('div');
  swRow.className = 'swatch-row';
  for (const wf of WALL_FINISHES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = wf.color;
    b.title = wf.name;
    b.setAttribute('aria-label', `Parede ${wf.name}`);
    b.setAttribute('aria-pressed', String(wf.id === room.wall));
    b.addEventListener('click', () => {
      if (room.faces) {
        mudarComodo(room.id, (r) => { r.wall = wf.id; delete r.faces; });
        return;
      }
      engine.setPlanRoomFinish(room.id, { wall: wf.id });
      swRow.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      renderRoomList();
      pushHistorySnapshot();
      saveToLocal();
    });
    swRow.appendChild(b);
  }
  const floorF = selectField('Piso', FLOOR_FINISHES.map((f) => [f.id, f.name]), room.floor);
  floorF.sel.addEventListener('change', () => {
    if (room.floorSkin) {
      mudarComodo(room.id, (r) => { r.floor = floorF.sel.value; delete r.floorSkin; });
      return;
    }
    engine.setPlanRoomFinish(room.id, { floor: floorF.sel.value });
    pushHistorySnapshot();
    saveToLocal();
  });
  const skinBtn = document.createElement('button');
  skinBtn.type = 'button';
  skinBtn.className = 'btn sm wide';
  skinBtn.textContent = 'Material do piso (tijolo, ripado…)';
  skinBtn.addEventListener('click', () => openSurface({ roomId: room.id, side: 'piso' }));

  const opsH = document.createElement('div');
  opsH.className = 't-foot room-sub';
  opsH.textContent = 'Portas, janelas e vãos';
  const opsList = document.createElement('div');
  opsList.className = 'op-list';
  const ops = openingsOfRoom(currentPlan, room.id);
  if (ops.length === 0) {
    const none = document.createElement('p');
    none.className = 't-foot muted';
    none.textContent = 'Nenhuma abertura nas paredes deste cômodo.';
    opsList.appendChild(none);
  }
  for (const { side, opening } of ops) {
    const row = document.createElement('div');
    row.className = 'op-row';
    const t = document.createElement('span');
    const extra = opening.kind === 'janela' ? ` · peitoril ${fmt(opening.sill)}` : '';
    t.textContent = `${KIND_NAMES[opening.kind]} ${fmt(opening.width)} m · ${SIDE_NAMES[side].toLowerCase()}${extra}`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn sm plain';
    del.textContent = 'Tirar';
    del.setAttribute('aria-label', `Tirar ${KIND_NAMES[opening.kind]} ${SIDE_NAMES[side].toLowerCase()}`);
    del.addEventListener('click', () => {
      const prev = structuredClone(currentPlan);
      rebuildPlan(removeOpening(currentPlan, opening.id));
      window.kitui?.toast(`${KIND_NAMES[opening.kind]} tirada`, 'Desfazer', () => rebuildPlan(prev));
    });
    row.append(t, del);
    opsList.appendChild(row);
  }

  const addRow = document.createElement('div');
  addRow.className = 'grid-3';
  const kindF = selectField('Tipo', Object.entries(KIND_NAMES), 'porta');
  const sideF = selectField('Parede', Object.entries(SIDE_NAMES), 's');
  const widthF = numField('Largura (m)', 0.8, () => {});
  addRow.append(kindF.wrap, sideF.wrap, widthF);
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'btn sm wide';
  addBtn.textContent = 'Pôr abertura no meio da parede';
  addBtn.addEventListener('click', () => {
    const w = Number(widthF.querySelector('input').value.replace(',', '.')) || 0.8;
    rebuildPlan(addOpening(currentPlan, room.id, sideF.sel.value, kindF.sel.value, w));
  });

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn danger sm';
  del.textContent = 'Apagar cômodo';
  del.addEventListener('click', () => {
    if (currentPlan.rooms.length <= 1) {
      window.kitui?.toast('A planta precisa de pelo menos um cômodo.');
      return;
    }
    const prev = structuredClone(currentPlan);
    const next = structuredClone(currentPlan);
    next.rooms = next.rooms.filter((r) => r.id !== room.id);
    selectedRoomId = null;
    rebuildPlan(next);
    window.kitui?.toast(`${room.name} apagado`, 'Desfazer', () => rebuildPlan(prev));
  });

  body.append(nameWrap, dims, area, colorsH, swRow, floorF.wrap, skinBtn, opsH, opsList, addRow, addBtn, del);
}

document.querySelectorAll('[data-plan]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.plan;
    if ((currentPlan ? currentPlan.id : 'demo') === id) return;
    selectPlan(id);
  });
});

document.getElementById('btn-room-close').addEventListener('click', () => selectRoom(null));

document.getElementById('btn-add-room').addEventListener('click', () => {
  const next = structuredClone(currentPlan);
  const pos = suggestNewRoom(next, 3, 3);
  let n = next.rooms.length + 1;
  while (next.rooms.some((r) => r.id === `comodo-${n}`)) n++;
  next.rooms.push({ id: `comodo-${n}`, name: `Cômodo ${n}`, ...pos, wall: 'neve', floor: 'wood-light' });
  selectedRoomId = `comodo-${n}`;
  rebuildPlan(next);
  window.kitui?.toast('Cômodo novo ao lado da planta. Arraste para o lugar certo.');
});

document.getElementById('btn-reset-plan').addEventListener('click', () => {
  if (!currentPlan || !PLAN_PRESETS[currentPlan.id]) return;
  const prev = getCurrentSnapshot();
  selectPlan(currentPlan.id);
  window.kitui?.toast('Planta original restaurada', 'Desfazer', () => {
    applyLoadedProject(parseProject(prev), { atualizar: false });
    pushHistorySnapshot();
    saveToLocal();
  });
});

// ---------- MEDIR ----------
document.querySelectorAll('[data-measure-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    measureMode = btn.dataset.measureMode;
    document.querySelectorAll('[data-measure-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.measureMode === measureMode));
    });
    document.getElementById('area-controls').style.display =
      measureMode === 'area' ? 'flex' : 'none';
    switchTab('measure');
  });
});

document.getElementById('btn-finish-area').addEventListener('click', () => {
  const m = engine.finishAreaMeasurement();
  if (!m) {
    window.kitui?.toast('Marque pelo menos 3 pontos para fechar a área.');
  } else {
    toolHintEl.textContent = `Área medida: ${m.value.toFixed(2)} m²`;
  }
});

document.getElementById('btn-cancel-measure').addEventListener('click', () => {
  engine.cancelPendingMeasure();
});

document.getElementById('btn-clear-measures').addEventListener('click', () => {
  const prev = engine.clearMeasurements();
  if (prev.length > 0) {
    window.kitui?.toast('Medidas removidas', 'Desfazer', () => {
      prev.forEach((m) => engine.addMeasurement(m));
      renderMeasures();
      saveToLocal();
    });
  }
});

function renderMeasures() {
  const list = document.getElementById('measure-list');
  const clearBtn = document.getElementById('btn-clear-measures');
  if (engine.measurements.length === 0) {
    clearBtn.style.display = 'none';
    list.innerHTML =
      '<div class="empty" style="padding:var(--s4)"><div class="t-foot muted">Clique em dois pontos no cômodo para medir em metros.</div></div>';
    return;
  }
  clearBtn.style.display = 'inline-flex';
  list.innerHTML = '';
  engine.measurements.forEach((m, idx) => {
    const row = document.createElement('div');
    row.className = 'item-row';
    const label = m.type === 'area' ? `Área ${idx + 1}` : `Trena ${idx + 1}`;
    const unit = m.type === 'area' ? 'm²' : 'm';
    row.innerHTML = `
      <div>
        <div class="t-sub">${label}</div>
        <div class="t-foot muted num">${m.value.toFixed(2)} ${unit}</div>
      </div>
      <button class="btn sm plain" type="button">Apagar</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      const removed = engine.removeMeasurement(m.id);
      if (removed) {
        window.kitui?.toast('Medida removida', 'Desfazer', () => {
          engine.addMeasurement(removed);
          renderMeasures();
          saveToLocal();
        });
      }
    });
    list.appendChild(row);
  });
}

// ---------- RECORTAR ----------
document.querySelectorAll('[data-clip-gizmo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.clipGizmo;
    document.querySelectorAll('[data-clip-gizmo]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.clipGizmo === mode));
    });
    engine.setGizmoMode(mode);
  });
});

document.getElementById('btn-add-clip').addEventListener('click', () => {
  engine.addClipBox({
    name: `Recorte ${engine.clipBoxes.length + 1}`,
    x: -1.9,
    y: 0.45,
    z: 0,
    w: 1.25,
    h: 0.95,
    d: 2.25,
  });
  window.kitui?.toast('Caixa de recorte aplicada');
});

function renderClipBoxes() {
  const container = document.getElementById('clip-list');
  container.innerHTML = '';
  if (engine.clipBoxes.length === 0) {
    container.innerHTML =
      '<div class="group"><div class="empty" style="padding:var(--s4)"><div class="t-foot muted">Nenhuma caixa ativa. Adicione uma para esconder móveis reais.</div></div></div>';
    return;
  }

  engine.clipBoxes.forEach((b, idx) => {
    const card = document.createElement('div');
    card.className = 'group';
    const swId = `clip-sw-${idx}`;
    card.innerHTML = `
      <div class="cell">
        <button class="btn sm plain" type="button" data-select-clip></button>
        <div class="hrow">
          <label class="t-cap muted" for="${swId}">Ativo</label>
          <input id="${swId}" class="switch" type="checkbox" ${b.active ? 'checked' : ''} aria-label="Ativar recorte">
          <button class="btn sm danger" type="button">Apagar</button>
        </div>
      </div>
      <div class="grid-3" style="padding:var(--s2) var(--s3)">
        <div class="field-compact"><label for="cx-${idx}">X (m)</label><input id="cx-${idx}" data-k="x" type="number" step="0.1" value="${b.x}"></div>
        <div class="field-compact"><label for="cy-${idx}">Y (m)</label><input id="cy-${idx}" data-k="y" type="number" step="0.1" value="${b.y}"></div>
        <div class="field-compact"><label for="cz-${idx}">Z (m)</label><input id="cz-${idx}" data-k="z" type="number" step="0.1" value="${b.z}"></div>
        <div class="field-compact"><label for="cw-${idx}">Larg.</label><input id="cw-${idx}" data-k="w" type="number" step="0.1" min="0.2" value="${b.w}"></div>
        <div class="field-compact"><label for="ch-${idx}">Alt.</label><input id="ch-${idx}" data-k="h" type="number" step="0.1" min="0.2" value="${b.h}"></div>
        <div class="field-compact"><label for="cd-${idx}">Prof.</label><input id="cd-${idx}" data-k="d" type="number" step="0.1" min="0.2" value="${b.d}"></div>
      </div>
    `;
    const selBtn = card.querySelector('[data-select-clip]');
    selBtn.textContent = b.name;
    selBtn.addEventListener('click', () => {
      engine.selectClipBox(b.id);
    });
    card.querySelector('input.switch').addEventListener('change', (e) => {
      engine.updateClipBox(b.id, { active: e.target.checked });
    });
    card.querySelector('button.danger').addEventListener('click', () => {
      const removed = engine.removeClipBox(b.id);
      if (removed) {
        window.kitui?.toast('Recorte removido', 'Desfazer', () => {
          engine.addClipBox(removed);
        });
      }
    });
    card.querySelectorAll('input[data-k]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const val = Number(inp.value);
        if (!Number.isNaN(val)) engine.updateClipBox(b.id, { [inp.dataset.k]: val }, true);
      });
    });
    container.appendChild(card);
  });
}

// ---------- MOBILIAR & GIZMO ----------
function buildCatalogGrid() {
  const grid = document.getElementById('catalog-grid');
  grid.innerHTML = '';
  for (const item of FURNITURE_CATALOG) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catalog-btn';
    btn.dataset.id = item.id;
    btn.title = `${item.name}, ${item.height.toFixed(2)} m de altura`;
    btn.innerHTML = `
      <img data-mini="${item.id}" alt="" width="96" height="67">
      <strong>${item.name}</strong>
      <span>${medidaCurta(item)}</span>
    `;
    btn.addEventListener('click', () => {
      engine.addFurnitureBox({ ...item, id: undefined, status: 'build' });
      window.kitui?.toast(`${item.name} inserido`);
    });
    grid.appendChild(btn);
  }
}
buildCatalogGrid();

const swapSel = document.getElementById('sel-swap');
swapSel.append(...FURNITURE_CATALOG.map((item) => new Option(item.name, item.id)));
swapSel.addEventListener('change', () => {
  const spec = FURNITURE_CATALOG.find((i) => i.id === swapSel.value);
  swapSel.value = '';
  swapSel.blur(); // com o foco no campo o Ctrl+Z seria ignorado
  const sel = engine.getSelectedFurniture();
  if (!spec || !sel) return;
  const antes = sel.name;
  engine.replaceFurniture(sel.id, spec);
  window.kitui?.toast(`${antes} trocado por ${spec.name}`, 'Desfazer', performUndo);
});

document.querySelectorAll('[data-gizmo]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.gizmo;
    document.querySelectorAll('[data-gizmo]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.gizmo === mode));
    });
    engine.setGizmoMode(mode);
  });
});

document.getElementById('chk-snap').addEventListener('change', (e) => {
  engine.setSnapEnabled(e.target.checked);
});

document.getElementById('btn-add-custom').addEventListener('click', () => {
  const name = document.getElementById('custom-name').value.trim() || 'Bloco';
  const wEl = document.getElementById('custom-w');
  const dEl = document.getElementById('custom-d');
  const hEl = document.getElementById('custom-h');
  const width = Number(wEl.value);
  const depth = Number(dEl.value);
  const height = Number(hEl.value);

  wEl.setAttribute('aria-invalid', String(!(width >= 0.15)));
  dEl.setAttribute('aria-invalid', String(!(depth >= 0.15)));
  hEl.setAttribute('aria-invalid', String(!(height >= 0.15)));
  if (!(width >= 0.15 && depth >= 0.15 && height >= 0.15)) {
    window.kitui?.toast('Informe medidas a partir de 0,15 m');
    return;
  }

  engine.addFurnitureBox({ name, kind: 'box', width, depth, height, status: 'build' });
  window.kitui?.toast(`${name} inserido`);
});

document.getElementById('btn-import-glb').addEventListener('click', () => {
  document.getElementById('input-glb-furniture').click();
});

document.getElementById('input-glb-furniture').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const item = await engine.addGlbFurniture(file);
    window.kitui?.toast(`Modelo ${item.name} inserido`);
  } catch {
    window.kitui?.toast('Não foi possível abrir o arquivo .glb');
  }
  e.target.value = '';
});

function updateSelectedCard(item) {
  const card = document.getElementById('selected-furniture-card');
  if (!item) {
    card.style.display = 'none';
    return;
  }
  card.style.display = 'block';
  document.getElementById('sel-name').textContent = item.name;
  document.getElementById('sel-dims').textContent =
    `${item.width.toFixed(2)} × ${item.depth.toFixed(2)} × ${item.height.toFixed(2)} m`;
  document.getElementById('sel-collision').style.display = item.colliding ? 'inline-flex' : 'none';
  card.querySelectorAll('[data-status]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.status === item.status));
  });
}

document.querySelectorAll('[data-status]').forEach((btn) => {
  btn.addEventListener('click', () => engine.setSelectedStatus(btn.dataset.status));
});
document.getElementById('btn-rot-90').addEventListener('click', () => engine.rotateSelectedFurniture(90));
document.getElementById('btn-dup-furniture').addEventListener('click', () => {
  engine.duplicateSelectedFurniture();
  window.kitui?.toast('Móvel duplicado');
});
document.getElementById('btn-del-furniture').addEventListener('click', () => {
  const sel = engine.getSelectedFurniture();
  if (!sel) return;
  const snapshot = engine.removeFurniture(sel.id);
  if (snapshot) {
    window.kitui?.toast(`${snapshot.name} removido`, 'Desfazer', () => {
      engine.restoreFurnitureSnapshot(snapshot);
    });
  }
});

function renderFurnitureList() {
  const list = document.getElementById('furniture-list');
  list.innerHTML = '';
  if (engine.furnitureItems.length === 0) {
    list.innerHTML =
      '<div class="empty" style="padding:var(--s4)"><div class="t-foot muted">Nenhum móvel inserido ainda.</div></div>';
    return;
  }
  for (const f of engine.furnitureItems) {
    const st = REFORM_STATUS[f.status] || REFORM_STATUS.build;
    const row = document.createElement('div');
    row.className = 'item-row';
    row.innerHTML = `
      <div class="hrow" style="min-width:0">
        <span class="status-dot" style="background:${st.color}"></span>
        <div style="min-width:0">
          <div class="t-sub" data-fname style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></div>
          <div class="t-foot muted num">${st.label} · ${f.width.toFixed(2)}×${f.depth.toFixed(2)} m</div>
        </div>
      </div>
      <button class="btn sm plain" type="button">Selecionar</button>
    `;
    row.querySelector('[data-fname]').textContent = f.name;
    row.querySelector('button').addEventListener('click', () => {
      engine.selectFurniture(f.id);
    });
    list.appendChild(row);
  }
}

// ---------- REFORMA & ERGONOMIA (CASA) ----------
function renderReformPanel() {
  const ergList = document.getElementById('ergonomics-list');
  const findings = runErgonomicsChecks(
    engine.furnitureItems,
    engine.roomBounds,
    engine.doorSwing
  );

  ergList.innerHTML = '';
  if (findings.length === 0) {
    ergList.innerHTML =
      '<div class="cell"><div class="cell-t"><div>Circulação livre</div><small>Sem colisões ou bloqueios detectados.</small></div><span class="badge ok">OK</span></div>';
  } else {
    for (const f of findings) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const ct = document.createElement('div');
      ct.className = 'cell-t';
      const tDiv = document.createElement('div');
      tDiv.textContent = f.title;
      const dSmall = document.createElement('small');
      dSmall.textContent = f.detail;
      ct.append(tDiv, dSmall);
      const badge = document.createElement('span');
      badge.className = `badge ${f.severity}`;
      badge.textContent = f.severity === 'bad' ? 'Atenção' : 'Aviso';
      cell.append(ct, badge);
      ergList.appendChild(cell);
    }
  }

  const est = computeRenovationEstimate(engine.roomMeta, engine.furnitureItems);
  document.getElementById('estimate-cards').innerHTML = `
    <div class="metric-box">
      <strong>${est.floorAreaM2} m²</strong>
      <span>Piso (${est.floorBoxes} cx +10%)</span>
    </div>
    <div class="metric-box">
      <strong>${est.wallAreaM2} m²</strong>
      <span>Paredes (${est.paintLiters} L tinta)</span>
    </div>
  `;

  document.getElementById('estimate-summary').innerHTML = `
    <div class="cell"><span class="cell-t">Perímetro (rodapé)</span><span class="cell-v num">${est.perimeterM} m</span></div>
    <div class="cell"><span class="cell-t">Móveis novos</span><span class="cell-v num">${est.counts.build}</span></div>
    <div class="cell"><span class="cell-t">A manter / demolir</span><span class="cell-v num">${est.counts.keep} / ${est.counts.demolish}</span></div>
  `;
}

// ---------- SÍTIO & PLATÔ ----------
function refreshCutFill() {
  const res = sitePack
    ? computeCutFillVolume(plateau, (x, z) => heightAtLocal(sitePack, x, z))
    : computeCutFillVolume(plateau);
  document.getElementById('plat-elev-val').textContent = `${plateau.elevation.toFixed(1)} m`;
  document.getElementById('plat-w-val').textContent = `${plateau.w} m`;
  document.getElementById('plat-d-val').textContent = `${plateau.d} m`;
  document.getElementById('plat-x-val').textContent = `${plateau.x} m`;
  document.getElementById('plat-z-val').textContent = `${plateau.z} m`;

  document.getElementById('cutfill-cards').innerHTML = `
    <div class="metric-box">
      <strong>${res.cutM3} m³</strong>
      <span>Corte (escavar)</span>
    </div>
    <div class="metric-box">
      <strong>${res.fillM3} m³</strong>
      <span>Aterro (preencher)</span>
    </div>
    <div class="metric-box">
      <strong>${res.netM3 > 0 ? '+' : ''}${res.netM3} m³</strong>
      <span>Saldo de terra</span>
    </div>
    <div class="metric-box">
      <strong>${res.trucks12m3}</strong>
      <span>Caminhões (12 m³)</span>
    </div>
  `;

  engine.updateSitePlateau(plateau);
}

for (const [id, key] of [
  ['plat-elev', 'elevation'],
  ['plat-w', 'w'],
  ['plat-d', 'd'],
  ['plat-x', 'x'],
  ['plat-z', 'z'],
]) {
  const el = document.getElementById(id);
  el.addEventListener('input', (e) => {
    plateau[key] = Number(e.target.value);
    refreshCutFill();
    saveToLocal();
  });
  el.addEventListener('change', () => {
    pushHistorySnapshot();
  });
}

// ---------- PACOTE DO SÍTIO (terreno real, só no aparelho) ----------
let siteMeasureOn = false;
let siteMeasurePts = [];
const SITE_DB = 'estudio3d_sitio';
const fmtSitio = (v, d = 1) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

function siteDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SITE_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('arquivos');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function siteDbPut(value, chave = 'pacote') {
  const db = await siteDb();
  await new Promise((res, rej) => {
    const tx = db.transaction('arquivos', 'readwrite');
    if (value) tx.objectStore('arquivos').put(value, chave);
    else tx.objectStore('arquivos').delete(chave);
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  });
  db.close();
}
async function siteDbGet(chave = 'pacote') {
  const db = await siteDb();
  const v = await new Promise((res, rej) => {
    const r = db.transaction('arquivos').objectStore('arquivos').get(chave);
    r.onsuccess = () => res(r.result || null);
    r.onerror = () => rej(r.error);
  });
  db.close();
  return v;
}
// [pendências da casa]
// Mudança da casa ainda não confirmada na conta: fica no aparelho até chegar lá (src/casa-conta.js).
// Cada arquivo (casa.json e cada versao-<id>.json) tem a sua pendência e as suas cópias.
const resumoDoTexto = async (texto) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const pendentesCasa = new Map();
function pendenteDe(arquivo) {
  let p = pendentesCasa.get(arquivo);
  if (!p) pendentesCasa.set(arquivo, p = criarCasaPendente({ ler: siteDbGet, gravar: siteDbPut, resumo: resumoDoTexto, arquivo }));
  return p;
}
const ehPlanoDaCasa = (nome) => nome === 'casa.json' || ehVersao(nome);
const casaPendente = pendenteDe('casa.json');
/** Pendências e cópias de versões que ficaram guardadas no aparelho. */
const pendentesProntas = casaPendente.pronta
  .then(async () => {
    const arquivos = (await siteDbChaves()).map((k) => /^casa-(?:pendente|copias):(.+)$/.exec(k)?.[1]).filter((a) => a && ehVersao(a));
    await Promise.all(arquivos.map((a) => pendenteDe(a).pronta));
  })
  .catch((err) => registrarErro('pendências da casa', err));
// [/pendências da casa]
pendentesProntas.then(() => botoesCasa());

async function siteDbChaves() {
  const db = await siteDb();
  const v = await new Promise((res, rej) => {
    const r = db.transaction('arquivos').objectStore('arquivos').getAllKeys();
    r.onsuccess = () => res(r.result.map(String));
    r.onerror = () => rej(r.error);
  });
  db.close();
  return v;
}

let nuvemProjetos = [];
const ehProjeto = (p) => p.tipo !== TIPO_PROJETO && p.tipo !== TIPO_JARDIM; // estes dois têm tela própria
let arquivosDaUrl = null; // ?sitio=pasta: há modelo.json na pasta?

// ---------- PAISAGISMO: camadas do sítio (src/site-layers.js, site-paisagem.js, site-editor.js) ----------
// Ficam no projeto da nuvem como camadas.json (sobem 3 s depois da última edição); o IndexedDB guarda a cópia offline.
let camadasTimer = null;
let chaveCamadas; // camadas.json aplicado por último; o mesmo texto não zera o desfazer
const editorSitio = criarEditorSitio({
  engine,
  canvas,
  avisar: (m) => window.kitui?.toast(m),
  registrarErro,
  aoAtivar: () => setSiteMeasure(false),
  aoMudar: (_camadas, texto) => {
    if (!siteFiles) return;
    siteFiles.camadas = texto;
    chaveCamadas = texto;
    editorSitio.setOrigem(NOME_CAMADAS);
    clearTimeout(camadasTimer);
    camadasTimer = setTimeout(() => siteDbPut(siteFiles).catch((err) => registrarErro('camadas do sítio', err)), 1000);
    agendarSubida({ [NOME_CAMADAS]: texto });
  },
});
engine.onSiteBuilt = () => editorSitio.terrenoRefeito();
engine.siteOcupado = () => siteMeasureOn || editorSitio.editando();

// ---------- MODELO FIEL (modelo.json + modelo-*.bin do projeto; só dados, guardados no aparelho) ----------
// Caderno do jardim (src/jardim-*.js): tem cliente próprio da conta para não esconder do sítio que algo mudou.
const jardimUI = criarJardimUI({ engine, nuvem: criarNuvem(), avisar: (m) => window.kitui?.toast(m), registrarErro });
const modeloSitio = criarModeloUI({
  aoSituar: (s) => jardimUI.situar(s),
  aoMudarModelo: () => { jardimUI.modeloMudou(); botoesCasa(); },
  engine,
  ler: siteDbGet,
  gravar: siteDbPut,
  chaves: siteDbChaves,
  avisar: (m) => window.kitui?.toast(m),
  registrarErro,
  aoErroDeConta: () => mostrarReconectar(true),
  situacao: () => {
    const projeto = pacoteDir ? 'url' : siteFiles?.nuvem?.projeto || null;
    return {
      projeto,
      pack: sitePack,
      noSitio: envMode === 'site',
      conta: pacoteDir ? 'url' : nuvem.sessao()?.hash || null,
      remotos: pacoteDir ? arquivosDaUrl : nuvemProjetos.find((p) => p.id === projeto)?.arquivos || null,
      baixar: async (nome) => {
        if (pacoteDir) return (await fetch(`${pacoteDir}${nome}`)).blob();
        return nuvem.token() ? (await nuvem.baixar(projeto, nome)).blob : null;
      },
    };
  },
});
window.addEventListener('online', () => { modeloSitio.tentarDeNovo(); modeloSitio.atualizar(); });
// Saiu da conta em outra aba: o modelo fecha aqui também.
window.addEventListener('storage', () => { if (!pacoteDir && !nuvem.sessao() && (engine.modelo || jardimUI.aberto)) modeloSitio.sair(); });
// Cópia do próprio site no aparelho, para abrir sem internet (sw.js).
if ('serviceWorker' in navigator && window.isSecureContext) {
  (async () => {
    const marca = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (marca?.sw === 'desligar') { // emergência: ver sw.js
      const r = await navigator.serviceWorker.getRegistration();
      await r?.unregister();
      for (const n of await caches.keys()) if (n.startsWith('estudio3d-copia-')) await caches.delete(n);
      return;
    }
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const r = await navigator.serviceWorker.ready;
    setTimeout(() => r.active?.postMessage({ versao: versaoAberta, guardar: performance.getEntriesByType('resource').map((x) => x.name) }), 6000);
  })().catch((err) => registrarErro('cópia sem internet', err));
}

function aplicarCamadas(files, pack) {
  const chave = files.camadas ?? null;
  const { camadas, origem, erro } = camadasIniciais({ camadasTexto: files.camadas, terrenoMeta: files.terreno });
  if (erro) {
    registrarErro('camadas do sítio', erro);
    window.kitui?.toast('O camadas.json está com defeito; mostrei as camadas do terreno');
  }
  editorSitio.definir(camadas, pack, { origem, reiniciar: chave !== chaveCamadas });
  chaveCamadas = chave;
}

/** files: { terreno: texto, orto: Blob|null, planta: texto|null, camadas: texto|null } */
async function applySiteFiles(files, { save = true } = {}) {
  const pack = parsePack(files.terreno);
  let orthoImage = null;
  if (files.orto && pack.ortho) {
    try {
      orthoImage = await createImageBitmap(files.orto, { imageOrientation: 'flipY' });
    } catch {
      orthoImage = null;
    }
  }
  let planObject = null;
  let planInfo = null;
  const planRaw = files.planta ? JSON.parse(files.planta) : pack.plan?.inline;
  if (planRaw && pack.plan) {
    const plan = sanitizePlan(planRaw);
    planObject = buildPlan(planParaVista(plan, engine.planView), { contorno: false }).root;
    planInfo = plan;
  }
  sitePack = pack;
  siteFiles = files;
  sitePlanId = planInfo?.id || null;
  plantaSitioSuja = false;
  if (!naCasaSitio()) plantaSitioUltimo = null; // dentro da casa a próxima edição continua contando
  engine.setSitePack(pack, { orthoImage, planObject, casa: planInfo && { texto: files.planta || JSON.stringify(planRaw), planta: planInfo } }, plateau);
  aplicarCamadas(files, pack);
  if (save) await siteDbPut(files);
  renderSitePanel(planInfo, Boolean(orthoImage));
  fitPlateauRanges();
  refreshCutFill();
  atualizarScan();
  modeloSitio.atualizar();
}

let painelSitioArgs = [null, false];
function renderSitePanel(planInfo = null, hasOrtho = false) {
  painelSitioArgs = [planInfo, hasOrtho];
  const label = document.getElementById('site-pack-label');
  const stats = document.getElementById('site-stats');
  const blds = document.getElementById('site-buildings');
  const logado = Boolean(nuvem.sessao());
  document.getElementById('btn-site-forget').hidden = !sitePack;
  document.getElementById('btn-site-edit-plan').hidden = !sitePack || !sitePlanId;
  renderVersoes();
  document.getElementById('btn-site-measure').disabled = !engine.siteController && !sitePack;
  botoesCasa();
  if (!sitePack) {
    label.textContent = logado
      ? 'Terreno de exemplo. Nenhum sítio aberto da sua conta; abra o pacote do aparelho uma vez e ele fica salvo na sua conta.'
      : 'Terreno de exemplo. Entre com o Google para abrir o sítio salvo na sua conta.';
    stats.hidden = true;
    blds.hidden = true;
    return;
  }
  const st = lotStats(sitePack);
  const onde = siteFiles?.nuvem ? ' Salvo na sua conta.' : logado ? ' Salvando na sua conta…' : ' Só neste aparelho; entre com o Google para salvar na sua conta.';
  label.textContent = `${sitePack.cols} × ${sitePack.rows} m de relevo${hasOrtho ? ', com foto aérea' : ''}${planInfo ? `, com a planta "${planInfo.name}"` : ''}.${sitePack.source ? ` ${sitePack.source}` : ''}${onde}`;
  stats.hidden = false;
  stats.innerHTML = `
    <div class="metric-box"><strong>${st.area ? fmtSitio(st.area, 0) : '—'} m²</strong><span>Área do lote</span></div>
    <div class="metric-box"><strong>${st.perimeter ? fmtSitio(st.perimeter, 0) : '—'} m</strong><span>Perímetro</span></div>
    <div class="metric-box"><strong>${fmtSitio(st.minH)} a ${fmtSitio(st.maxH)} m</strong><span>Cotas (desnível ${fmtSitio(st.maxH - st.minH)} m)</span></div>
    <div class="metric-box"><strong>${st.slopeMean != null ? fmtSitio(st.slopeMean, 0) : '—'}% / ${st.slopeMax != null ? fmtSitio(st.slopeMax, 0) : '—'}%</strong><span>Declividade média / máxima</span></div>`;
  const rows = sitePack.buildings.map((b) => `<div class="cell"><span class="cell-t">${b.name}</span><span class="cell-v num">${fmtSitio(polygonArea(b.ring), 0)} m²${b.height ? ` · ${fmtSitio(b.height)} m` : ''}</span></div>`);
  blds.hidden = rows.length === 0;
  blds.innerHTML = rows.join('');
}

function fitPlateauRanges() {
  const b = engine.siteController?.bounds;
  if (!b) return;
  const lim = (id, min, max, step) => {
    const el = document.getElementById(id);
    el.min = String(min);
    el.max = String(max);
    if (step) el.step = String(step);
  };
  const hx = Math.floor(Math.min(-b.minX, b.maxX));
  const hz = Math.floor(Math.min(-b.minZ, b.maxZ));
  lim('plat-x', -hx, hx);
  lim('plat-z', -hz, hz);
  lim('plat-w', 4, sitePack ? 60 : 28);
  lim('plat-d', 4, sitePack ? 60 : 28);
  lim('plat-elev', Math.floor(b.minH), Math.ceil(b.maxH), 0.1);
  plateau.x = Math.max(-hx, Math.min(hx, plateau.x));
  plateau.z = Math.max(-hz, Math.min(hz, plateau.z));
  plateau.elevation = Math.max(Math.floor(b.minH), Math.min(Math.ceil(b.maxH), plateau.elevation));
  for (const [id, key] of [['plat-x', 'x'], ['plat-z', 'z'], ['plat-elev', 'elevation'], ['plat-w', 'w'], ['plat-d', 'd']]) {
    document.getElementById(id).value = String(plateau[key]);
  }
}

async function readSiteFiles(fileList) {
  const files = [...fileList];
  const texts = await Promise.all(files.filter((f) => /\.json$/i.test(f.name)).map(async (f) => ({ f, t: await f.text() })));
  const terreno = texts.find((x) => /"mdt_cm"/.test(x.t));
  if (!terreno) throw new Error('Não achei o terreno.json entre os arquivos.');
  const meta = JSON.parse(terreno.t);
  const want = (name) => (name ? files.find((f) => f.name === name) : null);
  const orto = want(meta.orto?.arquivo) || files.find((f) => /^image\//.test(f.type) || /\.(jpe?g|png)$/i.test(f.name)) || null;
  const plantaTxt = texts.find((x) => x !== terreno && !ehVersao(x.f.name) && (x.f.name === meta.planta?.arquivo || /"rooms"/.test(x.t)));
  const versoes = Object.fromEntries(texts.filter((x) => ehVersao(x.f.name)).map((x) => [x.f.name, x.t]));
  const camadasTxt = texts.find((x) => x.f.name === NOME_CAMADAS);
  return { terreno: terreno.t, orto, planta: plantaTxt ? plantaTxt.t : null, camadas: camadasTxt ? camadasTxt.t : null, versoes };
}

document.getElementById('btn-site-pack').addEventListener('click', () => document.getElementById('site-pack-input').click());
document.getElementById('site-pack-input').addEventListener('change', async (e) => {
  try {
    const files = await readSiteFiles(e.target.files);
    const contaAntes = siteFiles?.nuvem; // o que este aparelho já tinha visto da conta
    await applySiteFiles(files);
    if (nuvem.sessao()) {
      // O pacote aberto à mão vale mais que a mudança antiga ainda por subir; versão diferente da conta, a pessoa escolhe.
      const p = casaPendente.atual();
      if (p && files.planta) casaPendente.mudou(p.projeto, files.planta, p.base).catch((err) => registrarErro('planta do sítio', err));
      await pendentesProntas;
      for (const [arquivo, texto] of Object.entries(files.versoes || {})) {
        pendenteDe(arquivo).mudou(contaAntes?.projeto || nuvemProjeto || 'sitio', texto, contaAntes?.shas?.[arquivo] || '').catch((err) => registrarErro('planta do sítio', err));
      }
      agendarSubida({ 'terreno.json': files.terreno, 'orto.jpg': files.orto, 'casa.json': files.planta, [NOME_CAMADAS]: files.camadas, ...files.versoes });
      window.kitui?.toast('Terreno real carregado; salvando na sua conta');
    } else {
      window.kitui?.toast('Terreno real carregado (só neste aparelho; entre com o Google para salvar na conta)');
    }
  } catch (err) {
    window.kitui?.toast(err.message || 'Não deu para abrir o pacote');
    registrarErro('pacote do sítio', err);
  }
  e.target.value = '';
});
document.getElementById('btn-site-forget').addEventListener('click', async () => {
  if (await jardimUI.pendentes().catch(() => 1) && !window.confirm('Há anotações ou fotos das plantas que ainda não subiram para a conta. Apagar deste aparelho mesmo assim?')) return;
  if ([...pendentesCasa.values()].some((p) => p.atual()) && !window.confirm('Há uma mudança na casa que ainda não subiu para a conta. Apagar deste aparelho mesmo assim?')) return;
  const projetoScan = siteFiles?.nuvem?.projeto;
  clearTimeout(camadasTimer);
  clearTimeout(plantaSitioTimer);
  sitePack = null;
  siteFiles = null;
  sitePlanId = null;
  engine.setSitePack(null, {}, plateau);
  editorSitio.definir(null, null);
  chaveCamadas = undefined;
  let apagou = true;
  try {
    if (projetoScan) await siteDbPut(null, `scan:${projetoScan}`);
    await modeloSitio.esquecer();
    await jardimUI.esquecer();
    await Promise.all([...pendentesCasa.values()].map((p) => p.esquecer()));
    await siteDbPut(null);
  } catch (err) {
    apagou = false;
    registrarErro('esquecer a cópia do sítio', err);
  }
  setSiteMeasure(false);
  renderSitePanel();
  fitPlateauRanges();
  refreshCutFill();
  atualizarScan();
  modeloSitio.atualizar();
  if (!apagou) window.kitui?.toast('Não deu para apagar tudo deste aparelho; tente de novo');
  else window.kitui?.toast(nuvem.sessao() ? 'Cópia deste aparelho esquecida (a da conta continua)' : 'Pacote esquecido; voltou o terreno de exemplo');
});

function setSiteMeasure(on) {
  if (on && editorSitio.editando()) editorSitio.desativar();
  siteMeasureOn = on;
  siteMeasurePts = [];
  engine.setSiteMeasure([]);
  const btn = document.getElementById('btn-site-measure');
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = on ? 'Parar de medir' : 'Medir no terreno';
  const out = document.getElementById('site-measure-out');
  out.hidden = !on;
  out.innerHTML = on ? '<div class="cell"><span class="cell-t">Toque em dois pontos do terreno.</span></div>' : '';
}
document.getElementById('btn-site-measure').addEventListener('click', () => setSiteMeasure(!siteMeasureOn));

let siteDown = null;
canvas.addEventListener('pointerdown', (e) => { siteDown = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerup', (e) => {
  if (!siteMeasureOn || envMode !== 'site' || !siteDown) return;
  if (Math.hypot(e.clientX - siteDown.x, e.clientY - siteDown.y) > 6) return; // foi arraste da câmera
  const p = engine.terrainPointFromEvent(e);
  if (!p) return;
  if (siteMeasurePts.length >= 2) siteMeasurePts = [];
  siteMeasurePts.push({ x: p.x, z: p.z });
  engine.setSiteMeasure(siteMeasurePts);
  if (siteMeasurePts.length === 2) {
    const hf = engine.siteController.heightFn;
    const [a, b] = siteMeasurePts;
    const horiz = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(horiz / 0.5));
    let surf = 0;
    let prev = [a.x, hf(a.x, a.z), a.z];
    for (let i = 1; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const z = a.z + ((b.z - a.z) * i) / n;
      const cur = [x, hf(x, z), z];
      surf += Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
      prev = cur;
    }
    const dy = hf(b.x, b.z) - hf(a.x, a.z);
    document.getElementById('site-measure-out').innerHTML = `
      <div class="cell"><span class="cell-t">Distância no mapa</span><span class="cell-v num">${fmtSitio(horiz, 2)} m</span></div>
      <div class="cell"><span class="cell-t">Andando pelo terreno</span><span class="cell-v num">${fmtSitio(surf, 2)} m</span></div>
      <div class="cell"><span class="cell-t">Diferença de altura</span><span class="cell-v num">${dy >= 0 ? '+' : ''}${fmtSitio(dy, 2)} m (${horiz > 0 ? fmtSitio((Math.abs(dy) / horiz) * 100, 0) : 0}%)</span></div>`;
  }
});

// ---------- ABRIR PLANTA DE ARQUIVO (casa) ----------
document.getElementById('btn-open-plan').addEventListener('click', () => document.getElementById('plan-file-input').click());
document.getElementById('plan-file-input').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  try {
    const planta = JSON.parse(await f.text());
    sairDaCasa();
    abrirPlantaObjeto(planta);
  } catch (err) {
    window.kitui?.toast(err.message || 'Arquivo de planta inválido');
  }
});

/** Abre uma planta (formato de PLAN_PRESETS) no modo Casa, com os móveis que vierem nela. */
function abrirPlantaObjeto(raw) {
  const plan = sanitizePlan(raw);
  currentPlan = plan;
  selectedRoomId = null;
  engine.suppressStateChange = true;
  try {
    engine.loadPlan(currentPlan, { clearAll: true });
    engine.addFurnitureMany(Array.isArray(raw.furniture) ? raw.furniture : []);
    engine.selectFurniture(null);
  } finally {
    engine.suppressStateChange = false;
  }
  sceneName = currentPlan.name;
  sceneTitleEl.textContent = sceneName;
  updatePlanUI();
  refreshAllPanels();
  pushHistorySnapshot();
  saveToLocal();
  window.kitui?.toast(`Planta aberta: ${currentPlan.name}`);
}

// [casa do sítio]
// Casa do sítio: casa.json, ou uma versão (versao-<id>.json), aberta no modo Casa. Cada mudança vai só para o
// arquivo aberto (aparelho e conta); o projeto que estava aberto antes fica guardado como estava.
const naCasaSitio = () => casaId !== null && currentPlan?.id === casaId;
const textoDaCasa = (arquivo) => (arquivo === 'casa.json' ? siteFiles?.planta : siteFiles?.versoes?.[arquivo]) || null;

/** De qual arquivo "Voltar à outra versão da casa" troca: dentro da casa, só o aberto. */
function arquivoDaCopia() {
  if (naCasaSitio()) return pendenteDe(casaArquivo).temCopia() ? casaArquivo : null;
  return [...pendentesCasa].find(([arquivo, p]) => p.temCopia() && textoDaCasa(arquivo))?.[0] || null;
}

function botoesCasa() {
  const tem = Boolean(siteFiles?.planta && sitePlanId);
  const dentro = envMode === 'house' ? naCasaSitio() : Boolean(engine.modeloAtivo() && engine.modelo.dentro);
  document.getElementById('btn-casa-menu').hidden = !tem || dentro;
  document.getElementById('btn-entrar-casa').hidden = !tem || dentro || envMode !== 'site';
  document.getElementById('btn-sair-casa').hidden = !dentro;
  document.getElementById('btn-casa-copia').hidden = !siteFiles?.planta || !arquivoDaCopia();
}

function zerarDesfazer() {
  undoStack.length = 0;
  redoStack.length = 0;
  atualizarHistorico();
}

/** `vista`: 'walk' entra andando pela casa; 'plan' abre a planta para editar. */
function entrarNaCasa(vista = 'walk', arquivo = 'casa.json') {
  const texto = textoDaCasa(arquivo);
  if (!texto) return;
  scanFalhou.clear(); // reabrir a planta tenta de novo um scan que falhou
  try {
    const raw = JSON.parse(texto);
    const { id } = sanitizePlan(raw); // planta inválida não troca nada
    if (envMode !== 'house') document.querySelector('[data-env="house"]').click();
    if (!naCasaSitio()) {
      saveToLocal();
      antesDaCasa = getCurrentSnapshot();
    }
    plantaSitioUltimo = null;
    casaId = id;
    casaArquivo = arquivo;
    zerarDesfazer();
    abrirPlantaObjeto(raw);
    if (vista === 'walk') {
      setCamera('walk');
      collapsePanel();
    } else {
      switchTab('plan');
    }
  } catch (err) {
    window.kitui?.toast(err.message || 'Planta do sítio inválida');
    registrarErro('planta do sítio', err);
  }
  renderVersoes();
  botoesCasa();
}

/** Entra andando na casa mobiliada dentro do terreno. Sem o modelo (ou com pacote antigo), abre a casa à parte. */
let entrando = false;
async function entrarPeloTerreno() {
  if (entrando) return;
  entrando = true;
  const aviso = document.getElementById('modelo-carga');
  try {
    if (envMode !== 'site') document.querySelector(`[data-env="${ehPraia(nuvemProjeto) ? 'praia' : 'site'}"]`).click();
    await modeloSitio.esperar();
    if (envMode !== 'site') return; // mudou de ideia durante a carga
    if (!engine.modeloQuerido && engine.modelo?.temCasa) engine.quererModelo(true);
    let foi = false;
    if (engine.modeloAtivo() && engine.modelo.temCasa) {
      aviso.textContent = 'Abrindo a casa…';
      aviso.hidden = false;
      foi = await engine.modelo.abrirCasa().then(() => envMode === 'site' && Boolean(engine.modelo?.interior));
      if (envMode !== 'site') return;
    }
    if (!foi) { entrarNaCasa(); return; }
    setCamera('walk');
    await engine.modelo.entrar();
    collapsePanel();
  } finally {
    aviso.hidden = true;
    entrando = false;
    botoesCasa();
  }
}
engine.aoPassarPorta = botoesCasa;
engine.aoFalharCasa = (err) => { registrarErro('casa no terreno', err); botoesCasa(); };

/** Volta ao projeto que estava aberto antes, sem regravar nada. */
function sairDaCasa() {
  if (!naCasaSitio()) return;
  casaId = null;
  semGravar = true;
  try {
    selectedRoomId = null;
    applyLoadedProject(parseProject(localStorage.getItem(CHAVE_PROJETO) || antesDaCasa), { atualizar: false });
    engine.selectFurniture(null);
    setCamera('orbit');
  } catch (err) {
    registrarErro('sair da casa', err);
  } finally {
    semGravar = false;
  }
  zerarDesfazer();
  pushHistorySnapshot();
  botoesCasa();
}

/** Escolha "Hoje / versões" ao lado de "Editar planta da casa"; só aparece se o projeto tiver versões. */
function renderVersoes() {
  const caixa = document.getElementById('casa-versoes');
  const nomes = Object.keys(siteFiles?.versoes || {}).filter(ehVersao).sort();
  caixa.hidden = !sitePack || !sitePlanId || !nomes.length;
  caixa.replaceChildren(...(caixa.hidden ? [] : ['casa.json', ...nomes]).map((arquivo) => {
    const rotulo = arquivo === 'casa.json' ? 'Hoje' : nomeVersao(siteFiles.versoes[arquivo], arquivo);
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: rotulo });
    b.dataset.versao = arquivo;
    b.setAttribute('aria-pressed', String(arquivo === casaArquivo));
    b.addEventListener('click', () => entrarNaCasa('plan', arquivo));
    return b;
  }));
}

document.getElementById('btn-site-edit-plan').addEventListener('click', () => { modeloSitio.casaDeHoje(); entrarNaCasa('plan'); });
document.getElementById('btn-casa-menu').addEventListener('click', entrarPeloTerreno);
document.getElementById('btn-entrar-casa').addEventListener('click', entrarPeloTerreno);
document.getElementById('btn-sair-casa').addEventListener('click', () => { if (naCasaSitio()) sairDaCasa(); else engine.modelo?.sair(); });

let plantaSitioTimer = null;
function notarPlantaSitio() {
  if (!naCasaSitio()) return;
  const salvo = textoDaCasa(casaArquivo);
  if (!salvo) return;
  let original = {};
  try {
    original = JSON.parse(salvo);
  } catch { /* fica só o que o app sabe */ }
  const texto = JSON.stringify({ ...original, ...currentPlan, furniture: engine.exportState({}).furniture });
  if (plantaSitioUltimo === null || texto === salvo) {
    plantaSitioUltimo = texto; // abrir a planta não conta como edição
    return;
  }
  if (texto === plantaSitioUltimo) return;
  plantaSitioUltimo = texto;
  if (casaArquivo === 'casa.json') {
    siteFiles.planta = texto;
    plantaSitioSuja = true; // o Sítio mostra a casa de hoje
  } else {
    siteFiles.versoes = { ...siteFiles.versoes, [casaArquivo]: texto };
  }
  clearTimeout(plantaSitioTimer);
  plantaSitioTimer = setTimeout(() => siteDbPut(siteFiles).catch((err) => registrarErro('planta do sítio', err)), 1000);
  guardarMudancaDaCasa(texto, casaArquivo);
}

/** Anota no aparelho já, para sobreviver a fechar a página antes do envio, e agenda a subida. */
function guardarMudancaDaCasa(texto, arquivo = 'casa.json') {
  const conta = siteFiles.nuvem;
  if (conta) pendenteDe(arquivo).mudou(conta.projeto, texto, conta.shas?.[arquivo] || '').catch((err) => registrarErro('planta do sítio', err));
  agendarSubida({ [arquivo]: texto });
}

/** Outro aparelho mudou a casa antes desta mudança subir: guarda a versão dele até a pessoa escolher. */
async function versaoDaContaMudou(projeto, sha, texto = null, arquivo = 'casa.json') {
  const pendente = pendenteDe(arquivo);
  if (pendente.atual()?.outra?.sha !== sha) {
    const deLa = texto ?? await (await nuvem.baixar(projeto, arquivo)).blob.text();
    try {
      sanitizePlan(JSON.parse(deLa));
    } catch (err) {
      registrarErro(`versão da conta ${arquivo}`, err); // estragada: a daqui continua pendente, sem passar por cima
      return;
    }
    await pendente.conflitar(deLa, sha);
  }
  mostrarConflitoCasa();
}

function mostrarConflitoCasa() {
  cartaoCasa?.remove();
  cartaoCasa = null;
  const arquivo = [...pendentesCasa].find(([, p]) => p.atual()?.outra)?.[0]; // uma escolha de cada vez
  if (!arquivo) return;
  const qualCasa = arquivo === 'casa.json' ? 'A casa do sítio' : `A versão "${nomeVersao(pendenteDe(arquivo).atual().texto, arquivo)}" da casa`;
  cartaoCasa = Object.assign(document.createElement('div'), { id: 'casa-conflito', className: 'glass' });
  cartaoCasa.setAttribute('role', 'alertdialog');
  cartaoCasa.style.cssText = 'position:fixed;left:50%;top:176px;transform:translateX(-50%);z-index:80;width:min(92vw,360px);padding:14px;border-radius:16px;display:flex;flex-direction:column;gap:8px';
  cartaoCasa.append(Object.assign(document.createElement('p'), {
    textContent: `${qualCasa} mudou neste aparelho e em outro. A que não for escolhida fica guardada no menu do projeto, em Voltar à outra versão da casa.`,
  }));
  for (const [qual, rotulo] of [['aqui', 'Ficar com a deste aparelho'], ['conta', 'Ficar com a do outro aparelho']]) {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn sm', textContent: rotulo });
    b.dataset.versao = qual;
    b.addEventListener('click', () => escolherCasa(qual, arquivo));
    cartaoCasa.append(b);
  }
  document.body.appendChild(cartaoCasa);
}

/** Põe `texto` como a casa (ou a versão) deste aparelho, na tela que estiver aberta. */
async function trocarCasa(texto, arquivo = 'casa.json') {
  if (arquivo === 'casa.json') siteFiles.planta = texto;
  else siteFiles.versoes = { ...siteFiles.versoes, [arquivo]: texto };
  const aberta = casaArquivo === arquivo;
  if (aberta) plantaSitioUltimo = null;
  if (arquivo === 'casa.json' && envMode !== 'site') plantaSitioSuja = true; // o Sítio mostra a casa de hoje
  await siteDbPut(siteFiles).catch((err) => registrarErro('planta do sítio', err));
  if (aberta && naCasaSitio() && envMode === 'house') {
    const raw = JSON.parse(texto);
    casaId = sanitizePlan(raw).id;
    zerarDesfazer();
    abrirPlantaObjeto(raw);
  } else if (arquivo === 'casa.json' && envMode === 'site') await applySiteFiles(siteFiles, { save: false });
}

async function escolherCasa(qual, arquivo = 'casa.json') {
  if (!siteFiles) return;
  let escolha;
  try {
    escolha = await pendenteDe(arquivo).escolher(qual);
  } catch (err) {
    window.kitui?.toast(SEM_COPIA);
    registrarErro('cópia da casa', err);
    return;
  }
  mostrarConflitoCasa();
  if (!escolha) return;
  if (qual === 'aqui') agendarSubida({ [arquivo]: escolha.texto });
  else {
    subidaPendente.delete(arquivo); // a daqui, ainda na fila, não sobe mais
    await trocarCasa(escolha.texto, arquivo);
  }
  renderVersoes();
  botoesCasa();
}

document.getElementById('btn-casa-copia').addEventListener('click', async () => {
  const arquivo = arquivoDaCopia();
  if (!arquivo || !textoDaCasa(arquivo) || !window.confirm('Trocar a casa pela outra versão guardada? A de agora fica guardada no lugar dela.')) return;
  try {
    const texto = await pendenteDe(arquivo).trocarCopia(textoDaCasa(arquivo));
    if (!texto) return;
    await trocarCasa(texto, arquivo);
    guardarMudancaDaCasa(texto, arquivo);
  } catch (err) {
    window.kitui?.toast(SEM_COPIA);
    registrarErro('cópia da casa', err);
  }
});
// [/casa do sítio]

// Teste local: ?pacote=pasta/relativa carrega o pacote do mesmo servidor (sem salvar). No GitHub Pages não há pacote.
const pacoteParam = new URLSearchParams(location.search).get('pacote');
const pacoteDir = pacoteParam && /^[\w./-]+$/.test(pacoteParam) && !pacoteParam.includes('..') ? pacoteParam.replace(/\/?$/, '/') : null;
const carregamentoLocal = (pacoteDir
  ? (async () => {
    const terreno = await (await fetch(`${pacoteDir}terreno.json`)).text();
    const meta = JSON.parse(terreno);
    const get = async (name) => {
      if (!name) return null;
      const r = await fetch(`${pacoteDir}${name}`);
      return r.ok ? r : null;
    };
    const orto = await get(meta.orto?.arquivo);
    const planta = await get(meta.planta?.arquivo);
    const camadas = await get(NOME_CAMADAS).catch(() => null);
    arquivosDaUrl = (await get('modelo.json').catch(() => null)) ? [{ nome: 'modelo.json', sha: 'url' }] : [];
    await applySiteFiles({ terreno, orto: orto ? await orto.blob() : null, planta: planta ? await planta.text() : null, camadas: camadas ? await camadas.text() : null }, { save: false });
    return 'url';
  })()
  : siteDbGet()
).then(async (saved) => {
  if (saved === 'url') return null;
  if (saved?.terreno) {
    await pendentesProntas;
    for (const [arquivo, pendente] of pendentesCasa) {
      const p = pendente.atual(); // mudança que não chegou a subir
      if (!p || saved.nuvem?.projeto !== p.projeto) continue;
      if (arquivo === 'casa.json') saved.planta = p.texto;
      else saved.versoes = { ...saved.versoes, [arquivo]: p.texto };
    }
    await applySiteFiles(saved, { save: false });
    mostrarConflitoCasa();
    return null;
  }
  renderSitePanel();
  return null;
}).catch((err) => {
  registrarErro('pacote do sítio', err);
});
// ---------- NUVEM: projetos salvos na conta Google (v0.11.0) ----------
// Sem login o app funciona como antes. Logado: abre sozinho o sítio da conta, confere /versao a cada 20 s
// com a aba visível e sobe as mudanças (planta do sítio, pacote aberto do aparelho) depois de 3 s parado.
let nuvemProjeto = null; // id do projeto do sítio aberto
let nuvemOcupada = false;
let nuvemFora = false;
let nuvemStatus = '';
let precisaReconectar = false;
let renovacaoTentada = false;
const subidaPendente = new Map(); // nome do arquivo → texto ou Blob
let subidaTimer = null;

const escHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function setStatusNuvem(texto) {
  nuvemStatus = texto;
  document.getElementById('nuvem-status').textContent = texto;
  document.getElementById('conta-status').textContent = texto || 'Projetos salvos na sua conta';
}

function mostrarReconectar(on) {
  precisaReconectar = on;
  if (on) renovacaoTentada = false;
  document.getElementById('nuvem-aviso').hidden = !on;
}

/** Trata erro da nuvem sem quebrar o app; avisa "Nuvem indisponível agora" uma vez por queda. */
function avisoNuvem(err, onde) {
  registrarErro(onde, err);
  if (err?.codigo === 'auth' && nuvem.sessao()) {
    mostrarReconectar(true);
    return;
  }
  if (err?.codigo === 'rede' || err?.codigo === 'servidor') {
    setStatusNuvem('Nuvem indisponível agora');
    if (!nuvemFora) window.kitui?.toast('Nuvem indisponível agora');
    nuvemFora = true;
    return;
  }
  window.kitui?.toast(err?.message || 'Não deu para falar com a nuvem');
}
function nuvemVoltou() {
  if (nuvemFora) setStatusNuvem('');
  nuvemFora = false;
}

function renderConta() {
  const s = nuvem.sessao();
  const foto = document.getElementById('conta-foto');
  const txt = document.getElementById('conta-txt');
  if (s) {
    foto.hidden = !s.foto;
    if (s.foto) foto.src = s.foto;
    txt.innerHTML = s.foto ? `<span class="so-pc">${escHtml(s.nome)}</span>` : escHtml(s.nome);
    document.getElementById('conta-nome').textContent = s.nome;
  } else {
    foto.hidden = true;
    foto.removeAttribute('src');
    txt.innerHTML = '<span class="so-pc">Entrar com Google</span><span class="so-cel">Entrar</span>';
    document.getElementById('conta-menu').hidden = true;
    mostrarReconectar(false);
  }
  renderNuvemLista();
  renderSitePanel(...painelSitioArgs);
}

function renderNuvemLista() {
  const bloco = document.getElementById('nuvem-bloco');
  bloco.hidden = !nuvem.sessao();
  if (bloco.hidden) return;
  const lista = document.getElementById('nuvem-lista');
  if (!nuvemProjetos.length) {
    lista.innerHTML = `<div class="cell"><span class="cell-t">${nuvemFora ? 'Nuvem indisponível agora' : 'Nenhum projeto na sua conta ainda.'}</span></div>`;
    return;
  }
  lista.innerHTML = nuvemProjetos.map((p) => `
    <button type="button" class="cell nuvem-item" data-projeto="${escHtml(p.id)}" aria-current="${p.id === nuvemProjeto}">
      <span class="cell-t">${escHtml(p.nome)}${p.id === nuvemProjeto ? ' · aberto' : ''}</span>
      <span class="cell-v">${escHtml(quandoFoi(p.em))}</span>
    </button>`).join('');
}

// ---------- ABAS DE TERRENO: SÍTIO E PRAIA ----------

/** Projeto da conta que a aba abre: a praia pelo nome; o sítio é o último aberto que não é a praia. */
function projetoDaAba(aba, projetos) {
  const lista = (projetos || []).filter((p) => p.tipo !== 'planta' && p.arquivos?.some((a) => a.nome === 'terreno.json'));
  if (aba === 'praia') return lista.find((p) => ehPraia(p.id)) || null;
  return escolherProjeto(lista.filter((p) => !ehPraia(p.id)), nuvem.ultimoProjeto());
}

function marcarAbas() {
  const aba = envMode === 'house' ? 'house' : ehPraia(nuvemProjeto) ? 'praia' : 'site';
  document.querySelectorAll('[data-env]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.env === aba)));
}

async function abrirAbaTerreno(aba) {
  if (nuvemProjeto && ehPraia(nuvemProjeto) === (aba === 'praia')) {
    abaQuerida = null;
    marcarAbas();
    return;
  }
  const alvo = nuvem.sessao() ? projetoDaAba(aba, nuvemProjetos) : null;
  if (!alvo || nuvemOcupada) {
    abaQuerida = aba; // abre quando a lista da conta chegar
    if (!nuvem.sessao()) window.kitui?.toast('Entre com a sua conta para abrir este terreno');
    else if (nuvemProjetos.length && !alvo) window.kitui?.toast(aba === 'praia' ? 'A casa da praia ainda não está na sua conta' : 'Nenhum sítio na sua conta');
    return;
  }
  abaQuerida = null;
  nuvemOcupada = true;
  try {
    await abrirProjetoNuvem(alvo);
    window.kitui?.toast(`Aberto: ${alvo.nome}`);
  } catch (err) {
    avisoNuvem(err, 'nuvem: abrir projeto');
  } finally {
    nuvemOcupada = false;
    renderNuvemLista();
    atualizarScan();
    modeloSitio.atualizar();
    marcarAbas();
  }
}

/** Baixa só o que mudou do projeto e reaplica. Devolve true se trocou algo na cena. */
async function abrirProjetoNuvem(p) {
  const atual = siteFiles?.nuvem?.projeto === p.id ? siteFiles : null;
  const shas = { ...(atual?.nuvem?.shas || {}) };
  const shaRemoto = (nome) => p.arquivos.find((a) => a.nome === nome)?.sha || '';
  // Camadas feitas num pacote só do aparelho (nunca subiu) vão junto para o projeto da conta.
  const camadasLocais = atual ? atual.camadas ?? null : (siteFiles && !siteFiles.nuvem ? siteFiles.camadas ?? null : null);
  const files = { terreno: atual?.terreno ?? null, orto: atual?.orto ?? null, planta: atual?.planta ?? null, camadas: camadasLocais };
  const outroProjeto = Boolean(siteFiles) && !atual;
  const soAqui = siteFiles && !siteFiles.nuvem ? siteFiles : null; // pacote do aparelho que ainda não subiu
  let nomes = arquivosDoSitio(p.arquivos);
  if (!nomes.terreno) throw new Error('Este projeto não tem terreno.json');
  let mudou = !atual;
  if (!files.terreno || arquivosMudados(shas, p.arquivos, [nomes.terreno]).length) {
    files.terreno = await (await nuvem.baixar(p.id, nomes.terreno)).blob.text();
    shas[nomes.terreno] = shaRemoto(nomes.terreno);
    mudou = true;
  }
  nomes = arquivosDoSitio(p.arquivos, JSON.parse(files.terreno));
  let plantaNova = false;
  for (const nome of arquivosMudados(shas, p.arquivos, [nomes.orto, nomes.planta].filter(Boolean))) {
    const { blob } = await nuvem.baixar(p.id, nome);
    if (nome === nomes.orto) files.orto = blob;
    else {
      files.planta = await blob.text();
      plantaNova = true;
    }
    shas[nome] = shaRemoto(nome);
    mudou = true;
  }
  if (!nomes.orto && files.orto) { files.orto = null; mudou = true; }
  if (!nomes.planta && files.planta) { files.planta = null; mudou = true; }
  // Mudança da casa feita aqui e ainda fora da conta: sobe se a conta não mudou desde então; senão, a pessoa escolhe.
  await casaPendente.pronta;
  if (nomes.planta === 'casa.json') {
    const naConta = shaRemoto(nomes.planta);
    const acao = await casaPendente.conferir(p.id, naConta);
    if (acao === 'subir' || acao === 'conflito') {
      if (acao === 'conflito') await versaoDaContaMudou(p.id, naConta, plantaNova ? files.planta : null);
      else agendarSubida({ 'casa.json': casaPendente.atual().texto });
      files.planta = casaPendente.atual().texto;
      plantaNova = false;
    }
  }
  let camadasNovas = false;
  const shaCamadas = shaRemoto(NOME_CAMADAS);
  const acaoCamadas = decidirCamadasNuvem({
    temLocal: Boolean(files.camadas), shaLocal: shas[NOME_CAMADAS] || '', shaRemoto: shaCamadas, pendente: subidaPendente.has(NOME_CAMADAS),
  });
  if (acaoCamadas === 'baixar') {
    files.camadas = await (await nuvem.baixar(p.id, NOME_CAMADAS)).blob.text();
    shas[NOME_CAMADAS] = shaCamadas;
    camadasNovas = true;
  } else if (acaoCamadas === 'apagar') {
    files.camadas = null;
    delete shas[NOME_CAMADAS];
    camadasNovas = true;
  } else if (acaoCamadas === 'subir') {
    agendarSubida({ [NOME_CAMADAS]: files.camadas });
  }
  // Versões da reforma (versao-<id>.json): cada uma baixa só quando mudou; a que tem mudança por subir fica.
  await pendentesProntas;
  const porSubir = (nome) => subidaPendente.has(nome) || pendentesCasa.get(nome)?.atual()?.projeto === p.id;
  const remotas = p.arquivos.map((a) => a.nome).filter(ehVersao);
  const baixadas = {};
  for (const nome of arquivosMudados(shas, p.arquivos, remotas)) {
    if (porSubir(nome)) continue;
    try {
      const texto = await (await nuvem.baixar(p.id, nome)).blob.text();
      sanitizePlan(JSON.parse(texto)); // versão estragada não entra (nem conta como vista)
      baixadas[nome] = texto;
    } catch (err) {
      registrarErro(`versão da conta ${nome}`, err);
    }
  }
  if (soAqui) { // pacote aberto do aparelho: a versão que a conta não tem sobe; a que difere da conta vira escolha
    for (const [nome, texto] of Object.entries(soAqui.versoes || {})) await pendenteDe(nome).mudou(p.id, texto, '');
  }
  let escolhas = false;
  for (const [nome, pendente] of pendentesCasa) {
    if (nome === 'casa.json' || pendente.atual()?.projeto !== p.id) continue;
    const naConta = shaRemoto(nome);
    const acao = await pendente.conferir(p.id, naConta);
    if (acao === 'subir') agendarSubida({ [nome]: pendente.atual().texto });
    else if (acao === 'conflito') {
      await versaoDaContaMudou(p.id, naConta, baixadas[nome] ?? null, nome);
      shas[nome] = naConta;
      escolhas = true;
    } else if (acao === 'feito') shas[nome] = naConta;
  }
  // Daqui para baixo nada espera a rede: o que foi editado durante o download fica.
  if (nomes.planta === 'casa.json' && casaPendente.atual()?.projeto === p.id) {
    files.planta = casaPendente.atual().texto;
    plantaNova = false;
  } else if (nomes.planta && atual?.planta && !plantaNova) files.planta = atual.planta;
  files.versoes = { ...(atual || soAqui)?.versoes };
  const saiu = Object.keys(files.versoes).filter((n) => shas[n] && !remotas.includes(n) && !porSubir(n));
  for (const nome of saiu) {
    delete files.versoes[nome];
    delete shas[nome];
  }
  const vieram = Object.keys(baixadas).filter((n) => !porSubir(n));
  for (const nome of vieram) {
    files.versoes[nome] = baixadas[nome];
    shas[nome] = shaRemoto(nome);
  }
  for (const [nome, pendente] of pendentesCasa) {
    if (nome !== 'casa.json' && pendente.atual()?.projeto === p.id) files.versoes[nome] = pendente.atual().texto;
  }
  const versoesNovas = vieram.length > 0 || saiu.length > 0;
  nuvemProjeto = p.id;
  nuvem.lembrarProjeto(p.id);
  if (!mudou && !camadasNovas && !versoesNovas && !escolhas) return false;
  if (outroProjeto) sairDaCasa(); // a casa aberta era de outro sítio
  files.nuvem = { projeto: p.id, shas };
  if (!mudou && sitePack && siteFiles === atual) {
    // Só camadas ou versões mudaram (outro aparelho): troca sem refazer o terreno.
    siteFiles = files;
    aplicarCamadas(files, sitePack);
    await siteDbPut(files);
    renderSitePanel(...painelSitioArgs);
  } else {
    await applySiteFiles(files); // também guarda no IndexedDB para abrir sem internet
  }
  // O arquivo aberto no modo Casa veio mais novo de outro aparelho: troca para não sobrescrever.
  if (naCasaSitio() && envMode === 'house') {
    if (saiu.includes(casaArquivo)) sairDaCasa();
    else if (casaArquivo === 'casa.json' ? plantaNova : vieram.includes(casaArquivo)) {
      plantaSitioUltimo = null; // o que acabou de chegar não é edição daqui
      const raw = JSON.parse(textoDaCasa(casaArquivo));
      casaId = sanitizePlan(raw).id;
      zerarDesfazer(); // desfazer não pode trazer de volta o que o outro aparelho já trocou
      abrirPlantaObjeto(raw);
    }
  }
  return true;
}

/** Lista os projetos e abre (ou atualiza) o do sítio. */
async function sincronizarNuvem({ avisar = false } = {}) {
  if (nuvemOcupada) return;
  nuvemOcupada = true;
  try {
    const { projetos } = await nuvem.listar();
    nuvemVoltou();
    nuvemProjetos = projetos.filter(ehProjeto);
    const pedida = abaQuerida && envMode === 'site' ? projetoDaAba(abaQuerida, projetos) : null;
    if (pedida) abaQuerida = null;
    const alvo = pedida || projetos.find((p) => p.id === nuvemProjeto) || escolherProjeto(projetos, nuvem.ultimoProjeto());
    if (alvo && !pacoteDir) {
      const primeira = siteFiles?.nuvem?.projeto !== alvo.id;
      const mudou = await abrirProjetoNuvem(alvo);
      if (mudou) window.kitui?.toast(avisar && !primeira ? 'Atualizado agora' : `Aberto da sua conta: ${alvo.nome}`);
    }
    setStatusNuvem(`Conferido ${quandoFoi(Date.now())}`);
  } catch (err) {
    avisoNuvem(err, 'nuvem: sincronizar');
  } finally {
    nuvemOcupada = false;
    renderNuvemLista();
    atualizarScan();
    modeloSitio.atualizar();
    marcarAbas();
  }
}

async function checarNuvem() {
  if (!nuvem.sessao() || document.hidden || nuvemOcupada) return;
  if (!nuvem.token()) {
    mostrarReconectar(true);
    return;
  }
  try {
    const { mudou } = await nuvem.checarVersao();
    if (nuvemFora) {
      nuvemVoltou();
      await sincronizarNuvem();
    } else if (mudou) {
      await sincronizarNuvem({ avisar: true });
    }
  } catch (err) {
    avisoNuvem(err, 'nuvem: versão');
  }
}
setInterval(checarNuvem, INTERVALO_VERSAO_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checarNuvem();
});
window.addEventListener('focus', checarNuvem);

/** Junta arquivos a subir e envia 3 s depois da última mudança. */
function agendarSubida(arquivos) {
  if (!nuvem.sessao()) return;
  for (const [nome, corpo] of Object.entries(arquivos)) if (corpo != null) subidaPendente.set(nome, corpo);
  clearTimeout(subidaTimer);
  subidaTimer = setTimeout(subirPendentes, ESPERA_SUBIDA_MS);
}

let falhasSubida = 0;
async function subirPendentes() {
  if (!subidaPendente.size || !nuvem.sessao()) return;
  if (!nuvem.token()) {
    mostrarReconectar(true); // continua pendente; sobe depois de reconectar
    return;
  }
  if (nuvemOcupada) {
    subidaTimer = setTimeout(subirPendentes, ESPERA_SUBIDA_MS);
    return;
  }
  nuvemOcupada = true;
  const itens = [...subidaPendente];
  subidaPendente.clear();
  const resolvidas = new Set(); // planta que já subiu ou ficou para a pessoa escolher: não volta para a fila
  const id = nuvemProjeto || 'sitio';
  try {
    if (!nuvemProjetos.some((p) => p.id === id)) await nuvem.salvarProjeto(id, { nome: 'Sítio', tipo: 'sitio' });
    const shas = { ...(siteFiles?.nuvem?.projeto === id ? siteFiles.nuvem.shas : {}) };
    for (const [nome, corpo] of itens) {
      const planta = ehPlanoDaCasa(nome) && pendenteDe(nome).atual()?.projeto === id;
      if (planta) { // não passa por cima de outro aparelho
        const naConta = (await nuvem.listar()).projetos.find((x) => x.id === id)?.arquivos.find((a) => a.nome === nome)?.sha || '';
        const acao = await pendenteDe(nome).conferir(id, naConta);
        if (acao !== 'subir') {
          if (acao === 'conflito') await versaoDaContaMudou(id, naConta, null, nome);
          shas[nome] = naConta;
          resolvidas.add(nome);
          continue;
        }
      }
      shas[nome] = (await nuvem.subir(id, nome, corpo)).sha;
      if (planta) {
        resolvidas.add(nome);
        if (siteFiles?.nuvem?.projeto === id) siteFiles.nuvem.shas[nome] = shas[nome]; // base da próxima mudança
        await pendenteDe(nome).subiu(corpo, shas[nome]);
      }
    }
    nuvemProjeto = id;
    nuvem.lembrarProjeto(id);
    if (siteFiles) {
      siteFiles.nuvem = { projeto: id, shas };
      await siteDbPut(siteFiles).catch((err) => registrarErro('pacote do sítio', err));
    }
    falhasSubida = 0;
    nuvemVoltou();
    setStatusNuvem(`Salvo na sua conta ${quandoFoi(Date.now())}`);
    nuvemProjetos = (await nuvem.listar()).projetos.filter(ehProjeto);
  } catch (err) {
    for (const [nome, corpo] of itens) if (!subidaPendente.has(nome) && !resolvidas.has(nome)) subidaPendente.set(nome, corpo);
    clearTimeout(subidaTimer);
    subidaTimer = setTimeout(subirPendentes, esperaReenvio(++falhasSubida)); // falhou: tenta de novo, cada vez mais espaçado
    avisoNuvem(err, 'nuvem: salvar');
  } finally {
    nuvemOcupada = false;
    renderNuvemLista();
    renderSitePanel(...painelSitioArgs);
    atualizarScan();
  }
}

// ---------- SCAN NA NUVEM (scan.json + .spz) ----------
// Com a planta do sítio, ou uma planta pronta com projeto de mesmo id, aberta no modo Casa. A cópia fica no IndexedDB (uma por projeto), conferida por sha.
const scanFalhou = new Set(); // versões que falharam: não insiste até mudar o sha ou o usuário reabrir
let scanRodando = false;
let scanDeNovo = false;

/** Projeto da nuvem que guarda o scan de uma planta: o do sítio, ou o de mesmo id da planta pronta. */
function projetoDoScan(planId) {
  if (naCasaSitio() && casaArquivo !== 'casa.json') return null; // versão da reforma: sem o scan de hoje
  if (planId && planId === sitePlanId) return siteFiles?.nuvem?.projeto || null;
  return PLAN_PRESETS[planId] && planId !== siteFiles?.nuvem?.projeto ? planId : null;
}

function alvoScan() {
  const planId = currentPlan?.id;
  const projeto = envMode === 'house' ? projetoDoScan(planId) : null;
  return projeto ? { projeto, planId } : null;
}

async function atualizarScan() {
  if (scanRodando) {
    scanDeNovo = true;
    soltarScanAlheio();
    return;
  }
  scanRodando = true;
  try {
    do {
      scanDeNovo = false;
      await conferirScan();
    } while (scanDeNovo);
  } catch (err) {
    registrarErro('scan da casa', err);
  } finally {
    scanRodando = false;
    refreshSplatPanel();
  }
}

/** Tira o scan que não é mais da planta ou do projeto abertos. */
function soltarScanAlheio() {
  const id = engine.splatPlanId;
  if (id && (id !== engine.planData?.id || !engine.splatChave.startsWith(`${projetoDoScan(id)}:`))) {
    engine.clearPlanSplat();
  }
  refreshSplatPanel();
}

async function conferirScan() {
  soltarScanAlheio();
  const alvo = alvoScan();
  if (!alvo || (engine.splatMesh && !engine.splatPlanId)) return; // scan aberto por arquivo tem a vez
  const valendo = () => {
    const agora = alvoScan();
    return agora?.projeto === alvo.projeto && agora.planId === alvo.planId && !(engine.splatMesh && !engine.splatPlanId);
  };
  const chaveDb = `scan:${alvo.projeto}`;
  const guardado = await siteDbGet(chaveDb).catch(() => null);
  const remotos = nuvemProjetos.find((p) => p.id === alvo.projeto)?.arquivos;
  const acao = remotos ? decidirScan(remotos, guardado) : 'manter'; // sem internet: vale a cópia
  if (acao === 'apagar') {
    await siteDbPut(null, chaveDb);
    if (valendo()) engine.clearPlanSplat();
    return;
  }
  if (acao === 'baixar' && nuvem.token()) {
    const versao = [alvo.projeto, ...remotos.filter((a) => /(^scan\.json|\.(spz|ply|splat|ksplat|sog))$/i.test(a.nome)).map((a) => a.sha)].join(':');
    if (!scanFalhou.has(versao)) {
      try {
        await baixarScan(alvo, remotos, guardado, valendo);
        return;
      } catch (err) {
        scanFalhou.add(versao);
        registrarErro('scan da casa', err);
        if (err?.codigo === 'auth') mostrarReconectar(true);
        window.kitui?.toast('Não deu para abrir o scan 3D agora');
      }
    }
  }
  if (guardado && valendo()) await mostrarScan(alvo, guardado, valendo);
}

async function baixarScan(alvo, remotos, guardado, valendo) {
  const de = (nome) => remotos.find((a) => a.nome === nome);
  const shaJson = de(NOME_SCAN).sha;
  const meta = guardado && guardado.shaJson === shaJson
    ? guardado.meta
    : validarScan(await (await nuvem.baixar(alvo.projeto, NOME_SCAN)).blob.text());
  if (!meta) throw new Error('scan.json inválido');
  const remoto = de(meta.arquivo);
  if (!remoto) throw new Error('O arquivo do scan não está no projeto');
  if (remoto.tamanho > LIMITE_SCAN) throw new Error('O scan passa de 24 MB');
  let blob = guardado?.arquivo === meta.arquivo && guardado.sha === remoto.sha ? guardado.blob : null;
  if (!blob) {
    if (!valendo()) return;
    window.kitui?.toast('Baixando o scan 3D…');
    blob = (await nuvem.baixar(alvo.projeto, meta.arquivo)).blob;
    if (blob.size > LIMITE_SCAN) throw new Error('O scan passa de 24 MB');
  }
  const registro = { shaJson, arquivo: meta.arquivo, sha: remoto.sha, meta, blob };
  await mostrarScan(alvo, registro, valendo); // arquivo que não abre não substitui a cópia boa
  await siteDbPut(registro, `scan:${alvo.projeto}`).catch((err) => registrarErro('scan da casa', err));
}

async function mostrarScan({ projeto, planId }, { shaJson, sha, meta, blob }, valendo) {
  const chave = `${projeto}:${shaJson}:${sha}`;
  if (engine.splatChave === chave) return;
  // Lê o arquivo mesmo se a planta mudou no meio: assim só entra no aparelho o que abre.
  if (!(await engine.loadPlanSplat(blob, planId, chave, valendo))) return;
  const t = engine.splatTransform;
  if (!t || t.auto || t.planta !== planId) {
    engine.setSplatTransform(lerAjuste(planId) || { ...meta.encaixe, auto: true, planta: planId });
  }
  refreshSplatPanel();
  window.kitui?.toast(`Scan 3D aberto: ${meta.nome}`);
}
window.addEventListener('online', () => {
  scanFalhou.clear();
  atualizarScan();
});

async function reconectar({ interativo = false } = {}) {
  try {
    await nuvem.renovar();
  } catch (err) {
    if (!interativo) return false;
    try {
      await nuvem.entrar();
    } catch (err2) {
      window.kitui?.toast(err2.message || 'Não deu para reconectar');
      registrarErro('nuvem: reconectar', err2);
      return false;
    }
    registrarErro('nuvem: renovar', err);
  }
  mostrarReconectar(false);
  renderConta();
  scanFalhou.clear();
  await sincronizarNuvem({ avisar: true });
  subirPendentes();
  return true;
}

// Renovação discreta: o Google só abre o popup dentro de um toque, então tenta uma vez no próximo toque.
document.addEventListener('pointerup', () => {
  if (!precisaReconectar || renovacaoTentada) return;
  renovacaoTentada = true;
  reconectar();
}, true);
document.getElementById('nuvem-aviso').addEventListener('click', (e) => {
  e.stopPropagation();
  reconectar({ interativo: true });
});

const contaMenu = document.getElementById('conta-menu');
const contaBtn = document.getElementById('btn-conta');
contaBtn.addEventListener('click', async () => {
  if (nuvem.sessao()) {
    contaMenu.hidden = !contaMenu.hidden;
    contaBtn.setAttribute('aria-expanded', String(!contaMenu.hidden));
    return;
  }
  contaBtn.disabled = true;
  try {
    const s = await nuvem.entrar();
    window.kitui?.toast(`Olá, ${s.nome}! Seus projetos ficam salvos na sua conta.`);
    renderConta();
    await sincronizarNuvem();
    subirPendentes();
  } catch (err) {
    window.kitui?.toast(err.message || 'Não deu para entrar');
    registrarErro('nuvem: entrar', err);
  } finally {
    contaBtn.disabled = false;
  }
});
document.addEventListener('click', (e) => {
  if (!contaMenu.hidden && !e.target.closest('.conta-wrap')) {
    contaMenu.hidden = true;
    contaBtn.setAttribute('aria-expanded', 'false');
  }
});
document.getElementById('btn-sair').addEventListener('click', () => {
  nuvem.sair();
  nuvemProjetos = [];
  nuvemProjeto = null;
  subidaPendente.clear();
  clearTimeout(subidaTimer);
  setStatusNuvem('');
  modeloSitio.sair();
  renderConta();
  sincronia?.sincronizar();
  window.kitui?.toast('Você saiu. O modelo do sítio só abre de novo com a sua conta; o resto continua neste aparelho, até sem internet.');
});
document.getElementById('nuvem-lista').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-projeto]');
  if (!btn || nuvemOcupada) return;
  const p = nuvemProjetos.find((x) => x.id === btn.dataset.projeto);
  if (!p) return;
  if (p.tipo === 'planta' && PLAN_PRESETS[p.id]) {
    scanFalhou.clear();
    document.querySelector('[data-env="house"]')?.click();
    if (currentPlan?.id !== p.id) selectPlan(p.id);
    atualizarScan();
    return;
  }
  if (p.tipo === 'planta' || !p.arquivos.some((a) => a.nome === 'terreno.json')) {
    window.kitui?.toast('Este tipo de projeto ainda não abre aqui');
    return;
  }
  nuvemOcupada = true;
  try {
    await abrirProjetoNuvem(p);
    window.kitui?.toast(`Aberto: ${p.nome}`);
  } catch (err) {
    avisoNuvem(err, 'nuvem: abrir projeto');
  } finally {
    nuvemOcupada = false;
    renderNuvemLista();
    atualizarScan();
    marcarAbas();
  }
});

// Início: primeiro a cópia do aparelho (abre sem internet), depois confere a conta.
carregamentoLocal.finally(() => {
  renderConta();
  if (!nuvem.sessao()) return;
  prepararLogin().catch((err) => registrarErro('nuvem: login', err)); // deixa o Google pronto para o toque de renovar
  if (nuvem.token()) sincronizarNuvem();
  else mostrarReconectar(true);
});

// ---------- SIMULADOR SOLAR ----------
function refreshSun() {
  const sun = engine.updateSun(cityKey, sunMonth, sunHour);
  const hh = Math.floor(sunHour);
  const mm = sunHour % 1 === 0 ? '00' : '30';
  document.getElementById('sun-month-val').textContent = MONTHS[sunMonth - 1];
  document.getElementById('sun-hour-val').textContent = `${String(hh).padStart(2, '0')}:${mm}`;
  document.getElementById('sun-info').textContent = sun.isDaylight
    ? `Alt ${sun.elevationDeg}° · Az ${sun.azimuthDeg}°`
    : 'Sem sol direto';
}

document.querySelectorAll('[data-city]').forEach((btn) => {
  btn.addEventListener('click', () => {
    cityKey = btn.dataset.city;
    document.querySelectorAll('[data-city]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.city === cityKey));
    });
    refreshSun();
    saveToLocal();
  });
});

document.getElementById('sun-month').addEventListener('input', (e) => {
  sunMonth = Number(e.target.value);
  refreshSun();
  saveToLocal();
});

document.getElementById('sun-hour').addEventListener('input', (e) => {
  sunHour = Number(e.target.value);
  refreshSun();
  saveToLocal();
});

// ---------- ARQUIVOS LOCAIS & PERSISTÊNCIA ----------
document.getElementById('btn-open-files').addEventListener('click', () => {
  window.kitui?.sheet('sheet-files', true);
});
document.getElementById('btn-pick-room-files').addEventListener('click', () => {
  document.getElementById('input-room-files').click();
});
document.getElementById('btn-pick-project-json').addEventListener('click', () => {
  document.getElementById('input-project-json').click();
});

async function handleRoomFiles(files) {
  sairDaCasa(); // o que for aberto daqui é projeto, não a casa do sítio
  try {
    const res = await engine.loadLocalFiles(files);
    if (!engine.planData) {
      currentPlan = null;
      updatePlanUI();
    }
    refreshSplatPanel();
    if (res.loaded.length > 0) {
      sceneName = res.meta?.name || res.loaded[0];
      sceneTitleEl.textContent = sceneName;
      window.kitui?.sheet('sheet-files', false);
      window.kitui?.toast(`Aberto: ${res.loaded.join(', ')}`);
      saveToLocal();
    }
  } catch (err) {
    window.kitui?.toast(`Erro ao abrir arquivo: ${err.message}`);
  }
}

document.getElementById('input-room-files').addEventListener('change', (e) => {
  if (e.target.files?.length) handleRoomFiles(e.target.files);
  e.target.value = '';
});

document.getElementById('input-project-json').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = parseProject(await file.text());
    sairDaCasa();
    applyLoadedProject(parsed);
    pushHistorySnapshot();
    window.kitui?.sheet('sheet-files', false);
    window.kitui?.toast(`Projeto carregado: ${parsed.sceneName}`);
  } catch (err) {
    window.kitui?.toast(err.message);
  }
  e.target.value = '';
});

document.getElementById('btn-save-json').addEventListener('click', () => {
  const json = getCurrentSnapshot();
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  window.kitui?.toast('Projeto exportado');
});

const dropOverlay = document.getElementById('drop-overlay');
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlay.classList.add('visivel');
});
window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) dropOverlay.classList.remove('visivel');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlay.classList.remove('visivel');
  if (e.dataTransfer?.files?.length) handleRoomFiles(e.dataTransfer.files);
});

function saveToLocal() {
  if (semGravar) return;
  if (casaId !== null && !naCasaSitio()) { // outro projeto foi carregado por cima
    casaId = null;
    botoesCasa();
  }
  const texto = getCurrentSnapshot();
  if (!naCasaSitio()) { // a casa do sítio não toma o lugar do projeto guardado
    if (guarda.gravar(texto)) sincronia?.mudou();
    else sincronia?.naoGravou(texto);
  }
  try {
    notarPlantaSitio();
  } catch (err) {
    registrarErro('planta do sítio', err);
  }
}

/** Mostra um projeto. `atualizar`: projeto antigo ganha a sala nova, sempre com cópia guardada antes. */
function applyLoadedProject(lido, { atualizar = true } = {}) {
  let parsed = lido;
  if (atualizar) {
    const { aviso, ...atual } = atualizarProjeto(lido.plan, lido.furniture);
    if (/-nov[ao]s?$/.test(aviso || '') && !guardarCopia(localStorage, serializeProject(lido))) {
      if (!avisouSemCopia) setTimeout(() => window.kitui?.toast(SEM_COPIA), 600);
      avisouSemCopia = true; // sem cópia não mexe: tenta de novo na próxima abertura
    } else {
      parsed = { ...lido, ...atual };
      if (aviso) setTimeout(() => window.kitui?.toast(aviso === 'sala-nova'
        ? 'Sala e cozinha novas. O que você mudou foi mantido. Para desfazer: Explorar, Voltar como estava.'
        : aviso === 'quartos-novos' ? 'Quartos, banheiros, lavanderia e sacada novos. O que você mudou foi mantido. Para desfazer: Explorar, Voltar como estava.'
        : 'Seu projeto ficou como estava. A sala nova está em Explorar, se quiser usar.'), 600);
    }
  }
  sceneName = parsed.sceneName;
  sceneTitleEl.textContent = sceneName;
  cityKey = parsed.city;
  sunMonth = parsed.sunMonth;
  sunHour = parsed.sunHour;
  wallFinish = parsed.wallFinish || 'nevoa';
  floorFinish = parsed.floorFinish || 'wood-light';
  bookmarks = parsed.bookmarks || [];
  if (parsed.plateau) plateau = parsed.plateau;

  document.getElementById('sun-month').value = String(sunMonth);
  document.getElementById('sun-hour').value = String(sunHour);
  document.querySelectorAll('[data-city]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.city === cityKey));
  });

  if (parsed.plan) {
    const sameAsCurrent = currentPlan && JSON.stringify(currentPlan) === JSON.stringify(parsed.plan);
    if (!sameAsCurrent) {
      try {
        currentPlan = sanitizePlan(parsed.plan);
        engine.loadPlan(currentPlan, { keepCamera: isRestoringHistory && engine.planData !== null });
      } catch {
        currentPlan = null;
      }
    }
  } else if (currentPlan) {
    currentPlan = null;
    engine.loadDemoRoom({ wallFinish, floorFinish });
  }
  updatePlanUI();
  engine.importState({ ...parsed, furniture: parsed.furniture });
  if (isRestoringHistory) guardarAjuste(); // desfazer também desfaz o ajuste guardado
  refreshSplatPanel();
  buildFinishesUI();
  refreshAllPanels();
}

// ---------- SALA NOVA E CÓPIAS ----------
const SEM_COPIA = 'Sem espaço neste navegador para guardar uma cópia. Não mexi no seu projeto.';

/** Troca o projeto aberto, com cópia do atual guardada antes. Sem cópia, não troca. Dá para desfazer. */
function trocarProjeto(novo, aviso) {
  sairDaCasa();
  if (!guardarCopia(localStorage, getCurrentSnapshot())) {
    window.kitui?.toast(SEM_COPIA);
    return;
  }
  selectedRoomId = null;
  applyLoadedProject(novo, { atualizar: false });
  pushHistorySnapshot();
  saveToLocal();
  window.kitui?.toast(aviso);
}

function refreshSalaNova() {
  const pendente = currentPlan?.salaPendente;
  const copias = currentPlan && PLAN_PRESETS[currentPlan.id] ? listarCopias(localStorage) : [];
  document.getElementById('sala-nova').hidden = !pendente && !copias.length;
  document.getElementById('sala-nova-oferta').hidden = !pendente;
  document.getElementById('sala-nova-txt').textContent = pendente === 'planta'
    ? 'Você mudou paredes, portas ou janelas da sala, então ela ficou como estava. A sala nova abre com os móveis dela; a sua fica guardada em cópia.'
    : 'Não coloquei nada no seu projeto. Se quiser, entram os móveis da sala e cozinha novas; o que você já tem fica.';
  document.getElementById('btn-sala-nova').textContent = pendente === 'planta' ? 'Abrir a sala nova' : 'Colocar os móveis da sala nova';
  document.getElementById('sala-copias').replaceChildren(...copias.map(({ chave, quando }) => {
    const linha = document.createElement('div');
    linha.className = 'cell';
    const txt = document.createElement('div');
    txt.className = 'cell-t';
    txt.append('Projeto guardado', Object.assign(document.createElement('small'), { textContent: new Date(quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) }));
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'btn sm', textContent: 'Voltar como estava' });
    b.dataset.copia = chave;
    b.addEventListener('click', () => voltarCopia(chave));
    linha.append(txt, b);
    return linha;
  }));
  if (sincronia?.copiasAntigas) {
    const mais = Object.assign(document.createElement('button'), { type: 'button', className: 'btn sm', textContent: 'Buscar cópias antigas da conta' });
    mais.addEventListener('click', async () => { await sincronia.buscarCopias(); refreshSalaNova(); });
    document.getElementById('sala-copias').append(mais);
  }
}

function voltarCopia(chave) {
  try {
    const texto = localStorage.getItem(chave);
    const lido = parseProject(texto);
    const { ajustes } = JSON.parse(texto);
    // Volta exatamente como estava; só anota que a sala nova pode ser oferecida, sem aplicar sozinha de novo.
    const { aviso, plan } = atualizarProjeto(lido.plan, lido.furniture);
    if (aviso) lido.plan = { ...lido.plan, rev: plan.rev, salaPendente: aviso === 'planta' ? 'planta' : 'moveis' };
    trocarProjeto(lido, 'Projeto de volta como estava.');
    gravarAjustes(localStorage, ajustes); // depois da cópia do atual, que leva os ajustes de agora
  } catch (err) {
    registrarErro('cópia do projeto', err);
    window.kitui?.toast('Não consegui abrir essa cópia.');
  }
}

document.getElementById('btn-sala-nova').addEventListener('click', () => {
  const atual = parseProject(getCurrentSnapshot());
  if (atual.plan?.salaPendente === 'moveis') {
    const r = atualizarProjeto(atual.plan, atual.furniture, { forcar: true });
    if (r.aviso === 'sala-nova') {
      trocarProjeto({ ...atual, plan: r.plan, furniture: r.furniture }, 'Móveis da sala nova colocados.');
      return;
    }
    // Mexeu nas paredes depois da oferta: passa a oferecer a sala nova à parte.
    currentPlan.salaPendente = 'planta';
    refreshSalaNova();
    return;
  }
  const preset = PLAN_PRESETS[atual.plan.id];
  trocarProjeto({ ...atual, plan: structuredClone(preset), furniture: structuredClone(preset.furniture) }, 'Sala nova aberta. A sua está guardada em cópia.');
});

function dicaExplorar() {
  return currentPlan && engine.envMode === 'house' ? `Dois ${matchMedia('(pointer: coarse)').matches ? 'toques' : 'cliques'} num móvel, parede ou piso para escolher` : '';
}

function refreshAllPanels() {
  if (engine.activeTool === 'explore') toolHintEl.textContent = dicaExplorar();
  refreshSalaNova();
  refreshSun();
  renderMeasures();
  renderClipBoxes();
  renderFurnitureList();
  renderBookmarks();
  renderReformPanel();
  refreshCutFill();
}

// Restaura projeto salvo se pertencer à Sala Exemplo
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = parseProject(saved);
    if (parsed.sceneName === 'Sala Exemplo' || parsed.plan) {
      isRestoringHistory = true;
      applyLoadedProject(parsed);
      isRestoringHistory = false;
    }
  }
} catch {
  // Ignora estado corrompido
}

// Atalhos de teclado
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if (e.key.toLowerCase() === 'y' || e.shiftKey) performRedo();
    else performUndo();
    return;
  }
  if (e.key === '1') setCamera('orbit');
  if (e.key === '2') setCamera('walk');
  if (e.key === '3') setCamera('top');
  if (e.key.toLowerCase() === 'g') engine.setGizmoMode('translate');
  if (e.key.toLowerCase() === 'r') {
    if (engine.selectedFurnitureId) engine.rotateSelectedFurniture(15);
    else engine.setGizmoMode('rotate');
  }
  if (e.key.toLowerCase() === 's' && currentTab === 'clip') {
    engine.setGizmoMode('scale');
  }
  if (e.key === 'Escape') {
    engine.cancelPendingMeasure();
    engine.selectFurniture(null);
  }
  if (e.key === 'Delete' && engine.selectedFurnitureId) {
    document.getElementById('btn-del-furniture').click();
  }
});

refreshAllPanels();
pushHistorySnapshot();

// Link direto: ?planta=apto-2q&aba=plan&camera=top&luz=noite&comodo=sacada
// Cada parâmetro tem seu próprio try: um erro não derruba os outros e fica registrado
// em window.__erros e no <pre id="debug-erros"> (lido pela conferência automática).
window.__erros = window.__erros || [];
function registrarErro(onde, err) {
  const linha = `${onde}: ${err?.message || err}`;
  window.__erros.push(linha);
  const pre = document.getElementById('debug-erros');
  if (pre) pre.textContent = window.__erros.join('\n');
}
window.addEventListener('error', (e) => registrarErro('erro', e.error || e.message));
window.addEventListener('unhandledrejection', (e) => registrarErro('promessa', e.reason));
const params = new URLSearchParams(location.search);
const passo = (onde, fn) => {
  try {
    fn();
  } catch (err) {
    registrarErro(onde, err);
  }
};
passo('planta', () => {
  const planParam = params.get('planta');
  if (planParam && PLAN_PRESETS[planParam] && (!currentPlan || currentPlan.id !== planParam)) selectPlan(planParam);
});
passo('ambiente', () => {
  // Sem pedido no endereço, abre no Sítio (pedido do dono, 29/12/2026).
  const amb = params.get('ambiente') || (params.get('planta') || params.get('pacote') ? null : 'sitio');
  if (amb === 'praia') abaQuerida = 'praia';
  else if (amb === 'sitio' && !params.get('ambiente')) abaQuerida = 'site';
  if (amb === 'sitio' || amb === 'praia') document.querySelector(`[data-env="${amb === 'praia' ? 'praia' : 'site'}"]`)?.click();
});
passo('aba', () => {
  const tabParam = params.get('aba');
  if (tabParam && TAB_TITLES[tabParam]) switchTab(tabParam);
});
passo('camera', () => {
  const camParam = params.get('camera');
  if (['orbit', 'walk', 'top'].includes(camParam)) setCamera(camParam);
});
const lightParam = params.get('luz');
if (LIGHT_LABELS[lightParam]) {
  passo('luz', () => setLightMode(lightParam));
  // A restauração do projeto salvo pode recarregar a cena depois; reaplica a luz.
  setTimeout(() => passo('luz-reaplicar', () => setLightMode(lightParam)), 300);
}
passo('comodo', () => {
  const roomParam = params.get('comodo');
  if (roomParam && currentPlan?.rooms.some((r) => r.id === roomParam)) selectRoom(roomParam);
});
if (params.get('foto') === '1') setTimeout(() => passo('foto', () => document.getElementById('btn-pt').click()), 600);

// Kit UI v3, modo Mesa: Ctrl/Cmd K abre a busca de comandos (abas, câmeras e luz).
passo('cmdk', () => {
  if (document.documentElement.dataset.mode !== 'mesa' || !window.kitui?.cmdk) return;
  const itens = [
    ...Object.entries(TAB_TITLES).map(([id, t]) => ({ t: `Ir para ${t}`, fn: () => switchTab(id) })),
    ...Object.entries(CAM_NAMES).map(([id, t]) => ({ t: `Câmera: ${t}`, fn: () => setCamera(id) })),
    ...Object.keys(LIGHT_LABELS).map((id) => ({ t: `Luz: ${id === 'tarde' ? 'fim de tarde' : id}`, fn: () => setLightMode(id) })),
    { t: 'Foto realista', fn: () => document.getElementById('btn-pt').click() },
  ];
  window.kitui.cmdk(itens);
});

iniciarCasca();
iniciarDistancias(engine, canvas);
iniciarPaineis(engine);
iniciarEnquadramento(engine, canvas, () => currentPlan);
engine.setGridVisible(currentTab === 'plan' || document.getElementById('chk-grid').checked);
passo('conta', () => {
  if (abriuSemProjeto) marcarFabrica(localStorage); // o que o app gravou sozinho ao abrir não é edição
  sincronia = ligarSincronia({
    guarda,
    aplicar: (texto, { gravar = true } = {}) => {
      const lido = parseProject(texto);
      if (naCasaSitio()) { // dentro da casa do sítio: guarda para quando sair, sem trocar a tela
        if (gravar) guarda.gravar(texto);
        return;
      }
      isRestoringHistory = true;
      semGravar = !gravar;
      try {
        selectedRoomId = null;
        applyLoadedProject(lido);
        if (gravar) saveToLocal();
      } finally {
        semGravar = false;
        isRestoringHistory = false;
      }
      // O desfazer recomeça daqui: voltar não pode passar por cima do que veio de fora.
      undoStack.length = 0;
      redoStack.length = 0;
      pushHistorySnapshot();
      atualizarHistorico();
    },
  });
});

window.__estudioReady = true;

iniciarNovidades();
