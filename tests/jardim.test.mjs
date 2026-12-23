// Caderno do jardim: anotações entre aparelhos, tarefas, crescimento, fotos e catálogo. Plantas e datas inventadas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESPECIES, FONTES, GRAMAS } from '../src/jardim-catalogo.js';
import {
  LIMITES, agrupar, bomParaPlantar, buscarEspecies, crescer, dataDaFoto, diaDe, especieDaPlanta, fase, idade, idsVigentes, janela, juntar, lerArquivoJardim,
  lerData, limparJpeg, lugarParaFoto, montarEstado, novaAnotacao, outraVersao, registros, seguranca, somarDias, tarefasDoMes, temMetadados, valor,
} from '../src/jardim-dados.js';
import { criarJardimSync, projetoDoJardim } from '../src/jardim-sync.js';

const op = novaAnotacao;
const feito = (a, t, d) => { const o = op(a, '', { t, d }); o.c = `feito:${o.i}`; return o; };

// ---------- anotações ----------
test('juntar é união: ordem e repetição não mudam o resultado', () => {
  const [a, b, c] = [op('p', 'notas', 'a'), op('p', 'notas', 'b'), op('q', 'plantio', '2020')];
  const ids = (l) => l.map((o) => o.i).sort();
  assert.deepEqual(ids(juntar(juntar([a], [b]), [c, a])), ids(juntar([c], juntar([b], [a]))));
  assert.equal(juntar([a, b], [a]).length, 2);
  assert.equal(juntar([a], [{ i: 'x' }, null, { ...b, em: 'ontem' }]).length, 1, 'anotação estragada não entra');
});

test('mudança que viu a anterior substitui; sem ver, as duas ficam', () => {
  const a = op('p', 'notas', 'primeira', [], 1);
  const b = op('p', 'notas', 'vista', [a.i], 2);
  const c = op('p', 'notas', 'outro aparelho', [a.i], 3);
  assert.equal(outraVersao(montarEstado([a, b]), 'p', 'notas'), null);
  const est = montarEstado([a, b, c]);
  assert.equal(valor(est, 'p', 'notas'), 'outro aparelho');
  assert.equal(outraVersao(est, 'p', 'notas').v, 'vista');
  const fim = montarEstado([a, b, c, op('p', 'notas', 'vista', idsVigentes(est, 'p', 'notas'), 4)]);
  assert.equal(valor(fim, 'p', 'notas'), 'vista');
  assert.equal(outraVersao(fim, 'p', 'notas'), null);
});

test('registro removido num aparelho e mudado no outro fica removido', () => {
  const f = op('p', 'foto:1', { d: '2024-01-01' });
  const est = montarEstado([f, op('p', 'foto:1', null, [f.i]), op('p', 'foto:1', { d: '2025-01-01' }, [f.i])]);
  assert.deepEqual(registros(est, 'p', 'foto:'), []);
});

test('arquivo de Estúdio mais novo ou estragado não é aplicado', () => {
  assert.equal(lerArquivoJardim('{"versao":2,"ops":[]}'), 'novo');
  assert.equal(lerArquivoJardim('{"ops":[]}'), null);
  assert.equal(lerArquivoJardim('x'), null);
});

// ---------- datas e espécie ----------
test('data de plantio: ano, mês ou dia; futuro e impossível não', () => {
  const h = '2026-06-15';
  assert.deepEqual(['2021', '5/2021', '10/05/2021', '', ' 2026 '].map((t) => lerData(t, h)), ['2021', '2021-05', '2021-05-10', '', '2026']);
  assert.deepEqual(['2027', '07/2026', '31/02/2020', '13/2020', 'ontem', '21'].map((t) => lerData(t, h)), Array(6).fill(null));
  assert.equal(idade('2021', h), 4);
  assert.equal(idade('2021-06-15', h), 5);
});

