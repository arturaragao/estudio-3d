import * as THREE from 'three';
import { fundir } from './malhas.js?v=0.22.0';
import { splitFloors } from './floorplan.js?v=0.22.0';
import { createSurfaceMaterial } from './materials.js?v=0.22.0';
import { forroEm, todasAguas } from './telhado.js?v=0.22.0';

/**
 * Luminárias do apê (trilho com spots, pendente de vidro âmbar, plafons) e modos de luz (dia, fim de tarde, noite).
 * Com a câmera andando cada luminária é uma luz sem sombra; parada, o refinamento (refino.js) usa `lampadas`,
 * uma por uma, com sombra.
 * plan.lights (opcional): [{ kind: 'plafon'|'pendente'|'trilho', room?, x, z, len?, axis?, spots?, mira?, canopla? }]
 * Sem plan.lights, cada cômodo ganha um plafon no centro.
 */
export const LIGHT_MODES = {
  dia: { label: 'Dia', hemi: 1.15, sun: 2.3, enche: 0.3, interior: 0, parede: 0.05, env: 0.35, bg: 0xd3cdc3, exposure: 1.0, solCor: 0xfff0dc },
  tarde: { label: 'Fim de tarde', hemi: 0.75, sun: 1.9, enche: 0.2, interior: 0.6, parede: 0.03, env: 0.25, bg: 0xf1d9c2, exposure: 1.0, solCor: 0xffc890 },
  noite: { label: 'Noite', hemi: 0.22, sun: 0, enche: 0.05, interior: 1, parede: 0, env: 0.05, bg: 0x141a2c, exposure: 1.1, solCor: 0x7f97cf },
};

const LUZ = 0xffeedd; // ~3000 K já com o olho adaptado: branco quente, sem lavar o piso de laranja

