import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildDemoRoom } from './demo-room.js?v=0.23.2';
import { buildPlan } from './plan-builder.js?v=0.23.2';
import { andarDe, floorY, roomEdges, snapRect, walkStart } from './floorplan.js?v=0.23.2';
import { boundsFaces, replaceKeepingWall, snapPosition, wallFaces } from './snap.js?v=0.23.2';
import { VISTA_PADRAO, planParaVista } from './scenarios.js?v=0.23.2';
import { LIGHT_MODES, buildCeilings, buildPlanLights } from './lighting.js?v=0.23.2';
import { buildRealisticFurniture, quandoCarregar } from './furniture-factory.js?v=0.23.2';
import { ajustarContorno } from './malhas.js?v=0.23.2';
import { Refino } from './refino.js?v=0.23.2';
import { LuzSuave, solSuave } from './luz-suave.js?v=0.23.2';
import { toqueDuplo } from './toque.js?v=0.23.2';
import {
  CITIES,
  REFORM_STATUS,
  WALL_LIFT,
  sobrepostos,
  clampFurnitureToRoom,
  computeSunPosition,
  distance3D,
  getOrientedFootprintBox,
  polygonArea3D,
  snapAngleRad,
} from './geometry.js?v=0.23.2';
import { disposeCachedTextures } from './materials.js?v=0.23.2';
import { buildSiteTerrain } from './site-terrain.js?v=0.23.2';
import { ModeloFiel } from './modelo-fiel.js?v=0.23.2';

/** Celular ou tela pequena: resolução, sombra e refinamento menores. */
const LEVE = matchMedia('(max-width: 820px)').matches || (matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820);
/** Acima desta altura a peça vira tracejado na vista de cima. */
const ALTO = 1.2;
/** Altura do corte das paredes na vista de cima (a mesma do plan-builder). */
const CORTE = 1.36;

const SPLAT_EXTS = new Set(['spz', 'ply', 'splat', 'ksplat', 'sog']);

/**
 * Motor 3D do Estúdio em WebGL2 (Three.js PBR + TransformControls + Spark 2.4 + Modo Sítio).
 */