test('espécie: nome confirmado que bate inteiro vale; provável vira sugestão; a pessoa manda', () => {
  const de = (nome, certeza) => especieDaPlanta(new Map(), { id: 'x', tipo: 'planta', nome, certeza });
  const nova = de('Araucária alta', 'confirmada por você');
  assert.deepEqual([nova.id, nova.certa], ['araucaria', true]);
  assert.equal(de('Araucária alta', 'provável').certa, false);
  assert.equal(de('Araucária (provável)', 'confirmada por você').certa, false);
  assert.equal(de('Ipê', 'confirmada por você').id, null, 'dois ipês no catálogo: não escolhe');
  assert.equal(de('Limoeiro', 'confirmada por você').certa, false, 'só o primeiro nome bate: sugere, não afirma');
  assert.equal(de('Árvore alta', 'espécie não identificada').id, null);
  const est = montarEstado([op('x', 'especie', { naoSei: true })]);
  const n = especieDaPlanta(est, { id: 'x', nome: 'Araucária', certeza: 'confirmada por você' });
  assert.deepEqual([n.id, n.certa, n.naoSei], [null, false, true]);
  assert.ok(buscarEspecies('ipe')[0].id.startsWith('ipe'));
  assert.ok(buscarEspecies('psidium guajava').some((e) => e.id === 'goiabeira'));
});

// ---------- catálogo ----------
test('catálogo: toda fonte existe, todo dado com selo tem fonte de verdade, sem toxicidade inventada', () => {
  assert.ok(ESPECIES.length > 60 && GRAMAS.length > 8);
  assert.equal(new Set([...ESPECIES, ...GRAMAS].map((e) => e.id)).size, ESPECIES.length + GRAMAS.length);
  for (const e of [...ESPECIES, ...GRAMAS]) {
    for (const x of [e.alt, e.copa, e.dist, e.raiz, e.sol, e.agua, e.cavalos, e.caes, ...(e.t || []), ...(e.soltos || [])].filter(Boolean)) {
      for (const f of x.f || []) assert.ok(FONTES[f], `${e.id}: ${f}`);
      if (x.ok) assert.ok(x.f.some((f) => f !== 'comp' && /^https?:/.test(FONTES[f][1])), `${e.id}: selo sem fonte`);
    }
    for (const t of e.t || []) assert.ok(t.m.length && t.m.every((m) => m >= 1 && m <= 12), e.id);
    for (const k of ['cavalos', 'caes']) {
      const s = seguranca(e, k);
      if (e[k]?.n) assert.ok(s.fontes.length, `${e.id}: toxicidade sem fonte`);
      else {
        assert.equal(s.nivel, 'sem-fonte');
        assert.match(s.texto, /não quer dizer que é segura/);
      }
    }
  }
  assert.ok(ESPECIES.some((e) => seguranca(e, 'cavalos').nivel === 'toxica'));
});

test('época de plantar não oferece espécie proibida em SC', () => {
  const proibidas = ESPECIES.filter((e) => e.inv === 1).map((e) => e.id);
  assert.ok(proibidas.length);
  for (let m = 1; m <= 12; m++) assert.ok(!bomParaPlantar(m).some((x) => proibidas.includes(x.esp.id)));
});

// ---------- tarefas ----------
const PODA = { id: 'teste', n: 'Teste', t: [{ t: 'poda', m: [11, 12, 1], x: 'podar', f: ['comp'] }] };
const GRAMA = { id: 'g', n: 'Grama', t: [{ t: 'corte', m: [12, 1], x: 'cortar', f: ['x'], ok: 1, rep: 7 }] };
const um = (ops, esp, ano, mes, hoje) => tarefasDoMes(montarEstado(ops), [{ a: 'p', nome: 'P', esp }], ano, mes, hoje)[0];

