import * as THREE from 'three';
import { ajustarNivel } from './ritmo.js?v=0.19.0';

/**
 * Desenho com luz suave, para qualquer cena (o apê e a casa do sítio): desenha numa tela intermediária, calcula pela
 * profundidade quanto cada ponto está "fechado" pelas peças em volta (canto, vão, pé de móvel) e escurece só ali,
 * puxando para o quente como a luz que rebate na madeira. Custa duas passadas de tela, sem redesenhar a cena.
 *
 *   const luz = new LuzSuave(renderer, { nivel: 2 });
 *   if (!luz.desenhar(scene, camera)) renderer.render(scene, camera); // nível 0: placa fraca, desenho simples
 *
 * Nível 2: computador; 1: celular; cai sozinho se os quadros demorarem.
 */
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const PONTOS = [0, 9, 18];
/** Alcance do sombreado de canto, em metros. */
const RAIO = 0.75;

const FS_CANTO = `
  uniform sampler2D prof; uniform vec2 res, tam; uniform vec4 lente; uniform float raio, giro;
  varying vec2 vUv;
  float zDe(vec2 uv){ float d = texture2D(prof, uv).r; return lente.x * lente.y / ((lente.y - lente.x) * d - lente.y); }
  vec3 pDe(vec2 uv, float z){ return vec3((uv * 2. - 1.) * lente.zw * -z, z); }
  void main(){
    float z = zDe(vUv);
    if (-z > lente.y * 0.98) { gl_FragColor = vec4(1., -z, 0., 1.); return; }
    vec3 P = pDe(vUv, z);
    vec2 px = 1. / res;
    float zl = zDe(vUv - vec2(px.x, 0.)), zr = zDe(vUv + vec2(px.x, 0.)), zb = zDe(vUv - vec2(0., px.y)), zt = zDe(vUv + vec2(0., px.y));
    vec3 dx = abs(zl - z) < abs(zr - z) ? P - pDe(vUv - vec2(px.x, 0.), zl) : pDe(vUv + vec2(px.x, 0.), zr) - P;
    vec3 dy = abs(zb - z) < abs(zt - z) ? P - pDe(vUv - vec2(0., px.y), zb) : pDe(vUv + vec2(0., px.y), zt) - P;
    vec3 N = normalize(cross(dx, dy));
    float r = min(raio / (-z * lente.w) * 0.5, 0.22); // em altura de tela
    vec2 q = mod(gl_FragCoord.xy, 4.);
    float gira = (q.x * 4. + mod(q.y + q.x * 2., 4.)) * 0.3927 + giro;
    float soma = 0.;
    for (int i = 0; i < PONTOS; i++) {
      float k = (float(i) + 0.5) / float(PONTOS), a = float(i) * 2.39996 + gira;
      vec2 uv = vUv + vec2(cos(a) * tam.y / tam.x, sin(a)) * r * k * k;
      if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) continue;
      vec3 v = pDe(uv, zDe(uv)) - P;
      float vv = dot(v, v), perto = max(1. - vv / (raio * raio), 0.);
      soma += perto * max(dot(v, N) - 0.004 + z * 0.0006, 0.) / sqrt(vv + 1e-5);
    }
    gl_FragColor = vec4(clamp(1. - soma * 3.6 / float(PONTOS), 0., 1.), -z, 0., 1.);
  }`;