function buildFloorLights(plan, piso = 0) {
  const group = new THREE.Group();
  group.name = 'Luminarias';
  const corpos = new THREE.Group(); // some na vista de cima; as luzes ficam
  const plafons = new THREE.Group();
  plafons.userData.plafons = true;
  group.add(corpos, plafons);
  const lights = [];
  const lampadas = [];
  const preto = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.45, metalness: 0.4 });
  const branco = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.6 });
  const acesa = new THREE.MeshStandardMaterial({ color: 0xaaa79f, emissive: new THREE.Color(LUZ), emissiveIntensity: 0, roughness: 0.3 });
  const ambar = new THREE.MeshStandardMaterial({ color: 0xd0b07a, emissive: 0xffb765, emissiveIntensity: 0, transparent: true, opacity: 0.42, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide });
  ambar.userData.reflexo = 1;

  const rascunho = new THREE.Group();
  const rascunhoPlafons = new THREE.Group();
  const por = (geo, mat, x, y, z, destino = rascunho) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (mat !== ambar && mat !== acesa) m.userData.linha = 40; destino.add(m); return m; };
  const point = (x, y, z, power, distance) => {
    const l = new THREE.PointLight(LUZ, 0, distance, 1.7);
    l.position.set(x, y, z);
    l.userData.power = power;
    group.add(l);
    lights.push(l);
  };
  const lampada = (x, y, z, forca, angulo, mira = { x: 0, z: 0 }) => lampadas.push({ p: [x, y, z], alvo: [x + mira.x, 0, z + mira.z], forca, angulo });

  const specs = plan.lights?.length
    ? plan.lights
    : plan.rooms.filter((r) => r.status !== 'remover').map((r) => ({ kind: 'plafon', x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id }));

  const areaOf = (spec) => {
    const r = plan.rooms.find((x) => x.id === spec.room)
      || plan.rooms.find((x) => spec.x >= x.x && spec.x <= x.x + x.w && spec.z >= x.z && spec.z <= x.z + x.d);
    return r ? Math.max(1, (r.w - plan.wallT) * (r.d - plan.wallT)) : 6;
  };

  // Em cômodo de teto alto a luminária sai do forro inclinado, e o plafon automático vira pendente.
  const aguas = todasAguas(plan);
  const alturaDe = (s) => {
    const alto = aguas.length && plan.rooms.some((r) => r.teto === 'telhado' && s.x >= r.x && s.x <= r.x + r.w && s.z >= r.z && s.z <= r.z + r.d);
    const forro = alto ? forroEm(aguas, s.x, s.z) : null;
    return forro === null ? plan.height : forro - piso;
  };

  for (let s of specs) {
    const H = alturaDe(s);
    if (!plan.lights?.length && H > plan.height + 0.4) s = { ...s, kind: 'pendente', drop: H - 2.45 };
    if (s.kind === 'trilho') {
      const len = s.len || 2;
      const dx = s.axis !== 'z' ? 1 : 0;
      const dz = 1 - dx;
      por(new THREE.BoxGeometry(dx ? len : 0.034, 0.022, dz ? len : 0.034), preto, s.x, H - 0.012, s.z);
      const n = s.spots || Math.max(2, Math.round(len / 0.6));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n - 0.5) * len * 0.97;
        const x = s.x + dx * t;
        const z = s.z + dz * t;
        por(new THREE.CylinderGeometry(0.009, 0.009, 0.05, 8), preto, x, H - 0.042, z).userData.linha = 0;
        por(new THREE.CylinderGeometry(0.022, 0.036, 0.075, 18), preto, x, H - 0.097, z);
        por(new THREE.SphereGeometry(0.031, 14, 10), acesa, x, H - 0.145, z);
        lampada(x, H - 0.19, z, 3.1, 0.98, s.mira);
      }
      point(s.x, H - 0.3, s.z, 1.4 * n, 7);
    } else if (s.kind === 'pendente') {
      const drop = s.drop ?? 0.85;
      const y = H - drop;
      const c = s.canopla || s;
      por(new THREE.CylinderGeometry(0.05, 0.05, 0.025, 24), preto, c.x, H - 0.013, c.z);
      if (s.canopla) { // fio em arco da canopla até o gancho
        const pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return new THREE.Vector3(c.x + (s.x - c.x) * t, H - 0.03 - Math.sin(t * Math.PI) * 0.16, c.z + (s.z - c.z) * t); });
        por(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0035, 6), preto, 0, 0, 0).userData.linha = 0;
      }
      por(new THREE.CylinderGeometry(0.0035, 0.0035, drop - 0.12, 6), preto, s.x, H - (drop - 0.12) / 2, s.z).userData.linha = 0;
      por(new THREE.CylinderGeometry(0.02, 0.024, 0.07, 16), preto, s.x, y + 0.1, s.z);
      por(new THREE.SphereGeometry(0.082, 28, 18), ambar, s.x, y, s.z);
      por(new THREE.SphereGeometry(0.026, 14, 10), acesa, s.x, y + 0.01, s.z);
      lampada(s.x, y - 0.03, s.z, 4, 1.32);
      point(s.x, y - 0.1, s.z, 2.4, 5);
    } else {
      por(new THREE.CylinderGeometry(0.16, 0.17, 0.05, 28), branco, s.x, H - 0.025, s.z, rascunhoPlafons);
      por(new THREE.CylinderGeometry(0.145, 0.145, 0.006, 28), acesa, s.x, H - 0.052, s.z, rascunhoPlafons);
      const k = Math.min(1.5, Math.max(0.6, areaOf(s) / 8));
      lampada(s.x, H - 0.09, s.z, 6.5 * k, 1.35);
      point(s.x, H - 0.3, s.z, 4.8 * k, 6);
    }
  }
  fundir(rascunho, corpos);
  fundir(rascunhoPlafons, plafons);
  group.traverse((o) => { o.castShadow = false; });

  return {
    group,
    corpos: [corpos, plafons],
    lights,
    lampadas,
    setLevel(level) {
      for (const l of lights) {
        l.intensity = l.userData.power * level;
        l.visible = level > 0; // apagada não pesa no desenho de dia
      }
      acesa.emissiveIntensity = level > 0 ? 7 * Math.max(0.4, level) : 0;
      ambar.emissiveIntensity = level * 0.9;
    },
  };
}

/** Luminárias de todos os andares (o superior sobe para pé-direito + laje). */
export function buildPlanLights(plan) {
  const floors = splitFloors(plan);
  if (floors.length <= 1) return buildFloorLights(plan, floors[0]?.y || 0);
  const group = new THREE.Group();
  group.name = 'Luminarias';
  const parts = floors.map((f) => {
    const part = buildFloorLights(f.plan, f.y);
    part.group.position.y = f.y;
    group.add(part.group);
    return part;
  });
  return {
    group,
    corpos: parts.flatMap((p) => p.corpos),
    lights: parts.flatMap((p) => p.lights),
    lampadas: parts.flatMap((p, i) => p.lampadas.map((l) => ({ ...l, p: [l.p[0], l.p[1] + floors[i].y, l.p[2]], alvo: [l.alvo[0], floors[i].y, l.alvo[2]] }))),
    setLevel(level) {
      for (const p of parts) p.setLevel(level);
    },
  };
}