test('janela de meses atravessa o ano', () => {
  assert.deepEqual(janela([11, 12, 1], 2027, 1), { ini: '2026-11-01', fim: '2027-01-31' });
  assert.deepEqual(janela([11, 12, 1], 2026, 12), { ini: '2026-11-01', fim: '2027-01-31' });
  assert.equal(janela([11, 12, 1], 2026, 5), null);
  assert.deepEqual(janela([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 2026, 2), { ini: '2026-02-01', fim: '2026-02-28' });
});

test('feito vale na janela inteira e volta no ano seguinte; sem fonte fica a confirmar', () => {
  const h = '2026-12-10';
  const t = um([], PODA, 2026, 12, h);
  assert.deepEqual([t.situacao, t.ok], ['fazer', false]);
  const f = [feito('p', 'poda', '2026-11-20')];
  assert.equal(um(f, PODA, 2026, 12, h).situacao, 'feito');
  assert.equal(um(f, PODA, 2027, 1, h).situacao, 'feito');
  assert.equal(um(f, PODA, 2027, 11, h).situacao, 'fazer');
  assert.equal(um([...f, op('p', f[0].c, null, [f[0].i])], PODA, 2026, 12, h).situacao, 'fazer', 'desfeito volta');
});

test('corte repete pelo ritmo da fonte', () => {
  const f = [feito('p', 'corte', '2026-12-10')];
  assert.equal(um(f, GRAMA, 2026, 12, '2026-12-14').situacao, 'feito');
  assert.equal(um(f, GRAMA, 2026, 12, '2026-12-14').proxima, '2026-12-17');
  assert.equal(um(f, GRAMA, 2026, 12, '2026-12-17').situacao, 'fazer');
});

test('adiar esconde até o dia, mesmo passando da janela, e feito encerra', () => {
  const h = '2027-01-25';
  const a = op('p', 'adiar:poda', somarDias(h, 15), [], new Date(2027, 0, 25, 12).getTime());
  assert.equal(um([a], PODA, 2027, 1, h).situacao, 'adiado');
  assert.equal(um([a], PODA, 2027, 2, '2027-02-05').situacao, 'adiado');
  assert.equal(um([a], PODA, 2027, 2, '2027-02-09').situacao, 'fazer');
  assert.equal(um([a, feito('p', 'poda', '2027-02-09')], PODA, 2027, 2, '2027-02-10'), undefined);
});

test('plantas da mesma espécie viram uma linha', () => {
  const alvos = ['a', 'b'].map((a) => ({ a, nome: a, esp: PODA }));
  assert.deepEqual(agrupar(tarefasDoMes(new Map(), alvos, 2026, 12, '2026-12-10')).map((x) => x.plantas.length), [2]);
  assert.equal(agrupar(tarefasDoMes(montarEstado([feito('a', 'poda', '2026-12-01')]), alvos, 2026, 12, '2026-12-10')).length, 2);
});

// ---------- crescimento ----------
test('crescimento: anda na curva, nunca encolhe e não inventa', () => {
  const e = { alt: { v: [8, 12] }, copa: { v: [6, 6] }, curva: [[1, 1, null], [5, 5, null], [10, 8, null], [20, 9, null]] };
  const h = { altura: 1, copa: 1 };
  const em = (q, x = h) => crescer(e, x, q);
  assert.equal(em('0').h, 1);
  assert.equal(em('2').altura, 3);
  assert.ok(em('2').altura < em('5').altura && em('5').altura < em('10').altura && em('10').altura < em('adulta').altura);
  assert.deepEqual([em('adulta').altura, em('adulta').copa], [10, 6]);
  const grande = em('10', { altura: 15, copa: 9 });
  assert.deepEqual([grande.h, grande.c], [1, 1]);
  assert.equal(crescer({}, h, '5'), null);
  assert.equal(crescer(null, h, 'adulta'), null);
  assert.equal(crescer({ alt: e.alt }, h, '5'), null, 'sem ritmo não estima anos');
  assert.equal(crescer({ alt: e.alt }, h, 'adulta').altura, 10);
  assert.deepEqual([1, 5, 9].map((a) => fase(e, a)), ['muda', 'jovem', 'adulta']);
  for (const x of ESPECIES) {
    for (const q of ['2', '5', '10', 'adulta']) {
      const r = crescer(x, h, q);
      if (r) assert.ok(Number.isFinite(r.h) && Number.isFinite(r.c) && r.h >= 1 && r.c >= 1, x.id);
    }
  }
});

// ---------- fotos ----------
const parte = (m, texto) => { const t = Buffer.from(texto, 'latin1'); return Buffer.concat([Buffer.from([0xff, m, (t.length + 2) >> 8, (t.length + 2) & 255]), t]); };
const JPEG = new Uint8Array(Buffer.concat([
  Buffer.from([0xff, 0xd8]), parte(0xe0, 'JFIF'), parte(0xe1, 'Exif GPS 12.34 2023:08:15 10:20:30 2024:01:02 00:00:00'), parte(0xe1, 'http://ns.adobe.com/xap/1.0/'), parte(0xed, 'IPTC'), parte(0xfe, 'comentario'),
  parte(0xdb, 'tabela'), parte(0xda, 'inicio'), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd9]), Buffer.from('VIDEO GPS escondido'),
]));

