// O repositório é público: nenhum arquivo nem coordenada de um terreno real pode entrar nele.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const RAIZ = path.resolve(import.meta.dirname, '..');
// Tudo o que o git guarda ou guardaria no próximo commit.
const arquivos = execFileSync('git', ['-C', RAIZ, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0').filter((f) => f && fs.existsSync(path.join(RAIZ, f)));
const TEXTO = /\.(m?js|json|html|css|md|toml|txt|ipynb|py|svg)$/i;

const NOME_PRIVADO = /(^|\/)(terreno|camadas|canteiros|arvores|modelo|modelo-anterior|scan)\.json$|(^|\/)orto\.(jpe?g|png|tif)$|\.(bin|kml|kmz|tif|tiff|las|laz|spz|ply)$|(^|\/)foto\//i;
/** UTM do sul do Brasil escrita em metros (leste e norte perto um do outro) ou latitude e longitude com 4 casas ou mais. */
const UTM = /\b[2-7]\d{5}(?:\.\d+)?\s*,\s*(?:"?[a-z]\w*"?\s*[:=]\s*)?[67]\d{6}(?:\.\d+)?\b/i;
const NORTE = /\b(?:6[6-9]|7[0-4])\d{5}\.\d{1,}\b/;
const LATLON = /-2[5-9]\.\d{4,}\s*,\s*(?:"?[a-z]\w*"?\s*[:=]\s*)?-(?:4[89]|5[0-7])\.\d{4,}/i;
/** Centros públicos das cidades da conta do sol (src/geometry.js); só estes dois valores exatos passam. */
const CENTROS = ['lat: -26.9194, lon: -49.0661', 'lat: -26.9078, lon: -48.6619'];
const temCoordenada = (t) => UTM.test(t) || NORTE.test(t) || LATLON.test(t);

test('o próprio detector acha coordenadas (valores inventados)', () => {
  const [e, n] = [`${400000 + 123}.5`, `${6900000 + 456}.7`];
  assert.ok(temCoordenada(`const E0 = ${e}, N0 = ${n}`) && temCoordenada(`[${e}, ${n}]`));
  assert.ok(temCoordenada(`${-26 - 0.12345}, ${-50 - 0.54321}`));
  assert.ok(!temCoordenada('const a = 0.123456, b = 16807, c = 2147483647;'));
  assert.ok(NOME_PRIVADO.test('dados/terreno.json') && NOME_PRIVADO.test('modelo-base-1.bin') && !NOME_PRIVADO.test('src/modelo-pacote.js'));
});

test('nenhum arquivo de pacote de terreno no repositório', () => {
  assert.ok(arquivos.length > 40);
  assert.deepEqual(arquivos.filter((f) => NOME_PRIVADO.test(f)), []);
});

test('nenhuma coordenada real nos textos do repositório', () => {
  const ruins = [];
  for (const f of arquivos.filter((x) => TEXTO.test(x) && x !== 'tests/privado.test.mjs')) {
    fs.readFileSync(path.join(RAIZ, f), 'utf8').split('\n').forEach((l, i) => { if (temCoordenada(CENTROS.reduce((s, c) => s.replace(c, ''), l))) ruins.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(ruins, []);
});

// Palavras comuns de qualquer propriedade rural: a lista pública de novidades não descreve o lugar.
test('novidades não descrevem o terreno', () => {
  const t = fs.readFileSync(path.join(RAIZ, 'novidades.json'), 'utf8');
  assert.doesNotMatch(t, /lagoa|a\u00e7ude|represa|piscina|celeiro|galp\u00e3o|cocheira|po\u00e7o|pomar|riacho|cachoeira/i);
});

// No computador que tem o pacote privado, compara também o conteúdo de verdade.
const PRIVADO = path.join(os.homedir(), 'sitio-privado');
const PACOTES = fs.existsSync(PRIVADO) ? fs.readdirSync(PRIVADO).filter((d) => /^pacote-site-v\d+$/.test(d) && fs.existsSync(path.join(PRIVADO, d, 'modelo.json'))) : [];
test('nada do pacote privado aparece no repositório', { skip: !PACOTES.length && 'sem pacote neste computador' }, () => {
  const somas = new Set();
  for (const d of ['pacote', ...PACOTES]) {
    for (const f of fs.existsSync(path.join(PRIVADO, d)) ? fs.readdirSync(path.join(PRIVADO, d), { withFileTypes: true }) : []) {
      if (f.isFile()) somas.add(createHash('sha256').update(fs.readFileSync(path.join(PRIVADO, d, f.name))).digest('hex'));
    }
  }
  const marcas = PACOTES.flatMap((d) => {
    const m = JSON.parse(fs.readFileSync(path.join(PRIVADO, d, 'modelo.json'), 'utf8'));
    return [m.encaixe.E, m.encaixe.N].map((v) => String(Math.trunc(v)))
      .concat(m.itens.map((i) => i.id).filter((id) => id.includes('-') && id.length > 9))
      .concat(m.colisao.limite.map(([x, z]) => `${x}, ${z}`), m.agua.contorno.slice(0, 40).map(([x, z]) => `${x}, ${z}`));
  });
  const ruins = [];
  for (const f of arquivos) {
    const b = fs.readFileSync(path.join(RAIZ, f));
    if (somas.has(createHash('sha256').update(b).digest('hex'))) ruins.push(`${f}: arquivo do pacote`);
    if (TEXTO.test(f)) { const t = b.toString('utf8'); if (marcas.some((x) => t.includes(x))) ruins.push(`${f}: trecho do pacote`); }
  }
  assert.deepEqual(ruins, []);
});
