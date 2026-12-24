// Trocar a casa de reforma já montada. Motor de mentira: three.js e o interior não são carregados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const nomes = new Set([...(src('modelo-fiel.js') + src('modelo-luz.js')).matchAll(/THREE\.(\w+)/g)].map((m) => m[1]));
nomes.delete('Group');
const falso = `const qualquer = () => new Proxy(function () {}, { get: (_, k) => (k === 'then' ? undefined : k === Symbol.toPrimitive ? () => 0 : qualquer()), apply: qualquer, construct: qualquer });
export class Group { children = []; isGroup = true; visible = true; add(o) { o.parent = this; this.children.push(o); } removeFromParent() { const p = this.parent; if (p) p.children.splice(p.children.indexOf(this), 1); } updateMatrixWorld() {} }
export const Water = qualquer(), montarInterior = qualquer(), ` + [...nomes].map((n) => `${n} = qualquer()`).join(', ') + ';';
const url = `data:text/javascript,${encodeURIComponent(falso)}`;
registerHooks({ resolve: (e, c, seguir) => (/^three|casa-dentro/.test(e) ? { url, shortCircuit: true } : seguir(e, c)) });

const { ModeloFiel } = await import('../src/modelo-fiel.js');
const { Group } = await import(url);

function montar() {
  const soltos = [];
  const m = Object.create(ModeloFiel.prototype);
  Object.assign(m, {
    morto: false, reforma: null, interior: null, andando: false, descartes: [], valores: {}, foco: {}, lodEm: { set() {} }, trocas: { sem: [], com: [] },
    grupos: { construcoes: new Group(), cercas: new Group() }, modelo: { colisao: { paredes: [], redondos: [], pisos: [], limite: [] } },
    _volume() { return {}; }, _usarVolume() {}, _colidir() {}, sujar() {}, async _imagens() {}, async _compilar() {},
    async _pecas() {
      const { nome } = this.modelo.reforma;
      this.grupos.construcoes.add({ name: 'parede', userData: {}, visible: true });
      this.descartes.push({ dispose: () => soltos.push(nome) });
    },
  });
  const reforma = (nome) => ({ arquivos: [], colisao: { paredes: [], redondos: [], pisos: [] }, luz: {}, reforma: { nome, mantem: [], caixa: [0, 0, 1, 1], lampadas: [], planta: { rooms: [], height: 3 }, casa: { paredes: [] } } });
  return { m, soltos, reforma, cena: () => m.grupos.construcoes.children.length };
}

test('reforma reenviada: a anterior sai da cena e é descartada antes de montar a nova', async () => {
  const { m, soltos, reforma, cena } = montar();
  await m.carregarReforma(reforma('um'));
  m.usarReforma(true);
  await m.carregarReforma(reforma('dois'));
  assert.equal(cena(), 1);
  assert.deepEqual(soltos, ['um']);
  assert.equal(m.reformaAtiva, false);
  assert.equal(m.descartes.length, 0); // nada dela fica nas listas do modelo
});

test('se a preparação falhar, nada da reforma fica na cena nem sem descarte', async () => {
  const { m, soltos, reforma, cena } = montar();
  m._compilar = async () => { throw new Error('placa'); };
  await assert.rejects(m.carregarReforma(reforma('um')), /placa/);
  assert.equal(cena(), 0);
  assert.equal(m.reforma, null);
  assert.deepEqual(soltos, ['um']);
});
