import * as THREE from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { CAMADAS_MODELO, criarColisao, decodificar, descompactar, desquantizar, itemNaTela, tamanhoWebp, TETOS } from './modelo-pacote.js?v=0.23.3';
import { pointInPolygon } from './site-pack.js?v=0.23.3';
import { montarInterior } from './casa-dentro.js?v=0.23.3';
import { distanciaDaCasa, naCasa, noTerreo, oQueMostrar, somarReforma } from './casa-encaixe.js?v=0.23.3';
import { FRAGMENTO_AGUA, aplicarEfeito, acender, lampadasFixas, luzesDaNoite, maisPertas, mirarLampadas, criarAcabamento, criarValores } from './modelo-luz.js?v=0.23.3';

/**
 * Motor do modelo fiel: monta a cena a partir do pacote de dados (modelo-pacote.js) e a desenha com a câmera do Estúdio.
 * Dois eixos: o do modelo (metros, origem escolhida por quem gerou) e o do terreno do Estúdio; this.raiz liga os dois.
 */
const ss = THREE.MathUtils.smoothstep;
const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const respiro = () => new Promise((ok) => setTimeout(ok));
const acaso = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
const MATERIAL = { standard: THREE.MeshStandardMaterial, lambert: THREE.MeshLambertMaterial, basico: THREE.MeshBasicMaterial, linha: THREE.LineBasicMaterial };
const NOITE = new THREE.Color('#22304e');
const POENTE = new THREE.Color('#ff9a58');

export class ModeloFiel {
  constructor({ renderer, camera, controls, canvas, teclas, leve = false }) {
    Object.assign(this, { renderer, camera, controls, canvas, teclas, leve });
    this.scene = new THREE.Scene();
    this.raiz = new THREE.Group();
    this.scene.add(this.raiz);
    this.grupos = Object.fromEntries(CAMADAS_MODELO.map((c) => [c, new THREE.Group()]));
    this.raiz.add(...Object.values(this.grupos));
    this.valores = criarValores();
    this.ligado = false;
    this.etapa = 0;
    this.andando = false;
    this.pe = { x: 0, z: 0, y: 0, yaw: 0, pit: 0 };
    this.vivo = 2;
    this.escala = 1;
    this.ritmo = 16.7;
    this.firmes = 0;
    this.descartes = [];
    this.finos = [];
    this.trocas = { sem: [], com: [] }; // peças da casa por fora: só sem o interior, só com ele
    this.interior = null;
    this.reforma = null; // casa de reforma já montada; `ativa` diz se ela está no lugar da de hoje
    this.nevoa = new THREE.Fog('#aebcca', 28, 270);
    this.scene.fog = this.nevoa;
    this.direcao = V(0, 1, 0);
    this.foco = { c: V(1e9), R: 0 };
    this.lodEm = V(1e9);
    this.clara = 1;
    this._gestos();
  }

  // ---------- montagem ----------
  /**
   * modelo: índice já validado; local: { x, y, z, giro } do eixo do modelo no terreno;
   * obter(arquivo) devolve os bytes; aoAvancar(etapa) é chamado quando cada etapa já pode aparecer.
   */
  async carregar(modelo, local, obter, aoAvancar = () => {}) {
    const t0 = performance.now();
    this.marcas = []; // tempos da carga, para conferência
    this.modelo = modelo;
    this.raiz.position.set(local.x, local.y, local.z);
    this.raiz.rotation.y = local.giro;
    this.raiz.updateMatrixWorld(true);
    this.inv = this.raiz.matrixWorld.clone().invert();
    this.valores.uInv.value.copy(this.inv);
    const etapas = [...new Set(modelo.arquivos.map((a) => a.etapa))].sort((a, b) => a - b);
    // Os arquivos vêm todos juntos; cada etapa só espera os dela.
    const bytes = modelo.arquivos.map((a) => obter(a).then((b) => descompactar(b)));
    bytes.forEach((p) => p.catch(() => {}));
    let aberto = 0;
    this.texturas = new Map();
    this.materiais = new Map();
    this.formas = new Map();
    for (const e of etapas) {
      const daqui = new Map();
      for (const [i, a] of modelo.arquivos.entries()) if (a.etapa === e) daqui.set(i, await bytes[i]);
      if (this.morto) return;
      for (const b of daqui.values()) aberto += b.length;
      if (aberto > TETOS.pacoteAberto) throw new Error('Modelo grande demais: arquivos abertos passam do limite');
      this.dados = daqui;
      this.marcas.push(['bytes', Math.round(performance.now() - t0)]);
      if (e === etapas[0]) await this._montarBase();
      if (e === etapas[etapas.length - 1]) await this._montarPlantas();
      if (this.morto) return;
      this.dados = null;
      this.marcas.push(['montou', Math.round(performance.now() - t0)]);
      this.etapa = e;
      await this._compilar(null);
      if (this.morto) return;
      this.marcas.push(['placa', Math.round(performance.now() - t0)]);
      this.foco.R = 0;
      this.lodEm.set(1e9, 0, 0);
      this.sujar();
      aoAvancar(e, etapas.length);
    }
    await this._compilar(this.espelho); // o reflexo e o acabamento usam outra versão dos materiais: prepara sem travar
    this.pronto = true;
    this.sujar();
  }

  /** Prepara os materiais na placa em segundo plano, já com a curva de tom e o alvo em que serão usados. */
  async _compilar(alvo) {
    const { renderer: r, camera: c } = this;
    const antes = [r.toneMapping, r.getRenderTarget(), c.layers.mask];
    r.toneMapping = THREE.CustomToneMapping;
    r.setRenderTarget(alvo);
    c.layers.enable(1);
    const pronto = r.compileAsync(this.scene, c); // os parâmetros são lidos aqui, antes de esperar
    r.toneMapping = antes[0];
    r.setRenderTarget(antes[1]);
    c.layers.mask = antes[2];
    await pronto.catch(() => {});
  }

  _bytes(id) {
    const b = this.modelo.blocos[id];
    const dados = this.dados.get(b.arq);
    if (!dados || b.ini + b.tam > dados.length) throw new Error('Modelo incompleto');
    return dados.subarray(b.ini, b.ini + b.tam);
  }

  _numeros(id, c, y) {
    return decodificar(this._bytes(id), c, y);
  }