const FS_TELA = `
  uniform sampler2D t, canto; uniform vec3 fundo; uniform vec2 res, meia; uniform float expo, brilho, n, forca; varying vec2 vUv;
  // Mesma curva de tons do three (neutra), para a troca entre os dois desenhos não mudar as cores.
  vec3 neutro(vec3 c){ float x = min(c.r, min(c.g, c.b)); float off = x < 0.08 ? x - 6.25*x*x : 0.04; c -= off;
    float p = max(c.r, max(c.g, c.b)); if (p < 0.76) return c; float d = 0.24; float np = 1. - d*d/(p + d - 0.76); c *= np/p;
    float g = 1. - 1./(0.15*(p - np) + 1.); return mix(c, vec3(np), g); }
  float acaso(vec2 v){ return fract(sin(dot(v, vec2(12.9898, 78.233)))*43758.5453); }
  /** Média de 4 x 4 pontos que estão na mesma distância: tira o granulado sem borrar as quinas. */
  float fechado(){
    vec2 px = 1. / meia; float z = texture2D(canto, vUv).g, soma = 0., peso = 0.;
    for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) {
      vec2 c = texture2D(canto, vUv + (vec2(float(i), float(j)) + 0.5) * px).rg;
      float w = exp(-abs(c.g - z) / (0.012 * z + 0.01)) + 1e-4; soma += c.r * w; peso += w;
    }
    return soma / peso;
  }
  void main(){
    vec4 s = texture2D(t, vUv) / n; vec3 halo = vec3(0.);
    if (brilho > 0.) for (int i = 1; i <= 48; i++) { float a = float(i)*2.39996 + acaso(vUv)*6.2832, r = float(i)/48.*30.;
      halo += max(texture2D(t, vUv + vec2(cos(a), sin(a))*r/res).rgb / n - 1.8, 0.) * exp(-float(i)/13.) * 0.67; }
    vec3 c = s.rgb / max(s.a, 1e-4);
    if (forca > 0.) { // onde bate sol ou lâmpada forte o canto escurece menos
      float f = mix(1., fechado(), forca), luz = dot(c, vec3(0.3, 0.6, 0.1));
      c *= pow(vec3(mix(f, 1., 0.45 * smoothstep(0.8, 1.8, luz))), vec3(0.86, 1., 1.14));
    }
    c = neutro((c + halo*0.018*brilho / max(s.a, 1e-4)) * expo);
    c = mix(c*12.92, 1.055*pow(max(c, 0.), vec3(1./2.4)) - 0.055, step(0.0031308, c));
    float a = clamp(s.a, 0., 1.);
    gl_FragColor = vec4(mix(fundo, c, a) + halo*0.04*brilho*(1.-a) + (acaso(vUv + 0.37) - 0.5)/255., 1.);
  }`;