test('foto: sai local, aparelho, comentário e o que vem depois da imagem; a imagem fica', () => {
  assert.ok(temMetadados(JPEG));
  const l = limparJpeg(JPEG);
  assert.ok(!temMetadados(l));
  const t = Buffer.from(l).toString('latin1');
  assert.doesNotMatch(t, /GPS|Exif|adobe|IPTC|comentario|VIDEO/);
  assert.match(t, /JFIF[^]*tabela[^]*inicio/);
  assert.deepEqual([...l.slice(-7)], [1, 2, 0xff, 0, 3, 0xff, 0xd9]);
  assert.equal(limparJpeg(new Uint8Array([1, 2, 3, 4, 5])), null, 'o que não dá para limpar não se guarda');
  assert.equal(dataDaFoto(JPEG), '2023-08-15');
  assert.equal(dataDaFoto(l), null);
});

test('limites da conta: avisa antes e barra no fim', () => {
  assert.deepEqual(lugarParaFoto({ fotos: 0, bytes: 0 }), { pode: true, perto: false });
  assert.equal(lugarParaFoto({ fotos: LIMITES.fotos * 0.8, bytes: 0 }).perto, true);
  assert.equal(lugarParaFoto({ fotos: LIMITES.fotos, bytes: 0 }).pode, false);
  assert.equal(lugarParaFoto({ fotos: 1, bytes: LIMITES.total }, 1).pode, false);
});

// ---------- sincronia ----------
function servidor() {
  const projetos = new Map();
  const s = { projetos, envios: [], fora: false, falhar: null };
  const rede = (nome) => {
    if (s.fora) throw Object.assign(new Error('fora'), { codigo: 'rede' });
    if (s.falhar?.(nome)) throw Object.assign(new Error('Nuvem respondeu 500'), { codigo: 'servidor' });
  };
  const doProjeto = (id) => { if (!projetos.has(id)) projetos.set(id, new Map()); return projetos.get(id); };
  s.cliente = (hash) => ({
    sessao: () => ({ hash }),
    token: () => 't',
    async listar() { rede(); return { projetos: [...projetos].map(([id, p]) => ({ id, arquivos: [...p].map(([nome, b]) => ({ nome, sha: String(b.n), tamanho: b.b.size })) })) }; },
    async salvarProjeto(id) { rede(); doProjeto(id); },
    async baixar(id, nome) { rede(); const b = projetos.get(id)?.get(nome); if (!b) throw new Error('Nuvem respondeu 404'); return { blob: b.b }; },
    async subir(id, nome, corpo) { rede(nome); s.envios.push(nome); doProjeto(id).set(nome, { n: s.envios.length, b: new Blob([corpo]) }); return { sha: String(s.envios.length) }; },
    async apagar(id, nome) { rede(); projetos.get(id).delete(nome); },
  });
  return s;
}
function bancoFalso() {
  const m = { docs: new Map(), fotos: new Map() };
  const copia = (v) => (v?.blob ? { ...v } : structuredClone(v ?? null));
  return {
    m,
    ler: async (l, k) => copia(m[l].get(k)),
    mudar: async (l, k, fn) => { const v = fn(copia(m[l].get(k))); if (v !== null) m[l].set(k, copia(v)); return copia(v); },
    apagar: async (l, k) => { m[l].delete(k); },
    chaves: async (l) => [...m[l].keys()],
  };
}
let relogio = Date.parse('2026-06-15T12:00:00Z');
function aparelho(srv, banco = bancoFalso(), hash = 'conta-a') {
  const nuvem = srv.cliente(hash);
  const j = criarJardimSync({ nuvem, banco, agora: () => relogio, espera: 1e9, travar: (fn) => fn() });
  return {
    j, nuvem, banco,
    nota: (v, p = 'p') => j.anotar(op(p, 'notas', v, idsVigentes(j.estado, p, 'notas'), relogio += 1000)),
    le: (p = 'p') => valor(j.estado, p, 'notas'),
  };
}
const P = projetoDoJardim('casa');
const foto = (n = 10) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' });
const naConta = (srv, inicio) => [...(srv.projetos.get(P)?.keys() || [])].filter((n) => n.startsWith(inicio)).length;
const abrir = async (...as) => { for (const a of as) await a.j.abrir('conta-a', 'casa'); };

