import {
  CITIES,
  FURNITURE_CATALOG,
  REFORM_STATUS,
  parseProject,
  serializeProject,
} from './geometry.js';
import { StudioEngine } from './studio-engine.js';

const STORAGE_KEY = 'estudio3d_projeto_v1';
const THEME_KEY = 'estudio3d_tema';
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const canvas = document.getElementById('studio-canvas');
const sceneTitleEl = document.getElementById('scene-title');
const panelEl = document.getElementById('studio-panel');
const panelTitleEl = document.getElementById('panel-title');
const reopenBtn = document.getElementById('btn-reopen-panel');
const toolHintEl = document.getElementById('tool-hint');

let currentTab = 'explore';
let measureMode = 'line';
let sunOpen = false;
let cityKey = 'blumenau';
let sunMonth = 6;
let sunHour = 10;
let sceneName = 'Sala Exemplo';

let engine;
try {
  engine = new StudioEngine(canvas, {
    onStateChange: () => {
      renderMeasures();
      renderClipBoxes();
      renderFurnitureList();
      updateSelectedCard(engine.getSelectedFurniture());
      saveToLocal();
    },
    onSelectionChange: (item) => {
      updateSelectedCard(item);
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

// ---------- NAVEGAÇÃO DE ABAS E PAINEL ----------
const TAB_TITLES = {
  explore: 'Explorar',
  measure: 'Medir em metros',
  clip: 'Recortar scan',
  furnish: 'Mobiliar e Reforma',
  sun: 'Simulador Solar',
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

  if (tab === 'measure') {
    engine.setTool(measureMode === 'area' ? 'measure-area' : 'measure-line');
    toolHintEl.textContent =
      measureMode === 'area'
        ? 'Clique nos cantos para medir área (m²)'
        : 'Clique em 2 pontos na sala para medir';
  } else if (tab === 'furnish') {
    engine.setTool('furnish');
    toolHintEl.textContent = 'Arraste um móvel no piso para mover';
  } else {
    engine.setTool('explore');
    toolHintEl.textContent = '';
  }
}

function showPanelSection(key) {
  panelTitleEl.textContent = TAB_TITLES[key] || 'Estúdio';
  document.querySelectorAll('.panel-section').forEach((sec) => {
    sec.classList.toggle('ativa', sec.id === `sec-${key}`);
  });
}

function openPanel() {
  panelEl.classList.remove('recolhido');
  reopenBtn.classList.remove('visivel');
}

function collapsePanel() {
  panelEl.classList.add('recolhido');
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
    toolHintEl.textContent = '';
  } else {
    switchTab(currentTab);
  }
});

// ---------- EXPLORAR / CÂMERA / CAMADAS ----------
const CAM_NAMES = { orbit: 'Órbita livre', walk: '1ª pessoa (WASD)', top: 'Planta de topo' };
const CAM_ORDER = ['orbit', 'walk', 'top'];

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

document.getElementById('btn-camera-mode').addEventListener('click', () => {
  const idx = CAM_ORDER.indexOf(engine.cameraMode);
  setCamera(CAM_ORDER[(idx + 1) % CAM_ORDER.length]);
});

document.getElementById('chk-splat').addEventListener('change', (e) => {
  engine.setSplatVisible(e.target.checked);
});

document.querySelectorAll('[data-mesh]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mesh;
    engine.setMeshMode(mode);
    document.querySelectorAll('[data-mesh]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.mesh === mode));
    });
  });
});

document.getElementById('chk-grid').addEventListener('change', (e) => {
  engine.setGridVisible(e.target.checked);
});

document.getElementById('btn-reset-demo').addEventListener('click', () => {
  const meta = engine.loadDemoRoom({ clearAll: true });
  sceneName = 'Sala Exemplo';
  sceneTitleEl.textContent = sceneName;
  window.kitui?.toast(`Carregado: ${meta.name}`);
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

  engine.clipBoxes.forEach((b) => {
    const card = document.createElement('div');
    card.className = 'group';
    card.innerHTML = `
      <div class="cell">
        <span class="cell-t">${b.name}</span>
        <div class="hrow">
          <input class="switch" type="checkbox" ${b.active ? 'checked' : ''} aria-label="Ativar recorte">
          <button class="btn sm danger" type="button">Apagar</button>
        </div>
      </div>
      <div class="grid-3" style="padding:var(--s2) var(--s3)">
        <div class="field-compact"><label>X (m)</label><input data-k="x" type="number" step="0.1" value="${b.x}"></div>
        <div class="field-compact"><label>Y (m)</label><input data-k="y" type="number" step="0.1" value="${b.y}"></div>
        <div class="field-compact"><label>Z (m)</label><input data-k="z" type="number" step="0.1" value="${b.z}"></div>
        <div class="field-compact"><label>Larg.</label><input data-k="w" type="number" step="0.1" min="0.2" value="${b.w}"></div>
        <div class="field-compact"><label>Alt.</label><input data-k="h" type="number" step="0.1" min="0.2" value="${b.h}"></div>
        <div class="field-compact"><label>Prof.</label><input data-k="d" type="number" step="0.1" min="0.2" value="${b.d}"></div>
      </div>
    `;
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
        if (!Number.isNaN(val)) engine.updateClipBox(b.id, { [inp.dataset.k]: val });
      });
    });
    container.appendChild(card);
  });
}

