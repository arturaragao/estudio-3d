import * as THREE from 'three';
import { CITIES } from './geometry.js?v=0.18.0';
import { heightAtLocal, heightAtUTM, polygonArea, toLocal, toUTM } from './site-pack.js?v=0.18.0';
import {
  ROTULOS, TIPOS_AREA, TIPOS_LINHA, acharItem, apagarEspecie, apagarItem, contarCamadas, criarHistorico, editarObjeto,
  especiesDe, itemNoPonto, moverObjeto, novaArea, novaLinha, novoObjeto, poligonosTocam, salvarEspecie,
  serializarCamadas, sombrasEstacao, vazias,
} from './site-layers.js?v=0.18.0';
import { CORES_ESTACAO, construirCamadas, desenharRascunho, desenharSelecao, desenharSombras, idDoAcerto } from './site-paisagem.js?v=0.18.0';

/**
 * Painel "Paisagismo" do Modo Sítio e a edição no terreno (pôr/mover/apagar plantas, desenhar áreas e linhas,
 * desfazer, sombra por estação). Monta o próprio HTML dentro de #paisagismo, para mexer pouco no index.html.
 * opts: { engine, canvas, aoMudar(camadas, texto), avisar(msg), registrarErro(onde, err), aoAtivar() }
 */
export function criarEditorSitio({ engine, canvas, aoMudar = () => {}, avisar = () => {}, registrarErro = () => {}, aoAtivar = () => {} }) {
  const box = document.getElementById('paisagismo');
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (v, d = 1) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pref = (k, padrao) => {
    try {
      const v = localStorage.getItem(`estudio3d.pais.${k}`);
      return v == null ? padrao : JSON.parse(v);
    } catch {
      return padrao;
    }
  };
  const guardarPref = (k, v) => {
    try { localStorage.setItem(`estudio3d.pais.${k}`, JSON.stringify(v)); } catch { /* sem espaço: segue */ }
  };

  let pack = null;
  let origem = 'nenhuma';
  const hist = criarHistorico(vazias());
  let camadas = hist.atual();
  let desenho = null; // construirCamadas(...)
  let editando = false;
  let modo = 'ver'; // ver | planta | area | linha | apagar
  let selecionado = null;
  let rascunho = [];
  let sombraLigada = false;
  let opacidade = pref('opacidade', 0.85);
  let loteVisivel = pref('lote', true);
  let arraste = null;
  let toque = null;

  const grupoAjuda = new THREE.Group();
  grupoAjuda.name = 'paisagismo-ajuda';
  const grupoSel = new THREE.Group();
  const grupoRascunho = new THREE.Group();
  const grupoSombras = new THREE.Group();
  grupoAjuda.add(grupoSel, grupoRascunho, grupoSombras);
  engine.siteGroup.add(grupoAjuda);

  // Com o modelo fiel na tela, os desenhos acompanham o chão dele; as medidas continuam pelo relevo oficial.
  const hf = (x, z) => (engine.modeloAtivo?.() ? engine.modelo.alturaNoTerreno(x, z) : null) ?? (pack ? heightAtLocal(pack, x, z) : 0);
  const alturaUTM = (E, N) => heightAtUTM(pack, E, N);

  // ---------- HTML ----------
  const opcoesTipoObj = [['', 'Planta (pela espécie)'], ['portao', 'Portão'], ['poste', 'Poste'], ['caixa-dagua', "Caixa-d'água"]];
  function htmlEspecies(sel, soArea = false) {
    return especiesDe(camadas)
      .filter((e) => (soArea ? e.tipo === 'area' : e.tipo !== 'area'))
      .map((e) => `<option value="${esc(e.id)}"${e.id === sel ? ' selected' : ''}>${esc(e.nome)}</option>`).join('');
  }
  box.innerHTML = `
    <div class="group-h">Paisagismo</div>
    <div class="group">
      <div class="cell">
        <span class="cell-t">Contorno do lote</span>
        <button id="pais-lote" class="btn sm" type="button" aria-pressed="${loteVisivel}">${loteVisivel ? 'Visível' : 'Escondido'}</button>
      </div>
      <div class="range-row">
        <div class="range-head"><label for="pais-opac">Grama, brita e caminhos sobre a foto</label><strong id="pais-opac-val" class="num"></strong></div>
        <input id="pais-opac" type="range" min="0" max="1" step="0.05" value="${opacidade}">
      </div>
      <div class="cell"><small id="pais-resumo" class="t-foot muted"></small></div>
      <div class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)">
        <button id="pais-editar" class="btn sm wide" type="button" aria-pressed="false">Editar sítio</button>
      </div>
    </div>
    <div id="pais-editor" class="stack" hidden>
      <div class="group">
        <div class="cell" style="flex-wrap:wrap">
          <div class="seg" role="group" aria-label="O que fazer no terreno">
            <button type="button" data-pais-modo="ver" aria-pressed="true">Escolher</button>
            <button type="button" data-pais-modo="planta" aria-pressed="false">Planta</button>
            <button type="button" data-pais-modo="area" aria-pressed="false">Área</button>
            <button type="button" data-pais-modo="linha" aria-pressed="false">Linha</button>
            <button type="button" data-pais-modo="apagar" aria-pressed="false">Apagar</button>
          </div>
        </div>
        <div id="pais-op-planta" class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)" hidden>
          <div class="grid-2">
            <div class="field-compact"><label for="pais-tipo-obj">O quê</label><select id="pais-tipo-obj">${opcoesTipoObj.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div>
            <div class="field-compact"><label for="pais-especie">Espécie</label><select id="pais-especie"></select></div>
          </div>
          <div class="grid-2">
            <div class="field-compact"><label for="pais-altura">Altura (m)</label><input id="pais-altura" type="number" step="0.5" min="0.2" max="40"></div>
            <div class="field-compact"><label for="pais-copa">Copa (m)</label><input id="pais-copa" type="number" step="0.5" min="0.1" max="30"></div>
          </div>
          <small class="t-foot muted">Toque no terreno para pôr. Arraste uma planta para mover.</small>
        </div>
        <div id="pais-op-area" class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)" hidden>
          <div class="grid-2">
            <div class="field-compact"><label for="pais-tipo-area">Tipo de área</label><select id="pais-tipo-area">${TIPOS_AREA.map((t) => `<option value="${t}">${ROTULOS[t]}</option>`).join('')}</select></div>
            <div class="field-compact"><label for="pais-especie-area">Espécie (opcional)</label><select id="pais-especie-area"></select></div>
          </div>
        </div>
        <div id="pais-op-linha" class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)" hidden>
          <div class="field-compact"><label for="pais-tipo-linha">Tipo de linha</label><select id="pais-tipo-linha">${TIPOS_LINHA.map((t) => `<option value="${t}">${ROTULOS[t]}</option>`).join('')}</select></div>
        </div>
        <div id="pais-op-rascunho" class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)" hidden>
          <small id="pais-rascunho-txt" class="t-foot muted"></small>
          <div class="grid-2">
            <button id="pais-fechar" class="btn sm" type="button" disabled>Fechar</button>
            <button id="pais-cancelar" class="btn sm plain" type="button">Cancelar</button>
          </div>
        </div>
        <div class="grid-2" style="padding:0 var(--s3) var(--s3)">
          <button id="pais-desfazer" class="btn sm" type="button" disabled>Desfazer</button>
          <button id="pais-refazer" class="btn sm" type="button" disabled>Refazer</button>
        </div>
      </div>
      <div id="pais-sel" class="group" hidden></div>
      <div id="pais-sombras" class="group" hidden></div>
      <details class="group" style="padding:var(--s2) var(--s3)">
        <summary class="t-foot" style="font-weight:600;cursor:pointer">Espécies (lista editável)</summary>
        <div class="stack" style="gap:var(--s2);padding-top:var(--s2)">
          <div class="field-compact"><label for="pais-esp-lista">Editar</label><select id="pais-esp-lista"></select></div>
          <div class="grid-2">
            <div class="field-compact"><label for="pais-esp-nome">Nome</label><input id="pais-esp-nome" type="text" maxlength="60"></div>
            <div class="field-compact"><label for="pais-esp-tipo">Tipo</label><select id="pais-esp-tipo">
              <option value="arvore">Árvore</option><option value="arbusto">Arbusto</option><option value="palmeira">Palmeira</option><option value="area">Área (forração)</option>
            </select></div>
          </div>
          <div class="grid-3">
            <div class="field-compact"><label for="pais-esp-cor">Cor</label><input id="pais-esp-cor" type="color" value="#5a8a40"></div>
            <div class="field-compact"><label for="pais-esp-alt">Altura (m)</label><input id="pais-esp-alt" type="number" step="0.5" min="0.1" max="40"></div>
            <div class="field-compact"><label for="pais-esp-copa">Copa (m)</label><input id="pais-esp-copa" type="number" step="0.5" min="0" max="30"></div>
          </div>
          <div class="grid-2">
            <button id="pais-esp-salvar" class="btn sm" type="button">Salvar espécie</button>
            <button id="pais-esp-apagar" class="btn sm plain" type="button">Tirar da lista</button>
          </div>
        </div>
      </details>
      <button id="pais-exportar" class="btn sm plain" type="button">Exportar camadas.json (cópia extra)</button>
    </div>`;
  const $ = (id) => document.getElementById(id);

  // ---------- Desenho na cena ----------
  function redesenhar() {
    if (desenho) {
      desenho.root.parent?.remove(desenho.root);
      desenho.dispose();
    }
    desenho = null;
    if (pack) {
      try {
        desenho = construirCamadas(camadas, pack, hf, { opacidade });
        engine.siteGroup.add(desenho.root);
      } catch (err) {
        registrarErro('paisagismo: desenhar', err);
      }
    }
    if (selecionado && !acharItem(camadas, selecionado)) selecionado = null;
    desenharSel();
    atualizarSombras();
    renderPainel();
  }

  function desenharSel() {
    const achado = selecionado ? acharItem(camadas, selecionado) : null;
    if (achado?.lista === 'objetos' && pack) {
      const l = toLocal(pack, achado.item.E, achado.item.N);
      desenharSelecao(grupoSel, { x: l.x, z: l.z, raio: (achado.item.copa_m || 1) / 2 }, hf);
    } else if (achado && pack) {
      const pts = (achado.item.contorno || achado.item.pontos).map(([E, N]) => toLocal(pack, E, N));
      desenharRascunho(grupoSel, pts, achado.lista === 'areas', hf);
    } else {
      desenharSelecao(grupoSel, null, hf);
    }
  }

  function aplicarLote() {
    engine.siteController?.setLotVisible?.(loteVisivel);
  }

  // ---------- Estado e gravação ----------
  function mudar(nova, { selecionar } = {}) {
    camadas = hist.aplicar(nova);
    if (selecionar !== undefined) selecionado = selecionar;
    redesenhar();
    aoMudar(camadas, serializarCamadas(camadas));
  }

  function desfazer() {
    if (!hist.podeDesfazer()) return;
    camadas = hist.desfazer();
    redesenhar();
    aoMudar(camadas, serializarCamadas(camadas));
  }
  function refazer() {
    if (!hist.podeRefazer()) return;
    camadas = hist.refazer();
    redesenhar();
    aoMudar(camadas, serializarCamadas(camadas));
  }

  // ---------- Painel ----------
  function preencherEspecies() {
    const tipo = $('pais-tipo-obj').value;
    const espSel = $('pais-especie').value || 'pitangueira';
    $('pais-especie').innerHTML = htmlEspecies(espSel);
    $('pais-especie').disabled = Boolean(tipo);
    $('pais-especie-area').innerHTML = `<option value="">Nenhuma</option>${htmlEspecies($('pais-especie-area').value, true)}`;
    const lista = $('pais-esp-lista');
    const atual = lista.value;
    lista.innerHTML = `<option value="">Nova espécie…</option>${especiesDe(camadas).map((e) => `<option value="${esc(e.id)}"${e.id === atual ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}`;
  }
  function sugerirMedidas() {
    const tipo = $('pais-tipo-obj').value;
    const esp = especiesDe(camadas).find((e) => e.id === $('pais-especie').value);
    const padrao = { portao: [1.6, 3.5], poste: [6, 0.3], 'caixa-dagua': [4, 1.6] }[tipo];
    const [a, c] = padrao || [esp?.altura_m ?? 4, esp?.copa_m ?? 3];
    $('pais-altura').value = a;
    $('pais-copa').value = c;
  }

  function renderPainel() {
    const n = contarCamadas(camadas);
    const de = { 'camadas.json': 'salvas no projeto', 'terreno.json': 'do terreno.json', nenhuma: 'nenhuma ainda' }[origem] || '';
    $('pais-resumo').textContent = pack
      ? `${n.objetos} plantas e objetos, ${n.areas} áreas, ${n.linhas} linhas${de ? ` (${de})` : ''}.`
      : 'Abra o sítio para ver e editar o paisagismo.';
    $('pais-editar').disabled = !pack;
    $('pais-opac-val').textContent = `${Math.round(opacidade * 100)}%`;
    $('pais-desfazer').disabled = !hist.podeDesfazer();
    $('pais-refazer').disabled = !hist.podeRefazer();
    for (const k of ['planta', 'area', 'linha']) $(`pais-op-${k}`).hidden = modo !== k;
    $('pais-op-rascunho').hidden = !(modo === 'area' || modo === 'linha');
    const precisa = modo === 'area' ? 3 : 2;
    $('pais-fechar').textContent = modo === 'area' ? 'Fechar área' : 'Terminar linha';
    $('pais-fechar').disabled = rascunho.length < precisa;
    $('pais-rascunho-txt').textContent = rascunho.length
      ? `${rascunho.length} ponto(s). ${modo === 'area' ? 'Toque no primeiro ponto ou em "Fechar área" para terminar.' : 'Toque em "Terminar linha" quando acabar.'}`
      : `Toque no terreno para marcar os ${modo === 'area' ? 'cantos da área' : 'pontos da linha'}.`;
    renderSelecionado();
  }

  function renderSelecionado() {
    const el = $('pais-sel');
    const achado = editando && selecionado ? acharItem(camadas, selecionado) : null;
    el.hidden = !achado;
    if (!achado) {
      el.innerHTML = '';
      $('pais-sombras').hidden = true;
      return;
    }
    const it = achado.item;
    if (achado.lista === 'objetos') {
      const planta = ['arvore', 'arbusto', 'palmeira'].includes(it.tipo);
      el.innerHTML = `
        <div class="cell"><span class="cell-t">${esc(it.nome || ROTULOS[it.tipo])}</span><span class="cell-v">${esc(ROTULOS[it.tipo])}</span></div>
        <div class="stack" style="padding:0 var(--s3) var(--s3);gap:var(--s2)">
          ${planta ? `<div class="field-compact"><label for="pais-sel-esp">Espécie</label><select id="pais-sel-esp"><option value="">Sem espécie</option>${htmlEspecies(it.especie)}</select></div>` : ''}
          <div class="grid-3">
            <div class="field-compact"><label for="pais-sel-alt">Altura (m)</label><input id="pais-sel-alt" type="number" step="0.5" min="0.2" max="40" value="${it.altura_m}"></div>
            <div class="field-compact"><label for="pais-sel-copa">${planta ? 'Copa' : 'Largura'} (m)</label><input id="pais-sel-copa" type="number" step="0.5" min="0.1" max="30" value="${it.copa_m}"></div>
            ${planta ? `<div class="field-compact"><label for="pais-sel-data">Plantada em</label><input id="pais-sel-data" type="date" value="${esc(it.plantado_em || '')}"></div>` : `<div class="field-compact"><label for="pais-sel-giro">Giro (°)</label><input id="pais-sel-giro" type="number" step="15" value="${it.giro_graus ?? 0}"></div>`}
          </div>
          <div class="grid-2">
            ${planta ? `<button id="pais-sombra" class="btn sm" type="button" aria-pressed="${sombraLigada}">Sombra verão/inverno</button>` : '<span></span>'}
            <button id="pais-sel-apagar" class="btn sm plain" type="button">Apagar</button>
          </div>
        </div>`;
    } else {
      const medida = achado.lista === 'areas'
        ? `${fmt(polygonArea(it.contorno), 0)} m²`
        : `${fmt(it.pontos.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - it.pontos[i][0], p[1] - it.pontos[i][1]), 0), 0)} m`;
      el.innerHTML = `
        <div class="cell"><span class="cell-t">${esc(it.nome || ROTULOS[it.tipo])}</span><span class="cell-v num">${esc(ROTULOS[it.tipo])} · ${medida}</span></div>
        <div class="stack" style="padding:0 var(--s3) var(--s3)"><button id="pais-sel-apagar" class="btn sm plain" type="button">Apagar</button></div>`;
    }
    $('pais-sombras').hidden = !(sombraLigada && achado.lista === 'objetos');
  }

  // ---------- Sombra por estação ----------
  function poligonosCasa() {
    const out = (pack?.buildings || []).map((b) => b.ring);
    const casa = engine.siteController?.root?.getObjectByName('casa-no-terreno');
    if (casa) {
      const b = new THREE.Box3().setFromObject(casa);
      if (Number.isFinite(b.min.x)) {
        out.push([[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]].map(([x, z]) => {
          const u = toUTM(pack, x, z);
          return [u.E, u.N];
        }));
      }
    }
    return out;
  }

  function atualizarSombras() {
    const achado = selecionado ? acharItem(camadas, selecionado) : null;
    const planta = achado?.lista === 'objetos' && ['arvore', 'arbusto', 'palmeira'].includes(achado.item.tipo);
    if (!editando || !sombraLigada || !planta || !pack) {
      desenharSombras(grupoSombras, null, pack, hf);
      return;
    }
    const { lat, lon } = CITIES.itajai;
    const lista = sombrasEstacao(achado.item, { lat, lon, alturaFn: alturaUTM });
    desenharSombras(grupoSombras, lista, pack, hf);
    const casas = poligonosCasa();
    const linhas = lista.map((s) => {
      const toca = s.sombra && casas.some((c) => poligonosTocam(s.sombra.poligono, c));
      const txt = s.sombra ? `até ${fmt(s.sombra.comprimento)} m do tronco${casas.length ? (toca ? ' · <strong>sombreia a casa</strong>' : ' · não chega na casa') : ''}` : 'sem sol direto';
      return `<div class="cell"><span class="cell-t"><span style="color:${CORES_ESTACAO[s.mes]}">●</span> ${s.rotulo} às ${s.hora}h</span><span class="cell-v">${txt}</span></div>`;
    });
    $('pais-sombras').innerHTML = `<div class="cell"><small class="t-foot muted">Laranja: 21/12 (verão). Azul: 21/06 (inverno). Sol calculado para Itajaí; sombra projetada no relevo.</small></div>${linhas.join('')}`;
  }

  // ---------- Modo de edição ----------
  function setModo(m) {
    modo = m;
    rascunho = [];
    desenharRascunho(grupoRascunho, [], false, hf);
    document.querySelectorAll('[data-pais-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.paisModo === modo)));
    canvas.style.cursor = modo === 'ver' ? '' : 'crosshair';
    renderPainel();
  }

  function setEditando(on) {
    editando = Boolean(on && pack);
    if (editando) aoAtivar();
    $('pais-editar').setAttribute('aria-pressed', String(editando));
    $('pais-editar').textContent = editando ? 'Terminar edição' : 'Editar sítio';
    $('pais-editor').hidden = !editando;
    if (!editando) {
      selecionado = null;
      sombraLigada = false;
      setModo('ver');
      canvas.style.cursor = '';
    }
    desenharSel();
    atualizarSombras();
    renderPainel();
  }

  function fecharRascunho() {
    const pts = rascunho.map((p) => {
      const u = toUTM(pack, p.x, p.z);
      return [u.E, u.N];
    });
    try {
      if (modo === 'area') {
        const r = novaArea(camadas, { tipo: $('pais-tipo-area').value, contorno: pts, especie: $('pais-especie-area').value });
        mudar(r.camadas, { selecionar: r.id });
      } else {
        const r = novaLinha(camadas, { tipo: $('pais-tipo-linha').value, pontos: pts });
        mudar(r.camadas, { selecionar: r.id });
      }
    } catch (err) {
      avisar(err.message);
      return;
    }
    rascunho = [];
    desenharRascunho(grupoRascunho, [], false, hf);
    renderPainel();
  }

  // ---------- Toques no terreno ----------
  function acerto(e) {
    const chao = engine.terrainPointFromEvent(e); // também aponta o raio da câmera
    let id = null;
    if (desenho?.pickables.length) {
      const hits = engine.raycaster.intersectObjects(desenho.pickables, false);
      const obj = hits.find((h) => h.object.userData.ids);
      id = idDoAcerto(obj || hits[0]);
    }
    return { chao, id };
  }

  function moverInstancias(id, dx, dy, dz) {
    const m4 = new THREE.Matrix4();
    const t = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    for (const im of desenho?.pickables || []) {
      const ids = im.userData.ids;
      if (!ids || !im.isInstancedMesh) continue;
      let mexeu = false;
      ids.forEach((x, i) => {
        if (x !== id) return;
        im.getMatrixAt(i, m4);
        im.setMatrixAt(i, m4.premultiply(t));
        mexeu = true;
      });
      if (mexeu) {
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
      }
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    toque = null;
    if (!editando || engine.envMode !== 'site' || !pack || e.button > 0) return;
    toque = { x: e.clientX, y: e.clientY };
    if (modo !== 'ver' && modo !== 'planta') return;
    const { id } = acerto(e);
    const achado = id ? acharItem(camadas, id) : null;
    if (achado?.lista !== 'objetos') return;
    const l = toLocal(pack, achado.item.E, achado.item.N);
    arraste = { id, x0: l.x, z0: l.z, x: l.x, z: l.z, y: hf(l.x, l.z), moveu: false };
    selecionado = id;
    engine.controls.enabled = false; // o arraste move a planta, não a câmera
    canvas.setPointerCapture?.(e.pointerId);
  }, true);

  canvas.addEventListener('pointermove', (e) => {
    if (!arraste) return;
    const p = engine.terrainPointFromEvent(e);
    if (!p) return;
    const y = hf(p.x, p.z);
    moverInstancias(arraste.id, p.x - arraste.x, y - arraste.y, p.z - arraste.z);
    arraste.x = p.x;
    arraste.z = p.z;
    arraste.y = y;
    arraste.moveu = arraste.moveu || Math.hypot(p.x - arraste.x0, p.z - arraste.z0) > 0.05;
    desenharSelecao(grupoSel, null, hf);
  });

  const soltar = (e) => {
    const longe = !toque || Math.hypot(e.clientX - toque.x, e.clientY - toque.y) > 6;
    if (arraste) {
      engine.controls.enabled = true;
      const a = arraste;
      arraste = null;
      if (a.moveu && longe) {
        const u = toUTM(pack, a.x, a.z);
        mudar(moverObjeto(camadas, a.id, u.E, u.N), { selecionar: a.id });
        return;
      }
      if (a.moveu) redesenhar();
    }
    if (!editando || engine.envMode !== 'site' || !pack || longe || e.type !== 'pointerup') return;
    tocar(e);
  };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);

  function tocar(e) {
    const { chao, id } = acerto(e);
    if (modo === 'ver') {
      selecionado = id;
      if (!id) sombraLigada = false;
      desenharSel();
      atualizarSombras();
      renderPainel();
      return;
    }
    if (modo === 'apagar') {
      let alvo = id;
      if (!alvo && chao) {
        const u = toUTM(pack, chao.x, chao.z);
        alvo = itemNoPonto(camadas, u.E, u.N);
      }
      if (alvo) mudar(apagarItem(camadas, alvo), { selecionar: null });
      return;
    }
    if (!chao) return;
    if (modo === 'planta') {
      if (id && acharItem(camadas, id)?.lista === 'objetos') {
        selecionado = id;
        desenharSel();
        renderPainel();
        return;
      }
      const u = toUTM(pack, chao.x, chao.z);
      const tipo = $('pais-tipo-obj').value;
      try {
        const r = novoObjeto(camadas, {
          tipo: tipo || undefined,
          especie: tipo ? undefined : $('pais-especie').value,
          E: u.E, N: u.N,
          altura_m: Number($('pais-altura').value) || undefined,
          copa_m: Number($('pais-copa').value) || undefined,
        });
        mudar(r.camadas, { selecionar: r.id });
      } catch (err) {
        avisar(err.message);
      }
      return;
    }
    // Área ou linha: marca pontos; tocar perto do primeiro fecha a área.
    if (modo === 'area' && rascunho.length >= 3 && Math.hypot(chao.x - rascunho[0].x, chao.z - rascunho[0].z) < 1.5) {
      fecharRascunho();
      return;
    }
    rascunho.push({ x: chao.x, z: chao.z });
    desenharRascunho(grupoRascunho, rascunho, false, hf);
    renderPainel();
  }

  // ---------- Botões ----------
  $('pais-editar').addEventListener('click', () => setEditando(!editando));
  $('pais-lote').addEventListener('click', () => {
    loteVisivel = !loteVisivel;
    guardarPref('lote', loteVisivel);
    $('pais-lote').setAttribute('aria-pressed', String(loteVisivel));
    $('pais-lote').textContent = loteVisivel ? 'Visível' : 'Escondido';
    aplicarLote();
  });
  $('pais-opac').addEventListener('input', (e) => {
    opacidade = Number(e.target.value);
    desenho?.setOpacidade(opacidade);
    $('pais-opac-val').textContent = `${Math.round(opacidade * 100)}%`;
  });
  $('pais-opac').addEventListener('change', () => guardarPref('opacidade', opacidade));
  document.querySelectorAll('[data-pais-modo]').forEach((b) => b.addEventListener('click', () => setModo(b.dataset.paisModo)));
  $('pais-tipo-obj').addEventListener('change', () => { preencherEspecies(); sugerirMedidas(); });
  $('pais-especie').addEventListener('change', sugerirMedidas);
  $('pais-fechar').addEventListener('click', fecharRascunho);
  $('pais-cancelar').addEventListener('click', () => setModo(modo));
  $('pais-desfazer').addEventListener('click', desfazer);
  $('pais-refazer').addEventListener('click', refazer);
  $('pais-exportar').addEventListener('click', () => {
    const blob = new Blob([serializarCamadas(camadas)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'camadas.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  // Painel do item escolhido (delegado, porque ele é refeito a cada mudança).
  $('pais-sel').addEventListener('change', (e) => {
    if (!selecionado) return;
    const patch = {
      'pais-sel-esp': () => {
        const esp = especiesDe(camadas).find((x) => x.id === e.target.value);
        return esp ? { especie: esp.id, tipo: esp.tipo, nome: esp.nome } : { especie: undefined };
      },
      'pais-sel-alt': () => ({ altura_m: Number(e.target.value) }),
      'pais-sel-copa': () => ({ copa_m: Number(e.target.value) }),
      'pais-sel-data': () => ({ plantado_em: e.target.value || undefined }),
      'pais-sel-giro': () => ({ giro_graus: Number(e.target.value) }),
    }[e.target.id];
    if (patch) mudar(editarObjeto(camadas, selecionado, patch()));
  });
  $('pais-sel').addEventListener('click', (e) => {
    if (e.target.id === 'pais-sel-apagar' && selecionado) mudar(apagarItem(camadas, selecionado), { selecionar: null });
    if (e.target.id === 'pais-sombra') {
      sombraLigada = !sombraLigada;
      atualizarSombras();
      renderSelecionado();
    }
  });

  // Espécies.
  $('pais-esp-lista').addEventListener('change', (e) => {
    const esp = especiesDe(camadas).find((x) => x.id === e.target.value);
    $('pais-esp-nome').value = esp?.nome || '';
    $('pais-esp-tipo').value = esp?.tipo || 'arvore';
    $('pais-esp-cor').value = esp?.cor || '#5a8a40';
    $('pais-esp-alt').value = esp?.altura_m ?? 4;
    $('pais-esp-copa').value = esp?.copa_m ?? 3;
  });
  $('pais-esp-salvar').addEventListener('click', () => {
    const id = $('pais-esp-lista').value;
    try {
      const nova = salvarEspecie(camadas, {
        id: id || undefined,
        nome: $('pais-esp-nome').value.trim(),
        tipo: $('pais-esp-tipo').value,
        cor: $('pais-esp-cor').value,
        altura_m: Number($('pais-esp-alt').value),
        copa_m: Number($('pais-esp-copa').value),
      });
      mudar(nova);
      preencherEspecies();
      avisar('Espécie salva');
    } catch (err) {
      avisar(err.message);
    }
  });
  $('pais-esp-apagar').addEventListener('click', () => {
    const id = $('pais-esp-lista').value;
    if (!id) return;
    mudar(apagarEspecie(camadas, id));
    $('pais-esp-lista').value = '';
    preencherEspecies();
  });

  document.addEventListener('keydown', (e) => {
    if (!editando || engine.envMode !== 'site' || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) refazer();
      else desfazer();
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      refazer();
    } else if (e.key === 'Escape') {
      setModo('ver');
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && selecionado) {
      mudar(apagarItem(camadas, selecionado), { selecionar: null });
    }
  });

  preencherEspecies();
  sugerirMedidas();
  renderPainel();

  return {
    /** Troca as camadas (abrir o sítio ou versão nova da nuvem). reiniciar=true zera o desfazer. */
    definir(novas, novoPack, { origem: o = 'nenhuma', reiniciar = true } = {}) {
      pack = novoPack || null;
      origem = o;
      // reiniciar=false: mesmo camadas.json de antes (o terreno foi refeito); mantém as camadas e o desfazer.
      if (reiniciar || !novoPack) camadas = hist.reiniciar(novas || vazias());
      if (!pack) setEditando(false);
      rascunho = [];
      desenharRascunho(grupoRascunho, [], false, hf);
      preencherEspecies();
      redesenhar();
    },
    /** O terreno foi refeito (setSitePack): reaplica o contorno do lote e redesenha a seleção. */
    terrenoRefeito() {
      aplicarLote();
      desenharSel();
    },
    atual: () => camadas,
    editando: () => editando,
    desativar: () => setEditando(false),
    setOrigem(o) {
      origem = o;
      renderPainel();
    },
  };
}