test('dois aparelhos mudam sem internet: os dois ficam, e a escolha chega aos dois', async () => {
  const srv = servidor();
  const [a, b] = [aparelho(srv), aparelho(srv)];
  await abrir(a, b);
  await a.nota('comum');
  await a.j.sincronizar();
  await b.j.sincronizar();
  assert.equal(b.le(), 'comum');
  srv.fora = true;
  await a.nota('do celular');
  await b.nota('do computador');
  await b.nota('outra', 'q');
  await a.j.sincronizar();
  assert.equal(a.j.situacao, 'semRede');
  srv.fora = false;
  for (const x of [a, b, a]) await x.j.sincronizar();
  for (const x of [a, b]) {
    assert.equal(x.le(), 'do computador');
    assert.equal(outraVersao(x.j.estado, 'p', 'notas').v, 'do celular');
    assert.equal(x.le('q'), 'outra');
  }
  await a.nota('do celular');
  await a.j.sincronizar();
  await b.j.sincronizar();
  assert.equal(b.le(), 'do celular');
  assert.equal(outraVersao(b.j.estado, 'p', 'notas'), null);
  assert.equal(b.j.situacao, 'salvo');
});

test('gravação simultânea que derruba arquivos do índice se conserta sozinha', async () => {
  const srv = servidor();
  const [a, b] = [aparelho(srv), aparelho(srv)];
  await abrir(a, b);
  await a.nota('a');
  await a.j.sincronizar();
  await b.nota('b', 'q');
  await b.j.sincronizar();
  await a.j.sincronizar();
  srv.projetos.get(P).clear();
  relogio += 100000;
  await a.j.sincronizar();
  const c = aparelho(srv);
  await abrir(c);
  assert.deepEqual([c.le(), c.le('q')], ['a', 'b'], 'um só aparelho devolve o que todos escreveram');
});

test('sem novidade não regrava; índice atrasado não repete o envio', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  await a.nota('x');
  await a.j.sincronizar();
  const n = srv.envios.length;
  await a.j.sincronizar();
  assert.equal(srv.envios.length, n);
  srv.projetos.get(P).clear();
  await a.j.sincronizar();
  assert.equal(srv.envios.length, n, 'subiu há segundos: espera o índice');
});

test('página fechada antes de enviar: ao reabrir, envia', async () => {
  const srv = servidor();
  const banco = bancoFalso();
  srv.fora = true;
  const a = aparelho(srv, banco);
  await abrir(a);
  await a.nota('guardada');
  await a.j.porFoto('p', foto(), { d: '2026-01-01', w: 1, h: 1 });
  assert.equal(await a.j.pendentes(), 2);
  srv.fora = false;
  const b = aparelho(srv, banco);
  await abrir(b);
  assert.equal(b.le(), 'guardada');
  assert.equal(naConta(srv, 'ft-'), 1);
  assert.equal(await b.j.pendentes(), 2, 'enviado, mas a conta ainda não confirmou');
  await b.j.sincronizar();
  assert.equal(await b.j.pendentes(), 0);
});

test('sair esconde; outra conta não vê nem envia; a mesma conta volta com tudo', async () => {
  const banco = bancoFalso();
  const a = aparelho(servidor(), banco);
  await abrir(a);
  await a.nota('minha');
  await a.j.abrir(null, null);
  assert.equal(a.j.estado.size, 0);
  assert.equal(a.j.aberto, false);
  await assert.rejects(a.nota('fora'));
  const outra = servidor();
  const o = aparelho(outra, banco, 'conta-b');
  await o.j.abrir('conta-b', 'casa');
  assert.equal(o.j.estado.size, 0);
  assert.equal(outra.envios.length, 0);
  await abrir(a);
  assert.equal(a.le(), 'minha');
});

test('sair no meio da busca não traz nada de volta', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  await a.nota('x');
  await a.j.sincronizar();
  const b = aparelho(srv);
  let solta;
  const { baixar } = b.nuvem;
  b.nuvem.baixar = async (...x) => { await new Promise((ok) => { solta = ok; }); return baixar(...x); };
  const abrindo = abrir(b);
  while (!solta) await new Promise((ok) => setImmediate(ok));
  await b.j.abrir(null, null);
  solta();
  await abrindo;
  assert.equal(b.j.estado.size, 0);
});

