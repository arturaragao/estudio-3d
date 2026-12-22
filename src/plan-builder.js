import * as THREE from 'three';
import { FLOOR_FINISHES, WALL_FINISHES } from './geometry.js?v=0.10.0';
import { createFloorMaterial, getWoodTexture } from './materials.js?v=0.10.0';
import { SIDE_KEYS, openingsOnSide, planBounds, roomEdges, wallPieces } from './floorplan.js?v=0.10.0';

const findWall = (id) => WALL_FINISHES.find((f) => f.id === id) || WALL_FINISHES[0];
const findFloor = (id) => FLOOR_FINISHES.find((f) => f.id === id) || FLOOR_FINISHES[0];

/**
 * Constrói a planta de vários cômodos em 3D com a mesma interface da Sala Exemplo
 * (root, bounds, wallGroups, structuralMeshes, clippableMeshes, applyFinishes, meta).
 * Cada cômodo desenha as próprias paredes para dentro (meia espessura), então a cor
 * da parede é por cômodo e paredes divididas não se sobrepõem.
 */
export function buildPlan(plan) {
  const root = new THREE.Group();
  root.name = plan.name || 'Planta';
  const H = plan.height;
  const half = plan.wallT / 2;

  const structuralMeshes = [];
  const wallGroups = [];
  const roomCtl = new Map();

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe2f0, transparent: true, opacity: 0.28, roughness: 0.06, metalness: 0.05,
  });
  const doorMat = new THREE.MeshStandardMaterial({ map: getWoodTexture('#b4703f', 1, 2), roughness: 0.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.4, metalness: 0.5 });
  const arcMat = new THREE.LineBasicMaterial({ color: 0x7da1b8, transparent: true, opacity: 0.55 });

  function box(parent, w, h, d, x, y, z, mat, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.userData = {
      isStructural: Boolean(opts.structural),
      isFloor: Boolean(opts.isFloor),
      isWall: Boolean(opts.isWall),
      clippable: false,
      label: opts.label || '',
      roomId: opts.roomId || null,
    };
    parent.add(mesh);
    if (opts.structural) structuralMeshes.push(mesh);
    return mesh;
  }

  for (const room of plan.rooms) {
    const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(findWall(room.wall).color), roughness: 0.9 });
    let floorMat = createFloorMaterial(findFloor(room.floor));
    const roomGroup = new THREE.Group();
    roomGroup.name = room.name;
    root.add(roomGroup);

    const floorMesh = box(roomGroup, room.w, 0.06, room.d, room.x + room.w / 2, -0.03, room.z + room.d / 2, floorMat, {
      structural: true, isFloor: true, castShadow: false, label: room.name, roomId: room.id,
    });

    const edges = roomEdges(room);
    for (const side of SIDE_KEYS) {
      const edge = edges[side];
      const group = new THREE.Group();
      group.name = `${room.id}-${side}`;
      roomGroup.add(group);
      const normal = new THREE.Vector3(edge.normal.x, 0, edge.normal.z);
      wallGroups.push({ key: `${room.id}-${side}`, group, normal, roomId: room.id });

      // Centro da espessura: meia parede para dentro do cômodo.
      const offX = edge.normal.x * (half / 2);
      const offZ = edge.normal.z * (half / 2);
      const place = (start, end) => {
        const mid = edge.from + (start + end) / 2;
        return edge.axis === 'x'
          ? { x: mid, z: edge.line + offZ, w: end - start, d: half }
          : { x: edge.line + offX, z: mid, w: half, d: end - start };
      };

      for (const piece of wallPieces(plan, room, side)) {
        // Área externa (garagem, varanda): só mureta de 1 m, sem parede cheia.
        const p = room.externo ? { ...piece, y1: Math.min(piece.y1, 1.0) } : piece;
        if (p.y1 <= p.y0) continue;
        const pos = place(p.start, p.end);
        box(group, pos.w, p.y1 - p.y0, pos.d, pos.x, (p.y0 + p.y1) / 2, pos.z, wallMat, {
          structural: true, isWall: true, roomId: room.id,
        });
      }

      // Detalhes das aberturas (cada cômodo desenha a metade dele; vidro e porta só uma vez).
      for (const g of openingsOnSide(plan, room, side)) {
        const op = g.opening;
        const pos = place(g.start, g.end);
        const isOwner = side === 'n' || side === 'w'; // evita duplicar folha/vidro na parede dividida
        const drawsDoor = op.into ? op.into === room.id : isOwner || isExterior(plan, room, side);
        if (op.kind === 'janela') {
          box(group, pos.w, 0.03, pos.d + 0.04, pos.x, op.sill, pos.z, trimMat, { structural: true, castShadow: false });
          if (isOwner || isExterior(plan, room, side)) {
            const glassW = edge.axis === 'x' ? pos.w : 0.02;
            const glassD = edge.axis === 'x' ? 0.02 : pos.d;
            const gx = edge.axis === 'x' ? pos.x : edge.line;
            const gz = edge.axis === 'x' ? edge.line : pos.z;
            box(group, glassW, op.height, glassD, gx, op.sill + op.height / 2, gz, glassMat, { castShadow: false, receiveShadow: false });
          }
        } else if (op.kind === 'porta-vidro' && (isOwner || isExterior(plan, room, side))) {
          const gx = edge.axis === 'x' ? pos.x : edge.line;
          const gz = edge.axis === 'x' ? edge.line : pos.z;
          box(group, edge.axis === 'x' ? pos.w : 0.02, op.height, edge.axis === 'x' ? 0.02 : pos.d, gx, op.height / 2, gz, glassMat, {
            castShadow: false, receiveShadow: false,
          });
          box(group, edge.axis === 'x' ? 0.04 : 0.05, op.height, edge.axis === 'x' ? 0.05 : 0.04, gx, op.height / 2, gz, frameMat, { castShadow: false });
        } else if (op.kind === 'porta' && drawsDoor) {
          addDoor(group, edge, g, op, pos);
        }
      }

      // Rodapé nos trechos cheios
      for (const s of wallPieces(plan, room, side).filter((p) => p.y0 === 0 && p.y1 === H)) {
        const pos = place(s.start, s.end);
        const rx = edge.axis === 'x' ? pos.x : edge.line + edge.normal.x * (half + 0.01);
        const rz = edge.axis === 'x' ? edge.line + edge.normal.z * (half + 0.01) : pos.z;
        box(group, edge.axis === 'x' ? pos.w : 0.02, 0.08, edge.axis === 'x' ? 0.02 : pos.d, rx, 0.04, rz, trimMat, {
          castShadow: false,
        });
      }
    }

    roomCtl.set(room.id, {
      setWall(id) {
        wallMat.color.set(findWall(id).color);
        room.wall = id;
      },
      setFloor(id) {
        const next = createFloorMaterial(findFloor(id));
        floorMesh.material = next;
        floorMat.dispose();
        floorMat = next;
        room.floor = id;
      },
    });
  }

  function addDoor(group, edge, g, op, pos) {
    // Folha da porta aberta a 90°, com arco no piso (zona livre para ergonomia).
    const hingeLocal = op.hinge === 'end' ? g.end : g.start;
    const hingeAlong = edge.from + hingeLocal;
    const hinge = edge.axis === 'x' ? { x: hingeAlong, z: edge.line } : { x: edge.line, z: hingeAlong };
    const leafLen = g.end - g.start;
    const dir = op.hinge === 'end' ? -1 : 1;
    const n = edge.normal;
    const leafCenter = { x: hinge.x + n.x * leafLen / 2, z: hinge.z + n.z * leafLen / 2 };
    box(group, n.x !== 0 ? leafLen : 0.04, op.height, n.z !== 0 ? leafLen : 0.04, leafCenter.x, op.height / 2, leafCenter.z, doorMat, {
      label: `Porta (${leafLen.toFixed(2)} m)`,
    });
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * (Math.PI / 2);
      const along = Math.sin(a) * leafLen * dir;
      const inward = Math.cos(a) * leafLen;
      pts.push(edge.axis === 'x'
        ? new THREE.Vector3(hinge.x + along, 0.008, hinge.z + n.z * inward)
        : new THREE.Vector3(hinge.x + n.x * inward, 0.008, hinge.z + along));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), arcMat));
    void pos;
  }

  // Peças fixas (marcenaria, eletros) como blocos simples.
  for (const f of plan.fixtures || []) {
    const mat = f.kind === 'balcao' || f.kind === 'aereo' || f.kind === 'torre' || f.kind === 'painel'
      ? new THREE.MeshStandardMaterial({ map: getWoodTexture(f.color, 1, 2), roughness: 0.55 })
      : new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color), roughness: f.kind === 'tampo' ? 0.2 : 0.6 });
    box(root, f.w, f.h, f.d, f.x + f.w / 2, (f.y || 0) + f.h / 2, f.z + f.d / 2, mat, { structural: true, label: f.name });
  }

  const bounds = planBounds(plan);
  const rooms = plan.rooms.map((r) => ({
    id: r.id, name: r.name, area: Math.max(0, (r.w - plan.wallT) * (r.d - plan.wallT)),
    center: { x: r.x + r.w / 2, z: r.z + r.d / 2 },
  }));

  return {
    root,
    bounds,
    wallGroups,
    doorSwing: null,
    structuralMeshes,
    clippableMeshes: [],
    rooms,
    applyFinishes(wallId, floorId) {
      for (const ctl of roomCtl.values()) {
        if (wallId) ctl.setWall(wallId);
        if (floorId) ctl.setFloor(floorId);
      }
    },
    setRoomFinish(roomId, { wall, floor } = {}) {
      const ctl = roomCtl.get(roomId);
      if (!ctl) return;
      if (wall) ctl.setWall(wall);
      if (floor) ctl.setFloor(floor);
    },
    meta: {
      name: plan.name,
      width: bounds.maxX - bounds.minX,
      depth: bounds.maxZ - bounds.minZ,
      height: H,
      center: { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 },
      spawn: plan.spawn,
      isPlan: true,
    },
  };
}

/** Parede sem cômodo do outro lado (fachada): desenha vidro e porta mesmo sendo lado sul/leste. */
function isExterior(plan, room, side) {
  const edge = roomEdges(room)[side];
  const opposite = { n: 's', s: 'n', w: 'e', e: 'w' }[side];
  return !plan.rooms.some((o) => {
    if (o.id === room.id) return false;
    const oe = roomEdges(o)[opposite];
    if (Math.abs(oe.line - edge.line) > 0.05) return false;
    return Math.min(oe.to, edge.to) - Math.max(oe.from, edge.from) > 0.1;
  });
}