// ---------- MOBILIAR & REFORMA ----------
function buildCatalogGrid() {
  const grid = document.getElementById('catalog-grid');
  grid.innerHTML = '';
  for (const item of FURNITURE_CATALOG) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'catalog-btn';
    btn.innerHTML = `
      <strong>${item.name}</strong>
      <span>${item.width.toFixed(2)} × ${item.depth.toFixed(2)} × ${item.height.toFixed(2)} m</span>
    `;
    btn.addEventListener('click', () => {
      engine.addFurnitureBox({ ...item, status: 'build' });
      window.kitui?.toast(`${item.name} inserido`);
    });
    grid.appendChild(btn);
  }
}
buildCatalogGrid();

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

  engine.addFurnitureBox({ name, width, depth, height, status: 'build' });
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
document.getElementById('btn-rot-15').addEventListener('click', () => engine.rotateSelectedFurniture(15));
document.getElementById('btn-rot-90').addEventListener('click', () => engine.rotateSelectedFurniture(90));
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
          <div class="t-sub" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.name}</div>
          <div class="t-foot muted num">${st.label} · ${f.width.toFixed(2)}×${f.depth.toFixed(2)} m</div>
        </div>
      </div>
      <button class="btn sm plain" type="button">Selecionar</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      engine.selectFurniture(f.id);
    });
    list.appendChild(row);
  }
}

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
  try {
    const res = await engine.loadLocalFiles(files);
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
    applyLoadedProject(parsed);
    window.kitui?.sheet('sheet-files', false);
    window.kitui?.toast(`Projeto carregado: ${parsed.sceneName}`);
  } catch (err) {
    window.kitui?.toast(err.message);
  }
  e.target.value = '';
});

document.getElementById('btn-save-json').addEventListener('click', () => {
  const json = serializeProject(engine.exportState({ sceneName, city: cityKey, sunMonth, sunHour }));
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${sceneName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'projeto'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
  window.kitui?.toast('Projeto exportado');
});

// Drag & drop no viewport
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
  try {
    const json = serializeProject(engine.exportState({ sceneName, city: cityKey, sunMonth, sunHour }));
    localStorage.setItem(STORAGE_KEY, json);
  } catch {
    // Silencioso se quota excedida
  }
}

function applyLoadedProject(parsed) {
  sceneName = parsed.sceneName;
  sceneTitleEl.textContent = sceneName;
  cityKey = parsed.city;
  sunMonth = parsed.sunMonth;
  sunHour = parsed.sunHour;
  document.getElementById('sun-month').value = String(sunMonth);
  document.getElementById('sun-hour').value = String(sunHour);
  document.querySelectorAll('[data-city]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.city === cityKey));
  });
  engine.importState(parsed);
  refreshSun();
  renderMeasures();
  renderClipBoxes();
  renderFurnitureList();
}

// Restaura projeto salvo se pertencer à Sala Exemplo (scans locais não ficam salvos no navegador)
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    const parsed = parseProject(saved);
    if (parsed.sceneName === 'Sala Exemplo') {
      applyLoadedProject(parsed);
    }
  }
} catch {
  // Ignora estado corrompido
}

// Atalhos de teclado
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === '1') setCamera('orbit');
  if (e.key === '2') setCamera('walk');
  if (e.key === '3') setCamera('top');
  if (e.key.toLowerCase() === 'r') engine.rotateSelectedFurniture(15);
  if (e.key === 'Escape') {
    engine.cancelPendingMeasure();
    engine.selectFurniture(null);
  }
  if (e.key === 'Delete' && engine.selectedFurnitureId) {
    document.getElementById('btn-del-furniture').click();
  }
});

refreshSun();
renderMeasures();
renderClipBoxes();
renderFurnitureList();