test('fotos: sobem, chegam no outro aparelho, e a remoção apaga dos dois e da conta', async () => {
  const srv = servidor();
  const [a, b] = [aparelho(srv), aparelho(srv)];
  await abrir(a, b);
  const { id } = await a.j.porFoto('p', foto(33), { d: '2025-03-01', w: 4, h: 3 });
  await a.j.sincronizar();
  await b.j.sincronizar();
  assert.equal(registros(b.j.estado, 'p', 'foto:')[0].d, '2025-03-01');
  assert.equal((await b.j.lerFoto(id)).size, 33);
  srv.fora = true;
  assert.equal((await b.j.lerFoto(id)).size, 33, 'vista uma vez, abre sem internet');
  srv.fora = false;
  assert.deepEqual(b.j.uso(), { fotos: 1, bytes: 33 });
  await b.j.anotar(op('p', `foto:${id}`, null, idsVigentes(b.j.estado, 'p', `foto:${id}`)));
  await b.j.sincronizar();
  await a.j.sincronizar();
  assert.equal(naConta(srv, 'ft-'), 0);
  assert.equal(a.banco.m.fotos.size + b.banco.m.fotos.size, 0);
});

test('fotos: limite do dia para, e continua no dia seguinte', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  await a.j.porFoto('p', foto(), { d: '2026-01-01', w: 1, h: 1 });
  await a.banco.mudar('docs', 'conta-a|casa', (d) => ({ ...d, dia: diaDe(new Date(relogio)), noDia: LIMITES.porDia }));
  await a.j.sincronizar();
  assert.equal(a.j.situacao, 'amanha');
  assert.equal(naConta(srv, 'ft-'), 0);
  relogio += 86400000;
  await a.j.sincronizar();
  assert.equal(a.j.situacao, 'salvo');
  assert.equal(naConta(srv, 'ft-'), 1);
});

test('foto que falhou no envio fica guardada e tenta de novo', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  srv.falhar = (n) => n?.startsWith('ft-');
  await a.j.porFoto('p', foto(), { d: '2026-01-01', w: 1, h: 1 });
  await a.j.sincronizar();
  assert.equal(a.j.situacao, 'erro');
  assert.ok(await a.j.pendentes() >= 1);
  srv.falhar = null;
  await a.j.sincronizar();
  await a.j.sincronizar();
  assert.equal(await a.j.pendentes(), 0);
});

test('foto que a conta não confirmou nunca sai do aparelho, e sobe de novo', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  await a.j.porFoto('p', foto(), { d: '2026-01-01', w: 1, h: 1 });
  await a.j.sincronizar();
  srv.projetos.get(P).clear(); // o índice perdeu tudo logo depois do envio
  assert.ok(await a.j.pendentes() >= 2);
  assert.equal(await a.j.liberar(), 0);
  relogio += 100000;
  await a.j.sincronizar();
  assert.equal(naConta(srv, 'ft-'), 1);
  await a.j.sincronizar();
  assert.equal(await a.j.pendentes(), 0);
  let gravou = 0;
  const { mudar } = a.banco;
  a.banco.mudar = (l, k, fn) => mudar(l, k, (x) => { const v = fn(x); if (l === 'fotos' && v !== null) gravou++; return v; });
  await a.j.sincronizar();
  assert.equal(gravou, 0, 'foto já confirmada não é regravada');
  assert.equal(await a.j.liberar(), 1);
});

test('Estúdio mais novo na conta: não grava por cima', async () => {
  const srv = servidor();
  srv.projetos.set(P, new Map([['jd-z.json', { n: 9, b: new Blob(['{"versao":9}']) }]]));
  const a = aparelho(srv);
  await abrir(a);
  await a.nota('x');
  await a.j.sincronizar();
  assert.equal(srv.envios.length, 0);
  assert.equal(a.le(), 'x');
  assert.equal(a.j.situacao, 'local');
});

test('esquecer apaga só deste aparelho', async () => {
  const srv = servidor();
  const a = aparelho(srv);
  await abrir(a);
  await a.nota('x');
  await a.j.sincronizar();
  await a.j.esquecer();
  assert.equal(a.banco.m.docs.size, 0);
  assert.equal(naConta(srv, 'jd-'), 1);
  await abrir(a);
  assert.equal(a.le(), 'x');
});
