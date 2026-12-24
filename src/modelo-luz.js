import * as THREE from 'three';

/**
 * Luz do modelo fiel: claridade do céu já medida em cada canto (volume que vem no pacote), materiais que a usam
 * e o acabamento com a câmera parada (borda lisa, penumbra do sol e sombra de contato).
 */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const trocar = (texto, de, para) => {
  if (!texto.includes(de)) throw new Error(`Trecho de luz não encontrado: ${de.slice(0, 48)}`);
  return texto.replace(de, () => para);
};

// Curva de tom neutra com um pouco menos de cor, próxima à de um vídeo. Só vale com CustomToneMapping.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c = NeutralToneMapping( color ); c = mix( vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), c, .82 ); return c * vec3( 1.0, .965, .9 ) + .006; }',
);

/** Valores compartilhados por todos os materiais do modelo. uInv leva do mundo para o eixo do modelo. */
export const criarValores = () => ({
  tCeu: { value: null }, uCeuMin: { value: V(0, 0, 0) }, uCeuTam: { value: V(1, 1, 1) }, uCeu: { value: 0 },
  uInv: { value: new THREE.Matrix4() },
  uLampada: { value: V(0, 0, 0) },
  uForca: { value: 1 }, // lâmpadas fixas da casa de reforma
});

/** Lâmpadas de dentro sem sombra, como pontos de luz, só nos materiais que as pedem: [x, y, z, força, alcance, r, g, b]. */
export const lampadasFixas = (lista, queda = 2) => ({
  uLampQueda: { value: queda },
  uLampPos: { value: lista.map(([x, y, z, , d]) => new THREE.Vector4(x, y, z, d)) },
  uLampCor: { value: lista.map(([, , , i, , r, g, b]) => new THREE.Vector3(r * i, g * i, b * i)) },
});

/** As `n` lâmpadas mais perto do ponto: é o que o celular acende de cada vez. */
export const maisPertas = (lista, n, x, y, z) => lista.map((l) => [Math.hypot(l[0] - x, l[1] - y, l[2] - z), l]).sort((a, b) => a[0] - b[0]).slice(0, n).map((p) => p[1]);
export function mirarLampadas(u, lista) {
  lista.forEach(([x, y, z, i, d, r, g, b], k) => { u.uLampPos.value[k].set(x, y, z, d); u.uLampCor.value[k].set(r * i, g * i, b * i); });
}

// Casa de reforma de noite, como na maquete: luminárias e janelas em luz quente, só com material emissivo.
const DE_NOITE = { luzQuente: 3.2, janela: 0.62, vidroDuplo: 0.48 };
export function luzesDaNoite(pecas) {
  const lista = [];
  for (const o of pecas) {
    const forte = DE_NOITE[o.name];
    const m = o.userData.porFora || o.material;
    if (!forte || lista.some(([x]) => x === m)) continue;
    const emite = o.name === 'luzQuente';
    if (!emite) m.emissive.set('#ffbd68');
    lista.push([m, emite ? m.emissiveIntensity : 0, forte]);
  }
  return lista;
}
export function acender(lista, claro) {
  for (const [m, dia, noite] of lista) m.emissiveIntensity = dia + (noite - dia) * (1 - claro);
}

function comLampadas(s, extras, valores) {
  const alvo = '#include <lights_fragment_end>';
  const n = extras.uLampPos.value.length;
  if (!n || !s.fragmentShader.includes(alvo)) return;
  Object.assign(s.uniforms, extras, { uForca: valores.uForca, uInv: valores.uInv });
  const temInv = s.fragmentShader.includes('uniform mat4 uInv');
  s.fragmentShader = `uniform vec4 uLampPos[${n}]; uniform vec3 uLampCor[${n}]; uniform float uForca, uLampQueda;${temInv ? '' : ' uniform mat4 uInv;'}\n${s.fragmentShader.replace(alvo, `{
    vec3 nL = mat3(uInv) * inverseTransformDirection(normal, viewMatrix), pL = (uInv * vec4(cameraPosition - vViewPosition * mat3(viewMatrix), 1.)).xyz;
    for (int i = 0; i < ${n}; i++) {
      vec3 v = uLampPos[i].xyz - pL; float d = max(length(v), .05), j = saturate(1. - pow(d / uLampPos[i].w, 4.));
      irradiance += uLampCor[i] * uForca * saturate(dot(nL, v / d)) * j * j * pow(d, -uLampQueda);
    }
  }
  ${alvo}`)}`;
}