export class LuzSuave {
  constructor(renderer, { nivel = 2 } = {}) {
    this.r = renderer;
    const pode = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.ritmo = { nivel: pode ? nivel : 0, media: 16, lentos: 0 };
    const tela = { depthTest: false, depthWrite: false, vertexShader: VS };
    this.canto = new THREE.ShaderMaterial({
      ...tela, defines: { PONTOS: PONTOS[Math.max(1, nivel)] }, fragmentShader: FS_CANTO,
      uniforms: { prof: { value: null }, res: { value: new THREE.Vector2() }, tam: { value: new THREE.Vector2() }, lente: { value: new THREE.Vector4() }, raio: { value: RAIO }, giro: { value: 0 } },
    });
    this.cantoFino = this.canto.clone(); // para somar passadas: poucos pontos por vez, tela inteira
    this.cantoFino.defines.PONTOS = 6;
    this.tela = new THREE.ShaderMaterial({
      ...tela, fragmentShader: FS_TELA,
      uniforms: {
        t: { value: null }, canto: { value: null }, n: { value: 1 }, fundo: { value: new THREE.Color() }, expo: { value: 1 }, brilho: { value: 0 }, forca: { value: 1 },
        res: { value: new THREE.Vector2() }, meia: { value: new THREE.Vector2(1, 1) },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.tela);
    this.quad.frustumCulled = false;
    this.cena = new THREE.Scene();
    this.cena.add(this.quad);
    this.orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  get nivel() { return this.ritmo.nivel; }

  _tamanho() {
    const t = this.r.getDrawingBufferSize(new THREE.Vector2());
    if (this.rt && this.rt.width === t.x && this.rt.height === t.y && this.feito === this.nivel) return t;
    this.esquecer();
    this.feito = this.nivel;
    this.rt = new THREE.WebGLRenderTarget(t.x, t.y, { type: THREE.HalfFloatType, samples: this.nivel > 1 ? 4 : 2, depthTexture: new THREE.DepthTexture(t.x, t.y, THREE.UnsignedIntType) });
    const m = new THREE.Vector2(Math.ceil(t.x / 2), Math.ceil(t.y / 2));
    this.rtCanto = new THREE.WebGLRenderTarget(m.x, m.y, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.canto.defines.PONTOS = PONTOS[this.nivel];
    this.canto.needsUpdate = true;
    this.canto.uniforms.tam.value.copy(m);
    this.canto.uniforms.res.value.copy(t);
    this.tela.uniforms.meia.value.copy(m);
    return t;
  }

  _quadro(material, alvo) {
    this.quad.material = material;
    this.r.setRenderTarget(alvo);
    this.r.render(this.cena, this.orto);
  }

  /** Desenha a cena. Devolve false se a placa pede o desenho simples. `movendo`: conta o tempo deste quadro. */
  desenhar(scene, camera, { movendo = false } = {}) {
    const agora = performance.now();
    if (movendo && this.ultimo) this.ritmo = ajustarNivel(this.ritmo, agora - this.ultimo);
    this.ultimo = movendo ? agora : 0;
    if (!this.nivel) { this.esquecer(); return false; }
    const { r } = this;
    this._tamanho();
    const bg = scene.background;
    scene.background = null;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    try { r.render(scene, camera); } finally { scene.background = bg; }
    this._lente(this.canto, this.rt.depthTexture, camera);
    this._quadro(this.canto, this.rtCanto);
    this.apresentar(this.rt.texture, { fundo: bg });
    return true;
  }

  _lente(material, prof, camera) {
    const tg = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
    material.uniforms.lente.value.set(camera.near, camera.far, tg * camera.aspect, tg);
    material.uniforms.prof.value = prof;
  }

  /** Sombra de canto de uma das passadas somadas; `giro` diferente em cada uma dá um resultado liso. */
  cantoDaPassada(alvoComProfundidade, camera, destino, giro) {
    const u = this.cantoFino.uniforms;
    u.res.value.set(destino.width, destino.height);
    u.tam.value.copy(u.res.value);
    u.giro.value = giro;
    this._lente(this.cantoFino, alvoComProfundidade.depthTexture, camera);
    this._quadro(this.cantoFino, destino);
  }

  /** Põe na tela uma imagem somada (`n` passadas), com a curva de tons, o fundo e o sombreado de canto. */
  apresentar(textura, { n = 1, fundo = null, brilho = 0, forca = 1 } = {}) {
    const u = this.tela.uniforms;
    u.t.value = textura;
    u.n.value = n;
    u.expo.value = this.r.toneMappingExposure;
    u.brilho.value = brilho;
    u.canto.value = this.rtCanto?.texture || null;
    u.forca.value = this.rtCanto ? forca : 0;
    this.r.getDrawingBufferSize(u.res.value);
    if (fundo?.isColor) u.fundo.value.copy(fundo).convertLinearToSRGB();
    this._quadro(this.tela, null);
  }

  /** Solta as telas (mudou o tamanho ou a placa reiniciou). */
  esquecer() {
    this.rt?.depthTexture?.dispose();
    this.rt?.dispose();
    this.rtCanto?.dispose();
    this.rt = this.rtCanto = null;
  }

  dispose() {
    this.esquecer();
    this.canto.dispose();
    this.cantoFino.dispose();
    this.tela.dispose();
    this.quad.geometry.dispose();
  }
}

/** Sombra de sol com borda macia. `alcance`: meia largura coberta, em metros. */
export function solSuave(luz, { mapa = 2048, borda = 4, normal = 0.018 } = {}) {
  luz.castShadow = true;
  luz.shadow.radius = borda;
  luz.shadow.bias = -0.0003;
  luz.shadow.normalBias = normal;
  if (luz.shadow.mapSize.x !== mapa) {
    luz.shadow.mapSize.set(mapa, mapa);
    luz.shadow.map?.dispose();
    luz.shadow.map = null;
  }
}