export class StudioEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.labelsEl = callbacks.labelsEl || null;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LEVE ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap; // aceita borda macia (shadow.radius)
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.autoUpdate = false; // a sombra só é refeita quando algo muda
    this.sombraSuja = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe8eff5);

    // Ambiente PBR realista (leve, com fallback seguro para GPUs antigas)
    this._criarAmbiente();

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 160);
    this.camera.position.set(4.6, 3.8, 5.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 85;
    this.controls.target.set(0, 0.85, 0);

    // Gizmo 3D (TransformControls)
    this.transformControls = new TransformControls(this.camera, canvas);
    this.transformControls.setSize(0.75);
    this.scene.add(this.transformControls.getHelper ? this.transformControls.getHelper() : this.transformControls);

    // Iluminação base + Sol direcional
    this.hemiLight = new THREE.HemisphereLight(0xf6f9fc, 0xc8c0b4, 0.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.45);
    solSuave(this.sunLight, { mapa: LEVE ? 1024 : 2048, borda: LEVE ? 2 : 4 });
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 45;
    this.sunLight.shadow.camera.left = -8;
    this.sunLight.shadow.camera.right = 8;
    this.sunLight.shadow.camera.top = 8;
    this.sunLight.shadow.camera.bottom = -8;
    this.scene.add(this.sunLight);
    // Claridade de preenchimento, sem sombra, do lado da câmera inicial.
    this.enche = new THREE.DirectionalLight(0xfffdf9, 1);
    this.enche.position.set(9, 12, 11);
    this.scene.add(this.enche);
    // Chão invisível que só recebe a sombra da maquete.
    this.chao = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false }));
    this.chao.position.y = -0.064;
    this.chao.receiveShadow = true;
    this.chao.raycast = () => {};
    this.scene.add(this.chao);

    this.grid = new THREE.GridHelper(16, 16, 0x9eb2c4, 0xcbd5df);
    this.grid.position.y = -0.066; // embaixo do piso, para não riscar os cômodos
    this.scene.add(this.grid);

    this.roomGroup = new THREE.Group();
    this.splatGroup = new THREE.Group();
    this.measureGroup = new THREE.Group();
    this.clipGroup = new THREE.Group();
    this.furnitureGroup = new THREE.Group();
    this.siteGroup = new THREE.Group();
    this.siteGroup.visible = false;
    this.scene.add(
      this.roomGroup,
      this.splatGroup,
      this.measureGroup,
      this.clipGroup,
      this.furnitureGroup,
      this.siteGroup
    );
    this.lightMode = 'dia';
    this.planLights = null;
    this.ceilings = null;
    this.sunCenter = new THREE.Vector3();
    this.sunLight.target.position.set(0, 0, 0);
    this.scene.add(this.sunLight.target);
    this.pathTracer = null;
    this.pt = null;
    this.planSelGroup = new THREE.Group();
    this.planSelGroup.visible = false;
    this.planSelectedId = null;
    this.planDrag = null;
    this.scene.add(this.planSelGroup);
    this.surfaceSel = null; // { roomId, side } com side 'n'|'s'|'w'|'e'|'piso'
    this.surfaceGroup = new THREE.Group();
    this.scene.add(this.surfaceGroup);
    this.furnDrag = null;
    this.downOnGizmo = false;

    this.gltfLoader = new GLTFLoader();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Estado interno
    this.envMode = 'house'; // 'house' | 'site'
    this.comparisonMode = 'proposal'; // 'before' | 'proposal'
    this.autoCutaway = true;
    this.snapEnabled = true;
    this.gizmoMode = 'translate'; // 'translate' | 'rotate' | 'scale'

    this.roomBounds = { minX: -2.6, maxX: 2.6, minY: 0, maxY: 2.7, minZ: -2.05, maxZ: 2.05 };
    this.roomMeta = { name: 'Sala Exemplo', width: 5.2, depth: 4.1, height: 2.7 };
    this.doorSwing = null;
    this.wallGroups = [];
    this.muros = [];
    this.demoController = null;
    this.planData = null;
    this.planView = { ...VISTA_PADRAO }; // andar e cenário mostrados (a planta guardada continua a base)
    this.planRooms = [];
    this.siteController = null;
    this.modelo = null; // modelo fiel do terreno (pacote da conta)
    this.modeloQuerido = true;
    this.modeloDesenhos = false;
    this.rayTargets = [];
    this.demoClippables = [];
    this.splatMesh = null;
    this.sparkModule = null;
    this.sparkRenderer = null;
    this.sparkEdits = [];
    this.loadedMeshRoot = null;
    this.meshMode = 'solid';
    this.splatVisible = true;
    this.gridVisible = true;
    this.cameraMode = 'orbit';

    this.activeTool = 'explore';
    this.pendingMeasurePoints = [];
    this.previewMeasureLine = null;
    this.measurements = [];
    this.clipBoxes = [];
    this.clipMeshes = new Map();
    this.selectedClipId = null;
    this.furnitureItems = [];
    this.deletedGlbCache = new Map();
    this.selectedFurnitureId = null;
    this.suppressStateChange = false;
    this.pointerDownPos = { x: 0, y: 0 };
    this.keysPressed = new Set();
    this.mostrarTelhado = true; // botão "Telhado" (vale na Órbita)
    this.telhadoVisivel = false;
    this.luz = new LuzSuave(this.renderer, { nivel: LEVE ? 1 : 2 });
    this.refino = new Refino(this, { leve: LEVE });
    this.tracejados = new THREE.Group();
    this.scene.add(this.tracejados);
    quandoCarregar((g) => { this._ambientar(g); this.invalidar(); });

    this._bindEvents();
    this.loadDemoRoom();
    this.updateSun('blumenau', 6, 10);
    this.resize();
    this._animate();
  }

  /** Algo na cena mudou: refaz a sombra e recomeça o refinamento. */
  invalidar() {
    this.sombraSuja = true;
    this.refino?.reiniciar();
    this.modelo?.sujar();
  }

  /** Metal e vidro refletem o ambiente com a força de cada material. */
  _ambientar(raiz) {
    const k = this.lightMode === 'noite' ? 0.22 : this.lightMode === 'tarde' ? 0.6 : 1;
    raiz.traverse((o) => {
      if (!o.isMesh || o.userData.contorno) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m.userData.reflexo && this.envRT) { m.envMap = this.envRT.texture; m.envMapIntensity = m.userData.reflexo * k; }
        if (m.userData.parede) m.emissiveIntensity = this.modoLuz.parede * (this.cameraMode === 'walk' ? 1.35 : 1);
      }
    });
  }

  /** Trilhos e pendentes somem só na vista de cima; plafon precisa do teto: aparece só no passeio. */
  _mostrarLuminarias() {
    for (const c of this.planLights?.corpos || []) c.visible = this.cameraMode === 'walk' || (this.cameraMode !== 'top' && !c.userData.plafons);
  }

  get modoLuz() {
    return LIGHT_MODES[this.lightMode] || LIGHT_MODES.dia;
  }

  /** Liga ou desliga a sombra das paredes e tetos. */
  obra(sombra) {
    for (const m of this.muros || []) m.castShadow = sombra;
  }

  /** Mapa de reflexos do ambiente (vive na placa de vídeo: refeito se ela reiniciar). */
  _criarAmbiente() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRT.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRT = null;
    }
  }

  _bindEvents() {
    // A placa reiniciou (driver, suspensão, memória): o que estava desenhado se perdeu.
    this._onContexto = () => {
      this.luz.esquecer();
      this.refino.esquecer();
      this.modelo?.esquecer();
      this._criarAmbiente();
      this._ambientar(this.roomGroup);
      this._ambientar(this.furnitureGroup);
      this.invalidar();
    };
    this.canvas.addEventListener('webglcontextrestored', this._onContexto);
    // Qualquer gesto da pessoa volta ao desenho normal; parada, a cena refina.
    this._onGesto = (e) => {
      if (e.type === 'pointermove' && !e.buttons && !this.transformControls.object) return;
      this.invalidar();
    };
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'click', 'change', 'input', 'keydown', 'keyup', 'wheel']) window.addEventListener(t, this._onGesto, { capture: true, passive: true });

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this.transformControls.addEventListener('dragging-changed', (e) => {
      this.controls.enabled = !e.value;
      if (!e.value) {
        this._syncFromGizmo(true);
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      this._syncFromGizmo(false);
    });

    // Registrado depois do gizmo e da órbita: aqui já se sabe se o toque caiu numa seta.
    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this.downOnGizmo = Boolean(this.transformControls.object && this.transformControls.axis);
      if (!e.isPrimary) this._cancelFurnitureDrag(); // segundo dedo: é pinça, não arraste
      else if (!this.downOnGizmo && e.button === 0 && this.activeTool === 'furnish' && !this.pt) this._startFurnitureDrag(e);
    };
    this._onFurnitureMove = (e) => this._moveFurnitureDrag(e);
    this._onPointerCancel = () => this._cancelFurnitureDrag();

    // Planta: arrastar cômodo selecionado ou puxar as alças das paredes (antes da câmera receber o toque).
    this._onPlanPointerDown = (e) => {
      if (this.activeTool !== 'plan' || !this.planData || e.button !== 0) return;
      const hit = this._raycastPlan(e);
      if (!hit) return;
      const room = this._planRoom(this.planSelectedId);
      if (!room) return;
      if (hit.type === 'handle' || (hit.type === 'room' && hit.id === room.id)) {
        const start = this._groundPoint(e);
        if (!start) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        this.pointerDownPos = { x: e.clientX, y: e.clientY }; // o listener geral não roda depois do stop
        this.downOnGizmo = false;
        this.planDrag = {
          mode: hit.type === 'handle' ? 'resize' : 'move',
          side: hit.side || null,
          start,
          orig: { x: room.x, z: room.z, w: room.w, d: room.d },
          rect: null,
          pointerId: e.pointerId,
        };
        this.canvas.setPointerCapture?.(e.pointerId);
      }
    };

    this._onPlanPointerMove = (e) => {
      const drag = this.planDrag;
      if (!drag) return;
      const pt = this._groundPoint(e);
      if (!pt) return;
      const dx = pt.x - drag.start.x;
      const dz = pt.z - drag.start.z;
      const o = drag.orig;
      let r = { ...o };
      if (drag.mode === 'move') {
        r = { x: o.x + dx, z: o.z + dz, w: o.w, d: o.d };
      } else if (drag.side === 'n') {
        r.d = Math.max(0.6, o.d - dz);
        r.z = o.z + o.d - r.d;
      } else if (drag.side === 's') {
        r.d = Math.max(0.6, o.d + dz);
      } else if (drag.side === 'w') {
        r.w = Math.max(0.6, o.w - dx);
        r.x = o.x + o.w - r.w;
      } else if (drag.side === 'e') {
        r.w = Math.max(0.6, o.w + dx);
      }
      drag.rect = snapRect(this.planData, this.planSelectedId, { ...r, mode: drag.mode });
      this._rebuildPlanSelection(drag.rect);
    };

    this._onPlanPointerUp = () => {
      const drag = this.planDrag;
      if (!drag) return false;
      this.planDrag = null;
      try {
        this.canvas.releasePointerCapture?.(drag.pointerId);
      } catch {
        // ponteiro já liberado
      }
      const r = drag.rect;
      const o = drag.orig;
      if (r && (r.x !== o.x || r.z !== o.z || r.w !== o.w || r.d !== o.d)) {
        this.cb.onPlanEdit?.({ roomId: this.planSelectedId, mode: drag.mode, orig: o, rect: r });
        return true;
      }
      this._rebuildPlanSelection();
      return false; // toque sem arrastar: segue como clique (móvel, parede ou cômodo)
    };

    this._onPointerUp = (e) => {
      if (this._endFurnitureDrag()) return;
      if (this._onPlanPointerUp()) return;
      if (this.transformControls.dragging || this.downOnGizmo || e.target !== this.canvas) return;
      const distMoved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (distMoved > 6 || e.button !== 0) return;

      if (this.activeTool === 'measure-line' || this.activeTool === 'measure-area') {
        const pt = this._raycastSurface(e);
        if (pt) this._handleMeasureClick(pt);
      } else if (this.activeTool === 'clip') {
        const hitClip = this._raycastClipBox(e);
        if (hitClip) this.selectClipBox(hitClip.userData.clipId);
      } else if (this.envMode === 'house') {
        const agora = { x: e.clientX, y: e.clientY, t: e.timeStamp }; // hora do gesto, não a do quadro: vale também em aparelho lento
        const duplo = toqueDuplo(this._toque, agora, e.pointerType === 'touch');
        this._toque = duplo ? null : agora;
        if (duplo) this._handleSceneClick(e);
        else this._soltarSelecao(e);
      } else if (this.modeloAtivo() && !this.siteOcupado?.()) {
        const agora = { x: e.clientX, y: e.clientY, t: e.timeStamp };
        const duplo = toqueDuplo(this._toque, agora, e.pointerType === 'touch');
        this._toque = duplo ? null : agora;
        if (duplo) this.cb.onItemTerreno?.(this.modelo.itemEm(e.clientX, e.clientY));
      }
    };

    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      this.keysPressed.add(e.code);
    };
    this._onKeyUp = (e) => {
      this.keysPressed.delete(e.code);
    };

    this.canvas.addEventListener('pointerdown', this._onPlanPointerDown, { capture: true });
    this.canvas.addEventListener('pointermove', this._onPlanPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('pointermove', this._onFurnitureMove);
    window.addEventListener('pointercancel', this._onPointerCancel);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _syncFromGizmo(commit) {
    const obj = this.transformControls.object;
    if (!obj) return;

    if (obj.userData.furnitureId) {
      const item = this.furnitureItems.find((f) => f.id === obj.userData.furnitureId);
      if (!item) return;

      if (this.snapEnabled) obj.rotation.y = snapAngleRad(obj.rotation.y, 15);
      obj.position.y = 0;
      this._placeFurniture(item, obj.position.x, obj.position.z, obj.rotation.y);
      if (commit) {
        this.cb.onSelectionChange?.(item);
        this._notifyStateChange();
      }
    } else if (obj.userData.clipId) {
      const box = this.clipBoxes.find((b) => b.id === obj.userData.clipId);
      if (!box) return;
      box.x = Number(obj.position.x.toFixed(2));
      box.y = Math.max(0.1, Number(obj.position.y.toFixed(2)));
      box.z = Number(obj.position.z.toFixed(2));
      box.w = Math.max(0.2, Number(obj.scale.x.toFixed(2)));
      box.h = Math.max(0.2, Number(obj.scale.y.toFixed(2)));
      box.d = Math.max(0.2, Number(obj.scale.z.toFixed(2)));
      obj.position.y = box.y;
      this._applyClipEffectsOnly();
      if (commit) this._notifyStateChange();
    }
  }

  // ---------- CLIQUE E ARRASTO NA CENA ----------
  /** O que está sob o ponteiro: { type: 'furniture'|'wall'|'floor', ... } ou null. Parede visível esconde o que está atrás. */
  _pick(e) {
    const baixo = this._pickMalha(e);
    if (baixo?.type === 'furniture' || this.cameraMode !== 'top') return baixo;
    // Vista de cima: peça do alto (tracejada) responde onde não há móvel embaixo.
    for (const f of this.furnitureItems) {
      if (!f.tracejado || !f.mesh.visible) continue;
      const pt = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.4), new THREE.Vector3());
      const b = pt && getOrientedFootprintBox(f);
      if (b && pt.x > b.minX && pt.x < b.maxX && pt.z > b.minZ && pt.z < b.maxZ) return { type: 'furniture', id: f.id, point: pt };
    }
    return baixo;
  }

  _pickMalha(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const alvos = [];
    if (this.furnitureGroup.visible) alvos.push(...this.furnitureItems.filter((f) => f.mesh.visible).map((f) => f.mesh));
    if (this.roomGroup.visible) alvos.push(this.roomGroup);
    for (const h of this.raycaster.intersectObjects(alvos, true)) {
      const o = h.object;
      let visivel = true;
      for (let p = o; p; p = p.parent) visivel = visivel && p.visible;
      // Linhas, marcas de cenário e paredes em modo fantasma não seguram o clique.
      if (!visivel || !o.isMesh || o.userData.contorno || (o.material?.transparent && o.material.depthWrite === false)) continue;
      const u = o.userData;
      if (u.furnitureId) return { type: 'furniture', id: u.furnitureId, point: h.point };
      if (u.isWall && u.roomId && u.side) return { type: 'wall', roomId: u.roomId, side: u.side };
      if (u.isFloor && u.roomId) return { type: 'floor', roomId: u.roomId, side: 'piso' };
      return null;
    }
    return null;
  }

  /** Um clique só: nunca seleciona; fora do que está selecionado, solta. */
  _soltarSelecao(e) {
    const plano = this.activeTool === 'plan';
    if (plano && this._raycastPlan(e)) return;
    const hit = this._pick(e);
    if (this.activeTool === 'furnish' && this.selectedFurnitureId) {
      if (hit?.id !== this.selectedFurnitureId) this.selectFurniture(null);
    } else if (this.surfaceSel) {
      if (hit?.roomId !== this.surfaceSel.roomId || hit.side !== this.surfaceSel.side) this.cb.onSurfacePick?.(null);
    } else if (plano && hit?.type !== 'furniture') this.selectPlanRoom(null);
  }

  /** Dois cliques (ou toques) seguidos: seleciona móvel, parede, piso ou cômodo. */
  _handleSceneClick(e) {
    const plano = this.activeTool === 'plan';
    if (plano && this._raycastPlan(e)?.type === 'handle') return;
    const hit = this._pick(e);
    if (hit?.type === 'furniture') {
      this.selectFurniture(hit.id);
      this.cb.onFurniturePick?.();
    } else if (plano && hit?.type !== 'wall') {
      const room = this.planData ? this._raycastPlan(e) : null;
      this.selectPlanRoom(room?.type === 'room' ? room.id : null);
    } else if (this.activeTool === 'furnish' && this.selectedFurnitureId) {
      this.selectFurniture(null);
    } else {
      this.cb.onSurfacePick?.(hit && this.planData ? { roomId: hit.roomId, side: hit.side } : null);
    }
  }

  /** Paredes e vizinhos em que um móvel pode encaixar. */
  _snapContext(selfId) {
    let faces;
    let fixos = [];
    if (this.planData) {
      const andar = this.planRooms.length ? Math.min(...this.planRooms.map((r) => r.andar)) : 0;
      const shown = planParaVista(this.planData, this.planView);
      faces = wallFaces(shown, andar);
      fixos = (shown.fixtures || []).filter((f) => andarDe(f) === andar && f.y < 1.2)
        .map((f) => ({ x: f.x + f.w / 2, z: f.z + f.d / 2, width: f.w, depth: f.d, height: f.h }));
    } else {
      faces = boundsFaces(this.roomBounds);
    }
    const others = [...this.furnitureItems.filter((f) => f.id !== selfId && f.mesh.visible && f.height > 0.03), ...fixos];
    return { faces, others };
  }

  /** Põe o móvel em (x, z), com o encaixe ligado, sem sair do ambiente. */
  _placeFurniture(item, x, z, rotY = item.rotY, ctx = null) {
    const next = { ...item, x, z, rotY };
    if (this.snapEnabled) Object.assign(next, snapPosition(next, ctx || this._snapContext(item.id)));
    const c = clampFurnitureToRoom(next, this.roomBounds);
    item.x = c.x;
    item.z = c.z;
    item.rotY = c.rotY;
    item.mesh.position.set(item.x, 0, item.z);
    item.mesh.rotation.y = item.rotY;
    item.boxHelper.update();
    this._updateCollisions();
  }

  _startFurnitureDrag(e) {
    const hit = this._pick(e);
    // Só arrasta o móvel já selecionado: nos outros, arrastar gira a vista.
    if (hit?.type !== 'furniture' || hit.id !== this.selectedFurnitureId) return;
    const item = this.furnitureItems.find((f) => f.id === hit.id);
    if (!item) return;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit.point.y);
    this.furnDrag = {
      item, plane, start: hit.point.clone(), orig: { x: item.x, z: item.z }, ctx: this._snapContext(item.id), moved: false, pointerId: e.pointerId,
    };
    this.controls.enabled = false;
  }

  _moveFurnitureDrag(e) {
    const d = this.furnDrag;
    if (!d || e.pointerId !== d.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) <= 6) return;
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pt = this.raycaster.ray.intersectPlane(d.plane, new THREE.Vector3());
    if (!pt) return;
    if (!d.moved) {
      d.moved = true;
      this.selectFurniture(d.item.id);
    }
    this._placeFurniture(d.item, d.orig.x + pt.x - d.start.x, d.orig.z + pt.z - d.start.z, d.item.rotY, d.ctx);
  }

  _endFurnitureDrag() {
    const d = this.furnDrag;
    if (!d) return false;
    this.furnDrag = null;
    this.controls.enabled = true;
    if (!d.moved) return false;
    this.cb.onSelectionChange?.(d.item);
    this._notifyStateChange();
    return true;
  }

  /** Desiste do arraste e devolve o móvel ao lugar. */
  _cancelFurnitureDrag() {
    const d = this.furnDrag;
    if (!d) return;
    this.furnDrag = null;
    this.controls.enabled = true;
    if (!d.moved) return;
    Object.assign(d.item, d.orig);
    d.item.mesh.position.set(d.item.x, 0, d.item.z);
    d.item.boxHelper.update();
    this._updateCollisions();
  }

  /** Troca o móvel por outro do catálogo, no mesmo lugar, com o mesmo giro e encostado igual na parede. */
  replaceFurniture(id, spec) {
    const old = this.furnitureItems.find((f) => f.id === id);
    if (!old) return null;
    const deParede = WALL_LIFT[old.kind] !== undefined && WALL_LIFT[spec.kind] !== undefined;
    const next = {
      ...spec, id, rotY: old.rotY, status: old.status, elevation: deParede ? old.elevation : undefined,
    };
    Object.assign(next, replaceKeepingWall(old, next, this._snapContext(id).faces));
    this.suppressStateChange = true;
    let item;
    try {
      this.removeFurniture(id);
      item = this.addFurnitureBox(next);
    } finally {
      this.suppressStateChange = false;
    }
    this._notifyStateChange();
    return item;
  }

  /** Contorno da face de parede ou do piso escolhido. */
  selectSurface(sel) {
    this.surfaceSel = sel;
    this._rebuildSurfaceSelection();
  }

  _rebuildSurfaceSelection() {
    for (const c of [...this.surfaceGroup.children]) {
      this.surfaceGroup.remove(c);
      this._disposeObject(c);
    }
    const sel = this.surfaceSel;
    const room = sel && this.planData ? planParaVista(this.planData, this.planView).rooms.find((r) => r.id === sel.roomId) : null;
    if (!room) return;
    let pts;
    if (sel.side === 'piso') {
      const { x, z, w, d } = room;
      pts = [[x, 0.02, z], [x + w, 0.02, z], [x + w, 0.02, z + d], [x, 0.02, z + d]];
    } else {
      const edge = roomEdges(room)[sel.side];
      const off = this.planData.wallT / 2 + 0.006;
      const H = room.externo ? 1 : this.planData.height;
      const p = (q, y) => [q.x + edge.normal.x * off, y, q.z + edge.normal.z * off];
      pts = [p(edge.a, 0.01), p(edge.b, 0.01), p(edge.b, H), p(edge.a, H)];
    }
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))),
      new THREE.LineBasicMaterial({ color: 0x3f7fb0, depthTest: false })
    );
    line.renderOrder = 8;
    this.surfaceGroup.position.y = floorY(this.planData, andarDe(room));
    this.surfaceGroup.add(line);
  }

  setGizmoMode(mode) {
    this.gizmoMode = mode;
    if (this.activeTool === 'furnish' && mode === 'scale') {
      this.transformControls.setMode('translate');
    } else {
      this.transformControls.setMode(mode);
    }
    this._configureGizmoAxes();
  }

  _configureGizmoAxes() {
    const mode = this.transformControls.getMode();
    if (this.selectedFurnitureId) {
      this.transformControls.showX = mode !== 'rotate';
      this.transformControls.showY = mode === 'rotate';
      this.transformControls.showZ = mode !== 'rotate';
    } else {
      this.transformControls.showX = true;
      this.transformControls.showY = true;
      this.transformControls.showZ = true;
    }
  }

  setSnapEnabled(enabled) {
    this.snapEnabled = Boolean(enabled);
  }

  setAutoCutaway(enabled) {
    this.autoCutaway = Boolean(enabled);
    if (!this.autoCutaway) {
      this._paredes(() => 'alta');
    }
  }

  /** Altura de cada parede: 'alta', 'baixa' (entre a câmera e a cena) ou 'corte' (vista de cima). */
  _paredes(escolher) {
    let mudou = false;
    for (const wg of this.wallGroups) {
      const modo = escolher(wg);
      if (wg.modo === modo) continue;
      mudou = true;
      wg.modo = modo;
      if (!wg.baixa) { wg.group.visible = modo !== 'baixa'; continue; } // Sala Exemplo: some inteira
      wg.group.visible = modo === 'alta';
      wg.baixa.visible = modo === 'baixa';
      wg.corte.visible = modo === 'corte';
    }
    if (!mudou) return;
    this.demoController?.contornar?.();
    this._pecasDeParede();
    this.invalidar();
  }

  /** Peça pendurada em parede abaixada sai da frente; na vista de cima, a que fica no alto vira tracejado. */
  _pecasDeParede() {
    for (const c of [...this.tracejados.children]) { this.tracejados.remove(c); this._disposeObject(c); }
    const cima = this.cameraMode === 'top' && Boolean(this.planData);
    const baixas = this.wallGroups.filter((wg) => wg.modo === 'baixa' && wg.face);
    const pts = [];
    for (const f of this.furnitureItems) {
      const base = f.elevation ?? WALL_LIFT[f.kind] ?? 0;
      const sel = f.id === this.selectedFurnitureId;
      const b = getOrientedFootprintBox(f);
      // De cima, peça alta é achatada até a altura do corte: não tomba para fora da parede com a perspectiva.
      const topo = base + f.height;
      f.mesh.scale.y = cima && base < ALTO && topo > CORTE ? CORTE / topo : 1;
      const pesada = /^(bancada-(banheiro|lavanderia)|impressora)/.test(f.kind); // bancada não some: sem ela o cômodo fica vazio
      const naBaixa = !pesada && (base > 0.42 || f.kind.startsWith('cortina')) && baixas.some(({ face }) => {
        // Só a parede das costas: peça que apenas encosta o lado na parede abaixada continua à vista.
        if (Math.abs(face.eixo === 'x' ? Math.sin(f.rotY) : Math.cos(f.rotY)) < 0.7) return false;
        const [m, t] = face.eixo === 'x' ? [b.effW, f.z] : [b.effD, f.x];
        return Math.abs(Math.abs(f[face.eixo] - face.pos) - m / 2) < 0.1 && t > face.de && t < face.ate;
      });
      f.tracejado = cima && base >= ALTO && !sel;
      const some = f.tracejado || (naBaixa && !sel);
      for (const c of f.mesh.children) c.visible = !some;
      if (!f.tracejado || !f.mesh.visible) continue;
      const c = Math.cos(f.rotY), s = Math.sin(f.rotY), w = f.width / 2, d = Math.max(f.depth, 0.04) / 2;
      const q = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => [f.x + x * c + z * s, f.z - x * s + z * c]);
      q.forEach(([x, z], i) => { const [x2, z2] = q[(i + 1) % 4]; pts.push(new THREE.Vector3(x, 1.4, z), new THREE.Vector3(x2, 1.4, z2)); });
    }
    if (!pts.length) return;
    const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0x5b6070, dashSize: 0.055, gapSize: 0.045, depthTest: false }));
    l.computeLineDistances();
    l.renderOrder = 4;
    l.raycast = () => {};
    this.tracejados.add(l);
  }

  setComparisonMode(mode) {
    this.comparisonMode = mode === 'before' ? 'before' : 'proposal';
    const isBefore = this.comparisonMode === 'before';

    const attached = this.transformControls.object;
    if (isBefore && attached?.userData?.furnitureId) {
      const sel = this.furnitureItems.find((f) => f.id === attached.userData.furnitureId);
      if (sel?.status === 'build') this.transformControls.detach();
    }

    for (const item of this.furnitureItems) {
      if (item.status === 'build') {
        item.mesh.visible = !isBefore;
        item.boxHelper.visible = !isBefore && (item.id === this.selectedFurnitureId || item.colliding);
      } else if (item.status === 'demolish') {
        item.mesh.visible = true;
        this._applyStatusVisual(item, isBefore);
      }
    }
    this._pecasDeParede();
    this._applyClipEffectsOnly();
    this.invalidar();
  }

  setEnvironmentMode(mode, plateau) {
    this.envMode = mode === 'site' ? 'site' : 'house';
    const isSite = this.envMode === 'site';
    this.modelo?.desligar();

    this.roomGroup.visible = !isSite && this.meshMode !== 'hidden';
    this.splatGroup.visible = !isSite && this.splatVisible;
    this._verMoveis();
    this.clipGroup.visible = !isSite;
    this.measureGroup.visible = !isSite;
    this.grid.visible = !isSite && this.gridVisible;
    this.siteGroup.visible = isSite;
    this.chao.visible = this.enche.visible = this.tracejados.visible = !isSite;
    this.scene.fog = null;
    this.renderer.toneMapping = isSite ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
    if (isSite) this.renderer.toneMappingExposure = 1.06;
    if (isSite && this.envRT) this.scene.environmentIntensity = 1;
    this.sunLight.color.set(isSite ? 0xfff5e4 : this.modoLuz.solCor);
    this.invalidar();

    if (isSite) {
      this.transformControls.detach();
      if (!this.siteController) {
        this._buildSite(plateau);
      } else if (plateau) {
        this.siteController.updatePlateau(plateau);
      }
      this._frameSite();
    } else {
      this.camera.far = 160;
      this.camera.updateProjectionMatrix();
      this.controls.maxDistance = 85;
      this.sunLight.shadow.camera.left = -8;
      this.sunLight.shadow.camera.right = 8;
      this.sunLight.shadow.camera.top = 8;
      this.sunLight.shadow.camera.bottom = -8;
      this.sunLight.shadow.camera.far = 45;
      solSuave(this.sunLight, { mapa: LEVE ? 1024 : 2048, borda: LEVE ? 2 : 4 });
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (this._sunArgs) this.updateSun(...this._sunArgs);
      this.setCameraMode(this.cameraMode);
    }
    this.controls.update();
    this._ligarModelo();
  }

  // ---------- MODELO FIEL DO TERRENO ----------
  modeloAtivo() {
    return Boolean(this.modelo?.ligado) && this.envMode === 'site';
  }

  /** Monta o modelo do pacote; cada etapa aparece assim que fica pronta. */
  async abrirModelo(modelo, local, obter, aoAvancar = () => {}) {
    this.fecharModelo();
    const m = new ModeloFiel({ renderer: this.renderer, camera: this.camera, controls: this.controls, canvas: this.canvas, teclas: this.keysPressed, leve: LEVE });
    this.modelo = m;
    m.definirCasa(this.casaDoTerreno || null);
    m.aoPassarPorta = () => this.aoPassarPorta?.();
    m.aoFalharCasa = (err) => this.aoFalharCasa?.(err);
    if (this._sol) m.definirSol(...this._sol);
    await m.carregar(modelo, local, obter, (etapa, etapas) => {
      this._ligarModelo();
      aoAvancar(etapa, etapas);
    });
  }

  fecharModelo() {
    if (!this.modelo) return;
    const ativo = this.modeloAtivo();
    this.modelo.desligar();
    this._ligarModelo(false);
    this.modelo.dispose();
    this.modelo = null;
    if (ativo) this._frameSite();
  }

  quererModelo(on) {
    this.modeloQuerido = Boolean(on);
    if (!on) this.modelo?.desligar();
    this._ligarModelo();
    if (!on && this.envMode === 'site') { this._frameSite(); this.controls.update(); }
  }

  /** Desenhos do paisagismo e platô por cima do modelo. */
  mostrarDesenhos(on) {
    this.modeloDesenhos = Boolean(on);
    this.modelo?.sujar();
  }

  /** Põe o modelo no lugar do terreno simples (ou o contrário). Medidas e desenhos vão junto. */
  _ligarModelo(querer = true) {
    const m = this.modelo;
    if (!m) return;
    const on = Boolean(querer && this.modeloQuerido && this.envMode === 'site' && m.etapa);
    const mudou = on !== m.ligado;
    if (on && mudou) {
      m.ligar();
      m.enquadrar(this.cameraMode);
    }
    (on ? m.scene : this.scene).add(this.siteGroup);
    if (this.labelsEl) this.labelsEl.style.visibility = on ? 'hidden' : '';
    if (!on) this._mostrarTerreno(true, true);
    this.aoMudarModelo?.();
  }

  _mostrarTerreno(terreno, desenhos) {
    const raiz = this.siteController?.root;
    for (const g of this.siteGroup.children) if (g !== raiz && g !== this._siteMeasure) g.visible = desenhos;
    for (const g of raiz?.children || []) {
      if (g.name === 'plato') g.visible = false; // platô escondido (o dono não usa)
      else if (!terreno) { g.userData.antes ??= g.visible; g.visible = false; } else if (g.userData.antes !== undefined) { g.visible = g.userData.antes; delete g.userData.antes; }
    }
  }

  /** Troca o terreno de exemplo pelo pacote do sítio (ou volta ao exemplo com pack = null). */
  setSitePack(pack, extras = {}, plateau = null) {
    this.sitePack = pack;
    this.siteExtras = extras;
    this.casaDoTerreno = extras.casa || null;
    this.modelo?.definirCasa(this.casaDoTerreno);
    if (this.siteController) {
      this.siteGroup.remove(this.siteController.root);
      this.siteController.dispose?.();
      this.siteController = null;
    }
    if (this.envMode === 'site') {
      this._buildSite(plateau || { x: 0, z: 0, w: 12, d: 10, elevation: 3.5 });
      if (!this.modeloAtivo() || !this.modelo.andando) this._frameSite(); // quem está andando fica onde está
      this.controls.update();
    }
  }

  _buildSite(plateau) {
    this.siteController = buildSiteTerrain(plateau, this.sitePack || null, this.siteExtras || {});
    this.siteGroup.add(this.siteController.root);
    this.onSiteBuilt?.(this.siteController);
  }

  _frameSite() {
    if (this.modeloAtivo()) { this.modelo.enquadrar(this.cameraMode); this.aoMudarModelo?.(); return; }
    const b = this.siteController?.bounds;
    const span = b ? Math.max(b.maxX - b.minX, b.maxZ - b.minZ) : 60;
    const r = Math.max(30, span * 0.55);
    const top = b ? Math.max(3, (b.maxH || 0) * 0.5) : 3;
    if (this.cameraMode === 'top') this.camera.position.set(0, top + span * 1.25, 0.01);
    else this.camera.position.set(r * 0.9, r * 0.75 + top, r);
    this.camera.far = Math.max(this.camera.far, span * 6);
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, top, 0);
    this.controls.maxDistance = Math.max(85, span * 2.2);
    const half = Math.max(30, span / 2);
    this.sunLight.shadow.camera.left = -half;
    this.sunLight.shadow.camera.right = half;
    this.sunLight.shadow.camera.top = half;
    this.sunLight.shadow.camera.bottom = -half;
    // Sol longe o bastante para a sombra cobrir o terreno todo; mapa maior para as árvores não virarem borrão.
    this._siteSunDist = Math.max(36, span * 0.8);
    this.sunLight.shadow.camera.far = this._siteSunDist * 2.5 + (b ? b.maxH - b.minH : 0);
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.radius = 1.5;
    if (this.sunLight.shadow.mapSize.x !== 2048) {
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.scene.fog = this.siteController?.fog || null;
    if (this._sunArgs) this.updateSun(...this._sunArgs);
  }

  /** Ponto do terreno sob o ponteiro (coordenadas locais), ou null. */
  terrainPointFromEvent(e) {
    if (!this.siteController) return null;
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const noModelo = this.modeloAtivo() ? this.modelo.pontoNoChao(this.raycaster) : null;
    if (noModelo) return noModelo.clone();
    const hit = this.raycaster.intersectObject(this.siteController.terrainMesh, false)[0];
    return hit ? hit.point.clone() : null;
  }

  /** Marca pontos e a linha da medição no terreno; pts vazio limpa. */
  setSiteMeasure(pts) {
    if (!this._siteMeasure) {
      this._siteMeasure = new THREE.Group();
      this.siteGroup.add(this._siteMeasure);
    }
    const g = this._siteMeasure;
    while (g.children.length) {
      const c = g.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    if (!pts?.length || !this.siteController) return;
    const hf = (x, z) => (this.modeloAtivo() ? this.modelo.alturaNoTerreno(x, z) : null) ?? this.siteController.heightFn(x, z);
    for (const p of pts) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd9534f }));
      m.position.set(p.x, hf(p.x, p.z) + 0.35, p.z);
      g.add(m);
    }
    if (pts.length === 2) {
      const [a, b] = pts;
      const line = [];
      const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
      for (let i = 0; i <= n; i++) {
        const x = a.x + ((b.x - a.x) * i) / n;
        const z = a.z + ((b.z - a.z) * i) / n;
        line.push(new THREE.Vector3(x, hf(x, z) + 0.3, z));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineBasicMaterial({ color: 0xd9534f })));
    }
  }

  updateSitePlateau(plateau) {
    if (this.siteController) {
      this.siteController.updatePlateau(plateau);
    }
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(rect?.height || window.innerHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.refino?.reiniciar();
    this.modelo?.sujar();
  }

  setTheme(isDark) {
    this._isDarkTheme = Boolean(isDark);
    this.scene.background = new THREE.Color(isDark ? 0x0e1318 : (LIGHT_MODES[this.lightMode] || LIGHT_MODES.dia).bg);
    this.grid.material.color?.setHex(isDark ? 0x2b3947 : 0xcbd5df);
    this.invalidar();
  }

  setGridVisible(visible) {
    this.gridVisible = Boolean(visible);
    if (this.envMode === 'house') this.grid.visible = this.gridVisible;
  }

  setSplatVisible(visible) {
    this.splatVisible = Boolean(visible);
    if (this.envMode === 'house') this.splatGroup.visible = this.splatVisible;
    this._verMoveis();
  }

  /** Com o scan da planta à mostra (paredes ocultas ou transparentes), os móveis da planta saem da frente. */
  _verMoveis() {
    const tapariam = Boolean(this.splatPlanId) && this.splatVisible && (this.meshMode === 'hidden' || this.meshMode === 'ghost');
    this.furnitureGroup.visible = this.envMode !== 'site' && !tapariam;
    if (tapariam) this.transformControls.detach();
  }

  setMeshMode(mode) {
    this.meshMode = mode;
    if (this.envMode === 'house') this.roomGroup.visible = mode !== 'hidden';
    this._verMoveis();
    const ghost = mode === 'ghost';
    this.roomGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.material || obj.userData.contorno) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m.wireframe = mode === 'wire';
        if (m.userData.origOpacity === undefined) {
          m.userData.origOpacity = m.opacity;
          m.userData.origTransparent = m.transparent;
          m.userData.origDepthWrite = m.depthWrite;
        }
        m.transparent = ghost ? true : m.userData.origTransparent;
        m.opacity = ghost ? Math.min(m.userData.origOpacity, 0.22) : m.userData.origOpacity;
        m.depthWrite = ghost ? false : m.userData.origDepthWrite;
        m.needsUpdate = true;
      });
    });
    this.invalidar();
  }

  clearPlanSplat() {
    if (this.splatPlanId) this._clearSplat();
  }

  /** Encaixe do scan na planta: deslocamento (m), giro (graus) e escala. */
  setSplatTransform(t = {}) {
    const cur = this.splatTransform || { x: 0, y: 0, z: 0, rot: 0, scale: 1 };
    const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    this.splatTransform = {
      x: n(t.x, cur.x),
      y: n(t.y, cur.y),
      z: n(t.z, cur.z),
      rot: n(t.rot, cur.rot),
      scale: Math.min(100, Math.max(0.01, n(t.scale, cur.scale))),
      // auto: veio do scan.json; sem ele é ajuste do usuário e vale para a planta anotada.
      auto: Boolean(t.auto),
      planta: t.planta !== undefined ? t.planta : this.splatPlanId || null,
    };
    const st = this.splatTransform;
    this.splatGroup.position.set(st.x, st.y, st.z);
    this.splatGroup.rotation.set(0, THREE.MathUtils.degToRad(st.rot), 0);
    this.splatGroup.scale.setScalar(st.scale);
    return st;
  }

  setRoomFinishes(wallId, floorId) {
    this.demoController?.applyFinishes?.(wallId, floorId);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (this.ceilings) this.ceilings.visible = mode === 'walk';
    this._mostrarLuminarias();
    ajustarContorno({ noite: this.lightMode === 'noite', vista: mode });
    this.obra(mode === 'walk');
    this._telhado();
    if (this.envMode !== 'site') this._applyLightLevels();
    if (mode === 'walk') this._paredes(() => 'alta');
    this._pecasDeParede();
    this.invalidar();
    if (this.envMode === 'site') {
      this._frameSite();
      this.controls.update();
      return;
    }
    const fit = this._sceneFit();
    if (mode === 'top') {
      this.camera.position.set(fit.cx, fit.topY, fit.cz + 0.01);
      this.controls.target.set(fit.cx, fit.y, fit.cz);
      this.controls.maxPolarAngle = Math.PI * 0.495;
    } else if (mode === 'walk') {
      this.camera.position.set(fit.walk.eye.x, fit.y + 1.65, fit.walk.eye.z);
      this.controls.target.set(fit.walk.look.x, fit.y + 1.55, fit.walk.look.z);
      this.controls.maxPolarAngle = Math.PI * 0.85;
    } else {
      // Planta de vários cômodos: vista mais alta e de lado, para as paredes não esconderem os móveis.
      const foco = fit.y === 0 && this.planData?.foco;
      if (foco) {
        this._enquadrarFoco(foco);
        if (this.splatPlanId) this._applyClipEffectsOnly();
        return;
      }
      if (this.planData) this.camera.position.set(fit.cx + fit.size * 0.85, fit.y + fit.size * 1.05, fit.cz + fit.size * 0.3);
      else this.camera.position.set(fit.cx + fit.size * 0.885, fit.size * 0.73, fit.cz + fit.size);
      this.controls.target.set(fit.cx, fit.y + 0.85, fit.cz);
      this.controls.maxPolarAngle = Math.PI * 0.495;
    }
    this.controls.update();
    if (this.splatPlanId) this._applyClipEffectsOnly();
  }

  /** Vista inicial no cômodo principal, deslocada para a parte da tela que o painel não cobre. */
  _enquadrarFoco({ x, z }) {
    const largo = this.camera.aspect > 1;
    const k = largo ? 1.05 : 1.75;
    this.controls.target.set(x, 0.7, z);
    this.camera.position.set(x + 5.9 * k, 0.7 + 5.9 * k, z + 4.5 * k);
    this.camera.lookAt(this.controls.target);
    const desvio = new THREE.Vector3(largo ? 1.1 : 0, largo ? 0 : -2.4, 0).applyQuaternion(this.camera.quaternion);
    this.camera.position.add(desvio);
    this.controls.target.add(desvio);
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.update();
  }

  getCameraPose() {
    return {
      pos: this.camera.position.toArray().map((n) => Number(n.toFixed(2))),
      target: this.controls.target.toArray().map((n) => Number(n.toFixed(2))),
    };
  }

  goToCameraPose(pose) {
    if (!pose?.pos || !pose?.target) return;
    this.camera.position.fromArray(pose.pos);
    this.controls.target.fromArray(pose.target);
    this.controls.update();
  }

  captureScreenshot() {
    if (this.modeloAtivo()) {
      this.modelo.terminar();
      return this.canvas.toDataURL('image/png');
    }
    if (this._podeRefinar() && this.refino.pronto) this.refino.apresentar();
    else this._desenhar();
    return this.canvas.toDataURL('image/png');
  }

  setTool(tool) {
    this.activeTool = tool;
    this.planSelGroup.visible = tool === 'plan';
    this.cancelPendingMeasure();
    if (tool !== 'furnish' && tool !== 'clip') {
      this.transformControls.detach();
    } else if (tool === 'furnish' && this.selectedFurnitureId) {
      this.selectFurniture(this.selectedFurnitureId);
    } else if (tool === 'clip' && this.selectedClipId) {
      this.selectClipBox(this.selectedClipId);
    }
  }

  loadDemoRoom(opts = {}) {
    this._clearRoomMeshes();
    this._clearSplat();

    if (opts.clearAll) {
      this.measurements = [];
      this.cancelPendingMeasure();
      this._rebuildMeasureVisuals();
      this.clipBoxes = [];
      while (this.furnitureItems.length > 0) {
        this.removeFurniture(this.furnitureItems[0].id);
      }
    }

    this.planData = null;
    this.planRooms = [];
    this.selectSurface(null);
    const demo = buildDemoRoom(opts.wallFinish, opts.floorFinish);
    this.demoController = demo;
    this.roomGroup.add(demo.root);
    this.roomBounds = demo.bounds;
    this.roomMeta = demo.meta;
    this.doorSwing = demo.doorSwing;
    this.wallGroups = demo.wallGroups;
    this.rayTargets = demo.structuralMeshes;
    this.demoClippables = demo.clippableMeshes;
    this.setMeshMode(this.meshMode);
    this.setCameraMode('orbit');
    this._rebuildClipVisuals();
    this._applyClipEffectsOnly();
    if (opts.clearAll) this._notifyStateChange();
    return demo.meta;
  }

  /** Enquadramento da câmera a partir dos limites do ambiente (Sala Exemplo mantém os valores antigos). */
  _sceneFit() {
    const b = this.roomBounds;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const size = Math.max(5.2, b.maxX - b.minX, b.maxZ - b.minZ);
    // Só o andar de cima na tela: a câmera sobe junto e o passeio começa no maior cômodo de lá.
    const y = this.planRooms.length ? Math.min(...this.planRooms.map((r) => r.y || 0)) : 0;
    const spawn = y > 0 ? null : this.roomMeta?.spawn;
    const look = spawn ? { x: spawn.x, z: spawn.z - 1.3 } : { x: cx, z: cz + 0.2 };
    const walk = walkStart(this.planRooms.filter((r) => (r.y || 0) === y), spawn)
      || { eye: { x: look.x, z: look.z + 1.3 }, look };
    return {
      cx,
      cz,
      y,
      size,
      topY: y + Math.max(7.8, size * 1.5),
      walk,
    };
  }

  /** Carrega uma planta de vários cômodos (ver floorplan.js). */
  loadPlan(plan, opts = {}) {
    this._clearRoomMeshes();
    // O scan da planta (nuvem) sobrevive à reconstrução da mesma planta.
    if (!this.splatPlanId || this.splatPlanId !== plan.id) this._clearSplat();
    if (opts.clearAll) {
      this.measurements = [];
      this.cancelPendingMeasure();
      this._rebuildMeasureVisuals();
      this.clipBoxes = [];
      while (this.furnitureItems.length > 0) {
        this.removeFurniture(this.furnitureItems[0].id);
      }
    }
    const keepSel = this.planSelectedId;
    if (opts.view) this.planView = { ...this.planView, ...opts.view };
    const shown = planParaVista(plan, this.planView);
    const built = buildPlan(shown);
    // Cores trocadas na tela valem para a planta base (é ela que salva e sobe para a nuvem).
    const base = new Map(plan.rooms.map((r) => [r.id, r]));
    const applyShown = built.applyFinishes;
    const setShown = built.setRoomFinish;
    built.applyFinishes = (wallId, floorId) => {
      applyShown(wallId, floorId);
      for (const r of plan.rooms) {
        if (wallId) r.wall = wallId;
        if (floorId) r.floor = floorId;
      }
    };
    built.setRoomFinish = (roomId, finish = {}) => {
      setShown(roomId, finish);
      const r = base.get(roomId);
      if (r && finish.wall) r.wall = finish.wall;
      if (r && finish.floor) r.floor = finish.floor;
    };
    this.demoController = built;
    this.planData = plan;
    this.planSelectedId = plan.rooms.some((r) => r.id === keepSel) ? keepSel : null;
    this.planRooms = built.rooms;
    this.roomGroup.add(built.root);
    this.planLights = buildPlanLights(shown);
    this.ceilings = buildCeilings(shown);
    built.root.add(this.planLights.group, this.ceilings);
    this.roomBounds = built.bounds;
    this.roomMeta = built.meta;
    this.doorSwing = null;
    this.sunCenter.set(built.meta.center.x, 0, built.meta.center.z);
    this.wallGroups = built.wallGroups;
    this.muros = [];
    built.root.traverse((o) => { if (o.isMesh && !o.userData.contorno && (o.userData.isWall || o.userData.obra || o.userData.tampa || this.ceilings === o.parent)) this.muros.push(o); });
    this.obra(this.cameraMode === 'walk');
    this._ambientar(built.root);
    this.rayTargets = built.structuralMeshes;
    this.demoClippables = [];
    this.setMeshMode(this.meshMode);
    if (!opts.keepCamera) this.setCameraMode(this.cameraMode === 'walk' ? 'walk' : this.cameraMode === 'top' ? 'top' : 'orbit');
    this._rebuildClipVisuals();
    this._applyClipEffectsOnly();
    this._rebuildPlanSelection();
    this._rebuildSurfaceSelection();
    this._mostrarLuminarias();
    this.ceilings.visible = this.cameraMode === 'walk';
    this._telhado();
    this.setLightingMode(this.lightMode);
    if (this._sunArgs) this.updateSun(...this._sunArgs);
    this._pecasDeParede();
    this.invalidar();
    if (opts.clearAll) this._notifyStateChange();
    return built.meta;
  }

  /** Telhado: sempre no Passeio, nunca na vista de cima; na Órbita conforme o botão e com a casa inteira à vista. */
  _telhado() {
    const grupos = this.demoController?.telhados;
    const inteira = !['terreo', 'superior'].includes(this.planView?.andar);
    const ver = Boolean(grupos) && (this.cameraMode === 'walk' || (this.cameraMode === 'orbit' && this.mostrarTelhado && inteira));
    for (const g of grupos || []) g.visible = ver;
    this.telhadoVisivel = ver;
    this.invalidar();
  }

  setTelhado(on) {
    this.mostrarTelhado = Boolean(on);
    this._telhado();
    this._updateAutoCutaway();
  }

  /** Troca o andar/cenário mostrado ({ andar, cenario, diferenca }) sem mexer na planta. */
  setPlanView(view = {}) {
    this.planView = { ...this.planView, ...view };
    if (!this.planData) return;
    const antes = this._sceneFit().y;
    this.loadPlan(this.planData, { keepCamera: true });
    // Trocar entre o térreo e o andar de cima muda a altura do piso: sem isso o passeio fica embaixo da laje.
    if (this.envMode !== 'site' && this._sceneFit().y !== antes) this.setCameraMode(this.cameraMode);
  }

  // ---------- EDIÇÃO DA PLANTA NA TELA ----------
  _planRoom(id) {
    return this.planData?.rooms.find((r) => r.id === id) || null;
  }

  selectPlanRoom(id) {
    this.planSelectedId = this._planRoom(id) ? id : null;
    this._rebuildPlanSelection();
    this.cb.onPlanSelect?.(this.planSelectedId);
  }

  _groundPoint(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.dragPlane, pt) ? pt : null;
  }

  _raycastPlan(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.planSelGroup.visible) {
      const handles = this.planSelGroup.children.filter((c) => c.userData.planHandle);
      const h = this.raycaster.intersectObjects(handles, false)[0];
      if (h) return { type: 'handle', side: h.object.userData.planHandle };
    }
    const floors = this.rayTargets.filter((m) => m.userData?.isFloor && m.userData.roomId);
    const f = this.raycaster.intersectObjects(floors, false)[0];
    return f ? { type: 'room', id: f.object.userData.roomId } : null;
  }

  _rebuildPlanSelection(rect = null) {
    while (this.planSelGroup.children.length > 0) {
      const c = this.planSelGroup.children.pop();
      c.geometry?.dispose?.();
      c.material?.dispose?.();
    }
    const room = this._planRoom(this.planSelectedId);
    if (!room) return;
    this.planSelGroup.position.y = floorY(this.planData, andarDe(room));
    const r = rect || room;
    const y = 0.03;
    const accent = 0x3f7fb0;
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(r.w, r.d),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.16, depthWrite: false })
    );
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(r.x + r.w / 2, y, r.z + r.d / 2);
    fill.renderOrder = 5;
    const pts = [
      [r.x, r.z], [r.x + r.w, r.z], [r.x + r.w, r.z + r.d], [r.x, r.z + r.d],
    ].map(([x, z]) => new THREE.Vector3(x, y + 0.01, z));
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: accent, depthTest: false })
    );
    outline.renderOrder = 6;
    this.planSelGroup.add(fill, outline);
    const size = Math.max(0.18, Math.min(0.32, Math.max(r.w, r.d) * 0.06));
    const handleSpots = {
      n: [r.x + r.w / 2, r.z],
      s: [r.x + r.w / 2, r.z + r.d],
      w: [r.x, r.z + r.d / 2],
      e: [r.x + r.w, r.z + r.d / 2],
    };
    for (const [side, [hx, hz]] of Object.entries(handleSpots)) {
      const h = new THREE.Mesh(
        new THREE.CylinderGeometry(size / 2, size / 2, 0.06, 20),
        new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })
      );
      h.position.set(hx, 0.08, hz);
      h.renderOrder = 7;
      h.userData.planHandle = side;
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(size / 2 + 0.03, size / 2 + 0.03, 0.04, 20),
        new THREE.MeshBasicMaterial({ color: accent, depthTest: false })
      );
      ring.position.set(hx, 0.07, hz);
      ring.renderOrder = 6;
      this.planSelGroup.add(ring, h);
    }
  }

  /** Leva junto os móveis que estavam dentro do cômodo movido. */
  moveFurnitureInRect(rect, dx, dz) {
    for (const item of this.furnitureItems) {
      if (item.x > rect.x && item.x < rect.x + rect.w && item.z > rect.z && item.z < rect.z + rect.d) {
        item.x = Number((item.x + dx).toFixed(3));
        item.z = Number((item.z + dz).toFixed(3));
        item.mesh.position.set(item.x, 0, item.z);
        item.boxHelper?.update?.();
      }
    }
    this._updateCollisions();
  }

  setPlanRoomFinish(roomId, finish) {
    this.demoController?.setRoomFinish?.(roomId, finish);
  }

  _notifyStateChange() {
    if (!this.suppressStateChange) this.cb.onStateChange?.();
  }

  async loadLocalFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return { loaded: [] };

    const loaded = [];
    let meta = null;

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'json' && file.name.toLowerCase().includes('meta')) {
        meta = JSON.parse(await file.text());
        loaded.push(file.name);
      }
    }

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (SPLAT_EXTS.has(ext)) {
        await this._loadSplatFile(file);
        loaded.push(file.name);
      } else if (ext === 'glb' || ext === 'gltf') {
        await this._loadRoomGlb(file);
        loaded.push(file.name);
      }
    }

    if (meta && typeof meta.scale === 'number' && meta.scale > 0) {
      this.setSplatTransform({ scale: meta.scale });
      if (this.loadedMeshRoot) this.loadedMeshRoot.scale.setScalar(meta.scale);
    }

    return { loaded, meta };
  }

  async _ensureSpark() {
    if (this.sparkModule) return this.sparkModule;
    this.sparkModule = await import('@sparkjsdev/spark');
    if (this.sparkModule.SparkRenderer && !this.sparkRenderer) {
      this.sparkRenderer = new this.sparkModule.SparkRenderer({ renderer: this.renderer });
      this.scene.add(this.sparkRenderer);
    }
    return this.sparkModule;
  }

  async _loadSplatFile(file) {
    await this._ensureSpark();
    this._clearSplat();
    this.splatMesh = await this._readSplat(file);
    this.splatGroup.add(this.splatMesh);
    this._applyClipEffectsOnly();
  }

  async _readSplat(file) {
    const { SplatMesh } = await this._ensureSpark();
    const url = URL.createObjectURL(file);
    try {
      const splat = new SplatMesh({ url });
      if (splat.initialized) await splat.initialized;
      return splat;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /**
   * Scan da planta vindo da nuvem. Só entra se a planta ainda for a mesma quando terminar de ler;
   * na primeira vez mostra só o scan, na troca de versão mantém a escolha do usuário.
   */
  async loadPlanSplat(file, planId, chave, valendo) {
    const splat = await this._readSplat(file);
    if (this.planData?.id !== planId || !valendo()) {
      this._disposeObject(splat);
      return false;
    }
    const troca = Boolean(this.splatPlanId);
    if (troca) {
      this._clearSparkEdits();
      this.splatGroup.remove(this.splatMesh);
      this._disposeObject(this.splatMesh);
    } else {
      this._clearSplat();
      this.antesDoScan = { malha: this.meshMode, visivel: this.splatVisible };
    }
    this.splatMesh = splat;
    this.splatGroup.add(splat);
    this.splatPlanId = planId;
    this.splatChave = chave;
    if (!troca) {
      this.setSplatVisible(true);
      this.setMeshMode('hidden');
    }
    this._applyClipEffectsOnly();
    return true;
  }

  async _loadRoomGlb(file) {
    const url = URL.createObjectURL(file);
    try {
      const gltf = await this.gltfLoader.loadAsync(url);
      this._clearRoomMeshes();
      const root = gltf.scene;
      const meshes = [];
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          meshes.push(obj);
        }
      });
      this.roomGroup.add(root);
      this.loadedMeshRoot = root;
      this.rayTargets = meshes;
      this.wallGroups = [];
      this.doorSwing = null;

      const box = new THREE.Box3().setFromObject(root);
      if (!box.isEmpty()) {
        this.roomBounds = {
          minX: box.min.x,
          maxX: box.max.x,
          minY: box.min.y,
          maxY: box.max.y,
          minZ: box.min.z,
          maxZ: box.max.z,
        };
        const size = box.getSize(new THREE.Vector3());
        this.roomMeta = {
          name: file.name,
          width: Number(size.x.toFixed(2)),
          depth: Number(size.z.toFixed(2)),
          height: Number(size.y.toFixed(2)),
        };
        const center = box.getCenter(new THREE.Vector3());
        this.controls.target.copy(center);
        this.controls.update();
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async addGlbFurniture(file) {
    const url = URL.createObjectURL(file);
    try {
      const gltf = await this.gltfLoader.loadAsync(url);
      const group = gltf.scene;
      const box = new THREE.Box3().setFromObject(group);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      group.position.set(-center.x, -box.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(group);
      return this._registerFurnitureMesh(wrapper, {
        name: file.name.replace(/\.(glb|gltf)$/i, ''),
        kind: 'glb',
        width: Math.max(0.2, Number(size.x.toFixed(2))),
        depth: Math.max(0.2, Number(size.z.toFixed(2))),
        height: Math.max(0.2, Number(size.y.toFixed(2))),
        x: 0,
        y: 0,
        z: 0,
        rotY: 0,
        color: '#9ab0c4',
        status: 'build',
        isCustomGlb: true,
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  _clearRoomMeshes() {
    this.demoClippables = [];
    this.rayTargets = [];
    this.wallGroups = [];
    this.demoController = null;
    this.planData = null;
    this.planRooms = [];
    this.planDrag = null;
    this.planSelectedId = null;
    this.planSelGroup?.clear();
    for (const c of this.surfaceGroup?.children || []) this._disposeObject(c);
    this.surfaceGroup?.clear();
    this.planLights = null;
    this.ceilings = null;
    this.sunCenter?.set(0, 0, 0);
    this.loadedMeshRoot = null;
    while (this.roomGroup.children.length > 0) {
      const child = this.roomGroup.children.pop();
      this._disposeObject(child);
    }
  }

  _clearSplat() {
    this._clearSparkEdits();
    if (this.splatMesh) {
      this.splatGroup.remove(this.splatMesh);
      this._disposeObject(this.splatMesh);
      this.splatMesh = null;
    }
    if (this.splatPlanId) {
      this.splatPlanId = null;
      this.splatChave = null;
      this.setSplatVisible(this.antesDoScan.visivel);
      this.setMeshMode(this.antesDoScan.malha);
    }
    // O encaixe do scan.json não passa para o próximo scan.
    if (this.splatTransform?.auto) {
      this.splatTransform = null;
      this.splatGroup.position.set(0, 0, 0);
      this.splatGroup.rotation.set(0, 0, 0);
      this.splatGroup.scale.setScalar(1);
    }
  }

  _clearSparkEdits() {
    for (const edit of this.sparkEdits) {
      this.splatGroup.remove(edit);
      this._disposeObject(edit);
    }
    this.sparkEdits = [];
  }

  _disposeObject(obj) {
    if (!obj) return;
    obj.traverse((node) => {
      if (node.geometry?.dispose) node.geometry.dispose();
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => {
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) {
            const tex = m[key];
            if (tex && !tex.userData?.isCached) tex.dispose?.();
          }
          if (!m.userData?.compartilhado) m.dispose?.();
        });
      }
      if (node.dispose) node.dispose();
    });
  }

  // ---------- MEDIÇÃO ----------
  _updatePointer(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastSurface(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const targets = this.roomGroup.visible
      ? [...this.rayTargets, ...this.demoClippables.filter((m) => m.visible)]
      : [];
    // Medir em cima do scan (splat), quando o Spark souber responder ao raio.
    if (this.splatMesh && this.splatGroup.visible) {
      try {
        const sh = this.raycaster.intersectObject(this.splatMesh, false);
        if (sh.length > 0) return sh[0].point.clone();
      } catch {
        // versão do Spark sem raio no splat: segue para as paredes
      }
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) return hits[0].point.clone();

    const pt = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(this.dragPlane, pt) ? pt : null;
  }

  _handleMeasureClick(pt) {
    this.pendingMeasurePoints.push(pt);
    if (this.activeTool === 'measure-line' && this.pendingMeasurePoints.length === 2) {
      const [a, b] = this.pendingMeasurePoints;
      const value = distance3D(a, b);
      this.addMeasurement({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        type: 'line',
        points: [
          { x: a.x, y: a.y, z: a.z },
          { x: b.x, y: b.y, z: b.z },
        ],
        value,
      });
      this.cancelPendingMeasure();
      this._notifyStateChange();
    } else if (this.activeTool === 'measure-area') {
      this._updateMeasurePreview(pt);
      this.cb.onMeasureProgress?.(this.pendingMeasurePoints.length);
    }
  }

  finishAreaMeasurement() {
    if (this.pendingMeasurePoints.length < 3) return null;
    const pts = this.pendingMeasurePoints.map((p) => ({ x: p.x, y: p.y, z: p.z }));
    const value = polygonArea3D(pts);
    const m = this.addMeasurement({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type: 'area',
      points: pts,
      value,
    });
    this.cancelPendingMeasure();
    this._notifyStateChange();
    return m;
  }

  cancelPendingMeasure() {
    this.pendingMeasurePoints = [];
    if (this.previewMeasureLine) {
      this.measureGroup.remove(this.previewMeasureLine);
      this._disposeObject(this.previewMeasureLine);
      this.previewMeasureLine = null;
    }
    this.cb.onMeasureProgress?.(0);
  }

  _updateMeasurePreview(cursorPt) {
    if (this.previewMeasureLine) {
      this.measureGroup.remove(this.previewMeasureLine);
      this._disposeObject(this.previewMeasureLine);
      this.previewMeasureLine = null;
    }
    const pts = [...this.pendingMeasurePoints, cursorPt];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x2c6b9e });
    this.previewMeasureLine = new THREE.Line(geo, mat);
    this.measureGroup.add(this.previewMeasureLine);
  }

  addMeasurement(m) {
    this.measurements.push(m);
    this._rebuildMeasureVisuals();
    return m;
  }

  removeMeasurement(id) {
    const idx = this.measurements.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const [removed] = this.measurements.splice(idx, 1);
    this._rebuildMeasureVisuals();
    this._notifyStateChange();
    return removed;
  }

  clearMeasurements() {
    const prev = [...this.measurements];
    this.measurements = [];
    this.cancelPendingMeasure();
    this._rebuildMeasureVisuals();
    this._notifyStateChange();
    return prev;
  }

  _rebuildMeasureVisuals() {
    while (this.measureGroup.children.length > 0) {
      const child = this.measureGroup.children.pop();
      this._disposeObject(child);
    }
    for (const m of this.measurements) {
      const pts = m.points.map((p) => new THREE.Vector3(p.x, p.y + 0.015, p.z));
      if (m.type === 'area' && pts.length >= 3) {
        pts.push(pts[0].clone());
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: m.type === 'area' ? 0x4f8a6e : 0x2c6b9e,
      });
      this.measureGroup.add(new THREE.Line(geo, mat));

      const dotGeo = new THREE.SphereGeometry(0.035, 12, 12);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0x2c6b9e });
      for (const p of m.points) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.set(p.x, p.y + 0.015, p.z);
        this.measureGroup.add(dot);
      }
    }
  }

  // ---------- RECORTAR 3D ----------
  addClipBox(box = {}) {
    const item = {
      id: box.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
      name: box.name || `Recorte ${this.clipBoxes.length + 1}`,
      x: Number(box.x ?? -1.9),
      y: Number(box.y ?? 0.45),
      z: Number(box.z ?? 0.0),
      w: Number(box.w ?? 1.25),
      h: Number(box.h ?? 0.95),
      d: Number(box.d ?? 2.25),
      active: box.active ?? true,
    };
    this.clipBoxes.push(item);
    this._rebuildClipVisuals();
    this._applyClipEffectsOnly();
    this.selectClipBox(item.id);
    this._notifyStateChange();
    return item;
  }

  updateClipBox(id, patch, silentPanel = false) {
    const box = this.clipBoxes.find((b) => b.id === id);
    if (!box) return;
    Object.assign(box, patch);
    const mesh = this.clipMeshes.get(id);
    if (mesh) {
      mesh.position.set(box.x, box.y, box.z);
      mesh.scale.set(box.w, box.h, box.d);
      mesh.visible = box.active;
    }
    this._applyClipEffectsOnly();
    if (!silentPanel) this._notifyStateChange();
    else this.cb.onSaveOnly?.();
  }

  selectClipBox(id) {
    this.selectedClipId = id;
    if (this.activeTool === 'clip' && id) {
      const mesh = this.clipMeshes.get(id);
      if (mesh) {
        this.selectedFurnitureId = null;
        this.transformControls.attach(mesh);
        this.transformControls.setMode(this.gizmoMode === 'scale' ? 'scale' : 'translate');
        this._configureGizmoAxes();
      }
    }
  }

  removeClipBox(id) {
    const idx = this.clipBoxes.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    const [removed] = this.clipBoxes.splice(idx, 1);
    if (this.selectedClipId === id) {
      this.selectedClipId = null;
      this.transformControls.detach();
    }
    this._rebuildClipVisuals();
    this._applyClipEffectsOnly();
    this._notifyStateChange();
    return removed;
  }

  _raycastClipBox(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = Array.from(this.clipMeshes.values()).filter((m) => m.visible);
    const hits = this.raycaster.intersectObjects(meshes, false);
    return hits.length > 0 ? hits[0].object : null;
  }

  _rebuildClipVisuals() {
    if (this.transformControls.object?.userData?.clipId) {
      this.transformControls.detach();
    }
    this.clipMeshes.clear();
    while (this.clipGroup.children.length > 0) {
      const child = this.clipGroup.children.pop();
      this._disposeObject(child);
    }

    for (const b of this.clipBoxes) {
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const mat = new THREE.MeshBasicMaterial({
        color: 0xc4727e,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.scale.set(b.w, b.h, b.d);
      mesh.visible = b.active;
      mesh.userData.clipId = b.id;

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xc4727e })
      );
      mesh.add(edges);
      this.clipGroup.add(mesh);
      this.clipMeshes.set(b.id, mesh);
    }
  }

  /** Vistas de cima do scan da planta: só o que está dentro da casa e abaixo do teto, como uma maquete. */
  _caixaMaquete() {
    const b = this.roomBounds;
    const { cx, cz, y } = this._sceneFit();
    const piso = y - 0.4;
    const topo = y + 2.1;
    return { x: cx, y: (piso + topo) / 2, z: cz, w: b.maxX - b.minX + 0.6, h: topo - piso, d: b.maxZ - b.minZ + 0.6, fora: true };
  }

  _applyClipEffectsOnly() {
    const activeBoxes =
      this.comparisonMode === 'before' ? [] : this.clipBoxes.filter((b) => b.active);

    for (const mesh of this.demoClippables) {
      const worldPos = new THREE.Vector3();
      mesh.getWorldPosition(worldPos);
      const hidden = activeBoxes.some(
        (b) =>
          Math.abs(worldPos.x - b.x) <= b.w / 2 &&
          Math.abs(worldPos.y - b.y) <= b.h / 2 &&
          Math.abs(worldPos.z - b.z) <= b.d / 2
      );
      mesh.visible = !hidden;
    }

    this._clearSparkEdits();
    if (this.splatMesh && this.sparkModule?.SplatEdit && this.sparkModule?.SplatEditSdf) {
      const { SplatEdit, SplatEditSdf, SplatEditSdfType, SplatEditRgbaBlendMode } = this.sparkModule;
      const caixas = this.splatPlanId && this.cameraMode !== 'walk' ? [...activeBoxes, this._caixaMaquete()] : activeBoxes;
      for (const b of caixas) {
        const edit = new SplatEdit({ rgbaBlendMode: SplatEditRgbaBlendMode.MULTIPLY });
        const sdf = new SplatEditSdf({ type: SplatEditSdfType.BOX, invert: Boolean(b.fora), radius: 0.02, opacity: 0 });
        sdf.position.set(b.x, b.y, b.z);
        sdf.scale.set(b.w / 2, b.h / 2, b.d / 2); // no Spark o tamanho da caixa é a escala (meia medida)
        edit.add(sdf);
        this.splatGroup.add(edit);
        this.sparkEdits.push(edit);
      }
    }
  }

  // ---------- MOBILIAR & REFORMA ----------
  /** Vários móveis de uma vez: colisões, seleção e aviso só no fim (abrir um projeto fica mais rápido). */
  addFurnitureMany(lista) {
    let ultimo = null;
    this._emLote = true;
    try {
      for (const spec of lista) ultimo = this.addFurnitureBox({ ...spec }) || ultimo;
    } finally {
      this._emLote = false;
      if (ultimo) {
        this._updateCollisions();
        this.selectFurniture(ultimo.id);
        this._notifyStateChange();
      }
    }
  }

  addFurnitureBox(spec) {
    const mesh = buildRealisticFurniture(spec);
    return this._registerFurnitureMesh(mesh, {
      id: spec.id,
      name: spec.name || 'Bloco',
      kind: spec.kind || 'box',
      width: Math.max(0.05, Number(spec.width) || 1),
      depth: Math.max(0.01, Number(spec.depth) || 0.8),
      height: Math.max(0.01, Number(spec.height) || 0.75),
      elevation: Number.isFinite(Number(spec.elevation)) && spec.elevation !== null && spec.elevation !== '' ? Number(spec.elevation) : undefined,
      x: Number(spec.x ?? 0.6),
      y: 0,
      z: Number(spec.z ?? 0.4),
      rotY: Number(spec.rotY ?? 0),
      color: spec.color || '#8fa6bc',
      status: spec.status || 'build',
      isCustomGlb: false,
    });
  }

  _registerFurnitureMesh(mesh, data) {
    let id = data.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    for (let n = 2; this.furnitureItems.some((f) => f.id === id); n++) id = `${data.id}-${n}`;
    const clamped = clampFurnitureToRoom(data, this.roomBounds);
    mesh.position.set(clamped.x, 0, clamped.z);
    mesh.rotation.y = clamped.rotY;
    mesh.userData.furnitureId = id;
    mesh.traverse((child) => {
      child.userData.furnitureId = id;
    });

    this._ambientar(mesh);

    const boxHelper = new THREE.BoxHelper(mesh, 0x2c6b9e);
    boxHelper.visible = false;

    this.furnitureGroup.add(mesh);
    this.furnitureGroup.add(boxHelper);

    const record = {
      id,
      name: clamped.name,
      kind: clamped.kind || 'box',
      width: clamped.width,
      depth: clamped.depth,
      height: clamped.height,
      x: clamped.x,
      y: 0,
      z: clamped.z,
      rotY: clamped.rotY,
      color: clamped.color,
      status: clamped.status,
      isCustomGlb: Boolean(clamped.isCustomGlb),
      elevation: clamped.elevation,
      mesh,
      boxHelper,
      colliding: false,
    };

    this.furnitureItems.push(record);
    this._applyStatusVisual(record, this.comparisonMode === 'before');
    if (this.comparisonMode === 'before' && record.status === 'build') {
      record.mesh.visible = false;
    }
    if (this._emLote) return record;
    this._updateCollisions();
    this.selectFurniture(id);
    this._notifyStateChange();
    return record;
  }

  selectFurniture(id) {
    const troca = this.selectedFurnitureId !== id;
    this.selectedFurnitureId = id;
    if (id) this.selectedClipId = null;
    if (troca && !this.suppressStateChange) this._pecasDeParede();
    this.invalidar();

    for (const item of this.furnitureItems) {
      const sel = item.id === id;
      item.boxHelper.visible = (sel || item.colliding) && item.mesh.visible;
      if (sel) item.boxHelper.update();
    }

    const selItem = this.getSelectedFurniture();
    if (this.activeTool === 'furnish' && selItem && selItem.mesh.visible) {
      this.transformControls.attach(selItem.mesh);
      this.transformControls.setMode(this.gizmoMode === 'rotate' ? 'rotate' : 'translate');
      this._configureGizmoAxes();
    } else if (this.activeTool === 'furnish') {
      this.transformControls.detach();
    }

    this.cb.onSelectionChange?.(selItem);
  }

  getSelectedFurniture() {
    return this.furnitureItems.find((f) => f.id === this.selectedFurnitureId) || null;
  }

  rotateSelectedFurniture(deg = 15) {
    const item = this.getSelectedFurniture();
    if (!item) return;
    item.rotY += (deg * Math.PI) / 180;
    const clamped = clampFurnitureToRoom(item, this.roomBounds);
    item.x = clamped.x;
    item.z = clamped.z;
    item.mesh.position.set(item.x, 0, item.z);
    item.mesh.rotation.y = item.rotY;
    item.boxHelper.update();
    this._updateCollisions();
    this._notifyStateChange();
  }

  duplicateSelectedFurniture() {
    const item = this.getSelectedFurniture();
    if (!item) return null;
    return this.addFurnitureBox({
      name: `${item.name} (cópia)`,
      kind: item.kind,
      width: item.width,
      depth: item.depth,
      height: item.height,
      x: item.x + 0.35,
      z: item.z + 0.35,
      rotY: item.rotY,
      color: item.color,
      status: item.status,
      elevation: item.elevation,
    });
  }

  setSelectedStatus(status) {
    const item = this.getSelectedFurniture();
    if (!item || !REFORM_STATUS[status]) return;
    item.status = status;
    this._applyStatusVisual(item);
    this._notifyStateChange();
  }

  _applyStatusVisual(item, forceSolid = false) {
    if (item.isCustomGlb) return;
    const st = REFORM_STATUS[item.status];
    if (!st) return;
    item.mesh.traverse((node) => {
      if (!node.isMesh || !node.material || node.userData.contorno) return;
      // Vidro e cúpula voltam à própria transparência quando a peça deixa de ser "demolir".
      const o = (node.material.userData.original ||= { transparent: node.material.transparent, opacity: node.material.opacity });
      if (item.status === 'demolish' && !forceSolid) {
        if (node.userData.isPrimaryTint) node.material.color.set(st.color);
        node.material.transparent = true;
        node.material.opacity = 0.45;
      } else {
        if (node.userData.isPrimaryTint) node.material.color.set(item.color);
        node.material.transparent = o.transparent;
        node.material.opacity = o.opacity;
      }
    });
  }

  removeFurniture(id) {
    const idx = this.furnitureItems.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const [removed] = this.furnitureItems.splice(idx, 1);
    if (this.transformControls.object === removed.mesh) {
      this.transformControls.detach();
    }
    this.furnitureGroup.remove(removed.mesh);
    this.furnitureGroup.remove(removed.boxHelper);
    this._disposeObject(removed.boxHelper);
    if (removed.isCustomGlb) {
      this.deletedGlbCache.set(removed.id, removed.mesh);
    } else {
      this._disposeObject(removed.mesh);
    }
    if (this.selectedFurnitureId === id) this.selectedFurnitureId = null;
    this._updateCollisions();
    this.cb.onSelectionChange?.(null);
    this._notifyStateChange();
    return {
      id: removed.id,
      name: removed.name,
      kind: removed.kind,
      width: removed.width,
      depth: removed.depth,
      height: removed.height,
      x: removed.x,
      y: 0,
      z: removed.z,
      rotY: removed.rotY,
      color: removed.color,
      status: removed.status,
      isCustomGlb: removed.isCustomGlb,
      elevation: removed.elevation,
    };
  }

  restoreFurnitureSnapshot(snapshot) {
    if (snapshot.isCustomGlb && this.deletedGlbCache.has(snapshot.id)) {
      const mesh = this.deletedGlbCache.get(snapshot.id);
      this.deletedGlbCache.delete(snapshot.id);
      return this._registerFurnitureMesh(mesh, snapshot);
    }
    return this.addFurnitureBox(snapshot);
  }


  _updateCollisions() {
    const L = this.furnitureItems;
    L.forEach((item, i) => {
      const hit = L.some((o, j) => i !== j && sobrepostos(item, o));
      item.colliding = hit;
      item.boxHelper.material.color.setHex(hit ? 0xc4727e : 0x2c6b9e);
      item.boxHelper.visible = (hit || item.id === this.selectedFurnitureId) && item.mesh.visible;
      if (item.boxHelper.visible) item.boxHelper.update();
    });
    if (this.cameraMode === 'top' && !this.suppressStateChange) this._pecasDeParede();
    this.invalidar();
  }

  // ---------- SOL E SOMBRAS ----------
  updateSun(cityKey, month, hour) {
    const city = CITIES[cityKey] || CITIES.blumenau;
    const sun = computeSunPosition(city.lat, city.lon, month, hour, this.envMode === 'site' ? 0 : this.planData?.giroSol || 0);
    this._sunArgs = [cityKey, month, hour];
    const dist = this.envMode === 'site' ? this._siteSunDist || 36 : 14;
    const c = this.envMode === 'site' ? new THREE.Vector3() : this.sunCenter;
    this.sunLight.position.set(
      c.x + sun.direction.x * dist,
      Math.max(0.4, sun.direction.y * dist),
      c.z + sun.direction.z * dist
    );
    this.sunLight.target.position.copy(c);
    this._sol = [sun.direction, sun.elevationDeg, `${month}:${hour}`];
    if (this.envMode === 'site') this.modelo?.definirSol(...this._sol);
    this._sunBase = { dia: sun.isDaylight, sun: sun.isDaylight ? 1.45 : 0.15, hemi: sun.isDaylight ? 0.65 : 0.35 };
    this._applyLightLevels();
    return sun;
  }

  /** Dia, fim de tarde ou noite: sol, céu, exposição e luminárias do apê. */
  setLightingMode(mode) {
    this.lightMode = LIGHT_MODES[mode] ? mode : 'dia';
    this._applyLightLevels();
  }

  _applyLightLevels() {
    const m = this.modoLuz;
    const base = this._sunBase || { dia: true, sun: 1.45, hemi: 0.65 };
    const house = this.envMode !== 'site';
    const dentro = this.cameraMode === 'walk';
    if (house) {
      this.sunLight.intensity = m.sun * (base.dia ? 1 : 0);
      this.sunLight.color.set(m.solCor);
      this.hemiLight.color.set(this.lightMode === 'noite' ? 0x9fb0d8 : 0xeef2f6);
      this.hemiLight.groundColor.set(this.lightMode === 'noite' ? 0x5d5650 : 0xd8c6ad);
      this.hemiLight.intensity = m.hemi * (base.dia || this.lightMode === 'noite' ? 1 : 0.55);
      this.enche.intensity = m.enche * (dentro ? 0.35 : 1);
      this.renderer.toneMappingExposure = m.exposure * (dentro ? 1.2 : 1);
      if (this.scene.background?.isColor && !this._isDarkTheme) this.scene.background.set(m.bg);
      if (this.envRT) this.scene.environmentIntensity = m.env;
      ajustarContorno({ noite: this.lightMode === 'noite', vista: this.cameraMode });
    } else {
      this.sunLight.intensity = base.sun;
      this.hemiLight.color.set(0xf6f9fc);
      this.hemiLight.groundColor.set(0xc8c0b4);
      this.hemiLight.intensity = base.hemi;
    }
    this.planLights?.setLevel(house ? m.interior : 0);
    this._ambientar(this.roomGroup);
    this._ambientar(this.furnitureGroup);
    this.invalidar();
  }

  // ---------- SERIALIZAÇÃO ----------
  exportState(extra = {}) {
    return {
      sceneName: extra.sceneName || 'Sala Exemplo',
      city: extra.city || 'blumenau',
      sunMonth: extra.sunMonth || 6,
      sunHour: extra.sunHour || 10,
      wallFinish: extra.wallFinish || 'nevoa',
      floorFinish: extra.floorFinish || 'wood-light',
      measurements: this.measurements,
      clipBoxes: this.clipBoxes,
      bookmarks: extra.bookmarks || [],
      plateau: extra.plateau,
      plan: this.planData,
      splat: this.splatTransform || null,
      furniture: this.furnitureItems.map((f) => ({
        id: f.id,
        name: f.name,
        kind: f.kind,
        width: f.width,
        depth: f.depth,
        height: f.height,
        x: Number(f.x.toFixed(3)),
        y: 0,
        z: Number(f.z.toFixed(3)),
        rotY: Number(f.rotY.toFixed(3)),
        color: f.color,
        status: f.status,
        isCustomGlb: f.isCustomGlb,
        ...(f.elevation !== undefined ? { elevation: f.elevation } : {}),
      })),
    };
  }

  importState(data) {
    this.suppressStateChange = true;
    try {
      this.measurements = [];
      for (const m of data.measurements || []) this.measurements.push(m);
      this._rebuildMeasureVisuals();

      this.clipBoxes = [];
      for (const b of data.clipBoxes || []) this.clipBoxes.push(b);
      this._rebuildClipVisuals();
      this._applyClipEffectsOnly();

      while (this.furnitureItems.length > 0) {
        this.removeFurniture(this.furnitureItems[0].id);
      }
      for (const f of data.furniture || []) {
        this.restoreFurnitureSnapshot(f);
      }
      this.selectFurniture(null);
      if (data.splat) this.setSplatTransform(data.splat);
      // Na planta de vários cômodos a cor é por cômodo (já vem na própria planta).
      if (!this.planData && (data.wallFinish || data.floorFinish)) {
        this.setRoomFinishes(data.wallFinish, data.floorFinish);
      }
      this.setComparisonMode(this.comparisonMode);
    } finally {
      this.suppressStateChange = false;
      this._notifyStateChange();
    }
  }

  // ---------- AUTO-CUTAWAY & RÓTULOS 3D ----------
  _updateAutoCutaway() {
    if (this.envMode === 'site' || this.wallGroups.length === 0) return;
    if (this.cameraMode === 'top') {
      this._paredes((wg) => (wg.corte ? 'corte' : 'alta'));
      return;
    }
    // Com o telhado à vista o corte de paredes não abre a casa.
    if (!this.autoCutaway || this.cameraMode === 'walk' || this.telhadoVisivel) {
      this._paredes(() => 'alta');
      return;
    }
    const toCam = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    toCam.y = 0;
    if (toCam.lengthSq() < 0.01) return;
    toCam.normalize();
    // Se a normal interna da parede aponta para a câmera, ela está atrás da cena; se aponta contra, está na frente e abaixa.
    // Parede da porta da varanda vista de fora: os dois lados abaixam, senão a metade de lá tampa a sala.
    this._paredes((wg) => { const lado = wg.normal.dot(toCam); return lado < -0.22 || (wg.varanda && lado > 0.22) ? 'baixa' : 'alta'; });
  }

  _updateLabelsOverlay() {
    if (!this.labelsEl) return;
    if (this.envMode === 'site') {
      this.labelsEl.innerHTML = '';
      return;
    }

    const items = [];
    for (const m of this.measurements) {
      if (!m.points?.length) continue;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (const p of m.points) {
        cx += p.x;
        cy += p.y;
        cz += p.z;
      }
      cx /= m.points.length;
      cy /= m.points.length;
      cz /= m.points.length;
      const unit = m.type === 'area' ? 'm²' : 'm';
      items.push({
        pos: new THREE.Vector3(cx, cy + 0.12, cz),
        text: `${m.value.toFixed(2)} ${unit}`,
      });
    }

    if (this.cameraMode === 'top' && this.planRooms.length > 0) {
      for (const r of this.planRooms) {
        items.push({
          pos: new THREE.Vector3(r.center.x, (r.y || 0) + 0.1, r.center.z),
          text: `${r.name} · ${r.area.toFixed(1).replace('.', ',')} m²`,
        });
      }
    }

    const selRoom = this.activeTool === 'plan' ? this._planRoom(this.planSelectedId) : null;
    if (selRoom) {
      const r = this.planDrag?.rect || selRoom;
      const t = this.planData.wallT;
      const f = (v) => `${Math.max(0, v - t).toFixed(2).replace('.', ',')} m`;
      items.push({ pos: new THREE.Vector3(r.x + r.w / 2, 0.15, r.z + 0.35), text: f(r.w) });
      items.push({ pos: new THREE.Vector3(r.x + 0.45, 0.15, r.z + r.d / 2), text: f(r.d) });
    }

    const sel = this.getSelectedFurniture();
    if (sel && sel.mesh.visible) {
      items.push({
        pos: new THREE.Vector3(sel.x, sel.height + 0.16, sel.z),
        text: `${sel.name} · ${sel.width.toFixed(2)}×${sel.depth.toFixed(2)} m`,
      });
    }

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    this.labelsEl.replaceChildren();
    const frag = document.createDocumentFragment();
    for (const it of items) {
      const proj = it.pos.clone().project(this.camera);
      if (proj.z > 1 || proj.z < -1) continue;
      const sx = (proj.x * 0.5 + 0.5) * w;
      const sy = (-proj.y * 0.5 + 0.5) * h;
      if (sx < 10 || sx > w - 10 || sy < 10 || sy > h - 10) continue;
      const div = document.createElement('div');
      div.className = 'label-3d num';
      div.style.left = `${sx.toFixed(1)}px`;
      div.style.top = `${sy.toFixed(1)}px`;
      div.textContent = it.text;
      frag.appendChild(div);
    }
    this.labelsEl.appendChild(frag);
  }

  // ---------- FOTO REALISTA (traçado de raios, three-gpu-pathtracer) ----------
  async startRealisticRender({ samples = 160, onProgress, onDone } = {}) {
    if (this.pt) return;
    const mod = await import('three-gpu-pathtracer');
    if (!this.pathTracer) {
      this.pathTracer = new mod.WebGLPathTracer(this.renderer);
      this.pathTracer.renderDelay = 0;
      this.pathTracer.fadeDuration = 0;
      this.pathTracer.minSamples = 1;
      this.pathTracer.bounces = 5;
      this.pathTracer.filterGlossyFactor = 0.5;
      this.pathTracer.tiles.set(2, 2);
    }
    const m = LIGHT_MODES[this.lightMode] || LIGHT_MODES.dia;
    const hidden = [];
    const hide = (o) => {
      if (o && o.visible) {
        o.visible = false;
        hidden.push(o);
      }
    };
    [this.grid, this.planSelGroup, this.measureGroup, this.clipGroup, this.splatGroup].forEach(hide);
    hide(this.transformControls.getHelper ? this.transformControls.getHelper() : this.transformControls);
    hide(this.chao);
    hide(this.tracejados);
    this.scene.traverse((o) => {
      if (o.isMesh && !o.userData.contorno) for (const m of [o.material].flat()) if (m.userData.parede) m.emissiveIntensity = 0;
      if (o.isLine || o.isLineSegments || o.userData.contorno || o.isBox3Helper || o.type === 'BoxHelper') hide(o);
    });
    const sky = new mod.GradientEquirectTexture(128);
    sky.topColor.set(this.lightMode === 'noite' ? 0x0b1220 : this.lightMode === 'tarde' ? 0xf3c9a0 : 0xbfd8ef);
    sky.bottomColor.set(this.lightMode === 'noite' ? 0x05080c : 0xe9e4dc);
    sky.update();
    this.pt = {
      target: samples,
      onProgress,
      onDone,
      hidden,
      prevEnv: this.scene.environment,
      prevEnvIntensity: this.scene.environmentIntensity,
      prevBg: this.scene.background,
      sky,
      image: null,
    };
    this.scene.environment = sky;
    this.scene.environmentIntensity = this.lightMode === 'noite' ? 0.05 : this.lightMode === 'tarde' ? 0.67 : 1;
    this.scene.background = sky;
    this.controls.enabled = false;
    this.labelsEl?.replaceChildren();
    this.pathTracer.setScene(this.scene, this.camera);
  }

  stopRealisticRender() {
    const pt = this.pt;
    if (!pt) return;
    this.pt = null;
    pt.hidden.forEach((o) => {
      o.visible = true;
    });
    this.planSelGroup.visible = this.activeTool === 'plan';
    this.scene.environment = pt.prevEnv;
    this.scene.environmentIntensity = pt.prevEnvIntensity;
    this.scene.background = pt.prevBg;
    pt.sky.dispose();
    this.controls.enabled = true;
    this._applyLightLevels();
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());

    if (this.pt) {
      const pt = this.pt;
      if (!pt.image && this.pathTracer && !this.pathTracer.isCompiling) {
        this.pathTracer.renderSample();
        const n = Math.floor(this.pathTracer.samples);
        pt.onProgress?.(Math.min(n, pt.target), pt.target);
        if (n >= pt.target) {
          pt.image = this.canvas.toDataURL('image/png');
          pt.onDone?.(pt.image);
        }
      }
      return;
    }

    if (this.keysPressed.size > 0 && !(this.modeloAtivo() && this.modelo.andando)) {
      const speed = this.envMode === 'site' ? 0.3 : 0.05;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

      const delta = new THREE.Vector3();
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) delta.add(forward);
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) delta.sub(forward);
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) delta.add(right);
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) delta.sub(right);

      if (delta.lengthSq() > 0) {
        delta.normalize().multiplyScalar(speed);
        this.camera.position.add(delta);
        this.controls.target.add(delta);
      }
    }

    if (this.modeloAtivo()) {
      this._mostrarTerreno(false, this.modeloDesenhos);
      if (!this.modelo.andando) this.controls.update();
      this.modelo.quadro();
      return;
    }

    this.controls.update();
    this._updateAutoCutaway();
    this._cameraMudou();
    if (this._podeRefinar()) {
      if (performance.now() - (this._conferiu || 0) > 700) this._conferirCena();
      if (this.refino.passo()) return;
    }
    this._updateLabelsOverlay();
    this._desenhar();
  }

  _desenhar() {
    if (this.sombraSuja || this.envMode === 'site') { this.renderer.shadowMap.needsUpdate = true; this.sombraSuja = false; }
    // Girando sem parar, o tempo entre quadros diz se a placa aguenta a luz suave.
    if (this._podeRefinar() && this.luz.desenhar(this.scene, this.camera, { movendo: performance.now() - this.refino.desde < 60 })) return;
    this.renderer.render(this.scene, this.camera);
  }

  /** O refinamento vale para a casa; com scan na tela ou no sítio fica o desenho normal. */
  _podeRefinar() {
    return this.envMode === 'house' && this.refino.ligado && !(this.splatMesh && this.splatGroup.visible);
  }

  _cameraMudou() {
    this.camera.updateMatrixWorld();
    const a = [...this.camera.matrixWorld.elements, this.camera.fov, this.camera.aspect];
    if (this._camAnterior && a.every((v, i) => Math.abs(v - this._camAnterior[i]) < 1e-5)) return;
    this._camAnterior = a;
    this.refino.reiniciar();
  }

  /** Rede de segurança: mudança que não veio de um gesto (nuvem, modelo carregado) também redesenha. */
  _conferirCena() {
    this._conferiu = performance.now();
    let soma = 0;
    let i = 0;
    for (const raiz of [this.roomGroup, this.furnitureGroup, this.measureGroup, this.clipGroup, this.planSelGroup, this.surfaceGroup]) {
      raiz.traverseVisible((o) => {
        const e = o.matrixWorld.elements;
        const c = o.material?.color;
        soma += ((++i * 0.37) % 1 + 0.5) * (e[12] + e[13] * 3 + e[14] * 7 + e[0] * 11 + e[10] * 5 + (c ? c.r + c.g * 2 + c.b * 3 : 0) + (o.material?.opacity ?? 0));
      });
    }
    if (this._soma !== undefined && Math.abs(soma - this._soma) > 1e-6) this.invalidar();
    this._soma = soma;
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'click', 'change', 'input', 'keydown', 'keyup', 'wheel']) window.removeEventListener(t, this._onGesto, { capture: true });
    this.canvas.removeEventListener('webglcontextrestored', this._onContexto);
    this.modelo?.dispose();
    this.refino.dispose();
    this.luz.dispose();
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('pointerdown', this._onPlanPointerDown, { capture: true });
    this.canvas.removeEventListener('pointermove', this._onPlanPointerMove);
    this.canvas.removeEventListener('pointermove', this._onFurnitureMove);
    window.removeEventListener('pointercancel', this._onPointerCancel);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.transformControls.dispose();
    this._clearRoomMeshes();
    this._clearSplat();
    for (const grp of [this.measureGroup, this.clipGroup, this.furnitureGroup, this.siteGroup, this.grid]) {
      this._disposeObject(grp);
    }
    for (const mesh of this.deletedGlbCache.values()) this._disposeObject(mesh);
    this.deletedGlbCache.clear();
    disposeCachedTextures();
    this.sparkRenderer?.dispose?.();
    this.envRT?.dispose?.();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