function luzDoCeu(s, valores, peso) {
  const alvo = '#include <lights_fragment_maps>';
  if (!s.fragmentShader.includes(alvo)) return;
  Object.assign(s.uniforms, valores);
  s.fragmentShader = `uniform highp sampler3D tCeu; uniform vec3 uCeuMin, uCeuTam; uniform float uCeu; uniform mat4 uInv;\n${s.fragmentShader.replace(alvo, `${alvo}
  if (uCeu > 0.) {
    vec3 nW = mat3(uInv) * inverseTransformDirection(normal, viewMatrix), pW = (uInv * vec4(cameraPosition - vViewPosition * mat3(viewMatrix), 1.)).xyz;
    vec3 qC = (pW + nW * .22 - uCeuMin) / uCeuTam, bC = min(qC, 1. - qC) * uCeuTam;
    float dC = min(bC.x, min(bC.y, bC.z)); if (dC > 0.) {
    vec4 cC = texture(tCeu, qC.xzy); cC.rgb = cC.rgb * 2. - 1.; float w0 = .5 + .5 * nW.y, wC = clamp((cC.a + 2. * dot(cC.rgb, nW)) * .5, 0., 1.);
    float visC = (.87 * wC + .55 * (1. - w0) * mix(.22, 1., cC.a)) / (.87 * w0 + .55 * (1. - w0)); visC = mix(1., clamp(pow(visC, .6), .32, 1.1), ${peso.toFixed(2)} * uCeu * smoothstep(0., 1.5, dC));
    irradiance *= visC * mix(vec3(1.1, 1., .88), vec3(1.), min(1., visC));
    #ifdef RE_IndirectSpecular
      iblIrradiance *= visC; radiance *= visC * visC;
    #endif
  } }`)}`;
}

