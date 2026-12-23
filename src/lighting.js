import * as THREE from 'three';
import { splitFloors } from './floorplan.js?v=0.14.0';

/**
 * Luminárias do apê (trilho com spots, pendente, plafons) e modos de luz (dia, fim de tarde, noite).
 * As luzes internas não fazem sombra para ficar leve em placa de vídeo fraca.
 * plan.lights (opcional): [{ kind: 'plafon'|'pendente'|'trilho', room?, x, z, len?, axis? }]
 * Sem plan.lights, cada cômodo ganha um plafon no centro.
 */
export const LIGHT_MODES = {
  dia: { label: 'Dia', hemi: 0.65, sun: 1, interior: 0, bg: 0xe8eff5, exposure: 1.06 },
  tarde: { label: 'Fim de tarde', hemi: 0.32, sun: 0.55, interior: 0.6, bg: 0xf1d9c2, exposure: 1.0 },
  noite: { label: 'Noite', hemi: 0.03, sun: 0, interior: 1, bg: 0x141b26, exposure: 1.0 },
};

const WARM = 0xffd9a8; // ~3000 K

function buildFloorLights(plan) {
  const group = new THREE.Group();
  group.name = 'Luminarias';
  const H = plan.height;
  const lights = [];
  const glowMats = [];
  const blackMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.5, metalness: 0.4 });

  const glow = () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xfff6e8, emissive: new THREE.Color(WARM), emissiveIntensity: 0, roughness: 0.4 });
    glowMats.push(m);
    return m;
  };
  const point = (x, y, z, power, distance) => {
    const l = new THREE.PointLight(WARM, 0, distance, 2);
    l.position.set(x, y, z);
    l.userData.power = power;
    group.add(l);
    lights.push(l);
  };

  const specs = plan.lights?.length
    ? plan.lights
    : plan.rooms.filter((r) => r.status !== 'remover').map((r) => ({ kind: 'plafon', x: r.x + r.w / 2, z: r.z + r.d / 2, room: r.id }));

  const areaOf = (spec) => {
    const r = plan.rooms.find((x) => x.id === spec.room)
      || plan.rooms.find((x) => spec.x >= x.x && spec.x <= x.x + x.w && spec.z >= x.z && spec.z <= x.z + x.d);
    return r ? Math.max(1, (r.w - plan.wallT) * (r.d - plan.wallT)) : 6;
  };

  for (const s of specs) {
    if (s.kind === 'trilho') {
      const len = s.len || 2;
      const alongX = s.axis !== 'z';
      const bar = new THREE.Mesh(new THREE.BoxGeometry(alongX ? len : 0.035, 0.03, alongX ? 0.035 : len), blackMat);
      bar.position.set(s.x, H - 0.015, s.z);
      group.add(bar);
      const n = Math.max(2, Math.round(len / 0.6));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const px = alongX ? s.x + t * len : s.x;
        const pz = alongX ? s.z : s.z + t * len;
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 14), blackMat);
        can.position.set(px, H - 0.1, pz);
        group.add(can);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), glow());
        lens.rotation.x = Math.PI / 2;
        lens.position.set(px, H - 0.161, pz);
        group.add(lens);
      }
      point(s.x, H - 0.25, s.z, 50 * Math.min(1.6, areaOf(s) / 8), 7);
    } else if (s.kind === 'pendente') {
      const drop = s.drop ?? 0.85;
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, drop, 6), blackMat);
      cord.position.set(s.x, H - drop / 2, s.z);
      const shade = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), glow());
      shade.position.set(s.x, H - drop - 0.08, s.z);
      group.add(cord, shade);
      point(s.x, H - drop - 0.2, s.z, 30, 5);
    } else {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 24), glow());
      disc.position.set(s.x, H - 0.025, s.z);
      group.add(disc);
      point(s.x, H - 0.3, s.z, 45 * Math.min(1.5, areaOf(s) / 8), 6);
    }
  }

  return {
    group,
    lights,
    setLevel(level) {
      for (const l of lights) l.intensity = l.userData.power * level;
      for (const m of glowMats) m.emissiveIntensity = level > 0 ? 1.6 * Math.max(0.4, level) : 0;
    },
  };
}

/** Luminárias de todos os andares (o superior sobe para pé-direito + laje). */
export function buildPlanLights(plan) {
  const floors = splitFloors(plan);
  if (floors.length <= 1) return buildFloorLights(plan);
  const group = new THREE.Group();
  group.name = 'Luminarias';
  const parts = floors.map((f) => {
    const part = buildFloorLights(f.plan);
    part.group.position.y = f.y;
    group.add(part.group);
    return part;
  });
  return {
    group,
    lights: parts.flatMap((p) => p.lights),
    setLevel(level) {
      for (const p of parts) p.setLevel(level);
    },
  };
}

/** Tetos por cômodo (só aparecem no passeio e na foto realista). */
export function buildCeilings(plan) {
  const group = new THREE.Group();
  group.name = 'Tetos';
  const mat = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.95, side: THREE.DoubleSide });
  for (const f of splitFloors(plan)) for (const r of f.plan.rooms) {
    if (r.status === 'remover') continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.04, r.d), mat);
    m.position.set(r.x + r.w / 2, f.y + plan.height + 0.02, r.z + r.d / 2);
    m.receiveShadow = true;
    group.add(m);
  }
  group.visible = false;
  return group;
}
