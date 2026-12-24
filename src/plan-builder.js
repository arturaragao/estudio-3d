import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FLOOR_FINISHES, WALL_FINISHES } from './geometry.js?v=0.22.1';
import { getAzulejoTexture, createFloorMaterial, createSurfaceMaterial, getWoodTexture } from './materials.js?v=0.22.1';
import { arestasDaUniao } from './arestas.js?v=0.22.1';
import { fundir, linhas, recuarFaces } from './malhas.js?v=0.22.1';
import { SIDE_KEYS, andarDe, openingsOfRoom, openingsOnSide, planBounds, roomEdges, splitFloors, degrausDe, wallPieces } from './floorplan.js?v=0.22.1';
import { criarCasca } from './casca.js?v=0.22.1';

const findWall = (id) => WALL_FINISHES.find((f) => f.id === id) || WALL_FINISHES[0];
const findFloor = (id) => FLOOR_FINISHES.find((f) => f.id === id) || FLOOR_FINISHES[0];

/** Alturas de parede: a que ficaria entre a câmera e a cena abaixa; na vista de cima todas são cortadas e finas. */
const BAIXA = 0.42;
const CORTE = 1.36;
const FINA = 0.0275; // meia espessura no corte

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
export function buildPlan(plan, { contorno = true } = {}) {
  const root = new THREE.Group();
  root.name = plan.name || 'Planta';
  const H = plan.height;
  const half = plan.wallT / 2;

  const structuralMeshes = [];
  const wallGroups = [];
  const roomCtl = new Map();

  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbcd8e4, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  const doorMat = new THREE.MeshStandardMaterial({ map: getWoodTexture('#9c5f3b', 1, 2), roughness: 0.5 });
  const frameMat = new THREE.MeshStandardMaterial({ color: plan.esquadria || 0xf0f0ec, roughness: 0.6 });
  const pintadas = new Map();
  const pintado = (cor) => { if (!pintadas.has(cor)) pintadas.set(cor, new THREE.MeshStandardMaterial({ color: cor, roughness: 0.55 })); return pintadas.get(cor); };
  const casca = criarCasca({ ...plan, rooms: plan.rooms.filter((r) => r.status !== 'remover') }, { contorno, baixa: BAIXA });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.7 });
  metalMat.userData.reflexo = 0.9;
  const topoMat = new THREE.MeshStandardMaterial({ color: 0xd9d4cb, roughness: 0.9 });
  const corteMat = new THREE.MeshBasicMaterial({ color: 0x4d4b4a });
  const frisoMat = new THREE.MeshStandardMaterial({ color: 0xb4b0a7, roughness: 0.9 });
  const fixas = []; // alvenaria fora das paredes dos cômodos (pilar, coluna, placas)
  const arcMat = new THREE.LineBasicMaterial({ color: 0x7da1b8, transparent: true, opacity: 0.55 });
  const novoMat = new THREE.MeshBasicMaterial({ color: 0x8fd1b0, transparent: true, opacity: 0.35, depthWrite: false });
  const removeMat = new THREE.MeshBasicMaterial({ color: 0xe05a4f, transparent: true, opacity: 0.22, depthWrite: false });
  const stepMat = new THREE.MeshStandardMaterial({ map: getWoodTexture('#c9a27a', 1, 1), roughness: 0.6 });

  function box(parent, w, h, d, x, y, z, mat, opts = {}) {
    const raio = Math.min(opts.raio || 0, w * 0.3, h * 0.3, d * 0.3); // portas, batentes, rodapés e bancadas têm quina chanfrada
    const mesh = new THREE.Mesh(raio > 0.001 ? new RoundedBoxGeometry(w, h, d, 2, raio) : new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = opts.castShadow ?? true;
    mesh.receiveShadow = opts.receiveShadow ?? true;
    mesh.userData = {
      isStructural: Boolean(opts.structural),
      isFloor: Boolean(opts.isFloor),
      isWall: Boolean(opts.isWall),
      clippable: false,
      label: opts.label || '',
      medidas: [w, h, d],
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
      const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(findWall(room.wall).color), roughness: 0.95 });
      wallMat.emissive.copy(wallMat.color); // claridade rebatida; o motor dá a força conforme a hora
      wallMat.emissiveIntensity = 0;
      wallMat.userData.parede = true;
      const emMetros = (id) => findFloor(id).type === 'assoalho';
      let floorMat = room.floorSkin ? createSurfaceMaterial(room.floorSkin) : createFloorMaterial(findFloor(room.floor));
      const roomGroup = new THREE.Group();
      roomGroup.name = room.name;
      floorGroup.add(roomGroup);

      const slab = andarDe(room) ? plan.laje ?? 0.12 : 0.06;
      const floorMesh = box(roomGroup, room.w, slab, room.d, room.x + room.w / 2, -slab / 2, room.z + room.d / 2, floorMat, {
        structural: true, isFloor: true, castShadow: false, label: room.name, roomId: room.id,
      });
      const uvPadrao = floorMesh.geometry.attributes.uv.clone();
      if (room.floorSkin || emMetros(room.floor)) uvEmMetros(floorMesh);
      if (room.status === 'construir' || room.status === 'alterado') {
        const mark = new THREE.Mesh(new THREE.PlaneGeometry(room.w, room.d), novoMat);
        mark.rotation.x = -Math.PI / 2;
        mark.position.set(room.x + room.w / 2, 0.012, room.z + room.d / 2);
        mark.renderOrder = 1;
        roomGroup.add(mark);
      }
      if (room.escada) {
        for (const st of degrausDe(fp, room)) {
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
        const baixa = new THREE.Group();
        const corte = new THREE.Group();
        baixa.visible = corte.visible = false;
        roomGroup.add(baixa, corte);
        const wg = {
          key: `${room.id}-${side}`, group, baixa, corte, normal, roomId: room.id, modo: 'alta', caixas: { alta: [], baixa: [], corte: [] },
          face: { eixo: edge.axis === 'x' ? 'z' : 'x', pos: edge.line + (edge.normal.x || edge.normal.z) * half, de: edge.from, ate: edge.to, y: floorInfo.y },
        };
        wallGroups.push(wg);
        // Lado da varanda na parede da porta de vidro: abaixa quando a varanda está entre a câmera e a sala.
        const vizinho = fp.rooms.find((r) => r !== room && openingsOfRoom(fp, r.id).some(({ opening: o }) => o.kind === 'porta-vidro' && openingsOnSide(fp, room, side).some((g) => g.opening.id === o.id)));
        wg.varanda = Boolean(vizinho) && room.w * room.d < vizinho.w * vizinho.d;
        const detalhes = new THREE.Group(); // portas, janelas e rodapés: somem junto com a parede

        // Centro da espessura: meia parede para dentro do cômodo.
        const offX = edge.normal.x * (half / 2);
        const offZ = edge.normal.z * (half / 2);
        const place = (start, end, esp = half) => {
          const mid = edge.from + (start + end) / 2;
          const k = esp / half;
          return edge.axis === 'x'
            ? { x: mid, z: edge.line + offZ * k, w: end - start, d: esp }
            : { x: edge.line + offX * k, z: mid, w: esp, d: end - start };
        };
        const tampa = (g, pos, y, mat) => {
          const t = new THREE.Mesh(new THREE.PlaneGeometry(pos.w, pos.d), mat);
          t.rotation.x = -Math.PI / 2;
          t.position.set(pos.x, y + 0.002, pos.z);
          t.userData.tampa = true;
          g.add(t);
        };

        // Acabamento só nesta face: o material vai no lado de dentro do bloco (ordem do BoxGeometry: +x -x +y -y +z -z).
        const skin = room.faces?.[side];
        const skinMat = skin ? createSurfaceMaterial(skin) : null;
        const inward = edge.normal.x > 0 ? 0 : edge.normal.x < 0 ? 1 : edge.normal.z > 0 ? 4 : 5;
        const pieceMat = skinMat ? [skinMat, wallMat] : wallMat;

        // Teto de telhado: a parede em pé vem da casca (acompanha o forro); aqui ficam só as versões baixas.
        const alto = room.teto === 'telhado' && casca.temTelhado;
        for (const piece of wallPieces(fp, room, side)) {
          // Área externa (garagem, varanda): só mureta de 1 m, sem parede cheia.
          const p = room.externo ? { ...piece, y1: Math.min(piece.y1, 1.0) } : piece;
          if (p.y1 <= p.y0) continue;
          const pos = place(p.start, p.end);
          if (!alto) {
            const wall = box(group, pos.w, p.y1 - p.y0, pos.d, pos.x, (p.y0 + p.y1) / 2, pos.z, pieceMat, {
              structural: true, isWall: true, roomId: room.id, side,
            });
            if (skinMat) { faceNaFrente(wall.geometry, inward); uvEmMetros(wall); }
          }
          for (const [modo, g, topo, esp, mat] of [['alta', group, Infinity, half, topoMat], ['baixa', baixa, BAIXA, half, topoMat], ['corte', corte, CORTE, FINA, corteMat]]) {
            const y1 = Math.min(p.y1, topo);
            if (y1 - p.y0 < 0.005 || (alto && g === group)) continue;
            const q = place(p.start, p.end, esp);
            if (g !== group) {
              const m = box(g, q.w, y1 - p.y0, q.d, q.x, (p.y0 + y1) / 2, q.z, pieceMat, { isWall: true, roomId: room.id, side });
              if (skinMat) { faceNaFrente(m.geometry, inward); uvEmMetros(m); }
            }
            if (p.y1 >= topo || p.y1 === H || room.externo) tampa(g, q, y1, mat);
            wg.caixas[modo].push({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, z0: q.z - q.d / 2, z1: q.z + q.d / 2, y0: p.y0 + floorInfo.y, y1: y1 + floorInfo.y });
          }
        }
        casca.lado({ room, side, y: floorInfo.y, group, baixaGroup: baixa, wallMat, skinMat });
        const muda = (a) => { const m = box(detalhes, ...a, { raio: 0.005 }); m.userData.linha = 40; return m; };
        // Peça ao longo da parede: s0..s1 no comprimento, y0..y1 na altura, t0..t1 atravessando (a partir do eixo).
        const barra = (s0, s1, y0, y1, t0, t1, mat) => {
          const s = edge.from + (s0 + s1) / 2, t = edge.line + ((t0 + t1) / 2) * (edge.normal.x || edge.normal.z);
          return edge.axis === 'x' ? muda([s1 - s0, y1 - y0, t1 - t0, s, (y0 + y1) / 2, t, mat]) : muda([t1 - t0, y1 - y0, s1 - s0, t, (y0 + y1) / 2, s, mat]);
        };
        const vidro = (s0, s1, y0, y1, t) => { const v = barra(s0, s1, y0, y1, t - 0.003, t + 0.003, glassMat); v.userData.linha = 0; };
        /** Folha com moldura (alumínio branco ou a cor da abertura) e vidro; `grade` [colunas, linhas] divide o vidro. */
        const folha = (s0, s1, y0, y1, t, travessa = null, mat = frameMat, grade = null) => {
          const e = 0.045, m = 0.017, q = 0.011;
          for (const [a, b] of [[s0, s0 + e], [s1 - e, s1]]) barra(a, b, y0, y1, t - m, t + m, mat);
          for (const y of [y0, y1 - e, ...(travessa && !grade ? [travessa] : [])]) barra(s0 + e, s1 - e, y, y + e, t - m, t + m, mat);
          const [cols, linhas] = grade || [1, 1];
          for (let i = 1; i < cols; i++) { const a = s0 + e + ((s1 - s0 - 2 * e) * i) / cols; barra(a - q, a + q, y0 + e, y1 - e, t - 0.009, t + 0.009, mat); }
          for (let j = 1; j < linhas; j++) { const y = y0 + e + ((y1 - y0 - 2 * e) * j) / linhas; barra(s0 + e, s1 - e, y - q, y + q, t - 0.009, t + 0.009, mat); }
          vidro(s0 + e, s1 - e, y0 + e, y1 - e, t);
        };

        // Detalhes das aberturas (cada cômodo desenha a metade dele; vidro e porta só uma vez).
        for (const g of openingsOnSide(fp, room, side)) {
          const op = g.opening;
          const pos = place(g.start, g.end);
          const isOwner = side === 'n' || side === 'w'; // evita duplicar folha/vidro na parede dividida
          const drawsDoor = op.into ? op.into === room.id : isOwner || isExterior(fp, room, side);
          const moldura = op.cor ? pintado(op.cor) : frameMat;
          if (op.kind === 'janela') {
            box(detalhes, pos.w, 0.03, pos.d + 0.04, pos.x, op.sill, pos.z, op.cor ? moldura : plan.esquadria ? frameMat : trimMat, { castShadow: false });
            if (isOwner || isExterior(fp, room, side)) {
              const y0 = op.sill + 0.015, y1 = op.sill + op.height, meio = (g.start + g.end) / 2;
              if (op.width < 0.8) folha(g.start, g.end, y0, y1, 0, null, moldura, op.grade);
              else if (!op.grade || op.width < 2) { folha(g.start, meio + 0.025, y0, y1, 0.018, null, moldura, op.grade); folha(meio - 0.025, g.end, y0, y1, -0.018, null, moldura, op.grade); }
              else { const n = Math.ceil(op.width / 0.9), l = (g.end - g.start) / n; for (let i = 0; i < n; i++) folha(g.start + i * l, g.start + (i + 1) * l, y0, y1, 0, null, moldura, op.grade); }
            }
          } else if (op.kind === 'porta-vidro' && (isOwner || isExterior(fp, room, side))) {
            // Duas folhas de correr; `aberta` deixa as duas de um lado e o vão livre do outro.
            const meio = (g.start + g.end) / 2, h = op.height;
            for (const [a, b] of [[g.start, g.start + 0.04], [g.end - 0.04, g.end]]) barra(a, b, 0, h, -half, half, moldura);
            barra(g.start + 0.04, g.end - 0.04, h - 0.045, h, -half, half, moldura);
            barra(g.start, g.end, 0, 0.018, -half, half, metalMat);
            const lados = op.aberta === 'start' ? [[meio, g.end - 0.04], [meio - 0.09, g.end - 0.13]] : op.aberta === 'end' ? [[g.start + 0.04, meio], [g.start + 0.13, meio + 0.09]] : [[g.start + 0.04, meio + 0.03], [meio - 0.03, g.end - 0.04]];
            lados.forEach(([a, b], k) => folha(a, b, 0.02, h - 0.045, k ? 0.025 : -0.025, h * 0.48, moldura, op.grade));
          } else if (op.kind === 'porta' && drawsDoor) {
            addDoor(group, detalhes, barra, edge, g, op, vidro, plan.esquadria && daParaFora(fp, edge, op) ? frameMat : null);
          }
        }

        // Rodapé nos trechos cheios
        for (const s of wallPieces(fp, room, side).filter((p) => p.y0 === 0 && p.y1 === H)) {
          const pos = place(s.start, s.end);
          const rx = edge.axis === 'x' ? pos.x : edge.line + edge.normal.x * (half + 0.01);
          const rz = edge.axis === 'x' ? edge.line + edge.normal.z * (half + 0.01) : pos.z;
          box(detalhes, edge.axis === 'x' ? pos.w : 0.02, 0.08, edge.axis === 'x' ? 0.02 : pos.d, rx, 0.04, rz, trimMat, {
            castShadow: false, raio: 0.006,
          });
        }
        recuarFaces(detalhes);
        // Na vista de cima portas e janelas são cortadas na mesma altura das paredes.
        const cortados = new THREE.Group();
        for (const m of detalhes.children) {
          const [width, height, depth] = m.userData.medidas;
          const y0 = m.position.y - height / 2;
          const h = Math.min(height, CORTE - y0);
          if (h > 0.003) box(cortados, width, h, depth, m.position.x, y0 + h / 2, m.position.z, m.material).userData.linha = m.userData.linha;
        }
        for (const [pai, rascunho] of [[group, detalhes], [corte, cortados]]) {
          const juntos = fundir(rascunho);
          if (!contorno) for (const c of [...juntos.children]) if (c.userData.contorno) c.removeFromParent();
          juntos.traverse((o) => { if (o.isMesh && !o.userData.contorno) { o.userData.roomId = room.id; o.userData.side = side; o.userData.isWall = o.material === trimMat; } });
          pai.add(juntos);
        }
      }

      roomCtl.set(room.id, {
        setWall(id) {
          wallMat.color.set(findWall(id).color);
          wallMat.emissive.copy(wallMat.color);
          room.wall = id;
        },
        setFloor(id) {
          const next = createFloorMaterial(findFloor(id));
          floorMesh.material = next;
          floorMesh.geometry.attributes.uv.copy(uvPadrao);
          if (emMetros(id)) uvEmMetros(floorMesh);
          floorMesh.geometry.attributes.uv.needsUpdate = true;
          delete room.floorSkin;
          floorMat.dispose();
          floorMat = next;
          room.floor = id;
        },
      });
    }

    // Peças fixas, no andar delas. Pilar e placas entram no mesmo contorno das paredes e são cortados na vista de cima.
    const soltas = new THREE.Group();
    for (const f of fp.fixtures || []) {
      const obra = f.kind === 'parede' || f.kind === 'placa';
      const madeira = ['balcao', 'aereo', 'torre', 'painel'].includes(f.kind);
      const mat = f.kind === 'azulejo'
        ? new THREE.MeshStandardMaterial({ map: getAzulejoTexture(), roughness: 0.4 })
        : f.kind === 'pedra'
          ? createSurfaceMaterial({ m: 'pedra', c: f.color })
          : madeira
          ? new THREE.MeshStandardMaterial({ map: getWoodTexture(f.color, 1, 2), roughness: 0.55 })
          : new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color), roughness: f.kind === 'tampo' ? 0.35 : obra ? 0.9 : 0.6 });
      if (obra) { mat.emissive.copy(mat.color); mat.emissiveIntensity = 0; mat.userData.parede = true; }
      const y = f.y || 0;
      if (f.kind === 'pilar-madeira') { casca.pilar(f, soltas); continue; }
      const por = (pai, h, opts) => box(pai, f.w, h, f.d, f.x + f.w / 2, y + h / 2, f.z + f.d / 2, mat, { label: f.name, ...opts });
      if (!obra) {
        const m = por(soltas, f.h, { structural: true, castShadow: f.kind !== 'azulejo', raio: f.kind === 'azulejo' ? 0 : f.kind === 'tampo' ? 0.004 : 0.01 });
        m.userData.linha = f.kind === 'azulejo' ? 0 : 40;
        if (f.kind === 'azulejo') uvEmMetros(m, [1 / 0.45, 1 / 0.3]);
        if (f.kind === 'pedra') uvEmMetros(m); // a textura já repete por metro
        continue;
      }
      const peca = { alta: new THREE.Group(), corte: new THREE.Group(), caixas: { alta: [], corte: [] } };
      for (const [modo, topo, cor] of [['alta', Infinity, topoMat], ['corte', CORTE, corteMat]]) {
        const h = Math.min(f.h, topo - y);
        if (h < 0.005) continue;
        const m = por(peca[modo], h, { structural: modo === 'alta' });
        m.userData.obra = true;
        const t = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.d), cor);
        t.rotation.x = -Math.PI / 2; t.position.set(f.x + f.w / 2, y + h + 0.002, f.z + f.d / 2); t.userData.tampa = true;
        peca[modo].add(t);
        peca.caixas[modo].push({ x0: f.x, x1: f.x + f.w, z0: f.z, z1: f.z + f.d, y0: y + floorInfo.y, y1: y + h + floorInfo.y });
        if (f.kind === 'placa') for (const g of [0.31, 0.885, 1.45, 2.035, 2.61]) { // frisos entre as placas
          if (g > h) continue;
          const r = new THREE.Mesh(new THREE.BoxGeometry(f.w + 0.002, 0.005, f.d), frisoMat);
          r.position.set(f.x + f.w / 2, g, f.z + f.d / 2); peca[modo].add(r);
        }
      }
      peca.corte.visible = false;
      floorGroup.add(peca.alta, peca.corte);
      fixas.push(peca);
    }
    if (contorno) {
      const pts = [];
      for (const m of soltas.children) if (m.userData.linha) pts.push(...caixaEmLinhas(m));
      if (pts.length) soltas.add(linhas(pts));
    }
    recuarFaces(soltas);
    floorGroup.add(soltas);
  }
  const telhado = casca.telhado();
  if (telhado) root.add(telhado);
  structuralMeshes.push(...casca.estruturais);
  recuarFaces(root);

  // Contorno das paredes: refeito quando muda a altura de alguma delas (sem risco nas emendas).
  let tracos = null;
  let feito = '';
  function contornar() {
    const cima = wallGroups.some((wg) => wg.modo === 'corte');
    const chave = wallGroups.map((wg) => wg.modo[0]).join('');
    for (const p of fixas) { p.alta.visible = !cima; p.corte.visible = cima; }
    if (!contorno || chave === feito) return;
    feito = chave;
    if (tracos) { tracos.removeFromParent(); tracos.geometry.dispose(); tracos = null; }
    const pts = arestasDaUniao([...wallGroups.flatMap((wg) => wg.caixas[wg.modo]), ...fixas.flatMap((p) => p.caixas[cima ? 'corte' : 'alta'])]);
    if (pts.length) root.add(tracos = linhas(pts));
  }
  contornar();

  function addDoor(group, detalhes, barra, edge, g, op, vidro, esquadria) {
    const h = op.height, e = 0.035;
    const mat = op.cor ? pintado(op.cor) : doorMat;
    const batente = op.cor ? mat : esquadria || mat; // porta para fora segue a cor das esquadrias
    for (const [a, b] of [[g.start, g.start + e], [g.end - e, g.end]]) barra(a, b, 0, h, -half - 0.01, half + 0.01, batente);
    barra(g.start + e, g.end - e, h - e, h, -half - 0.01, half + 0.01, batente);
    const macaneta = (s) => { barra(s - 0.05, s + 0.05, 1.02, 1.04, half + 0.035, half + 0.055, metalMat); };
    if (op.fechada) {
      if (!op.grade) barra(g.start + e, g.end - e, 0.005, h - e, half - 0.035, half, mat);
      else { // porta envidraçada: montantes, travessas, pinázios e vidro
        const [cols, linhas] = op.grade, a = g.start + e, b = g.end - e, y0 = 0.22, y1 = h - e - 0.1, t0 = half - 0.035, q = 0.012;
        barra(a, a + 0.09, 0.005, h - e, t0, half, mat); barra(b - 0.09, b, 0.005, h - e, t0, half, mat);
        barra(a + 0.09, b - 0.09, 0.005, y0, t0, half, mat); barra(a + 0.09, b - 0.09, y1, h - e, t0, half, mat);
        for (let i = 1; i < cols; i++) { const s = a + 0.09 + ((b - a - 0.18) * i) / cols; barra(s - q, s + q, y0, y1, t0, half, mat); }
        for (let j = 1; j < linhas; j++) { const y = y0 + ((y1 - y0) * j) / linhas; barra(a + 0.09, b - 0.09, y - q, y + q, t0, half, mat); }
        vidro(a + 0.09, b - 0.09, y0, y1, half - 0.018);
      }
      macaneta(op.hinge === 'end' ? g.start + 0.12 : g.end - 0.12);
      return;
    }
    // Folha aberta a 90°, com arco no piso (zona livre para ergonomia).
    const hingeAlong = edge.from + (op.hinge === 'end' ? g.end : g.start);
    const hinge = edge.axis === 'x' ? { x: hingeAlong, z: edge.line } : { x: edge.line, z: hingeAlong };
    const leafLen = g.end - g.start;
    const dir = op.hinge === 'end' ? -1 : 1;
    const n = edge.normal;
    const s = op.hinge === 'end' ? g.end - 0.02 : g.start + 0.02;
    barra(s - 0.02, s + 0.02, 0.005, h - e, 0, leafLen, mat);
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
    contornar,
    doorSwing: null,
    telhados: casca.temTelhado ? casca.grupos : null, // somem na vista de cima e com o botão Telhado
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
export function uvEmMetros(mesh, [ku, kv] = [1, 1]) {
  const { position: p, normal: n, uv } = mesh.geometry.attributes;
  const o = mesh.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + o.x;
    const y = p.getY(i) + o.y;
    const z = p.getZ(i) + o.z;
    if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z * ku, y * kv);
    else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x * ku, y * kv);
  }
}

/** Caixa com uma face de outro material: põe essa face no começo da lista, para desenhar em duas vezes e não em seis. */
function faceNaFrente(geo, face) {
  const i = Array.from(geo.index.array);
  geo.setIndex([...i.splice(face * 6, 6), ...i]);
  geo.clearGroups();
  geo.addGroup(0, 6, 0);
  geo.addGroup(6, 30, 1);
}

/** As 12 arestas de uma caixa, no espaço do pai dela. */
function caixaEmLinhas(m) {
  const [w, h, d] = m.userData.medidas, p = m.position;
  return arestasDaUniao([{ x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - h / 2, y1: p.y + h / 2, z0: p.z - d / 2, z1: p.z + d / 2 }]);
}

/** Um dos lados da porta dá em área externa ou fora da planta. */
function daParaFora(plan, edge, op) {
  return [-0.1, 0.1].some((d) => {
    const x = edge.axis === 'x' ? op.x : op.x + d;
    const z = edge.axis === 'x' ? op.z + d : op.z;
    return !plan.rooms.some((r) => !r.externo && x > r.x && x < r.x + r.w && z > r.z && z < r.z + r.d);
  });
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