const faceUnica = (s) => {
  s.fragmentShader = trocar(s.fragmentShader, '#include <normal_fragment_begin>',
    trocar(THREE.ShaderChunk.normal_fragment_begin, 'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
};

/** Folhagem: guarda a normal da copa e deixa passar um pouco de sol. */
function folhagem(s) {
  let luz = trocar(THREE.ShaderChunk.lights_lambert_pars_fragment, 'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float nl = dot( geometryNormal, directLight.direction ), dotNL = saturate( nl * .72 + .28 );');
  const soma = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );';
  luz = trocar(luz, soma, `${soma} float atr = pow( saturate( dot( - geometryViewDir, directLight.direction ) ), 3. ) * .7 + saturate( - nl ) * .22; reflectedLight.directDiffuse += directLight.color * atr * material.diffuseColor * vec3( .42, .46, .16 );`);
  s.fragmentShader = trocar(s.fragmentShader, '#include <lights_lambert_pars_fragment>', luz);
  faceUnica(s);
}

/** Chão: pintura de longe e texturas de perto, misturadas por uma máscara (vermelho grama, verde brita, azul folhas). */
function solo(s, extras) {
  Object.assign(s.uniforms, extras);
  s.vertexShader = `varying vec3 vW; attribute float some; varying float vS;\n${trocar(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vS = some;')}`;
  s.fragmentShader = `varying vec3 vW; varying float vS; uniform sampler2D tMasc, tGrama, tBrita, fG, fS, fB, fT, fF, tRuido; uniform float uSome; uniform vec3 uFundo; uniform vec2 uTamanho; uniform vec4 uGanhoX[4], uGanhoZ[4], uGanho;
    float rl(vec2 p){ return texture2D(tRuido, p / 64.).r; }
    vec3 du(sampler2D t, vec2 p, float e, float m){ return mix(texture2D(t, p / e).rgb, texture2D(t, vec2(p.y * .8 + p.x * .6, p.x * .8 - p.y * .6) / (e * 1.13) + .37).rgb, m); }\n${
    trocar(trocar(s.fragmentShader, '#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uFundo, vS * uSome);'), '#include <map_fragment>', `
      float dist = length(vW - (uInv * vec4(cameraPosition, 1.)).xyz), k = 1. - smoothstep(18., 75., dist);
      vec2 onda = vec2(sin(vW.x * 2.3 + 1.9 * sin(vW.z * 1.1)) + .6 * sin(vW.z * 6.1 + vW.x * 2.), sin(vW.z * 2.6 + 1.7 * sin(vW.x * 1.3)) + .6 * sin(vW.x * 5.3 - vW.z * 2.4)) * .055, fino = (vec2(texture2D(tGrama, vW.xz * .9).r, texture2D(tGrama, vW.zx * .9 + .37).r) - .42) * .34;
      vec2 uvC = vMapUv + (onda + fino) / uTamanho; diffuseColor *= texture2D(map, uvC);
      vec3 mk = texture2D(tMasc, uvC).rgb, det = mix(vec3(1.), texture2D(tBrita, vW.xz / 1.25).rgb * 2.1, .35);
      vec3 pint = texture2D(map, uvC).rgb, ch = diffuseColor.rgb * mix(vec3(1.), det, k * .92); float nA = smoothstep(.35, .65, rl(vW.xz * .8)), nB = rl(vW.xz * .23 + 7.) * .6 + rl(vW.xz * .9) * .4, soma3 = mk.r + mk.g + mk.b;
      vec3 rel = clamp(pint / vec3(.216, .275, .056), .35, 1.3); float mus = smoothstep(.42, .66, nB * .75 + (rel.r / rel.g - 1.) * .9 - .01);
      vec3 gr = mix(du(fG, vW.xz, 2.2, nA), du(fS, vW.xz, 2.05, nA) * vec3(1.04, .96, .9), mus) * pow(vec3(dot(rel, vec3(.3, .6, .1))), vec3(.4)) * vec3(.79, .775, .55) * mix(vec3(1.), rel / dot(rel, vec3(.3, .6, .1)), .35);
      for (int i = 0; i < 4; i++) { vec4 a = uGanhoX[i], b = uGanhoZ[i]; gr *= 1. + uGanho[i] * smoothstep(a.x, a.y, vW.x) * (1. - smoothstep(a.z, a.w, vW.x)) * smoothstep(b.x, b.y, vW.z) * (1. - smoothstep(b.z, b.w, vW.z)); }
      vec3 relB = clamp(pint / vec3(.366, .356, .323), .4, 1.8); float suja = smoothstep(.45, .7, rl(vW.xz * .31 + 3.) * .6 + rl(vW.xz * 1.1) * .4);
      vec3 br = mix(du(fB, vW.xz, 1.9, nA), du(fT, vW.xz, 2.1, nA) * .8, suja * .75) * mix(vec3(1.), relB, .6); br *= vec3(.8, .76, .69); vec3 fo = du(fF, vW.xz, 1.7, nA) * mix(.75, 1.15, nB) * vec3(.62, .62, .5);
      vec3 cf = (gr * mk.r + br * mk.g + fo * mk.b) / max(soma3, .001); diffuseColor.rgb = mix(ch, cf, min(1., soma3));`)}`;
}

/** Interior da casa: a cor de cada ponto vem pela raiz quadrada e, as lâmpadas de dentro (fracas de dia) clareiam tudo por igual. */
function dentroDeCasa(s) {
  s.fragmentShader = `uniform vec3 uLampada;\n${trocar(trocar(s.fragmentShader, '#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb * vColor.rgb;'), '#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += uLampada;')}`;
}

/** Aplica o efeito pedido no pacote a um material comum. extras: valores do chão. */
export function aplicarEfeito(material, efeito, peso, valores, extras) {
  material.onBeforeCompile = (s) => {
    luzDoCeu(s, valores, peso);
    if (efeito === 'folha') folhagem(s);
    else if (efeito === 'relva') faceUnica(s);
    else if (efeito === 'chao') solo(s, extras);
    else if (efeito === 'dentro') dentroDeCasa(s);
    if (extras?.uLampPos) comLampadas(s, extras, valores);
  };
  material.customProgramCacheKey = () => `modelo-${efeito}-${peso}-${extras?.uLampPos?.value.length || 0}`; // o three compara só o texto da função
}

export const FRAGMENTO_AGUA = `uniform sampler2D mirrorSampler, normalSampler, tBorda; uniform vec4 uCaixa; uniform vec3 eye, waterColor; uniform mat4 uInv; uniform float uClaro; varying vec4 mirrorCoord; varying vec4 worldPosition;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 w = (uInv * vec4(worldPosition.xyz, 1.)).xz; float db = texture2D(tBorda, (w - uCaixa.xy) / uCaixa.zw).r * 5. - 1.; vec3 v = eye - worldPosition.xyz; float dist = length(v); v /= dist;
  vec2 o = (texture2D(normalSampler, w / 5.3).rg - .5) + (texture2D(normalSampler, w.yx / 1.9 + .3).rg - .5) * .55; o -= vec2(.002);
  vec2 u = mirrorCoord.xy / mirrorCoord.w + o * vec2(.010, .026) * min(1., 9. / dist);
  vec3 r = vec3(0.); float s = 0.; for (int i = -4; i <= 4; i++) { float k = float(i), g = exp(-k * k * .12); r += texture2D(mirrorSampler, u + vec2(0., k * .0016), 1.1).rgb * g; s += g; } r /= s;
  float c = clamp(v.y, 0., 1.), F = min(.8, .15 + .72 * pow(1. - c, 3.4)), raso = 1. - smoothstep(.0, 1.1, db);
  float nuvem = texture2D(normalSampler, w / 23.).r + texture2D(normalSampler, w.yx / 11.).g - 1.;
  vec3 fundo = waterColor * uClaro * (.98 + .35 * nuvem) * mix(vec3(1.), vec3(1.22, 1.17, 1.05), raso);
  vec3 cor = fundo * (1. - F * .9) + r * F * mix(1., .72, raso); cor *= mix(.62, 1., smoothstep(-.02, .16, db));
  gl_FragColor = vec4(cor, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ---------- acabamento com a câmera parada ----------
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const camQ = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function quadro(uniforms, fragmentShader, extra = {}) {
  const m = new THREE.Mesh(TRI, new THREE.ShaderMaterial({
    uniforms, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  }));
  m.frustumCulled = false;
  const s = new THREE.Scene();
  s.add(m);
  s.userData.material = m.material;
  return s;
}
const halton = (i, b) => { let f = 1; let r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };

export function criarAcabamento(renderer, scene, camera, sol, direcao, total) {
  const L = V(0, 0, 0);
  let k = 0;
  let w = 0;
  let h = 0;
  let cor, soma, ao, prof;
  const mistura = { transparent: true, blending: THREE.NormalBlending };
  const uS = { t: { value: null }, a: { value: 1 } };
  const uA = { tP: { value: null }, uP: { value: new THREE.Matrix4() }, uI: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uK: { value: 0 }, a: { value: 1 } };
  const uF = { tC: { value: null }, tO: { value: null }, uForca: { value: 1 } };
  const qS = quadro(uS, 'varying vec2 vUv; uniform sampler2D t; uniform float a; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, a); }', mistura);
  const qA = quadro(uA, `varying vec2 vUv; uniform highp sampler2D tP; uniform mat4 uP, uI; uniform vec2 uPx; uniform float uK, a;
    vec3 ponto(vec2 u){ vec4 c = uI * vec4(u * 2. - 1., texture2D(tP, u).r * 2. - 1., 1.); return c.xyz / c.w; }
    float rn(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ float z = texture2D(tP, vUv).r; if (z >= 1.) { gl_FragColor = vec4(1., 1., 1., a); return; }
      vec3 p = ponto(vUv), px = ponto(vUv + vec2(uPx.x, 0.)) - p, mx = p - ponto(vUv - vec2(uPx.x, 0.)), py = ponto(vUv + vec2(0., uPx.y)) - p, my = p - ponto(vUv - vec2(0., uPx.y));
      vec3 n = normalize(cross(abs(px.z) < abs(mx.z) ? px : mx, abs(py.z) < abs(my.z) ? py : my)); float o = 0., s = 0., perto = -p.z;
      for (int i = 0; i < 14; i++) { float fi = float(i), r1 = rn(gl_FragCoord.xy * .37 + vec2(uK * 7.13, fi * 3.7)), r2 = rn(gl_FragCoord.yx * .71 + vec2(fi * 5.3, uK * 3.1)), r3 = rn(gl_FragCoord.xy * .53 + vec2(uK * 1.7 + fi, fi * 9.1)), t = r1 * 6.2832, c = sqrt(1. - r2);
        vec3 v = vec3(cos(t) * sqrt(r2), sin(t) * sqrt(r2), c), b = normalize(abs(n.z) < .9 ? cross(n, vec3(0., 0., 1.)) : cross(n, vec3(1., 0., 0.))); v = b * v.x + cross(n, b) * v.y + n * v.z;
        float R = (i % 2 == 0 ? .28 : 1.1) * max(1., perto / 45.); vec3 q = p + n * (.006 + perto * .0012) + v * R * (.06 + .94 * r3); vec4 e = uP * vec4(q, 1.); vec2 u = e.xy / e.w * .5 + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) { s += 1.; continue; }
        float d = ponto(u).z - q.z; o += step(.004 + perto * .0008, d) * smoothstep(R * 2.2, R * .8, d); s += 1.; }
      gl_FragColor = vec4(vec3(1. - o / s), a); }`, mistura);
  const qF = quadro(uF, 'varying vec2 vUv; uniform sampler2D tC, tO; uniform float uForca; void main(){ float o = texture2D(tO, vUv).r; gl_FragColor = vec4(texture2D(tC, vUv).rgb * mix(1., pow(o, 1.15), uForca), 1.); }');
  const poe = (s, alvo) => { renderer.setRenderTarget(alvo); renderer.render(s, camQ); };
  const soltar = () => { prof?.depthTexture?.dispose(); [cor, soma, ao, prof].forEach((r) => r?.dispose()); cor = soma = ao = prof = null; w = h = 0; };
  function medir() {
    const t = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (t.x === w && t.y === h) return;
    soltar();
    w = t.x;
    h = t.y;
    const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    cor = new THREE.FramebufferTexture(w, h);
    soma = new THREE.WebGLRenderTarget(w, h, o);
    ao = new THREE.WebGLRenderTarget(w, h, o);
    prof = new THREE.WebGLRenderTarget(w, h);
    prof.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    uS.t.value = cor;
    uA.tP.value = prof.depthTexture;
    uA.uPx.value.set(1 / w, 1 / h);
    uF.tC.value = soma.texture;
    uF.tO.value = ao.texture;
  }
  /** Um passo; devolve falso quando terminou (a imagem pronta continua na tela). */
  function passo(finos = []) {
    if (k >= total) return false;
    medir();
    const ang = k * 2.39996;
    const raio = Math.sqrt((k + 0.5) / total) * 0.05;
    const lado = V(0, 1, 0).cross(direcao).normalize();
    const cima = direcao.clone().cross(lado);
    const pos = sol.position.clone();
    if (!k) {
      const some = finos.filter((o) => o.visible);
      some.forEach((o) => { o.visible = false; });
      renderer.setRenderTarget(prof);
      renderer.render(scene, camera);
      some.forEach((o) => { o.visible = true; });
      uA.uP.value.copy(camera.projectionMatrix);
      uA.uI.value.copy(camera.projectionMatrixInverse);
    }
    L.copy(direcao).addScaledVector(lado, Math.cos(ang) * raio).addScaledVector(cima, Math.sin(ang) * raio).normalize();
    sol.position.copy(sol.target.position).addScaledVector(L, pos.distanceTo(sol.target.position));
    renderer.shadowMap.needsUpdate = true;
    camera.setViewOffset(w, h, halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5, w, h);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    renderer.copyFramebufferToTexture(cor);
    camera.clearViewOffset();
    sol.position.copy(pos);
    renderer.autoClear = false;
    uS.a.value = uA.a.value = 1 / (k + 1);
    uA.uK.value = k + 1;
    poe(qS, soma);
    poe(qA, ao);
    uF.uForca.value = 0.62 * Math.min(1, (k + 1) / 6);
    poe(qF, null);
    renderer.autoClear = true;
    k++;
    if (k === total) renderer.shadowMap.needsUpdate = true;
    return true;
  }
  return {
    passo,
    zerar() { k = 0; },
    soltar,
    get pronto() { return k >= total; },
    dispose() { soltar(); for (const s of [qS, qA, qF]) s.userData.material.dispose(); },
  };
}
