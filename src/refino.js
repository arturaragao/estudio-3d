import * as THREE from 'three';

/**
 * Refinamento com a câmera parada: soma muitas passadas da mesma vista, cada uma com a luz num ponto diferente
 * (disco do sol, céu inteiro, uma lâmpada de cada vez), e mostra a média. Dá sombra suave, claridade de canto e
 * borda lisa sem pesar quando a cena se mexe. Qualquer mudança volta ao desenho normal na hora.
 */
const vdc = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const SPOTS = 4;

export class Refino {
  constructor(engine, { leve = false } = {}) {
    this.e = engine;
    this.alvo = leve ? 32 : 96;
    this.mostrarEm = leve ? 12 : 24;
    this.espera = 260;
    this.ligado = engine.renderer.extensions.has('EXT_color_buffer_float') || engine.renderer.extensions.has('EXT_color_buffer_half_float');
    this.n = 0;
    this.desde = performance.now();
    this.spots = Array.from({ length: SPOTS }, () => {
      const s = new THREE.SpotLight(0xffeedd, 0, 9, 1, 0.75, 1.7);
      s.castShadow = true;
      s.shadow.mapSize.set(leve ? 512 : 1024, leve ? 512 : 1024);
      s.shadow.bias = -0.0004;
      s.shadow.normalBias = 0.012;
      s.shadow.camera.near = 0.12;
      s.visible = false;
      engine.scene.add(s, s.target);
      return s;
    });
    this.orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.soma = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, canto: { value: null }, forca: { value: 0.6 } },
      vertexShader: VS,
      fragmentShader: 'uniform sampler2D t, canto; uniform float forca; varying vec2 vUv; void main(){ vec4 c = texture2D(t, vUv); gl_FragColor = vec4(c.rgb * pow(vec3(mix(1., texture2D(canto, vUv).r, forca)), vec3(0.86, 1., 1.14)), c.a); }',
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.soma);
    this.quad.frustumCulled = false;
    this.cena = new THREE.Scene();
    this.cena.add(this.quad);
  }

  /** Algo mudou (câmera, móvel, luz): volta ao desenho normal e conta o tempo parado de novo. */
  reiniciar() {
    this.n = 0;
    this.desde = performance.now();
  }

  /** Os alvos somem quando a placa reinicia: recria tudo do zero. */
  esquecer() {
    this._soltar();
    this.rt = this.acc = null;
    this.reiniciar();
  }

  _soltar() {
    this.rt?.depthTexture.dispose();
    for (const t of [this.rt, this.rtCanto, this.acc]) t?.dispose();
  }

  get pronto() { return this.n >= this.mostrarEm; }

  _tamanho() {
    const t = this.e.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.rt && this.rt.width === t.x && this.rt.height === t.y) return t;
    this._soltar();
    this.rt = new THREE.WebGLRenderTarget(t.x, t.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(t.x, t.y, THREE.UnsignedIntType) });
    this.rtCanto = new THREE.WebGLRenderTarget(t.x, t.y, { type: THREE.HalfFloatType, depthBuffer: false });
    const cheio = this.e.renderer.extensions.has('EXT_float_blend') && this.e.renderer.extensions.has('EXT_color_buffer_float');
    this.acc = new THREE.WebGLRenderTarget(t.x, t.y, { type: cheio ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false });
    this.n = 0;
    return t;
  }

  _luz(i) {
    const { e } = this;
    const m = e.modoLuz;
    const c = e.sunLight.target.position;
    const par = i % 2 === 0;
    const k = i >> 1;
    if (e.lightMode === 'noite') {
      const L = e.planLights?.lampadas || [];
      this.spots.forEach((s, j) => {
        const l = L[(i * SPOTS + j) % L.length];
        s.visible = Boolean(l);
        if (!l) return;
        const u = vdc(i + 1, 11) * 6.283, r = 0.05 * Math.sqrt(vdc(i + 1, 13));
        s.position.set(l.p[0] + Math.cos(u) * r, l.p[1], l.p[2] + Math.sin(u) * r);
        s.target.position.set(...l.alvo);
        s.target.updateMatrixWorld();
        s.intensity = (l.forca * L.length) / SPOTS;
        s.angle = l.angulo;
        s.shadow.camera.updateProjectionMatrix();
      });
    }
    const sol = e.lightMode !== 'noite' && par && this.solBase.intensity > 0;
    // Na maquete, metade do sol passa por cima das paredes (senão a casa fica no escuro) e metade entra só pelas janelas.
    e.obra(!sol || k % 2 === 1 || e.cameraMode === 'walk');
    const v = new THREE.Vector3();
    if (sol) {
      const a = vdc(k + 1, 2) * 6.283, r = Math.sqrt(vdc(k + 1, 3)) * 0.07;
      v.copy(this.solBase.position).sub(c).normalize().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)).normalize();
      e.sunLight.color.copy(this.solBase.color);
      e.sunLight.intensity = this.solBase.intensity * 2;
    } else {
      const u = vdc(i + 1, 5), g = vdc(i + 1, 7) * 6.283, s = Math.sqrt(u);
      v.set(s * Math.cos(g), Math.sqrt(1 - u) + 0.05, s * Math.sin(g)).normalize();
      e.sunLight.color.set(e.lightMode === 'noite' ? 0x7f97cf : 0xeaf0fa);
      e.sunLight.intensity = e.lightMode === 'noite' ? 0.3 : m.hemi * (this.solBase.intensity > 0 ? 2 : 1) * 1.25;
    }
    e.sunLight.position.copy(c).addScaledVector(v, 14);
  }

  _passada(i, t) {
    const { e } = this;
    const { renderer: r, camera } = e;
    this._luz(i);
    camera.setViewOffset(t.x, t.y, vdc(i + 1, 2) - 0.5, vdc(i + 1, 3) - 0.5, t.x, t.y);
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(e.scene, camera);
    e.luz.cantoDaPassada(this.rt, camera, this.rtCanto, vdc(i + 1, 2) * 6.283);
    this.quad.material = this.soma;
    this.soma.uniforms.canto.value = this.rtCanto.texture;
    this.soma.uniforms.t.value = this.rt.texture;
    r.setRenderTarget(this.acc);
    r.autoClear = false;
    if (i === 0) r.clear();
    r.render(this.cena, this.orto);
    r.autoClear = true;
  }

  /** Faz algumas passadas e mostra o resultado. Devolve true se cuidou do quadro. */
  passo() {
    const { e } = this;
    const agora = performance.now();
    if (!this.ligado || agora - this.desde < this.espera) { this.ultimo = agora; return false; }
    if (this.n >= this.alvo) return true;
    const t = this._tamanho();
    const { renderer: r, scene, camera } = e;
    // Ritmo: mais passadas por quadro só se a placa estiver dando conta.
    const dt = agora - (this.ultimo || agora);
    this.ultimo = agora;
    this.porQuadro = Math.min(6, Math.max(1, dt < 24 ? (this.porQuadro || 1) + 1 : dt > 45 ? Math.floor((this.porQuadro || 1) / 2) : this.porQuadro || 1));

    const bg = scene.background;
    const hemi = e.hemiLight.intensity;
    const enche = e.enche.intensity;
    const pontos = e.planLights?.lights || [];
    const potencias = pontos.map((l) => l.intensity);
    this.solBase = { position: e.sunLight.position.clone(), color: e.sunLight.color.clone(), intensity: e.sunLight.intensity };
    scene.background = null;
    e.hemiLight.intensity = hemi * (e.lightMode === 'noite' ? 0.9 : 0.5);
    e.enche.intensity = enche * 0.4; // luz sem sombra apaga o volume: parada, quase não entra
    if (e.lightMode === 'noite') pontos.forEach((l) => { l.intensity *= 0.13; }); // só a rebatida do teto e das paredes
    try {
      for (let k = 0; k < this.porQuadro && this.n < this.alvo; k++) this._passada(this.n++, t);
    } finally {
      camera.clearViewOffset();
      scene.background = bg;
      e.hemiLight.intensity = hemi;
      e.enche.intensity = enche;
      pontos.forEach((l, i) => { l.intensity = potencias[i]; });
      e.sunLight.position.copy(this.solBase.position);
      e.sunLight.color.copy(this.solBase.color);
      e.sunLight.intensity = this.solBase.intensity;
      this.spots.forEach((s) => { s.visible = false; });
      e.obra(e.cameraMode === 'walk');
      e.sombraSuja = true;
      r.setRenderTarget(null);
    }
    if (this.pronto) this.apresentar();
    return true;
  }

  apresentar() {
    const { e } = this;
    // A sombra dos cantos já entrou em cada passada.
    e.luz.apresentar(this.acc.texture, { n: this.n, fundo: e.scene.background, brilho: e.lightMode === 'noite' ? 1 : 0, forca: 0 });
  }

  dispose() {
    this._soltar();
    this.soma.dispose();
    this.quad.geometry.dispose();
    this.spots.forEach((s) => { s.target.removeFromParent(); s.removeFromParent(); s.dispose(); });
  }
}