/** Malha de triângulos com UV em metros ([x, y, z, u, v] por vértice). */
function folha(vertices, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap((p) => p.slice(0, 3)), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(vertices.flatMap((p) => p.slice(3)), 2));
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

/** Forro com acabamento: liso ou em duas águas (cumeeira ao longo de `eixo`, subindo `sobe` m), com caibros. */
function forroCom(r, y, mat, caibro) {
  const g = new THREE.Group();
  const { sobe = 0, eixo } = r.forro;
  // a = atravessa a cumeeira; b = corre com ela
  const emX = eixo === 'x';
  const A = emX ? r.d : r.w, B = emX ? r.w : r.d;
  const p = (a, h, b, u, v) => (emX ? [r.x + b, y + h, r.z + a, u, v] : [r.x + a, y + h, r.z + b, u, v]);
  const quad = (q) => folha([q[0], q[1], q[2], q[0], q[2], q[3]], mat);
  const meio = A / 2;
  const agua = Math.hypot(meio, sobe);
  if (!sobe) g.add(quad([p(0, 0, 0, 0, 0), p(0, 0, B, B, 0), p(A, 0, B, B, A), p(A, 0, 0, 0, A)]));
  else {
    g.add(quad([p(0, 0, 0, 0, 0), p(0, 0, B, B, 0), p(meio, sobe, B, B, agua), p(meio, sobe, 0, 0, agua)]));
    g.add(quad([p(A, 0, 0, 0, 0), p(meio, sobe, 0, 0, agua), p(meio, sobe, B, B, agua), p(A, 0, B, B, 0)]));
    for (const b of [0, B]) g.add(folha([p(0, 0, b, 0, 0), p(meio, sobe, b, meio, sobe), p(A, 0, b, A, 0)], mat));
    const viga = (a0, h0, b0, a1, h1, b1) => {
      const [x0, y0, z0] = p(a0, h0, b0), [x1, y1, z1] = p(a1, h1, b1);
      const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, d.length()), caibro);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      m.lookAt(x1, y1, z1);
      g.add(m);
    };
    viga(meio, sobe - 0.07, 0, meio, sobe - 0.07, B);
    const n = Math.max(1, Math.round(B / 1.2));
    for (let i = 0; i <= n; i++) {
      const b = Math.min(B - 0.05, Math.max(0.05, (B * i) / n));
      viga(0, -0.05, b, meio, sobe - 0.05, b);
      viga(A, -0.05, b, meio, sobe - 0.05, b);
    }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/** Tetos por cômodo (só aparecem no passeio e na foto realista). */
export function buildCeilings(plan) {
  const group = new THREE.Group();
  group.name = 'Tetos';
  const mat = new THREE.MeshStandardMaterial({ color: 0xeeeeea, emissive: 0xeeeeea, emissiveIntensity: 0, roughness: 1, side: THREE.DoubleSide });
  mat.userData.parede = true;
  const forros = new Map();
  const doForro = ({ m, c }) => {
    if (!forros.has(`${m}-${c}`)) {
      const acabamento = createSurfaceMaterial({ m, c });
      acabamento.side = THREE.DoubleSide;
      const caibro = new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.62), roughness: 0.7 });
      forros.set(`${m}-${c}`, [acabamento, caibro]);
    }
    return forros.get(`${m}-${c}`);
  };
  for (const f of splitFloors(plan)) for (const r of f.plan.rooms) {
    if (r.status === 'remover') continue;
    // Teto de telhado usa o forro inclinado da casca; a escada com degraus explícitos fica aberta para cima.
    // Varanda de casa com telhado mostra o próprio telhado por baixo (um teto reto ali atravessaria o forro).
    if (((r.teto === 'telhado' || r.externo) && plan.telhados) || r.degraus) continue;
    if (r.forro) {
      group.add(...forroCom(r, f.y + plan.height, ...doForro(r.forro)).children); // soltos em Tetos, como os lisos
      continue;
    }
    const m = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), mat);
    m.position.set(r.x + r.w / 2, f.y + plan.height + 0.02, r.z + r.d / 2);
    m.castShadow = true;
    m.receiveShadow = false;
    group.add(m);
  }
  group.visible = false;
  return group;
}