  async _imagem(id, opcoes) {
    const t = this.modelo.texturas[id];
    const bytes = this._bytes(t.b);
    const real = tamanhoWebp(bytes);
    if (!real || real.w !== t.w || real.h !== t.h) throw new Error('Modelo inválido: imagem diferente do índice');
    return createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...opcoes });
  }

  async _textura(id) {
    if (this.texturas.has(id)) return this.texturas.get(id);
    const t = this.modelo.texturas[id];
    const k = this.leve ? Math.min(t.leve || 1, t.w > 2048 ? 0.5 : 1) : 1;
    const maior = this.renderer.capabilities.maxTextureSize;
    const f = Math.min(k, maior / t.w, maior / t.h);
    const img = await this._imagem(id, { imageOrientation: 'flipY', ...(f < 1 ? { resizeWidth: Math.round(t.w * f), resizeHeight: Math.round(t.h * f), resizeQuality: 'high' } : {}) });
    const x = new THREE.Texture(img);
    x.flipY = false;
    if (t.cor) x.colorSpace = THREE.SRGBColorSpace;
    if (t.volta) x.wrapS = x.wrapT = THREE.RepeatWrapping;
    if (t.rep) x.repeat.set(...t.rep);
    if (t.semMip) { x.minFilter = THREE.LinearFilter; x.generateMipmaps = false; }
    x.anisotropy = Math.min(t.anis || 1, this.leve ? 4 : 8);
    x.needsUpdate = true;
    this.texturas.set(id, x);
    this.descartes.push(x);
    return x;
  }

  async _material(id) {
    if (this.materiais.has(id)) return this.materiais.get(id);
    const d = this.modelo.materiais[id];
    const p = {};
    if (d.cor) p.color = new THREE.Color().setRGB(...d.cor);
    if (d.lado) p.side = d.lado === 2 ? THREE.DoubleSide : THREE.BackSide;
    if (d.vc) p.vertexColors = true;
    if (d.transp) p.transparent = true;
    if (d.op != null) p.opacity = d.op;
    if (d.semProf) p.depthWrite = false;
    if (d.corte) p.alphaTest = d.corte;
    if (d.base === 'standard') Object.assign(p, { roughness: d.asp ?? 1, metalness: d.metal || 0, envMapIntensity: d.env ?? 1 });
    if (d.emite) Object.assign(p, { emissive: new THREE.Color().setRGB(...d.emite[0]), emissiveIntensity: d.emite[1] });
    for (const [k, t] of Object.entries(d.mapas || {})) p[k] = await this._textura(t);
    const m = new MATERIAL[d.base](p);
    if (d.nor) m.normalScale.set(...d.nor);
    if (d.emite) (this.acesos ||= []).push([m, d.emite[1]]);
    let extras;
    if (d.efeito === 'chao') {
      const c = this.modelo.chao;
      extras = this.uChao = { uSome: { value: 0 }, uFundo: { value: V() }, uTamanho: { value: new THREE.Vector2(...c.tamanho) } };
      const g = [0, 1, 2, 3].map((i) => c.ganhos?.[i] || { x: [0, 1, 2, 3], z: [0, 1, 2, 3], f: 0 }); // gramado mais claro ou escuro por trecho
      Object.assign(extras, { uGanhoX: { value: g.map((y) => new THREE.Vector4(...y.x)) }, uGanhoZ: { value: g.map((y) => new THREE.Vector4(...y.z)) }, uGanho: { value: new THREE.Vector4(...g.map((y) => y.f)) } });
      for (const k of ['tMasc', 'tGrama', 'tBrita', 'tRuido', 'fG', 'fS', 'fB', 'fT', 'fF']) extras[k] = { value: await this._textura(c.texturas[k]) };
    }
    if (d.base !== 'linha' && d.base !== 'basico') aplicarEfeito(m, d.efeito, d.peso ?? 1, this.valores, extras ?? this.luzes);
    this.materiais.set(id, m);
    this.descartes.push(m);
    return m;
  }

  _forma(id) {
    if (this.formas.has(id)) return this.formas.get(id);
    const g = new THREE.BufferGeometry();
    const d = this.modelo.geometrias[id];
    for (const [nome, a] of Object.entries(d.at)) {
      const q = this._numeros(a.b, a.c, a.y);
      if (a.sinal) {
        const meio = a.y === 2 ? 32767 : 127;
        const n = a.y === 2 ? new Int16Array(q.length) : new Int8Array(q.length);
        for (let i = 0; i < q.length; i++) n[i] = q[i] - meio;
        g.setAttribute(nome, new THREE.BufferAttribute(n, a.c, true));
      } else if (a.norma) g.setAttribute(nome, new THREE.BufferAttribute(q, a.c, true));
      else g.setAttribute(nome, new THREE.BufferAttribute(desquantizar(q, a), a.c));
    }
    const i = this._numeros(d.i.b, d.i.c, 4);
    g.setIndex(new THREE.BufferAttribute(d.n < 65536 ? Uint16Array.from(i) : i, 1));
    this.formas.set(id, g);
    this.descartes.push(g);
    return g;
  }

  async _pecas(naEtapa) {
    let desde = performance.now();
    for (const d of this.modelo.malhas) {
      const bloco = this.modelo.blocos[this.modelo.geometrias[d.geo].i.b];
      if (!naEtapa.has(bloco.arq)) continue;
      const o = new (d.linhas ? THREE.LineSegments : THREE.Mesh)(this._forma(d.geo), await this._material(d.material));
      o.castShadow = Boolean(d.sombra);
      o.receiveShadow = Boolean(d.recebe);
      o.name = d.nome || '';
      o.matrixAutoUpdate = false;
      if (d.fino) { o.layers.set(1); this.finos.push(o); }
      if (d.quando) (this.condicao ||= []).push([o, d.quando]);
      if (d.solo) this.solo = o;
      if (d.casa) { this.trocas[d.casa].push(o); o.visible = d.casa === 'sem'; }
      this.grupos[d.camada].add(o);
      if (performance.now() - desde > 24) { await respiro(); desde = performance.now(); }
    }
  }

  /** Abre de uma vez todas as imagens que chegaram nesta etapa. */
  _imagens() {
    const ids = Object.keys(this.modelo.texturas).filter((id) => this.dados.has(this.modelo.blocos[this.modelo.texturas[id].b].arq));
    return Promise.all(ids.map((id) => this._textura(id)));
  }

  _volume(v) {
    const t3 = new THREE.Data3DTexture(this._numeros(v.b, 4, 1), ...v.n);
    t3.format = THREE.RGBAFormat;
    t3.minFilter = t3.magFilter = THREE.LinearFilter;
    t3.needsUpdate = true;
    this.descartes.push(t3);
    return { t3, min: v.min, tam: v.tam };
  }

  _usarVolume({ t3, min, tam }) {
    this.valores.tCeu.value = t3;
    this.valores.uCeuMin.value.fromArray(min);
    this.valores.uCeuTam.value.fromArray(tam);
  }

  async _montarBase() {
    const { luz, chao, agua } = this.modelo;
    await this._imagens();
    // alturas
    const g = chao.grade;
    this.alturas = desquantizar(this._numeros(g.b, 1, 2), g);
    const f = chao.fina;
    if (f) this.finas = Float32Array.from(this._numeros(f.b, 1, 2), (q) => (q ? f.min + (q - 1) * f.esc : NaN));
    // luz do céu medida em cada canto
    this.ceuHoje = this._volume(luz.volume);
    this._usarVolume(this.ceuHoje);
    this.valores.uCeu.value = 1;
    const ceu = await this._textura(luz.panorama);
    ceu.mapping = THREE.EquirectangularReflectionMapping;
    this.ceu = ceu;
    const pm = new THREE.PMREMGenerator(this.renderer);
    const amb = pm.fromEquirectangular(ceu);
    pm.dispose();
    this.descartes.push(amb);
    this.scene.environment = amb.texture;
    this.scene.environmentRotation.y = this.scene.backgroundRotation.y = this.raiz.rotation.y;
    this.fundo = new THREE.Color(luz.fundo);
    this.fundoAgora = this.fundo.clone();
    this.corNevoa = new THREE.Color(luz.nevoa[0]);
    this.sol = new THREE.DirectionalLight(0xffffff, luz.sol[1]);
    const lado = this.leve ? 2048 : 4096;
    this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(lado, lado);
    this.sol.shadow.bias = -0.00045;
    this.sol.shadow.radius = this.leve ? 3 : 5;
    this.sol.shadow.intensity = luz.sombra;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, luz.ceu[2]);
    this.scene.add(this.sol, this.sol.target, this.hemi);
    this._aplicarSol();
    await this._pecas(this.dados);
    await this._agua(agua);
    // tipo de chão em cada ponto, para o capim e a brita de perto
    const img = await this._imagem(chao.texturas.tMasc);
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const q = c.getContext('2d', { willReadFrequently: true });
    q.drawImage(img, 0, 0);
    const m = q.getImageData(0, 0, c.width, c.height).data;
    this.tipos = new Uint8Array(c.width * c.height);
    for (let i = 0; i < this.tipos.length; i++) this.tipos[i] = m[i * 4] > 128 ? 1 : m[i * 4 + 1] > 128 ? 2 : m[i * 4 + 2] > 128 ? 3 : 0;
    this.tiposL = c.width;
    this.tiposA = c.height;
    this.zonas = this._numeros(chao.zonas.b, 1, 1);
    this.colisao = criarColisao(this.modelo.colisao, (x, z) => this.altura(x, z), pointInPolygon);
    this.itens = this.modelo.itens.map((a) => ({ ...a, mundo: V(a.x, this.altura(a.x, a.z), a.z).applyMatrix4(this.raiz.matrixWorld) }));
    this.fim = criarAcabamento(this.renderer, this.scene, this.camera, this.sol, this.direcao, this.leve ? 12 : 40);
  }

  async _agua(d) {
    const a = new Water(this._forma(d.geo), {
      textureWidth: this.leve ? 512 : 1024, textureHeight: this.leve ? 320 : 640, waterNormals: await this._textura(d.ondas), distortionScale: 1,
    });
    const m = a.material;
    m.fragmentShader = FRAGMENTO_AGUA;
    m.uniforms.waterColor.value.setRGB(...d.cor);
    Object.assign(m.uniforms, { tBorda: { value: await this._textura(d.borda) }, uCaixa: { value: new THREE.Vector4(...d.caixa) }, uInv: this.valores.uInv, uClaro: { value: 1 } });
    this.uClaro = m.uniforms.uClaro;
    const espelho = m.uniforms.mirrorSampler.value;
    this.espelho = espelho.renderTarget;
    espelho.generateMipmaps = true;
    espelho.minFilter = THREE.LinearMipmapLinearFilter;
    a.rotation.x = -Math.PI / 2;
    a.position.y = d.y;
    const reflete = a.onBeforeRender;
    const ultima = new THREE.Matrix4();
    this._refletir = () => { ultima.elements[15] = 0; };
    let n = 0;
    a.onBeforeRender = (r, s, c) => { // o reflexo só é refeito quando a câmera muda; no celular, só parada
      if (!this.pronto || c !== this.camera || ultima.equals(c.matrixWorld)) return;
      const p = this.camLocal;
      const longe = pointInPolygon([p.x, p.z], d.contorno) ? 0 : Math.min(...d.contorno.map(([x, z]) => Math.hypot(x - p.x, z - p.z)));
      if (p.y < 12 && longe > 45) return;
      if (this.vivo > 0 && n++ % (this.leve ? 1e6 : 4)) return;
      ultima.copy(c.matrixWorld);
      reflete.call(a, r, s, c);
    };
    this.descartes.push(m, this.espelho);
    this.grupos.agua.add(a);
  }

  async _montarPlantas() {
    await this._imagens();
    await this._pecas(this.dados);
    const p = this.modelo.plantas;
    const mat = await this._material(p.material);
    const q = desquantizar(this._numeros(p.dados.b, 12, 2), p.dados);
    const especieDe = this._numeros(p.especieDe, 1, 1);
    const listas = p.especies.map(() => []);
    const M = new THREE.Matrix4();
    const giro = new THREE.Quaternion();
    const cima = V(0, 1, 0);
    for (let i = 0; i < p.n; i++) {
      const [x, y, z, k, kr, a, sx, inc, dir, r, g, b] = q.subarray(i * 12, i * 12 + 12);
      M.compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(Math.cos(dir), 0, Math.sin(dir)), inc).multiply(giro.setFromAxisAngle(cima, a)), V(kr * sx, k, kr / sx));
      listas[especieDe[i]].push({ x, y, z, id: p.ids[i], m: M.toArray(), c: [r, g, b] });
    }
    this.especies = [];
    for (const [i, e] of p.especies.entries()) {
      if (!listas[i].length) continue;
      const niveis = e.niveis.map((geo) => {
        const m = new THREE.InstancedMesh(this._forma(geo), mat, listas[i].length);
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        m.setColorAt(0, new THREE.Color(1, 1, 1));
        if (e.foraReflexo) m.layers.set(1);
        this.grupos.arvores.add(m);
        this.descartes.push(m);
        return m;
      });
      this.especies.push({ lista: listas[i], niveis });
      if (i % 12 === 11) await respiro();
    }
    this.relva = [];
    for (const r of this.modelo.relva) {
      const max = Math.round(r.max * (this.leve ? 0.35 : 1));
      const m = new THREE.InstancedMesh(this._forma(r.geo), await this._material(r.material), max);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.count = 0;
      m.layers.set(1);
      m.setColorAt(0, new THREE.Color());
      this.grupos.chao.add(m);
      this.finos.push(m);
      this.descartes.push(m);
      this.relva.push({ ...r, max, m });
    }
    this.relvaEm = [1e9, 1e9];
  }

  // ---------- chão ----------
  _foto(x, z) {
    const [a, b, c, d, e, f] = this.modelo.chao.paraFoto;
    return [a * x + b * z + c, d * x + e * z + f];
  }

  /** Altura do chão desenhado, no eixo do modelo. */
  altura(x, z) {
    const { grade: g, fina: f, foto } = this.modelo.chao;
    if (f && x > f.x && z > f.z && x < f.x + f.nx * f.p && z < f.z + f.nz * f.p) {
      const a = (x - f.x) / f.p;
      const b = (z - f.z) / f.p;
      const i = Math.min(f.nx - 2, a | 0);
      const j = Math.min(f.nz - 2, b | 0);
      const o = j * f.nx + i;
      const h = (this.finas[o] * (1 - a + i) + this.finas[o + 1] * (a - i)) * (1 - b + j) + (this.finas[o + f.nx] * (1 - a + i) + this.finas[o + f.nx + 1] * (a - i)) * (b - j);
      if (!Number.isNaN(h)) return h;
    }
    const [px, py] = this._foto(x, z);
    const fx = THREE.MathUtils.clamp((px / foto[0]) * g.nx, 0, g.nx - 1e-4);
    const fz = THREE.MathUtils.clamp((py / foto[1]) * g.nz, 0, g.nz - 1e-4);
    const i = fx | 0;
    const j = fz | 0;
    const o = j * (g.nx + 1) + i;
    const h = this.alturas;
    return (h[o] * (1 - fx + i) + h[o + 1] * (fx - i)) * (1 - fz + j) + (h[o + g.nx + 1] * (1 - fx + i) + h[o + g.nx + 2] * (fx - i)) * (fz - j);
  }

  /** Altura do chão desenhado num ponto do terreno do Estúdio, ou null fora do modelo. */
  alturaNoTerreno(x, z) {
    if (!this.etapa) return null;
    const p = V(x, 0, z).applyMatrix4(this.inv);
    const [px, py] = this._foto(p.x, p.z);
    const [w, h] = this.modelo.chao.foto;
    if (px < 0 || py < 0 || px > w || py > h) return null;
    return this.altura(p.x, p.z) + this.raiz.position.y;
  }

  _tipo(x, z) {
    const [px, py] = this._foto(x, z);
    const [w, h] = this.modelo.chao.foto;
    return this.tipos[Math.floor((py / h) * this.tiposA) * this.tiposL + Math.floor((px / w) * this.tiposL)] || 0;
  }

  _zona(x, z, t) {
    const d = this.modelo.chao.zonas;
    const [px, py] = this._foto(x, z);
    const i = THREE.MathUtils.clamp(Math.floor((px * d.metro) / d.passo), 0, d.nx - 1);
    const j = THREE.MathUtils.clamp(Math.floor((py * d.metro) / d.passo), 0, d.nz - 1);
    const q = d.lista[this.zonas[j * d.nx + i]];
    return q && (q.tipo === 'grama') === (t === 1) ? q : d.lista[t === 1 ? 0 : 1];
  }

  /** Capim, pedrinhas e folhas só em volta da câmera, sempre nos mesmos lugares. */
  _semear(liga) {
    if (!this.relva) return;
    for (const r of this.relva) r.m.visible = liga;
    const { x: cx, z: cz } = this.camLocal;
    if (!liga || Math.hypot(cx - this.relvaEm[0], cz - this.relvaEm[1]) < 1.1) return;
    this.relvaEm = [cx, cz];
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const cima = V(0, 1, 0);
    const C = new THREE.Color();
    const k = this.leve ? 0.62 : 1;
    const MODO = { capim: [7.5 * k, 0.105, 1, 1, -0.004], pedra: [4.6 * k, 0.075, 2, 0.66, 0.002], folha: [8 * k, 0.4, 1, 1.5, 0.018] };
    for (const { papel, m, max } of this.relva) {
      const [R, passo, t0, esc, sobe] = MODO[papel];
      const grama = t0 === 1;
      let n = 0;
      const i1 = Math.ceil((cx + R) / passo);
      const j1 = Math.ceil((cz + R) / passo);
      for (let i = Math.floor((cx - R) / passo); i <= i1 && n < max; i++) {
        for (let j = Math.floor((cz - R) / passo); j <= j1 && n < max; j++) {
          const h = (s) => acaso(i, j, s);
          const x = (i + h(1)) * passo;
          const z = (j + h(2)) * passo;
          const d = Math.hypot(x - cx, z - cz);
          if (d > R || h(5) < (d / R) ** 2 * 0.9) continue;
          const t1 = this._tipo(x, z);
          if (!t1 || this._tipo(x + (h(8) - 0.5) * 0.42, z + (h(9) - 0.5) * 0.42) !== t0) continue;
          const zona = this._zona(x, z, t0);
          const beira = grama && (t1 !== 1 || [[0.16, 0], [0, 0.16], [-0.16, 0], [0, -0.16]].some(([a, b]) => this._tipo(x + a, z + b) !== 1)) ? 1.7 : 1;
          const seca = !grama && h(6) > 0.955;
          const tufo = 1 + (0.55 * Math.max(0, Math.sin(x * 1.9 + 2.1 * Math.sin(z * 1.3)) * Math.sin(z * 2.3 + x * 0.7) - 0.62)) / 0.38;
          const s = esc * (0.6 + h(3) * 0.9) * (seca ? 1.9 : 1) * (grama ? ((zona.altura || 32) / 48) * beira * tufo : seca ? 1 : (zona.granulometria || 25) / 25);
          m.setMatrixAt(n, M.compose(V(x, this.altura(x, z) + sobe, z), Q.setFromAxisAngle(cima, h(4) * TAU), V(s, s * (seca ? 0.16 : grama ? 1 : 0.7), s)));
          const a = h(6);
          const b = h(7);
          if (papel === 'folha') C.setRGB(0.2 + a * 0.2, 0.11 + a * 0.12, 0.045 + b * 0.04);
          else if (papel === 'pedra') {
            const v = 0.12 + a * 0.2;
            if (a > 0.955) C.setRGB(0.3 + b * 0.2, 0.17 + b * 0.12, 0.08);
            else C.setRGB(v * (1.04 + b * 0.12), v, v * 0.94);
          } else if (a > 0.94) C.setHSL(0.13, 0.4, 0.42);
          else {
            const [H, S, L] = zona.tom || [0.172, 0.4, 0.34];
            const p = 0.5 + 0.28 * Math.sin(x * 0.9 + 1.7 * Math.sin(z * 0.6)) + 0.22 * Math.sin(z * 1.7 - x * 0.45);
            C.setHSL(H + p * 0.06 + a * 0.03, S + p * 0.1, L - 0.03 - p * 0.08 + b * 0.09);
          }
          m.setColorAt(n++, C);
        }
      }
      m.count = n;
      m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
    }
  }

  // ---------- luz ----------
  /** Hora do dia do Estúdio. Até a pessoa mexer na hora ou no mês, vale a luz com que o modelo foi feito. */
  definirSol(direcao, elevacao, chave) {
    this.hora = { direcao: V(direcao.x, direcao.y, direcao.z).normalize(), elevacao };
    if (this.chaveSol === undefined) this.chaveSol = chave;
    else if (chave !== this.chaveSol) this.porHora = true;
    this.chaveAgora = chave;
    if (this.sol) this._aplicarSol();
  }

  luzOriginal() {
    this.porHora = false;
    this.chaveSol = this.chaveAgora;
    this._aplicarSol();
  }

  _aplicarSol() {
    const { luz } = this.modelo;
    const original = V(...luz.direcao).transformDirection(this.raiz.matrixWorld);
    const el = this.porHora ? this.hora.elevacao : 90;
    this.direcao.copy(this.porHora ? this.hora.direcao : original);
    this.direcao.y = Math.max(this.direcao.y, 0.06);
    this.direcao.normalize();
    const forca = ss(el, -1, 14);
    const claro = 0.07 + 0.93 * ss(el, -9, 16);
    const noite = 1 - ss(el, -9, 6);
    this.clara = claro;
    this.sol.intensity = luz.sol[1] * forca;
    this.sol.color.setRGB(...luz.sol[0]).lerp(POENTE, 0.7 * (1 - ss(el, 3, 28)));
    this.hemi.color.setRGB(...luz.ceu[0]).lerp(NOITE, noite * 0.6);
    this.hemi.groundColor.setRGB(...luz.ceu[1]).lerp(NOITE, noite * 0.5);
    this.hemi.intensity = luz.ceu[2] * claro;
    this.scene.environmentIntensity = luz.ambiente * claro;
    this.scene.backgroundIntensity = claro;
    this.valores.uLampada.value.set(1, 0.8, 0.56).multiplyScalar(0.7 + 5 * (1 - claro)); // de noite a casa fica acesa
    this.valores.uForca.value = 1 + 1.5 * (1 - claro);
    this.fundoAgora.copy(this.fundo).multiplyScalar(claro);
    this.nevoa.color.copy(this.corNevoa).multiplyScalar(claro);
    if (this.uClaro) this.uClaro.value = claro;
    for (const [m, i] of this.acesos || []) m.emissiveIntensity = i * claro;
    this.claro = claro;
    this._acenderReforma();
    this.foco.R = 0;
    this.sujar();
  }

  _sombra(c, R) {
    if (R === this.foco.R && c.distanceTo(this.foco.c) < R * 0.28) return;
    this.foco.c.copy(c);
    this.foco.R = R;
    const s = this.sol;
    s.target.position.copy(c).applyMatrix4(this.raiz.matrixWorld);
    s.position.copy(s.target.position).addScaledVector(this.direcao, 160);
    s.target.updateMatrixWorld();
    Object.assign(s.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 330 });
    s.shadow.camera.updateProjectionMatrix();
    s.shadow.normalBias = R / 900;
    this.renderer.shadowMap.needsUpdate = true;
  }

  // ---------- ligar, vistas e caminhada ----------
  ligar() {
    if (this.ligado || !this.etapa) return;
    const { camera: c, controls: o, renderer: r } = this;
    this.antes = {
      fov: c.fov, near: c.near, far: c.far, razao: r.getPixelRatio(), tom: r.toneMapping, exposicao: r.toneMappingExposure,
      o: Object.fromEntries(['dampingFactor', 'maxPolarAngle', 'minDistance', 'maxDistance', 'zoomToCursor'].map((k) => [k, o[k]])),
    };
    this.ligado = true;
    c.layers.enable(1);
    c.far = 1400;
    Object.assign(o, { dampingFactor: 0.12, maxPolarAngle: 1.5, minDistance: 2.5, maxDistance: 330, zoomToCursor: true });
    this.razao = Math.min(window.devicePixelRatio || 1, this.leve ? 1.25 : 1.5);
    this.escala = 1;
    r.setPixelRatio(this.razao);
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = this.modelo.luz.exposicao;
    this.sujar();
  }

  desligar() {
    if (!this.ligado) return;
    const { camera: c, controls: o, renderer: r, antes: a } = this;
    this.caminhar(false);
    this.ligado = false;
    c.layers.disable(1);
    Object.assign(c, { fov: a.fov, near: a.near, far: a.far });
    c.updateProjectionMatrix();
    Object.assign(o, a.o);
    r.setPixelRatio(a.razao);
    r.toneMapping = a.tom;
    r.toneMappingExposure = a.exposicao;
    r.shadowMap.needsUpdate = true;
    this.fim?.soltar();
    this.fim?.zerar();
  }

  /** Vista pedida pelos botões 2D, 3D e Passeio. */
  enquadrar(modo, nome = 'geral') {
    this.caminhar(modo === 'walk');
    if (modo === 'walk') return;
    const [p, a] = this.modelo.vistas[nome];
    const alvo = V(...a).applyMatrix4(this.raiz.matrixWorld);
    this.controls.target.copy(alvo);
    // vistas.topo: altura da vista de cima em metros (terreno pequeno pede câmera mais baixa); sem ela, 150 m como no sítio.
    const topo = Number(this.modelo.vistas.topo) > 0 ? Number(this.modelo.vistas.topo) : 150;
    if (modo === 'top') this.camera.position.set(alvo.x, alvo.y + topo / Math.min(1, this.camera.aspect), alvo.z + 0.01);
    else {
      const de = V(...p).applyMatrix4(this.raiz.matrixWorld);
      this.camera.position.copy(alvo).addScaledVector(de.sub(alvo), 1 / Math.min(1, this.camera.aspect * 0.9));
    }
    this.controls.update();
    this.sujar();
  }

  caminhar(on) {
    this.andando = on;
    this.controls.enabled = !on;
    this.camera.fov = on ? 62 : 38;
    if (on) {
      const { x, z, alvo } = this.modelo.vistas.caminhar;
      Object.assign(this.pe, { x, z, y: this.colisao.piso(x, z, this._terreo(x, z)), yaw: Math.atan2(-(alvo[0] - x), -(alvo[1] - z)), pit: 0.02 });
      this._olhar();
    }
    this.camera.updateProjectionMatrix();
    this.sujar();
  }

  /** Põe a pessoa em pé num ponto, olhando para outro. */
  _porEm(x, z, [ax, az]) {
    if (!this.andando) this.caminhar(true);
    Object.assign(this.pe, { x, z, y: this.colisao.piso(x, z, this._terreo(x, z)), yaw: Math.atan2(-(ax - x), -(az - z)), pit: 0 });
    this._olhar();
    this._porta();
    this.sujar();
  }

  _olhar() {
    const { pe, camera } = this;
    camera.position.set(pe.x, pe.y + 1.65, pe.z).applyMatrix4(this.raiz.matrixWorld);
    camera.rotation.set(pe.pit, pe.yaw + this.raiz.rotation.y, 0, 'YXZ');
    // a órbita continua daqui quando a pessoa sair do passeio
    this.controls.target.copy(camera.position).add(camera.getWorldDirection(V()).multiplyScalar(6));
  }

  _passo(dt) {
    const t = (...k) => k.some((x) => this.teclas.has(x));
    const { pe } = this;
    const f = (t('KeyW', 'ArrowUp') ? 1 : 0) - (t('KeyS', 'ArrowDown') ? 1 : 0);
    const l = (t('KeyD') ? 1 : 0) - (t('KeyA') ? 1 : 0);
    const g = (t('ArrowLeft') ? 1 : 0) - (t('ArrowRight') ? 1 : 0);
    const v = (t('ShiftLeft', 'ShiftRight') ? 4.2 : 1.7) * dt;
    pe.yaw += g * dt * 1.6;
    if (f || l) {
      const n = Math.hypot(f, l);
      const s = Math.sin(pe.yaw);
      const c = Math.cos(pe.yaw);
      this.colisao.andar(pe, ((-s * f + c * l) / n) * v, ((-c * f - s * l) / n) * v);
    }
    pe.y += (this.colisao.piso(pe.x, pe.z, pe.y) - pe.y) * Math.min(1, dt * 9);
    this._olhar();
    this._porta();
  }

  /** Altura de quem chega de fora a um ponto: o chão do térreo, nunca o andar de cima. */
  _terreo(x, z) {
    return Math.max(0, this.altura(x, z));
  }

  // ---------- casa de reforma ----------
  /**
   * Monta a casa de reforma (índice próprio, mesmo formato), escondida, junto das camadas do modelo. Do pacote vêm o
   * exterior e os cômodos novos; os que já existem são montados como na casa de hoje, a partir da planta que ele traz.
   * A anterior, se houver, sai antes; o que falhar no meio não fica na cena.
   */
  async carregarReforma(modelo, obter) {
    const bytes = await Promise.all(modelo.arquivos.map((a) => obter(a).then((b) => descompactar(b))));
    if (this.morto) return;
    this.soltarReforma();
    const info = modelo.reforma;
    const acesas = this.leve ? Math.min(8, info.lampadas.length) : info.lampadas.length; // no celular, só as mais perto
    // Mesmas rotinas de montagem, com dados, listas e descartes próprios.
    const f = Object.assign(Object.create(this), {
      modelo, dados: new Map(bytes.entries()), texturas: new Map(), materiais: new Map(), formas: new Map(), finos: [], trocas: { sem: [], com: [] },
      grupos: Object.fromEntries(Object.keys(this.grupos).map((k) => [k, new THREE.Group()])),
      luzes: lampadasFixas(info.lampadas.slice(0, acesas), info.queda),
      acesos: [], descartes: [],
    });
    const grupos = [];
    const soltar = () => {
      for (const g of grupos) g.removeFromParent();
      for (const d of f.descartes) d.dispose?.();
      for (const t of f.texturas.values()) t.image?.close?.();
    };
    try {
      const volume = f._volume(modelo.luz.volume);
      await f._imagens();
      await f._pecas(f.dados);
      if (this.morto) return soltar();
      for (const [k, g] of Object.entries(f.grupos)) {
        if (!g.children.length) continue;
        for (const o of g.children) this._vidro(o, f);
        g.visible = false;
        grupos.push(g);
        this.grupos[k].add(g);
        g.updateMatrixWorld(true);
      }
      const pecas = grupos.flatMap((g) => g.children);
      const colisao = somarReforma(this.modelo.colisao, modelo.colisao, info.caixa);
      const antes = colisao.paredes.length - modelo.colisao.paredes.length; // as dele vêm no fim da lista
      const planta = info.planta;
      this.reforma = {
        info, volume, grupos, soltar, ativa: false, luzes: f.luzes, acesas, acesos: f.acesos, noite: luzesDaNoite(pecas),
        vidros: pecas.filter((o) => o.userData.porDentro),
        tingidas: pecas.filter((o) => o.name === info.tinge?.nome),
        fonte: {
          texto: JSON.stringify(planta), trocas: f.trocas, colisao,
          casa: { ...info.casa, paredes: info.casa.paredes.map((i) => i + antes), redondos: [] },
          area: { rooms: planta.rooms.filter((r) => !r.externo), height: planta.height },
        },
      };
      this._acenderReforma();
      await this._compilar(null);
    } catch (err) {
      this.reforma = null;
      soltar();
      throw err;
    }
  }

  /** Tira a casa de reforma da cena e libera o que era só dela. */
  soltarReforma() {
    const r = this.reforma;
    if (!r) return;
    this.usarReforma(false);
    this.reforma = null;
    r.soltar();
  }

  _acenderReforma() {
    const r = this.reforma;
    if (!r) return;
    const claro = this.claro ?? 1;
    for (const [m, i] of r.acesos) m.emissiveIntensity = i * claro;
    acender(r.noite, claro);
  }

  /** Vidro da casa: por fora é escuro; para quem está dentro, deixa ver o jardim. */
  _vidro(o, f) {
    if (!['janela', 'vidro', 'vidroDuplo'].includes(o.name)) return;
    const m = o.material.clone();
    Object.assign(m, { transparent: true, opacity: 0.12, roughness: 0.9, metalness: 0, depthWrite: false });
    m.color.set('#b9d3de');
    aplicarEfeito(m, 'padrao', 1, this.valores, f.luzes);
    f.descartes.push(m);
    o.userData.porFora = o.material;
    o.userData.porDentro = m;
  }

  get reformaAtiva() {
    return Boolean(this.reforma?.ativa);
  }

  /** A casa que vale agora: a de hoje (casa.json) ou a da reforma. */
  get _fonte() {
    return this.reformaAtiva ? this.reforma.fonte : { texto: this.textoCasa, casa: this.modelo.casa, colisao: this.modelo.colisao, area: this.areaCasa, trocas: this.trocas };
  }

  /** Põe a casa de reforma no lugar da de hoje (ou volta). Quem estiver dentro sai pela frente. */
  usarReforma(on) {
    const r = this.reforma;
    if (!r || r.ativa === Boolean(on)) return;
    const { dentro } = this;
    this._trocar(false);
    this.interior?.soltar();
    this.interior = null;
    this._casaVindo = null;
    this.casaFalhou = false;
    r.ativa = Boolean(on);
    for (const k of ['construcoes', 'cercas']) {
      for (const o of this.grupos[k].children) if (!o.isGroup && !r.info.mantem.some((p) => o.name.startsWith(p))) o.visible = !on;
    }
    for (const g of r.grupos) g.visible = r.ativa;
    for (const o of r.vidros) o.material = o.userData.porFora;
    this._usarVolume(on ? r.volume : this.ceuHoje);
    this._trocar(false);
    this.lodEm.set(1e9, 0, 0);
    this._colidir(this._fonte.colisao);
    this._dentro = undefined;
    if (dentro) this.sair();
  }

  // ---------- casa por dentro ----------
  /** Casa de hoje: { texto (casa.json), planta (já conferida) } ou null. Trocar refaz o interior; o antigo fica até o novo chegar. */
  definirCasa(casa) {
    const texto = casa?.texto || null;
    if (texto === this.textoCasa) return;
    this.textoCasa = texto;
    this.areaCasa = casa && { rooms: casa.planta.rooms.filter((r) => !r.externo), height: casa.planta.height };
    if (this.reformaAtiva) return; // a de hoje é montada de novo quando voltar
    this.casaFalhou = false;
    this._casaVindo = null;
    if (this.interior && texto) this.abrirCasa();
    else this._tirarCasa();
  }

  /** O pacote antigo não diz o que o interior troca: nele a casa continua abrindo à parte. */
  get temCasa() {
    return Boolean((this.reformaAtiva || (this.textoCasa && this.modelo?.casa)) && this.colisao && !this.casaFalhou);
  }

  get dentro() {
    if (!this.andando) return false;
    const { x, z } = this.pe;
    if (this.reformaAtiva && this.reforma.info.comodos.some(([a, b, c, d]) => x > a && x < c && z > b && z < d)) return true;
    return Boolean(this.interior && naCasa(this.interior.planta, x, z));
  }

  abrirCasa() {
    const { texto, casa, colisao } = this._fonte;
    const reforma = this.reformaAtiva ? this.reforma.info : null;
    const velho = () => this.morto || texto !== this._fonte.texto || reforma !== (this.reformaAtiva ? this.reforma.info : null);
    this._casaVindo ||= montarInterior({ plano: JSON.parse(texto), casa, colisao, valores: this.valores, leve: this.leve }).then(async (novo) => {
      if (velho()) return novo.soltar();
      if (reforma) {
        novo.colisao = noTerreo(novo.colisao, reforma.caixa, reforma.terreo);
        // no mesmo plano das paredes da reforma, o acabamento do cômodo é que aparece
        novo.estrutura.traverse((o) => { if (o.isMesh) o.material.polygonOffsetFactor = o.material.polygonOffsetUnits = -1; });
      }
      novo.grupo.visible = false;
      this.grupos.construcoes.add(novo.grupo);
      novo.grupo.updateMatrixWorld(true);
      await this._compilar(null);
      if (velho()) return novo.soltar();
      this._trocar(false);
      this.interior?.soltar();
      this.interior = novo;
      this._colidir(novo.colisao);
      return undefined;
    }).catch((err) => {
      if (velho()) return;
      this.casaFalhou = true;
      this._tirarCasa();
      this.aoFalharCasa?.(err);
    });
    return this._casaVindo;
  }

  _tirarCasa() {
    if (!this.interior) return;
    const { dentro } = this;
    this._trocar(false);
    this.interior.soltar();
    this.interior = null;
    this._colidir(this._fonte.colisao);
    if (dentro) this.sair(); // sem o interior as portas voltam a ser parede
  }

  _colidir(dados) {
    this.colisao = criarColisao(dados, (x, z) => this.altura(x, z), pointInPolygon);
    const { pe } = this;
    if (this.andando && !this.colisao.cabe(pe.x, pe.z, pe.y)) this.sair(); // a planta mudou e pôs uma parede em cima da pessoa
    this.foco.R = 0;
    this.sujar();
  }

  /** Leva para dentro da casa. Falso se o interior não pôde ser montado. */
  async entrar() {
    await this.abrirCasa();
    if (!this.interior || !this.ligado) return false;
    const { eye, look } = this.interior.inicio;
    const { x, z, alvo } = this.reformaAtiva ? this.reforma.info.inicio : { x: eye.x, z: eye.z, alvo: [look.x, look.z] };
    this._porEm(x, z, alvo);
    return true;
  }

  /** Leva para fora, em frente à porta. */
  sair() {
    const { x, z, alvo } = this.reformaAtiva ? this.reforma.info.saida : this.modelo.casa.saida;
    this._porEm(x, z, alvo);
  }

  _porta() {
    if (this.dentro === this._dentro) return;
    this._dentro = this.dentro;
    this.aoPassarPorta?.(this._dentro);
  }

  /** Escolhe, pela distância, entre o interior e as peças simples do pacote. */
  _verCasa(c) {
    const r = this.reforma;
    if (r?.ativa) {
      const { dentro } = this;
      for (const o of r.vidros) o.material = dentro ? o.userData.porDentro : o.userData.porFora;
      if (r.info.lampadas.length > r.acesas) mirarLampadas(r.luzes, maisPertas(r.info.lampadas, r.acesas, c.x, c.y, c.z));
      // acima das paredes de um cômodo montado pela planta, o fechamento acompanha o acabamento dele
      const tom = dentro && this.interior && naCasa(this.interior.planta, this.pe.x, this.pe.z) ? r.info.tinge?.cor : '#ffffff';
      for (const o of r.tingidas) o.material.color.set(tom);
    }
    const { area } = this._fonte;
    if (!this.temCasa || !area.rooms.length) return;
    const i = this.interior;
    const v = oQueMostrar(distanciaDaCasa(area, c.x, c.y, c.z), this.leve);
    if (v.buscar && this.pronto) this.abrirCasa();
    if (!i) return;
    i.mobilia.visible = v.moveis;
    if (i.grupo.visible !== v.casa) this._trocar(v.casa);
  }

  _trocar(on) {
    const { trocas } = this._fonte;
    if (this.interior) this.interior.grupo.visible = on;
    for (const o of trocas.sem) o.visible = !on;
    for (const o of trocas.com) o.visible = on;
    this.foco.R = 0;
  }

  _gestos() {
    let antes = null;
    const el = this.canvas;
    this._baixo = (e) => { if (this.andando && this.ligado && e.isPrimary) antes = [e.clientX, e.clientY]; };
    this._move = (e) => {
      if (!antes || !e.isPrimary) return;
      this.pe.yaw -= (e.clientX - antes[0]) * 0.0032;
      this.pe.pit = THREE.MathUtils.clamp(this.pe.pit - (e.clientY - antes[1]) * 0.0032, -1.3, 1.3);
      antes = [e.clientX, e.clientY];
    };
    this._solta = () => { antes = null; };
    el.addEventListener('pointerdown', this._baixo);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._solta);
    window.addEventListener('pointercancel', this._solta);
  }

  /** Zona de cobertura do chão no ponto do mundo (usada ao clicar duas vezes no gramado/forração). */
  zonaEm(pontoMundo) {
    const d = this.modelo?.chao?.zonas;
    if (!d || !this.zonas) return null;
    const local = pontoMundo.clone().applyMatrix4(this.inv);
    const [px, py] = this._foto(local.x, local.z);
    if (px < 0 || py < 0 || px >= this.modelo.chao.foto[0] || py >= this.modelo.chao.foto[1]) return null;
    const i = THREE.MathUtils.clamp(Math.floor((px * d.metro) / d.passo), 0, d.nx - 1);
    const j = THREE.MathUtils.clamp(Math.floor((py * d.metro) / d.passo), 0, d.nz - 1);
    return d.lista[this.zonas[j * d.nx + i]] || null;
  }

  // ---------- escolher e mostrar ----------
  /** Planta, zona do chão ou canteiro sob o ponto da tela, sem atravessar parede nem telhado. */
  itemEm(clientX, clientY) {
    if (!this.itens) return null;
    const r = this.canvas.getBoundingClientRect();
    const ponto = { x: clientX - r.left, y: clientY - r.top };
    const c = this.camera;
    c.updateMatrixWorld();
    const h = r.height / 2 / Math.tan((c.fov * Math.PI) / 360);
    const raio = new THREE.Raycaster();
    raio.setFromCamera(new THREE.Vector2((ponto.x / r.width) * 2 - 1, 1 - (ponto.y / r.height) * 2), c);
    const casa = this.grupos.construcoes.visible ? raio.intersectObjects(this.grupos.construcoes.children, false)[0]?.distance : undefined;
    const p = V();
    const projetar = (a) => {
      p.copy(a.mundo);
      p.y += a.altura * 0.55;
      const dist = p.distanceTo(c.position);
      p.project(c);
      return p.z < 1 ? { x: ((p.x + 1) / 2) * r.width, y: ((1 - p.y) / 2) * r.height, dist, escala: h / dist } : null;
    };
    const plantas = this.itens.filter((i) => i.tipo !== 'canteiro' && this.grupos.arvores.visible)
      .map((de) => ({ de, mundo: de.mundo, altura: de.altura * (de.fh || 1), copa: de.copa * (de.fc || 1) }));
    const hitPlanta = itemNaTela(plantas, ponto, projetar, casa ?? Infinity)?.de || null;
    if (hitPlanta) return hitPlanta;
    const hitChao = this.pontoNoChao(raio);
    if (hitChao && hitChao.distanceTo(c.position) < (casa ?? Infinity)) {
      const z = this.zonaEm(hitChao);
      if (z && (z.titulo || z.cientifico || z.obs)) {
        return {
          id: `zona:${z.nome}`,
          cod: z.cod || 'Z',
          tipo: 'solo',
          nome: z.titulo || z.nome,
          certeza: z.cientifico || '',
          posicao: z.obs || '',
          fonte: 'camada do chão',
        };
      }
    }
    const canteiros = this.itens.filter((i) => i.tipo === 'canteiro' && this.grupos.canteiros.visible)
      .map((de) => ({ de, mundo: de.mundo, altura: de.altura * (de.fh || 1), copa: de.copa * (de.fc || 1) }));
    return itemNaTela(canteiros, ponto, projetar, casa ?? Infinity)?.de || null;
  }

  mostrarCamada(nome, on) {
    if (!this.grupos[nome]) return;
    this.grupos[nome].visible = Boolean(on);
    this.foco.R = 0;
    this.sujar();
  }

  /** Pontos do chão desenhado tocados por um raio (para medir e desenhar em cima). */
  pontoNoChao(raycaster) {
    return this.solo ? raycaster.intersectObject(this.solo, false)[0]?.point || null : null;
  }

  // ---------- quadro ----------
  sujar() {
    this.vivo = Math.max(this.vivo, 2);
  }

  /** Tamanho estimado das plantas com ficha: Map de id para { h, c } (vezes a altura e a copa de hoje). Vazio = hoje. */
  crescerPlantas(fatores) {
    if (!this.especies) return;
    const chave = [...fatores].map(([id, f]) => `${id}:${f.h}:${f.c}`).join();
    if (chave === (this._crescidas || '')) return;
    this._crescidas = chave;
    const base = new Map(this.itens.map((i) => [i.id, i]));
    for (const i of this.itens) { const f = fatores.get(i.id); i.fh = f?.h || 1; i.fc = f?.c || 1; }
    for (const { lista } of this.especies) {
      for (const a of lista) {
        if (!a.id) continue;
        a.m0 ||= a.m;
        const f = fatores.get(a.id);
        a.m = a.m0;
        if (!f) continue;
        const p = base.get(a.id);
        const y = this.altura(p.x, p.z);
        a.m = a.m0.map((v, k) => (k < 3 || (k > 7 && k < 11) ? v * f.c : k > 3 && k < 7 ? v * f.h : v));
        a.m[12] = p.x + (a.m0[12] - p.x) * f.c;
        a.m[13] = y + (a.m0[13] - y) * f.h;
        a.m[14] = p.z + (a.m0[14] - p.z) * f.c;
      }
    }
    this.lodEm.set(1e9, 0, 0);
    this.foco.R = 0;
    this._refletir?.();
    this.sujar();
  }

  /** Leva a câmera para perto de uma planta, sem mudar a direção do olhar. */
  olharPlanta(id) {
    const i = this.itens?.find((x) => x.id === id);
    if (!i || !this.ligado) return;
    if (this.andando) return;
    const alvo = i.mundo.clone();
    alvo.y += i.altura * 0.5;
    const de = this.camera.position.clone().sub(this.controls.target);
    if (de.y < de.length() * 0.35) de.y = de.length() * 0.35;
    this.camera.position.copy(alvo).add(de.setLength(Math.max(12, i.altura * 3.2)));
    this.controls.target.copy(alvo);
    this.controls.update();
    this.sujar();
  }

  _niveis(d0, d1) {
    const cam = this.camLocal;
    for (const { lista, niveis } of this.especies || []) {
      const n = [0, 0, 0];
      for (const a of lista) {
        const d = Math.hypot(a.x - cam.x, a.y + 2 - cam.y, a.z - cam.z);
        const k = d < d0 * (a.id ? 1.55 : 0.85) ? 0 : d < d1 * (a.id ? 1.5 : 1) ? 1 : 2;
        niveis[k].instanceMatrix.array.set(a.m, n[k] * 16);
        niveis[k].instanceColor.array.set(a.c, n[k]++ * 3);
      }
      niveis.forEach((m, i) => {
        m.count = n[i];
        m.visible = n[i] > 0;
        m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
      });
    }
  }

  _preparar() {
    const { camera, pe } = this;
    const c = (this.camLocal = camera.position.clone().applyMatrix4(this.inv));
    const alvo = this.andando ? V(pe.x - Math.sin(pe.yaw) * 14, 0, pe.z - Math.cos(pe.yaw) * 14) : this.controls.target.clone().applyMatrix4(this.inv);
    const d = this.andando ? 14 : c.distanceTo(alvo);
    const acima = c.y - this.altura(THREE.MathUtils.clamp(c.x, -60, 60), THREE.MathUtils.clamp(c.z, -60, 60));
    const baixo = acima < 16;
    camera.near = d > 60 ? 2 : 0.12;
    camera.updateProjectionMatrix();
    for (const [o, q] of this.condicao || []) o.visible = q === 'baixo' ? baixo : acima > 7;
    // A névoa nunca é desligada, só afastada: ligar e desligar refaz todos os materiais.
    const [, perto, longe] = this.modelo.luz.nevoa;
    this.nevoa.near = baixo ? perto : 1e5;
    this.nevoa.far = baixo ? longe : 1e6;
    this.uChao.uSome.value = baixo ? 0 : 1;
    const tom = this.fundoAgora.getHex(THREE.SRGBColorSpace);
    this.uChao.uFundo.value.set((tom >> 16) / 255, ((tom >> 8) & 255) / 255, (tom & 255) / 255);
    this.scene.background = baixo ? this.ceu : this.fundoAgora;
    if (c.distanceTo(this.lodEm) > 0.9 + d * 0.02) {
      this.lodEm.copy(c);
      const k = this.leve ? 0.55 : 1;
      this._niveis(d > 70 ? 0 : 12 * k, (d > 120 ? 36 : 34) * k);
    }
    this._semear(acima < 6);
    this._verCasa(c);
    this._sombra(d > 90 ? V(8, 0, 0) : alvo.setY(0), d > 90 ? 92 : d > 32 ? 46 : 27);
  }

  /** Um quadro. Em movimento a resolução cai se a placa não acompanha; parada, volta ao total e recebe o acabamento. */
  quadro(t = performance.now()) {
    const bruto = t - (this.tq ?? t);
    this.tq = t;
    if (this.andando) this._passo(Math.min(0.05, bruto / 1000));
    this.camera.updateMatrixWorld();
    const m = this.camera.matrixWorld.elements;
    if (!this.camAntes || m.some((v, i) => Math.abs(v - this.camAntes[i]) > 1e-6)) {
      this.camAntes = [...m];
      this.sujar();
    }
    if (this.vivo > 0) {
      this.vivo--;
      if (this.voltou && this.ultima < 1) this.escala = Math.min(1, this.ultima + 0.05);
      if (bruto < 120 && !this.voltou) {
        this.ritmo += (bruto - this.ritmo) * 0.12;
        if (++this.firmes > 14 && this.ritmo > (this.leve ? 26 : 18.5) && this.escala > 0.55) {
          this.escala = Math.max(0.55, this.escala - 0.1);
          this.firmes = 0;
          this.ritmo = 16.7;
        }
      }
      this.voltou = false;
      this._razao(this.escala);
      this.desenhar();
      this.fim.zerar();
      this.parou = t;
    } else if (this.pronto && t - this.parou > 140) { // durante a carga o acabamento só atrasaria as plantas
      if (!this.voltou) {
        this.ultima = this.escala;
        this._razao(1);
      }
      this.fim.passo(this.finos);
      this.firmes = 0;
      this.ritmo = 16.7;
      this.voltou = true;
    }
  }

  _razao(k) {
    const r = this.razao * k;
    if (Math.abs(this.renderer.getPixelRatio() - r) > 1e-3) this.renderer.setPixelRatio(r);
  }

  desenhar() {
    this._preparar();
    this.renderer.render(this.scene, this.camera);
  }

  /** Imagem com o acabamento completo (foto). */
  terminar() {
    this._razao(1);
    this.desenhar();
    this.fim.zerar();
    while (this.fim.passo(this.finos));
  }

  /** A placa de vídeo reiniciou: refaz o que só existia nela. */
  esquecer() {
    this.fim?.soltar();
    this.foco.R = 0;
    this.sujar();
  }

  dispose() {
    this.morto = true;
    this.desligar();
    this.canvas.removeEventListener('pointerdown', this._baixo);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._solta);
    window.removeEventListener('pointercancel', this._solta);
    this.interior?.soltar();
    this.fim?.dispose();
    this.sol?.shadow.map?.dispose();
    this.reforma?.soltar();
    for (const d of this.descartes) d.dispose?.();
    for (const t of this.texturas?.values() || []) t.image?.close?.();
    this.descartes = [];
  }
}
