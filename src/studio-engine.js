import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildDemoRoom } from './demo-room.js';
import {
  CITIES,
  REFORM_STATUS,
  checkCollision,
  clampFurnitureToRoom,
  computeSunPosition,
  distance3D,
  getOrientedFootprintBox,
  polygonArea3D,
} from './geometry.js';

const SPLAT_EXTS = new Set(['spz', 'ply', 'splat', 'ksplat', 'sog']);

/**
 * Motor 3D do Estúdio em WebGL2 (Three.js + Spark 2.4 carregado sob demanda).
 */
export class StudioEngine {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe8eff5);

    this.camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120);
    this.camera.position.set(4.4, 3.6, 5.1);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 0.4;
    this.controls.maxDistance = 30;
    this.controls.target.set(0, 0.85, 0);

    // Iluminação base + Sol direcional
    this.hemiLight = new THREE.HemisphereLight(0xf6f9fc, 0xc8c0b4, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e4, 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 30;
    this.sunLight.shadow.camera.left = -6;
    this.sunLight.shadow.camera.right = 6;
    this.sunLight.shadow.camera.top = 6;
    this.sunLight.shadow.camera.bottom = -6;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    // Grade métrica (1 m)
    this.grid = new THREE.GridHelper(16, 16, 0x9eb2c4, 0xcbd5df);
    this.grid.position.y = 0.002;
    this.scene.add(this.grid);

    // Grupos gerenciados
    this.roomGroup = new THREE.Group();
    this.splatGroup = new THREE.Group();
    this.measureGroup = new THREE.Group();
    this.clipGroup = new THREE.Group();
    this.furnitureGroup = new THREE.Group();
    this.scene.add(
      this.roomGroup,
      this.splatGroup,
      this.measureGroup,
      this.clipGroup,
      this.furnitureGroup
    );

    this.gltfLoader = new GLTFLoader();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // Estado interno
    this.roomBounds = { minX: -2.6, maxX: 2.6, minY: 0, maxY: 2.7, minZ: -2.05, maxZ: 2.05 };
    this.rayTargets = [];
    this.demoClippables = [];
    this.splatMesh = null;
    this.sparkModule = null;
    this.sparkRenderer = null;
    this.sparkEdits = [];
    this.loadedMeshRoot = null;
    this.meshMode = 'solid'; // 'solid' | 'wire' | 'hidden'
    this.splatVisible = true;
    this.cameraMode = 'orbit'; // 'orbit' | 'walk' | 'top'

    // Ferramenta ativa
    this.activeTool = 'explore'; // 'explore' | 'measure-line' | 'measure-area' | 'clip' | 'furnish'
    this.pendingMeasurePoints = [];
    this.previewMeasureLine = null;
    this.measurements = []; // { id, type: 'line'|'area', points: [{x,y,z}], value: number }
    this.clipBoxes = []; // { id, name, x, y, z, w, h, d, active }
    this.furnitureItems = []; // { id, name, width, depth, height, x, y, z, rotY, color, status, mesh, boxHelper }
    this.deletedGlbCache = new Map();
    this.selectedFurnitureId = null;
    this.draggingFurniture = null;
    this.dragOffset = { x: 0, z: 0 };
    this.suppressStateChange = false;
    this.pointerDownPos = { x: 0, y: 0 };

    // Movimento 1ª pessoa (WASD / setas)
    this.keysPressed = new Set();

    this._bindEvents();
    this.loadDemoRoom();
    this.updateSun('blumenau', 6, 10);
    this.resize();
    this._animate();
  }

  _bindEvents() {
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.activeTool === 'furnish' && e.button === 0) {
        const hit = this._raycastFurniture(e);
        if (hit) {
          const fid = hit.userData.furnitureId;
          this.selectFurniture(fid);
          this.draggingFurniture = fid;
          this.controls.enabled = false;
          const item = this.getSelectedFurniture();
          this._updatePointer(e);
          this.raycaster.setFromCamera(this.pointer, this.camera);
          const hitPt = new THREE.Vector3();
          if (item && this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) {
            this.dragOffset = { x: item.x - hitPt.x, z: item.z - hitPt.z };
          } else {
            this.dragOffset = { x: 0, z: 0 };
          }
        }
      }
    };

    this._onPointerMove = (e) => {
      if (this.draggingFurniture) {
        this._dragSelectedFurniture(e);
        return;
      }
      if (
        (this.activeTool === 'measure-line' || this.activeTool === 'measure-area') &&
        this.pendingMeasurePoints.length > 0
      ) {
        const pt = this._raycastSurface(e);
        if (pt) this._updateMeasurePreview(pt);
      }
    };

    this._onPointerUp = (e) => {
      if (this.draggingFurniture) {
        this.draggingFurniture = null;
        this.controls.enabled = true;
        this.cb.onStateChange?.();
        return;
      }

      const distMoved = Math.hypot(
        e.clientX - this.pointerDownPos.x,
        e.clientY - this.pointerDownPos.y
      );
      if (distMoved > 6 || e.button !== 0) return;

      if (this.activeTool === 'measure-line' || this.activeTool === 'measure-area') {
        const pt = this._raycastSurface(e);
        if (pt) this._handleMeasureClick(pt);
      } else if (this.activeTool === 'furnish') {
        const hit = this._raycastFurniture(e);
        this.selectFurniture(hit ? hit.userData.furnitureId : null);
      }
    };

    this._onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      this.keysPressed.add(e.code);
    };
    this._onKeyUp = (e) => {
      this.keysPressed.delete(e.code);
    };

    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  resize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect?.width || window.innerWidth));
    const h = Math.max(1, Math.floor(rect?.height || window.innerHeight));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  setTheme(isDark) {
    this.scene.background = new THREE.Color(isDark ? 0x0e1318 : 0xe8eff5);
    this.grid.material.color?.setHex(isDark ? 0x2b3947 : 0xcbd5df);
  }

  setGridVisible(visible) {
    this.grid.visible = Boolean(visible);
  }

  setSplatVisible(visible) {
    this.splatVisible = Boolean(visible);
    this.splatGroup.visible = this.splatVisible;
  }

  setMeshMode(mode) {
    this.meshMode = mode;
    this.roomGroup.visible = mode !== 'hidden';
    this.roomGroup.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        m.wireframe = mode === 'wire';
      });
    });
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode === 'top') {
      this.camera.position.set(0, 7.6, 0.01);
      this.controls.target.set(0, 0, 0);
      this.controls.maxPolarAngle = Math.PI * 0.495;
    } else if (mode === 'walk') {
      this.camera.position.set(0, 1.65, 1.5);
      this.controls.target.set(0, 1.55, 0.3);
      this.controls.maxPolarAngle = Math.PI * 0.85;
    } else {
      this.camera.position.set(4.4, 3.6, 5.1);
      this.controls.target.set(0, 0.85, 0);
      this.controls.maxPolarAngle = Math.PI * 0.495;
    }
    this.controls.update();
  }

  setTool(tool) {
    this.activeTool = tool;
    this.cancelPendingMeasure();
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

    const demo = buildDemoRoom();
    this.roomGroup.add(demo.root);
    this.roomBounds = demo.bounds;
    this.rayTargets = demo.structuralMeshes;
    this.demoClippables = demo.clippableMeshes;
    this.setMeshMode(this.meshMode);
    this.setCameraMode('orbit');
    this._applyClipBoxes();
    if (opts.clearAll) this._notifyStateChange();
    return demo.meta;
  }

  _notifyStateChange() {
    if (!this.suppressStateChange) this.cb.onStateChange?.();
  }

  /**
   * Carrega arquivos locais escolhidos pelo usuário (.spz/.ply/.splat, .glb/.gltf, meta.json).
   */
  async loadLocalFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return { loaded: [] };

    const loaded = [];
    let meta = null;

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (ext === 'json' && file.name.toLowerCase().includes('meta')) {
        const text = await file.text();
        meta = JSON.parse(text);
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
      this.splatGroup.scale.setScalar(meta.scale);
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
    const spark = await this._ensureSpark();
    this._clearSplat();

    const url = URL.createObjectURL(file);
    try {
      const { SplatMesh } = spark;
      const splat = new SplatMesh({ url });
      if (splat.initialized) await splat.initialized;
      this.splatMesh = splat;
      this.splatGroup.add(splat);
      this._applyClipBoxes();
    } finally {
      URL.revokeObjectURL(url);
    }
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
      // Normaliza pivô na base (y = 0)
      group.position.set(-center.x, -box.min.y, -center.z);

      const wrapper = new THREE.Group();
      wrapper.add(group);
      const item = this._registerFurnitureMesh(wrapper, {
        name: file.name.replace(/\.(glb|gltf)$/i, ''),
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
      return item;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  _clearRoomMeshes() {
    this.demoClippables = [];
    this.rayTargets = [];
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
            m[key]?.dispose?.();
          }
          m.dispose?.();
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
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) return hits[0].point.clone();

    // Fallback no plano do piso y=0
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
      this.cb.onStateChange?.();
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
    this.cb.onStateChange?.();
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
    this.cb.onStateChange?.();
    return removed;
  }

  clearMeasurements() {
    const prev = [...this.measurements];
    this.measurements = [];
    this.cancelPendingMeasure();
    this._rebuildMeasureVisuals();
    this.cb.onStateChange?.();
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

  // ---------- RECORTE 3D (ESCONDER MÓVEIS REAIS) ----------
  addClipBox(box = {}) {
    const item = {
      id: box.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
      name: box.name || `Recorte ${this.clipBoxes.length + 1}`,
      x: Number(box.x ?? -1.9),
      y: Number(box.y ?? 0.45),
      z: Number(box.z ?? 0.0),
      w: Number(box.w ?? 1.2),
      h: Number(box.h ?? 0.9),
      d: Number(box.d ?? 2.2),
      active: box.active ?? true,
    };
    this.clipBoxes.push(item);
    this._applyClipBoxes();
    this.cb.onStateChange?.();
    return item;
  }

  updateClipBox(id, patch) {
    const box = this.clipBoxes.find((b) => b.id === id);
    if (!box) return;
    Object.assign(box, patch);
    this._applyClipBoxes();
    this.cb.onStateChange?.();
  }

  removeClipBox(id) {
    const idx = this.clipBoxes.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    const [removed] = this.clipBoxes.splice(idx, 1);
    this._applyClipBoxes();
    this.cb.onStateChange?.();
    return removed;
  }

  _applyClipBoxes() {
    while (this.clipGroup.children.length > 0) {
      const child = this.clipGroup.children.pop();
      this._disposeObject(child);
    }

    const activeBoxes = this.clipBoxes.filter((b) => b.active);

    // 1. Visualização wireframe pastel das caixas de recorte
    for (const b of activeBoxes) {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const edges = new THREE.EdgesGeometry(geo);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0xc4727e })
      );
      line.position.set(b.x, b.y, b.z);
      this.clipGroup.add(line);
      geo.dispose();
    }

    // 2. Oculta objetos da cena demo que estejam dentro da caixa de recorte
    for (const mesh of this.demoClippables) {
      const pos = mesh.position;
      const hidden = activeBoxes.some(
        (b) =>
          Math.abs(pos.x - b.x) <= b.w / 2 &&
          Math.abs(pos.y - b.y) <= b.h / 2 &&
          Math.abs(pos.z - b.z) <= b.d / 2
      );
      mesh.visible = !hidden;
    }

    // 3. Aplica SplatEdit SDF no Spark 2.4 caso haja um splat carregado
    this._clearSparkEdits();
    if (this.splatMesh && this.sparkModule?.SplatEdit && this.sparkModule?.SplatEditSdf) {
      const { SplatEdit, SplatEditSdf, SplatEditSdfType } = this.sparkModule;
      for (const b of activeBoxes) {
        const edit = new SplatEdit({
          rgbaBlendMode: this.sparkModule.SplatEditRgbaBlendMode?.MULTIPLY ?? 0,
          sdfSmooth: 0.02,
        });
        const sdf = new SplatEditSdf({
          type: SplatEditSdfType?.BOX ?? 0,
          sizes: new THREE.Vector3(b.w, b.h, b.d),
          radius: 0.02,
          opacity: 0,
        });
        sdf.position.set(b.x, b.y, b.z);
        edit.add(sdf);
        this.splatGroup.add(edit);
        this.sparkEdits.push(edit);
      }
    }
  }

  // ---------- MOBILIAR & REFORMA ----------
  addFurnitureBox(spec) {
    const w = Math.max(0.15, Number(spec.width) || 1);
    const d = Math.max(0.15, Number(spec.depth) || 0.8);
    const h = Math.max(0.15, Number(spec.height) || 0.75);
    const colorHex = spec.color || '#9ab0c4';

    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.72,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return this._registerFurnitureMesh(mesh, {
      name: spec.name || 'Bloco',
      width: w,
      depth: d,
      height: h,
      x: Number(spec.x ?? 0.5),
      y: 0,
      z: Number(spec.z ?? 0.4),
      rotY: Number(spec.rotY ?? 0),
      color: colorHex,
      status: spec.status || 'build',
      isCustomGlb: false,
    });
  }

  _registerFurnitureMesh(mesh, data) {
    const id = data.id || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    const clamped = clampFurnitureToRoom(data, this.roomBounds);
    mesh.position.set(clamped.x, 0, clamped.z);
    mesh.rotation.y = clamped.rotY;
    mesh.traverse((child) => {
      child.userData.furnitureId = id;
    });

    const boxHelper = new THREE.BoxHelper(mesh, 0x2c6b9e);
    boxHelper.visible = false;

    this.furnitureGroup.add(mesh);
    this.furnitureGroup.add(boxHelper);

    const record = {
      id,
      name: clamped.name,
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
      mesh,
      boxHelper,
      colliding: false,
    };

    this.furnitureItems.push(record);
    this._applyStatusVisual(record);
    this._updateCollisions();
    this.selectFurniture(id);
    this._notifyStateChange();
    return record;
  }

  selectFurniture(id) {
    this.selectedFurnitureId = id;
    for (const item of this.furnitureItems) {
      const sel = item.id === id;
      item.boxHelper.visible = sel || item.colliding;
      if (sel) item.boxHelper.update();
    }
    this.cb.onSelectionChange?.(this.getSelectedFurniture());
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
    this.cb.onStateChange?.();
  }

  setSelectedStatus(status) {
    const item = this.getSelectedFurniture();
    if (!item || !REFORM_STATUS[status]) return;
    item.status = status;
    this._applyStatusVisual(item);
    this.cb.onStateChange?.();
  }

  _applyStatusVisual(item) {
    if (item.isCustomGlb) return;
    const st = REFORM_STATUS[item.status];
    if (!st || !item.mesh.material) return;
    if (item.status === 'demolish') {
      item.mesh.material.color.set(st.color);
      item.mesh.material.transparent = true;
      item.mesh.material.opacity = 0.55;
    } else {
      item.mesh.material.color.set(item.status === 'keep' ? item.color : st.color);
      item.mesh.material.transparent = false;
      item.mesh.material.opacity = 1;
    }
  }

  removeFurniture(id) {
    const idx = this.furnitureItems.findIndex((f) => f.id === id);
    if (idx === -1) return null;
    const [removed] = this.furnitureItems.splice(idx, 1);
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

  _raycastFurniture(e) {
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const meshes = this.furnitureItems.map((f) => f.mesh);
    const hits = this.raycaster.intersectObjects(meshes, true);
    return hits.length > 0 ? hits[0].object : null;
  }

  _dragSelectedFurniture(e) {
    const item = this.furnitureItems.find((f) => f.id === this.draggingFurniture);
    if (!item) return;
    this._updatePointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.dragPlane, hitPt)) return;

    const clamped = clampFurnitureToRoom(
      { ...item, x: hitPt.x + this.dragOffset.x, z: hitPt.z + this.dragOffset.z },
      this.roomBounds
    );
    item.x = clamped.x;
    item.z = clamped.z;
    item.mesh.position.set(item.x, 0, item.z);
    item.boxHelper.update();
    this._updateCollisions();
  }

  _updateCollisions() {
    const boxes = this.furnitureItems.map((f) => getOrientedFootprintBox(f));
    for (let i = 0; i < this.furnitureItems.length; i++) {
      let hit = false;
      for (let j = 0; j < this.furnitureItems.length; j++) {
        if (i !== j && checkCollision(boxes[i], boxes[j])) {
          hit = true;
          break;
        }
      }
      const item = this.furnitureItems[i];
      item.colliding = hit;
      item.boxHelper.material.color.setHex(hit ? 0xc4727e : 0x2c6b9e);
      item.boxHelper.visible = hit || item.id === this.selectedFurnitureId;
      item.boxHelper.update();
    }
  }

  // ---------- SOL E SOMBRAS ----------
  updateSun(cityKey, month, hour) {
    const city = CITIES[cityKey] || CITIES.blumenau;
    const sun = computeSunPosition(city.lat, city.lon, month, hour);
    const dist = 12;
    this.sunLight.position.set(
      sun.direction.x * dist,
      Math.max(0.4, sun.direction.y * dist),
      sun.direction.z * dist
    );
    this.sunLight.intensity = sun.isDaylight ? 1.4 : 0.15;
    this.hemiLight.intensity = sun.isDaylight ? 0.85 : 0.45;
    return sun;
  }

  // ---------- SERIALIZAÇÃO ----------
  exportState(extra = {}) {
    return {
      sceneName: extra.sceneName || 'Sala Exemplo',
      city: extra.city || 'blumenau',
      sunMonth: extra.sunMonth || 6,
      sunHour: extra.sunHour || 10,
      measurements: this.measurements,
      clipBoxes: this.clipBoxes,
      furniture: this.furnitureItems.map((f) => ({
        id: f.id,
        name: f.name,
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
      this._applyClipBoxes();

      while (this.furnitureItems.length > 0) {
        this.removeFurniture(this.furnitureItems[0].id);
      }
      for (const f of data.furniture || []) {
        this.addFurnitureBox(f);
      }
      this.selectFurniture(null);
    } finally {
      this.suppressStateChange = false;
      this._notifyStateChange();
    }
  }

  _animate() {
    this._raf = requestAnimationFrame(() => this._animate());

    if (this.keysPressed.size > 0) {
      const speed = 0.05;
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

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this._clearRoomMeshes();
    this._clearSplat();
    for (const grp of [this.measureGroup, this.clipGroup, this.furnitureGroup, this.grid]) {
      this._disposeObject(grp);
    }
    for (const mesh of this.deletedGlbCache.values()) this._disposeObject(mesh);
    this.deletedGlbCache.clear();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
