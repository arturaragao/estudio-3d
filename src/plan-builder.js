import * as THREE from 'three';
import { FLOOR_FINISHES, WALL_FINISHES } from './geometry.js?v=0.14.1';
import { createFloorMaterial, createSurfaceMaterial, getWoodTexture } from './materials.js?v=0.14.1';
import { SIDE_KEYS, andarDe, openingsOnSide, planBounds, roomEdges, splitFloors, stairSteps, wallPieces } from './floorplan.js?v=0.14.1';

const findWall = (id) => WALL_FINISHES.find((f) => f.id === id) || WALL_FINISHES[0];
const findFloor = (id) => FLOOR_FINISHES.find((f) => f.id === id) || FLOOR_FINISHES[0];

/**
 * Constrói a planta de vários cômodos em 3D com a mesma interface da Sala Exemplo
 * (root, bounds, wallGroups, structuralMeshes, clippableMeshes, applyFinishes, meta).
 * Cada cômodo desenha as próprias paredes para dentro (meia espessura), então a cor
 * da parede é por cômodo e paredes divididas não se sobrepõem.
 * Dois andares: cada andar é montado à parte (paredes e aberturas só entre cômodos do mesmo andar)
 * e o superior sobe para pé-direito + laje, com piso na espessura da laje.
 * Cômodos com status (vindos de um cenário): 'construir'/'alterado' ganham piso de destaque leve;
 * 'remover' vira um bloco vermelho translúcido, sem paredes.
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
  const novoMat = new THREE.MeshBasicMaterial({ color: 0x8fd1b0, transparent: true, opacity: 0.35, depthWrite: false });
  const removeMat = new THREE.MeshBasicMaterial({ color: 0xe05a4f, transparent: true, opacity: 0.22, depthWrite: false });
  const stepMat = new THREE.MeshStandardMaterial({ map: getWoodTexture('#c9a27a', 1, 1), roughness: 0.6 });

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
      side: opts.side || null,
    };
    parent.add(mesh);
    if (opts.structural) structuralMeshes.push(mesh);
    return mesh;
  }

  for (const floorInfo of splitFloors(plan)) {
    const floorGroup = new THREE.Group();
    floorGroup.name = floorInfo.andar ? 'Andar superior' : 'Térreo';
    floorGroup.position.y = floorInfo.y;
    root.add(floorGroup);
    const removidos = floorInfo.plan.rooms.filter((r) => r.status === 'remover');
    const fp = { ...floorInfo.plan, rooms: floorInfo.plan.rooms.filter((r) => r.status !== 'remover') };
    for (const r of removidos) {
      const m = box(floorGroup, r.w, H, r.d, r.x + r.w / 2, H / 2, r.z + r.d / 2, removeMat, { castShadow: false, receiveShadow: false, label: `${r.name} (sai)` });
      m.renderOrder = 2;
    }
    for (const room of fp.rooms) {
      const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(findWall(room.wall).color), roughness: 0.9 });
      let floorMat = room.floorSkin ? createSurfaceMaterial(room.floorSkin) : createFloorMaterial(findFloor(room.floor));
      const roomGroup = new THREE.Group();
      roomGroup.name = room.name;
      floorGroup.add(roomGroup);

      const slab = andarDe(room) ? plan.laje ?? 0.12 : 0.06;
      const floorMesh = box(roomGroup, room.w, slab, room.d, room.x + room.w / 2, -slab / 2, room.z + room.d / 2, floorMat, {
        structural: true, isFloor: true, castShadow: false, label: room.name, roomId: room.id,
      });
      if (room.floorSkin) uvEmMetros(floorMesh);
      if (room.status === 'construir' || room.status === 'alterado') {
        const mark = new THREE.Mesh(new THREE.PlaneGeometry(room.w, room.d), novoMat);
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(room.x + room.w / 2, 0.012, room.z + room.d / 2);
        mark.renderOrder = 1;
        roomGroup.add(mark);
      }
      if (room.escada) {
        for (const st of stairSteps(room, H + (plan.laje ?? 0.12))) {
          box(roomGroup, st.w, st.h, st.d, st.x + st.w / 2, st.y + st.h / 2, st.z + st.d / 2, stepMat, { structural: true, label: 'Escada' });
        }
      }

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

        // Acabamento só nesta face: o material vai no lado de dentro do bloco (ordem do BoxGeometry: +x -x +y -y +z -z).
        const skin = room.faces?.[side];
        const skinMat = skin ? createSurfaceMaterial(skin) : null;
        const inward = edge.normal.x > 0 ? 0 : edge.normal.x < 0 ? 1 : edge.normal.z > 0 ? 4 : 5;
        const pieceMat = skinMat ? Array.from({ length: 6 }, (_, i) => (i === inward ? skinMat : wallMat)) : wallMat;

        for (const piece of wallPieces(fp, room, side)) {
          // Área externa (garagem, varanda): só mureta de 1 m, sem parede cheia.
          const p = room.externo ? { ...piece, y1: Math.min(piece.y1, 1.0) } : piece;
          if (p.y1 <= p.y0) continue;
          const pos = place(p.start, p.end);
          const wall = box(group, pos.w, p.y1 - p.y0, pos.d, pos.x, (p.y0 + p.y1) / 2, pos.z, pieceMat, {
            structural: true, isWall: true, roomId: room.id, side,
          });
          if (skinMat) uvEmMetros(wall);
        }

        // Detalhes das aberturas (cada cômodo desenha a metade dele; vidro e porta só uma vez).
        for (const g of openingsOnSide(fp, room, side)) {
          const op = g.opening;
          const pos = place(g.start, g.end);
          const isOwner = side === 'n' || side === 'w'; // evita duplicar folha/vidro na parede dividida
          const drawsDoor = op.into ? op.into === room.id : isOwner || isExterior(fp, room, side);
          if (op.kind === 'janela') {
            box(group, pos.w, 0.03, pos.d + 0.04, pos.x, op.sill, pos.z, trimMat, { structural: true, castShadow: false });
            if (isOwner || isExterior(fp, room, side)) {
              const glassW = edge.axis === 'x' ? pos.w : 0.02;
              const glassD = edge.axis === 'x' ? 0.02 : pos.d;
              const gx = edge.axis === 'x' ? pos.x : edge.line;
              const gz = edge.axis === 'x' ? edge.line : pos.z;
              box(group, glassW, op.height, glassD, gx, op.sill + op.height / 2, gz, glassMat, { castShadow: false, receiveShadow: false });
            }
          } else if (op.kind === 'porta-vidro' && (isOwner || isExterior(fp, room, side))) {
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
        for (const s of wallPieces(fp, room, side).filter((p) => p.y0 === 0 && p.y1 === H)) {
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
          delete room.floorSkin;
          floorMat.dispose();
          floorMat = next;
          room.floor = id;
        },
      });
    }

    // Peças fixas (marcenaria, eletros) como blocos simples, no andar delas.
    for (const f of fp.fixtures || []) {
      const mat = f.kind === 'balcao' || f.kind === 'aereo' || f.kind === 'torre' || f.kind === 'painel'
        ? new THREE.MeshStandardMaterial({ map: getWoodTexture(f.color, 1, 2), roughness: 0.55 })
        : new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color), roughness: f.kind === 'tampo' ? 0.2 : 0.6 });
      box(floorGroup, f.w, f.h, f.d, f.x + f.w / 2, (f.y || 0) + f.h / 2, f.z + f.d / 2, mat, { structural: true, label: f.name });
    }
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

  const bounds = planBounds(plan);
  const rooms = plan.rooms.filter((r) => r.status !== 'remover').map((r) => ({
    id: r.id, name: r.name, x: r.x, z: r.z, w: r.w, d: r.d, externo: r.externo, escada: r.escada, andar: andarDe(r), y: andarDe(r) ? (plan.height + (plan.laje ?? 0.12)) : 0, area: Math.max(0, (r.w - plan.wallT) * (r.d - plan.wallT)),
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

/** Coordenadas de textura em metros, para tijolo, ripa e tábua terem o tamanho real em qualquer peça. */
function uvEmMetros(mesh) {
  const { position: p, normal: n, uv } = mesh.geometry.attributes;
  const o = mesh.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + o.x;
    const y = p.getY(i) + o.y;
    const z = p.getZ(i) + o.z;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z, y);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
}

/** Parede sem cômodo do outro lado (fachada): desenha vidro e porta mesmo sendo lado sul/leste. */
function isExterior(plan, room, side) {
  const edge = roomEdges(room)[side];
  const opposite = { n: 's', s: 'n', w: 'e', e: 'w' }[side];
  return !plan.rooms.some((o) => {
    if (o.id === room.id || o.status === 'remover' || andarDe(o) !== andarDe(room)) return false;
    const oe = roomEdges(o)[opposite];
    if (Math.abs(oe.line - edge.line) > 0.05) return false;
    return Math.min(oe.to, edge.to) - Math.max(oe.from, edge.from) > 0.1;
  });
}
