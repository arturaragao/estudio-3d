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
      uniforms: { t: { value: null } },
      vertexShader: VS,
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }',
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      depthTest: false, depthWrite: false, transparent: true,
    });
    this.revela = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, n: { value: 1 }, fundo: { value: new THREE.Color() }, expo: { value: 1 }, brilho: { value: 0 }, res: { value: new THREE.Vector2() } },
      vertexShader: VS,
      // Mesma curva de tons do desenho normal (neutra), para a troca não mudar as cores.
      fragmentShader: `uniform sampler2D t; uniform vec3 fundo; uniform vec2 res; uniform float expo, brilho, n; varying vec2 vUv;
        vec3 neutro(vec3 c){ float x = min(c.r, min(c.g, c.b)); float off = x < 0.08 ? x - 6.25*x*x : 0.04; c -= off;
          float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24; float np = 1. - d*d/(p + d - 0.76); c *= np/p;
          float g = 1. - 1./(0.15*(p - np) + 1.); return mix(c, vec3(np), g); }
        float acaso(vec2 v){ return fract(sin(dot(v, vec2(12.9898, 78.233)))*43758.5453); }
        void main(){
          vec4 s = texture2D(t, vUv) / n; vec3 halo = vec3(0.);
          if (brilho > 0.) for (int i = 1; i <= 48; i++) { float a = float(i)*2.39996 + acaso(vUv)*6.2832, r = float(i)/48.*30.;
            halo += max(texture2D(t, vUv + vec2(cos(a), sin(a))*r/res).rgb / n - 1.8, 0.) * exp(-float(i)/13.) * 0.67; }
          vec3 c = neutro((s.rgb + halo*0.018*brilho) * expo / max(s.a, 1e-4));
          c = mix(c*12.92, 1.055*pow(max(c, 0.), vec3(1./2.4)) - 0.055, step(0.0031308, c));
          float a = clamp(s.a, 0., 1.);
          gl_FragColor = vec4(mix(fundo, c, a) + halo*0.04*brilho*(1.-a) + (acaso(vUv + 0.37) - 0.5)/255., 1.);
        }`,
      depthTest: false, depthWrite: false,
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
    this.rt?.dispose();
    this.acc?.dispose();
    this.rt = this.acc = null;
    this.reiniciar();
  }

  get pronto() { return this.n >= this.mostrarEm; }

  _tamanho() {
    const t = this.e.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.rt && this.rt.width === t.x && this.rt.height === t.y) return t;
    this.rt?.dispose();
    this.acc?.dispose();
    this.rt = new THREE.WebGLRenderTarget(t.x, t.y, { type: THREE.HalfFloatType });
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
    e.obra(!sol || e.cameraMode === 'walk'); // na maquete a parede não escurece a casa com a própria sombra
    const v = new THREE.Vector3();
    if (sol) {
      const a = vdc(k + 1, 2) * 6.283, r = Math.sqrt(vdc(k + 1, 3)) * 0.045;
      v.copy(this.solBase.position).sub(c).normalize().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)).normalize();
      e.sunLight.color.copy(this.solBase.color);
      e.sunLight.intensity = this.solBase.intensity * 2;
    } else {
      const u = vdc(i + 1, 5), g = vdc(i + 1, 7) * 6.283, s = Math.sqrt(u);
      v.set(s * Math.cos(g), Math.sqrt(1 - u) + 0.05, s * Math.sin(g)).normalize();
      e.sunLight.color.set(e.lightMode === 'noite' ? 0x7f97cf : 0xeaf0fa);
      e.sunLight.intensity = e.lightMode === 'noite' ? 0.3 : m.hemi * (this.solBase.intensity > 0 ? 2 : 1) * 0.95;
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
    this.quad.material = this.soma;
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
    const pontos = e.planLights?.lights || [];
    const potencias = pontos.map((l) => l.intensity);
    this.solBase = { position: e.sunLight.position.clone(), color: e.sunLight.color.clone(), intensity: e.sunLight.intensity };
    scene.background = null;
    e.hemiLight.intensity = hemi * (e.lightMode === 'noite' ? 0.9 : 0.6);
    if (e.lightMode === 'noite') pontos.forEach((l) => { l.intensity *= 0.13; }); // só a rebatida do teto e das paredes
    try {
      for (let k = 0; k < this.porQuadro && this.n < this.alvo; k++) this._passada(this.n++, t);
    } finally {
      camera.clearViewOffset();
      scene.background = bg;
      e.hemiLight.intensity = hemi;
      pontos.forEach((l, i) => { l.intensity = potencias[i]; });
      e.sunLight.position.copy(this.solBase.position);
      e.sunLight.color.copy(this.solBase.color);
      e.sunLight.intensity = this.solBase.intensity;
      this.spots.forEach((s) => { s.visible = false; });
      e.obra(e.cameraMode === 'walk');
      e.sombraSuja = true;
      r.setRenderTarget(null);
    }
    if (this.pronto) this.apresentar(t);
    return true;
  }

  apresentar(t = this._tamanho()) {
    const { e } = this;
    const u = this.revela.uniforms;
    u.t.value = this.acc.texture;
    u.n.value = this.n;
    u.expo.value = e.renderer.toneMappingExposure;
    u.brilho.value = e.lightMode === 'noite' ? 1 : 0;
    u.res.value.copy(t);
    if (e.scene.background?.isColor) u.fundo.value.copy(e.scene.background).convertLinearToSRGB();
    this.quad.material = this.revela;
    e.renderer.setRenderTarget(null);
    e.renderer.render(this.cena, this.orto);
  }

  dispose() {
    this.rt?.dispose();
    this.acc?.dispose();
    this.soma.dispose();
    this.revela.dispose();
    this.quad.geometry.dispose();
    this.spots.forEach((s) => { s.target.removeFromParent(); s.removeFromParent(); s.dispose(); });
  }
}
