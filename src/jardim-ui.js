// jardim-ui.js — telas do caderno do jardim: ficha da planta (espécie, plantio, notas, cuidados, fotos, histórico),
// aba Jardim (crescimento, o que fazer agora, gramas, plantas), calendário do mês e comparação de fotos.
import { ESPECIES, GRAMAS } from './jardim-catalogo.js?v=0.20.0';
import {
  ALVOS, LIMITES, MESES, TAREFAS, agrupar, bomParaPlantar, buscarEspecies, crescer, dataDaFoto, diaDe, especie, especieDaPlanta, esperado, fase, idade,
  idsVigentes, lerData, limparJpeg, mostrarData, nomesDasFontes, novaAnotacao, outraVersao, porteAdulto, registros, seguranca, somarDias, tarefasDoMes, valor,
} from './jardim-dados.js?v=0.20.0';
import { TEXTOS_JARDIM, criarBanco, criarJardimSync } from './jardim-sync.js?v=0.20.0';

const $ = (id) => document.getElementById(id);
const num = (v, d = 1) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: d });
const faixa = (v) => (v[0] === v[1] ? `${num(v[0])} m` : `${num(v[0])} a ${num(v[1])} m`);
const quantas = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Elemento com propriedades e filhos; texto sempre como texto. */
function h(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && k !== 'list') n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...filhos.flat(3).filter((x) => x != null && x !== false && x !== ''));
  return n;
}
const selo = (ok) => h('span', { className: `jd-selo${ok ? ' ok' : ''}` }, ok ? 'com fonte' : 'a confirmar');
const botao = (texto, onclick, cls = 'btn sm', extra = {}) => h('button', { type: 'button', className: cls, onclick, ...extra }, texto);
const fontes = (lista) => {
  const nomes = nomesDasFontes([...new Set(lista)]);
  return nomes.length ? h('details', { className: 'jd-fontes' }, h('summary', {}, quantas(nomes.length, 'fonte', 'fontes')),
    h('ul', {}, nomes.map((f) => h('li', {}, f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.nome) : f.nome)))) : null;
};

/** Reduz no aparelho, gira certo e tira local, aparelho e tudo que não é imagem. */
async function prepararFoto(arquivo) {
  if (arquivo.size > 60e6) throw new Error('Foto grande demais para abrir aqui.');
  const original = new Uint8Array(await arquivo.arrayBuffer());
  const tirada = dataDaFoto(original);
  let img;
  try { img = await createImageBitmap(arquivo); } catch { throw new Error('Este navegador não abre esse tipo de foto. Use uma em JPG.'); }
  const f = Math.min(1, LIMITES.lado / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * f));
  c.height = Math.max(1, Math.round(img.height * f));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close();
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
    const limpa = b && limparJpeg(new Uint8Array(await b.arrayBuffer()));
    if (!limpa) throw new Error('Não deu para preparar a foto.');
    if (limpa.length <= LIMITES.bytesFoto) {
      const hoje = diaDe(new Date());
      const d = tirada || diaDe(new Date(arquivo.lastModified || Date.now()));
      return { blob: new Blob([limpa], { type: 'image/jpeg' }), w: c.width, h: c.height, d: d > hoje ? hoje : d, certa: Boolean(tirada) };
    }
  }
  throw new Error('Não deu para deixar a foto pequena o bastante.');
}

export function criarJardimUI({ engine, nuvem, avisar = () => {}, registrarErro = () => {}, abrirAba = () => {} }) {
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel('estudio3d_jardim') : null;
  let item = null; // planta da ficha aberta
  let quando = '0';
  let buscando = false;
  let filtro = '';
  let gramasAbertas = false;
  let mes = null; // { ano, mes } do calendário aberto
  let par = null; // [foto da esquerda, foto da direita] da comparação
  let adiado = false; // a tela mudou enquanto a pessoa digitava
  let quadro = 0;
  const enderecos = new Map(); // foto -> endereço temporário da imagem
  const hoje = () => diaDe(new Date());

  const jardim = criarJardimSync({
    nuvem,
    banco: criarBanco(),
    avisarAbas: () => canal?.postMessage(1),
    aoMudar: () => pintarLogo(),
    aoEstado: (e, detalhe) => {
      const s = $('jardim-estado');
      s.textContent = e ? [TEXTOS_JARDIM[e], detalhe].filter(Boolean).join('. ') : 'Entre com o Google para abrir o caderno do seu jardim.';
      s.dataset.estado = e;
    },
  });
  if (canal) canal.onmessage = () => jardim.reler();

  const itens = () => engine.modelo?.itens || [];
  const plantas = () => itens().filter((i) => i.tipo !== 'canteiro');
  const especieDe = (i) => especieDaPlanta(jardim.estado, i);
  const nomeDe = (i) => { const e = especieDe(i); return e.certa && e.origem === 'pessoa' ? `${e.nome} (${i.cod})` : `${i.nome} (${i.cod})`; };
  const gramas = () => GRAMAS.filter((g) => valor(jardim.estado, `grama:${g.id}`, 'tem'));
  const alvos = () => [
    ...itens().flatMap((i) => { const e = especieDe(i); return e.certa && e.id ? [{ a: i.id, nome: nomeDe(i), esp: especie(e.id) }] : []; }),
    ...gramas().map((g) => ({ a: `grama:${g.id}`, nome: g.n, esp: g })),
  ];

  async function anotar(...ops) {
    try {
      await jardim.anotar(...ops);
      return true;
    } catch (err) {
      registrarErro('caderno do jardim', err);
      avisar(`Não salvei: ${err.message}`);
      return false;
    }
  }
  const mudar = (a, c, v, base = idsVigentes(jardim.estado, a, c)) => novaAnotacao(a, c, v, base);

  // ---------- tarefas ----------
  function linhaTarefa(g, abertas, passado) {
    const porPlanta = new Map(g.plantas.map((t) => [t.a, true]));
    const dia = h('input', { type: 'date', value: hoje(), max: hoje(), 'aria-label': 'Dia em que foi feito' });
    const escolhidas = () => g.plantas.filter((t) => porPlanta.get(t.a));
    const feito = async () => {
      if (!dia.value || dia.value > hoje()) return avisar('Escolha um dia até hoje.');
      const l = escolhidas();
      if (!l.length) return avisar('Marque ao menos uma planta.');
      const ops = l.map((t) => { const o = novaAnotacao(t.a, '', { t: g.tipo, d: dia.value }); o.c = `feito:${o.i}`; return o; });
      if (await anotar(...ops)) {
        window.kitui?.toast(`${TAREFAS[g.tipo]}: feito em ${mostrarData(dia.value)}`, 'Desfazer', () => anotar(...ops.map((o) => novaAnotacao(o.a, o.c, null, [o.i]))));
      }
    };
    const adiar = (dias) => async () => {
      const l = escolhidas();
      if (!l.length) return avisar('Marque ao menos uma planta.');
      const ate = somarDias(hoje(), dias);
      if (await anotar(...l.map((t) => mudar(t.a, `adiar:${g.tipo}`, ate)))) avisar(`Adiado para ${mostrarData(ate)}`);
    };
    const n = g.plantas.length;
    const sub = [
      n > 1 ? `${n} plantas` : g.a.startsWith('grama:') ? '' : g.nome,
      g.situacao === 'adiado' && g.ate ? `adiado para ${mostrarData(g.ate)}` : '',
      g.situacao === 'feito' && g.ultima ? `feito em ${mostrarData(g.ultima)}` : g.ultima ? `última vez ${mostrarData(g.ultima)}` : '',
      g.proxima ? `de novo em ${mostrarData(g.proxima)}` : '',
      passado && g.situacao === 'fazer' ? 'não marcado' : '',
    ].filter(Boolean).join(' · ');
    return h('details', { className: 'jd-tarefa', open: abertas.has(g.chave), 'data-chave': g.chave, 'data-tipo': g.tipo },
      h('summary', {}, h('span', { className: 'jd-t' }, h('b', {}, `${g.tipo === 'corte' ? 'Cortar' : TAREFAS[g.tipo]}: ${g.esp?.n || g.nome}`), h('small', {}, sub)), selo(g.ok)),
      h('div', { className: 'jd-corpo' },
        g.semRitmo ? h('p', {}, 'A fonte não diz de quantos em quantos dias; aqui vira um lembrete por mês para conferir a altura.') : null,
        g.textos.map((x) => h('p', {}, x.x, x.r ? h('small', {}, ` Vale para: ${x.r}.`) : null)),
        n > 1 ? h('div', { className: 'chips' }, g.plantas.map((t) => h('button', {
          type: 'button', className: 'chip', 'aria-pressed': 'true', onclick: (e) => { porPlanta.set(t.a, !porPlanta.get(t.a)); e.currentTarget.setAttribute('aria-pressed', String(porPlanta.get(t.a))); },
        }, t.nome))) : null,
        h('div', { className: 'jd-acoes' }, dia, botao('Marcar feito', feito, 'btn sm forte')),
        h('div', { className: 'jd-acoes' }, h('span', {}, 'Adiar'), botao('1 semana', adiar(7)), botao('15 dias', adiar(15)), botao('1 mês', adiar(30))),
        fontes(g.textos.flatMap((x) => x.f))));
  }
  const abertasEm = (raiz) => new Set([...raiz.querySelectorAll('details[data-chave][open]')].map((d) => d.dataset.chave));
  const doMes = (ano, m, lista = alvos()) => agrupar(tarefasDoMes(jardim.estado, lista, ano, m, hoje()));

  // ---------- aba Jardim ----------
  function aplicarCrescimento() {
    const m = engine.modelo;
    if (!m?.especies) return null;
    const mapa = new Map();
    const conta = { mudam: 0, adultas: 0, semEspecie: 0, semDado: 0, incerto: 0 };
    if (quando !== '0') for (const i of plantas()) {
      const e = especieDe(i);
      if (!e.certa) { conta.semEspecie++; continue; }
      const esp = especie(e.id);
      const r = esp && crescer(esp, i, quando);
      if (!r) { conta.semDado++; continue; }
      if (!esp.alt.ok) conta.incerto++;
      if (r.h > 1.01 || r.c > 1.01) { conta.mudam++; mapa.set(i.id, r); } else conta.adultas++;
    }
    m.crescerPlantas(mapa);
    return conta;
  }
  function pintarCrescimento() {
    const conta = aplicarCrescimento();
    for (const b of document.querySelectorAll('[data-anos]')) { b.setAttribute('aria-pressed', String(b.dataset.anos === quando)); b.disabled = !conta; }
    const futuro = Boolean(conta) && quando !== '0';
    $('jardim-futuro').hidden = !futuro || !engine.modeloAtivo();
    $('jardim-futuro-txt').textContent = quando === 'adulta' ? 'Plantas adultas (estimado)' : `Daqui a ${quando} anos (estimado)`;
    $('jardim-crescer-nota').textContent = !conta ? 'Abra o modelo do sítio para ver as plantas crescerem.'
      : !futuro ? 'Muda o tamanho das plantas no 3D pelo porte e ritmo do catálogo.'
        : [`${quantas(conta.mudam, 'planta cresce', 'plantas crescem')} no 3D`,
          conta.adultas && `${conta.adultas} já no porte adulto`,
          conta.semEspecie && `${conta.semEspecie} sem espécie confirmada ficam como estão`,
          conta.semDado && `${conta.semDado} sem dado de porte ou ritmo ficam como estão`,
          conta.incerto && `${conta.incerto} com porte a confirmar`].filter(Boolean).join('; ') + '. É estimativa pelo catálogo, não medida.';
  }

  function pintarAba() {
    const aberto = jardim.aberto;
    $('jardim-conteudo').hidden = !aberto;
    if (!aberto) { for (const id of ['jardim-agora', 'jardim-gramas', 'jardim-plantas']) $(id).replaceChildren(); $('jardim-busca').value = filtro = ''; $('jardim-futuro').hidden = true; return; }
    pintarCrescimento();
    const agora = new Date();
    const g = doMes(agora.getFullYear(), agora.getMonth() + 1);
    const fazer = g.filter((x) => x.situacao === 'fazer');
    const abertas = abertasEm($('jardim-agora'));
    const semEspecie = plantas().filter((i) => !especieDe(i).certa).length;
    $('jardim-agora').replaceChildren(...(fazer.length ? fazer.map((x) => linhaTarefa(x, abertas)) : [h('p', { className: 'jd-vazio' }, alvos().length ? 'Nada para fazer agora.' : 'Confirme as espécies e as gramas para o calendário aparecer.')]),
      ...(semEspecie ? [h('p', { className: 'jd-vazio' }, `${quantas(semEspecie, 'planta fica', 'plantas ficam')} fora do calendário até você confirmar a espécie.`)] : []));

    const tem = gramas();
    $('jardim-gramas').replaceChildren(
      ...(gramasAbertas ? GRAMAS : tem).map((x) => h('button', {
        type: 'button', className: 'chip', 'aria-pressed': String(tem.includes(x)), title: x.c,
        onclick: () => anotar(mudar(`grama:${x.id}`, 'tem', tem.includes(x) ? null : true)),
      }, x.n)),
      botao(gramasAbertas ? 'Pronto' : tem.length ? 'Mudar' : 'Escolher as gramas que você tem', () => { gramasAbertas = !gramasAbertas; pintarAba(); }, 'btn sm plain', { id: 'jardim-gramas-mudar' }));

    const chave = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const l = plantas().map((i) => ({ i, e: especieDe(i) })).filter(({ i, e }) => chave(`${i.nome} ${i.cod} ${e.nome}`).includes(chave(filtro.trim())))
      .sort((a, b) => a.e.certa - b.e.certa || a.i.cod.localeCompare(b.i.cod));
    const conhecidas = new Set([...itens().map((i) => i.id)]);
    const soltas = itens().length ? [...jardim.estado.keys()].filter((a) => !a.startsWith('grama:') && !conhecidas.has(a)).length : 0;
    $('jardim-plantas').replaceChildren(
      ...l.map(({ i, e }) => h('button', { type: 'button', className: 'jd-planta', 'data-planta': i.id, onclick: () => { engine.modelo?.olharPlanta(i.id); engine.cb.onItemTerreno?.(i); } },
        h('span', {}, h('b', {}, e.certa ? e.nome : i.nome), h('small', {}, i.cod)), h('span', { className: `jd-selo${e.certa ? ' ok' : ''}` }, e.certa ? 'confirmada' : e.naoSei ? 'não sei' : 'a confirmar'))),
      ...(l.length ? [] : [h('p', { className: 'jd-vazio' }, itens().length ? 'Nenhuma planta com esse nome.' : 'As plantas aparecem quando o modelo do sítio abrir.')]),
      ...(soltas ? [h('p', { className: 'jd-vazio' }, `${quantas(soltas, 'ficha guardada é de planta', 'fichas guardadas são de plantas')} que não estão neste modelo. Nada foi apagado.`)] : []));
  }

  // ---------- ficha ----------
  const editando = (raiz) => raiz.contains(document.activeElement) && document.activeElement.matches('input, textarea, select');
  const campos = []; // campos de texto da ficha aberta: gravam ao sair do campo, ao fechar e ao esconder a página
  const gravarCampos = () => { for (const f of campos) f(); };

  function campoTexto(el, campo, atual, ler) {
    const a = item.id;
    const base = idsVigentes(jardim.estado, a, campo); // o que a pessoa está vendo: mudança de outro aparelho no meio não é engolida
    let gravado = el.value;
    const gravar = () => {
      if (el.value === gravado) return;
      const v = ler(el.value);
      if (v === null) { el.setAttribute('aria-invalid', 'true'); avisar('Data não entendida. Use 2021, 05/2021 ou 10/05/2021.'); return; }
      el.removeAttribute('aria-invalid');
      const antes = gravado;
      gravado = el.value;
      if ((v || null) === atual) return;
      const o = novaAnotacao(a, campo, v || null, base);
      base.splice(0, base.length, o.i);
      atual = v || null;
      anotar(o).then((ok) => { if (!ok) gravado = antes; });
    };
    campos.push(gravar);
    el.addEventListener('change', gravar);
    el.addEventListener('blur', () => setTimeout(() => { if (adiado) pintarFicha(); }));
    return el;
  }
  function conflito(campo, mostrar) {
    const o = outraVersao(jardim.estado, item.id, campo);
    if (!o) return null;
    const a = item.id;
    const fica = valor(jardim.estado, a, campo);
    return h('div', { className: 'jd-conflito', role: 'alert' }, h('p', {}, `Outro aparelho anotou: ${mostrar(o.v) || 'vazio'}`),
      h('div', { className: 'jd-acoes' }, botao('Ficar com esta', () => anotar(mudar(a, campo, fica))), botao('Usar a outra', () => anotar(mudar(a, campo, o.v)))));
  }
  const nomeEspecie = (v) => (v?.naoSei ? 'Não sei' : v?.livre || especie(v?.id)?.n || '');

  function blocoEspecie(e, esp) {
    const a = item.id;
    const definir = async (v) => { buscando = false; await anotar(mudar(a, 'especie', v)); pintarFicha(true); };
    const partes = [h('div', { className: 'jd-linha' },
      h('span', {}, h('b', {}, e.nome || 'Sem espécie definida'), esp ? h('i', {}, esp.c) : null),
      h('span', { className: `jd-selo${e.certa ? ' ok' : ''}` }, e.certa ? 'confirmada' : e.naoSei ? 'não sei' : 'a confirmar'))];
    if (!buscando) {
      partes.push(h('div', { className: 'jd-acoes' },
        !e.certa && e.id ? botao(`É ${e.nome}`, () => definir({ id: e.id }), 'btn sm forte') : null,
        botao(e.certa ? 'Corrigir' : 'Escolher espécie', () => { buscando = true; pintarFicha(true); $('ficha-busca').focus(); }, 'btn sm', { id: 'ficha-escolher' }),
        !e.certa && !e.naoSei ? botao('Não sei', () => definir({ naoSei: true })) : null));
    } else {
      const lista = h('div', { className: 'jd-lista' });
      const listar = (t) => {
        const r = buscarEspecies(t).slice(0, t.trim() ? 12 : 6);
        lista.replaceChildren(...r.map((x) => h('button', { type: 'button', className: 'jd-planta', 'data-especie': x.id, onclick: () => definir({ id: x.id }) }, h('span', {}, h('b', {}, x.n), h('small', {}, x.c)))),
          ...(t.trim() ? [h('button', { type: 'button', className: 'jd-planta', onclick: () => definir({ livre: t.trim().slice(0, 80) }) }, h('span', {}, h('b', {}, `Outra: ${t.trim()}`), h('small', {}, 'fora do catálogo: sem cuidados nem crescimento')))] : []));
      };
      partes.push(h('input', { id: 'ficha-busca', type: 'search', placeholder: `Buscar entre ${ESPECIES.length} espécies`, 'aria-label': 'Buscar espécie', autocomplete: 'off', oninput: (ev) => listar(ev.target.value) }), lista,
        h('div', { className: 'jd-acoes' }, botao('Não sei', () => definir({ naoSei: true })), botao('Cancelar', () => { buscando = false; pintarFicha(true); }, 'btn sm plain')));
      listar('');
    }
    return h('section', {}, h('h3', {}, 'Espécie'), partes, conflito('especie', nomeEspecie));
  }

  function blocoCuidados(e, esp) {
    if (!esp) return h('section', {}, h('h3', {}, 'Cuidados'), h('p', {}, e.nome && e.certa ? 'Sem dados no catálogo para esta espécie.' : 'Defina a espécie para ver cuidados, porte e distância.'));
    const usadas = [];
    const linha = (rot, campo, texto) => { usadas.push(...(campo?.f || [])); return [h('dt', {}, rot), h('dd', {}, campo ? texto(campo) : 'Sem fonte', campo && !campo.ok ? [' ', selo(false)] : null)]; };
    const animal = (rot, k) => { const s = seguranca(esp, k); usadas.push(...s.fontes); return [h('dt', {}, rot), h('dd', { className: `jd-tox ${s.nivel}` }, s.texto, s.obs ? h('small', {}, ` ${s.obs}`) : null)]; };
    const estimada = /ESTIMAD/i.test(esp.dist?.b || '');
    const f = fase(esp, item.altura);
    const r = quando !== '0' ? crescer(esp, item, quando) : null;
    const soltos = (esp.soltos || []).filter((x) => x.t in TAREFAS);
    return h('section', {}, h('h3', {}, 'Cuidados'),
      e.certa ? null : h('p', { className: 'jd-aviso' }, `Dados de ${esp.n}, espécie ainda a confirmar.`),
      esp.av ? h('p', { className: 'jd-aviso' }, esp.av) : null,
      h('dl', {},
        linha('Porte adulto', esp.alt, (x) => `${faixa(x.v)} de altura${esp.copa ? `, copa de ${faixa(esp.copa.v)}` : ''}`),
        f ? [h('dt', {}, 'Fase'), h('dd', {}, `${f[0].toUpperCase()}${f.slice(1)}, pela altura de hoje (${num(item.altura)} m)`)] : null,
        quando !== '0' ? [h('dt', {}, quando === 'adulta' ? 'Adulta' : `Em ${quando} anos`), h('dd', {}, r ? `cerca de ${num(r.altura)} m (estimado)` : 'Sem dado para estimar')] : null,
        esp.dist ? [h('dt', {}, 'Distância da casa'), h('dd', {}, `${num(esp.dist.v)} m ou mais`, estimada ? h('small', {}, ' estimada pela copa adulta') : null, estimada || !esp.dist.f.some((x) => x !== 'comp') ? [' ', selo(false)] : null)] : linha('Distância da casa', null),
        esp.raiz ? linha('Raiz', esp.raiz, (x) => x.v) : null,
        animal('Cavalos', 'cavalos'), animal('Cães', 'caes'),
        linha('Sol', esp.sol, (x) => x.v), linha('Água', esp.agua, (x) => x.v)),
      soltos.length ? h('details', { className: 'jd-fontes' }, h('summary', {}, 'Adubo e poda sem mês na fonte'), soltos.map((x) => h('p', {}, h('b', {}, `${TAREFAS[x.t]}: `), x.x, x.r ? h('small', {}, ` Vale para: ${x.r}.`) : null, x.ok ? null : [' ', selo(false)]))) : null,
      fontes([...usadas, ...(esp.dist?.f || []), ...soltos.flatMap((x) => x.f || [])]));
  }

  async function porFotos(arquivos, a) {
    const aviso = $('ficha-foto-aviso');
    let n = 0;
    let conferir = false;
    let perto = false;
    for (const [k, arq] of [...arquivos].entries()) {
      if (aviso) aviso.textContent = `Preparando ${k + 1} de ${arquivos.length}…`;
      try {
        const f = await prepararFoto(arq);
        perto = (await jardim.porFoto(a, f.blob, f)).perto;
        conferir ||= !f.certa;
        n++;
      } catch (err) {
        registrarErro('foto da planta', err);
        avisar(err.message);
        break;
      }
    }
    if (aviso) aviso.textContent = '';
    if (n) avisar(perto ? `Guardada. Atenção: as fotos passaram de ${LIMITES.aviso * 100}% do limite da conta.` : conferir ? 'Guardada. A foto não dizia o dia: confira a data.' : quantas(n, 'foto guardada', 'fotos guardadas'));
    pintarFicha(true);
  }
  async function porImagem(img, id) {
    try {
      let u = enderecos.get(id);
      if (!u) {
        const minha = item;
        const b = await jardim.lerFoto(id);
        if (!jardim.aberto || (minha !== item && !img.isConnected)) return;
        if (!b) { img.replaceWith(h('span', { className: 'jd-falta' }, 'Ainda não chegou neste aparelho')); return; }
        u = enderecos.get(id) || URL.createObjectURL(b);
        enderecos.set(id, u);
      }
      img.src = u;
    } catch (err) {
      registrarErro('foto da planta', err);
      img.replaceWith(h('span', { className: 'jd-falta' }, 'Não abriu agora'));
    }
  }
  function blocoFotos() {
    const a = item.id;
    const l = registros(jardim.estado, a, 'foto:');
    const entrada = (extra) => h('input', { type: 'file', accept: 'image/*', hidden: true, ...extra, onchange: (e) => { if (e.target.files.length) porFotos([...e.target.files], a); } });
    const camera = entrada({ capture: 'environment', id: 'ficha-camera' });
    const galeria = entrada({ multiple: true, id: 'ficha-galeria' });
    const uso = jardim.uso();
    return h('section', {}, h('h3', {}, 'Fotos'),
      l.length ? h('div', { className: 'jd-fotos' }, l.map((f) => {
        const img = h('img', { alt: `Foto de ${mostrarData(f.d)}` });
        porImagem(img, f.id);
        return h('button', { type: 'button', className: 'jd-foto', 'data-foto': f.id, onclick: (e) => abrirFotos(f.id, e) }, img, h('span', {}, mostrarData(f.d)));
      })) : h('p', {}, 'Nenhuma foto ainda. Uma por ano já mostra a evolução.'),
      h('div', { className: 'jd-acoes' }, camera, galeria, botao('Tirar foto', () => camera.click()), botao('Da galeria', () => galeria.click()), l.length > 1 ? botao('Comparar', (e) => abrirFotos(null, e), 'btn sm forte', { id: 'ficha-comparar' }) : null),
      h('small', { id: 'ficha-foto-aviso', role: 'status' }),
      h('small', {}, `Local e dados do celular são retirados antes de guardar. ${uso.fotos} de ${LIMITES.fotos} fotos na conta, ${num(uso.bytes / 1048576)} de ${LIMITES.total / 1048576} MB.`));
  }

  function pintarFicha(forcar = false) {
    const raiz = $('ficha-jardim');
    if (!item || !jardim.aberto || $('ficha-item').hidden) { campos.length = 0; adiado = false; raiz.replaceChildren(); return; }
    if (!forcar && editando(raiz)) { adiado = true; return; }
    if (forcar) gravarCampos();
    adiado = false;
    campos.length = 0;
    const est = jardim.estado;
    const e = especieDe(item);
    const esp = especie(e.id);
    const plantio = valor(est, item.id, 'plantio');
    const anos = idade(plantio, hoje());
    const agora = new Date();
    const tarefas = e.certa && esp ? doMes(agora.getFullYear(), agora.getMonth() + 1, [{ a: item.id, nome: nomeDe(item), esp }]) : [];
    const abertas = abertasEm(raiz);
    const feitos = registros(est, item.id, 'feito:');
    const topo = $('ficha-item').scrollTop;
    $('ficha-nome').textContent = e.certa && e.origem === 'pessoa' ? e.nome : item.nome;
    raiz.replaceChildren(...[
      blocoEspecie(e, esp),
      h('section', {}, h('h3', {}, 'Plantio e notas'),
        h('label', {}, 'Data ou ano de plantio', campoTexto(h('input', { id: 'ficha-plantio', type: 'text', placeholder: '2021, 05/2021 ou 10/05/2021', autocomplete: 'off', value: mostrarData(plantio) }), 'plantio', plantio, (t) => lerData(t, hoje()))),
        anos != null ? h('small', {}, `${plantio.length === 4 ? 'Cerca de ' : ''}${anos < 1 ? 'menos de 1 ano' : quantas(anos, 'ano', 'anos')}`) : null,
        conflito('plantio', mostrarData),
        h('label', {}, 'Notas', campoTexto(h('textarea', { id: 'ficha-notas', rows: 2, maxLength: LIMITES.notas, value: valor(est, item.id, 'notas') || '' }), 'notas', valor(est, item.id, 'notas'), (t) => t.trim())),
        conflito('notas', (v) => v)),
      h('section', {}, h('h3', {}, `Em ${MESES[agora.getMonth()].toLowerCase()}`),
        tarefas.length ? tarefas.map((t) => linhaTarefa(t, abertas)) : h('p', {}, !e.certa ? 'Confirme a espécie para entrar no calendário.' : 'Nada com mês marcado no catálogo para agora.')),
      blocoCuidados(e, esp),
      blocoFotos(),
      feitos.length ? h('section', {}, h('h3', {}, 'Histórico'), h('ul', { className: 'jd-hist' }, feitos.map((f) => h('li', {}, h('span', {}, `${TAREFAS[f.t] || f.t} em ${mostrarData(f.d)}`),
        botao('Tirar', () => anotar(mudar(item.id, `feito:${f.id}`, null)), 'btn sm plain', { 'aria-label': `Tirar do histórico: ${TAREFAS[f.t]} em ${mostrarData(f.d)}` }))))) : null,
    ].filter(Boolean));
    $('ficha-item').scrollTop = topo;
  }

  // ---------- comparar fotos ----------
  function abrirFotos(id, ev) {
    const l = registros(jardim.estado, item.id, 'foto:');
    const direita = id || l[0].id;
    const antiga = l[l.length - 1].id;
    par = l.length > 1 ? [antiga === direita ? l[0].id : antiga, direita] : [direita];
    if (par.length > 1) par.sort((x, y) => (l.find((f) => f.id === x).d < l.find((f) => f.id === y).d ? -1 : 1));
    pintarFotos();
    window.kitui?.sheet('sheet-jardim-fotos', true, ev);
  }
  function pintarFotos() {
    const raiz = $('jardim-comparar');
    if (!par || !item || !jardim.aberto) { raiz.replaceChildren(); return; }
    const a = item.id;
    const l = registros(jardim.estado, a, 'foto:');
    par = par.filter((id) => l.some((f) => f.id === id));
    if (!par.length) { par = null; raiz.replaceChildren(); window.kitui?.sheet('sheet-jardim-fotos', false); return; }
    raiz.dataset.lados = par.length;
    raiz.replaceChildren(...par.map((id, lado) => {
      const f = l.find((x) => x.id === id);
      const { id: _, ...dados } = f;
      const img = h('img', { alt: `Foto de ${mostrarData(f.d)}`, width: f.w, height: f.h });
      porImagem(img, id);
      return h('figure', { 'data-lado': lado }, h('div', { className: 'jd-quadro' }, img),
        l.length > 1 ? h('select', { 'aria-label': lado ? 'Foto da direita' : 'Foto da esquerda', onchange: (e) => { par[lado] = e.target.value; pintarFotos(); } },
          l.map((x) => h('option', { value: x.id, selected: x.id === id }, mostrarData(x.d)))) : null,
        h('label', {}, 'Dia da foto', h('input', { type: 'date', value: f.d, max: hoje(), onchange: (e) => { if (e.target.value && e.target.value <= hoje()) anotar(mudar(a, `foto:${id}`, { ...dados, d: e.target.value })); } })),
        botao('Remover foto', () => {
          if (window.confirm('Remover esta foto do aparelho e da conta? Não dá para desfazer.')) anotar(mudar(a, `foto:${id}`, null));
        }, 'btn sm plain'));
    }));
  }

  // ---------- calendário ----------
  function pintarCalendario() {
    const raiz = $('jardim-mes');
    if (!mes || !jardim.aberto) { raiz.replaceChildren(); return; }
    const { ano, mes: m } = mes;
    $('jardim-mes-nome').textContent = `${MESES[m - 1]} de ${ano}`;
    const chave = `${ano}-${String(m).padStart(2, '0')}`;
    const atual = hoje().slice(0, 7);
    const l = alvos();
    const g = doMes(ano, m, l);
    const abertas = abertasEm(raiz);
    const secao = (titulo, lista) => (lista.length ? h('section', {}, h('h3', {}, titulo), lista) : null);
    const de = (s) => g.filter((x) => x.situacao === s).map((x) => linhaTarefa(x, abertas, chave < atual));
    const especies = [...new Set(l.map((x) => x.esp))];
    const nomes = new Map(l.map((x) => [x.a, x.nome]));
    const feitos = [...jardim.estado.keys()].flatMap((a) => registros(jardim.estado, a, 'feito:').filter((f) => f.d.startsWith(chave)).map((f) => ({ ...f, a }))).sort((x, y) => (x.d < y.d ? 1 : -1));
    const plantar = bomParaPlantar(m);
    const fazer = de('fazer');
    raiz.replaceChildren(...[
      secao(chave === atual ? 'O que fazer agora' : chave < atual ? 'Não marcado' : 'O que fazer', fazer.length ? fazer : [h('p', { className: 'jd-vazio' }, l.length ? 'Nada com mês marcado aqui.' : 'Confirme as espécies e as gramas para o calendário aparecer.')]),
      secao('Adiado', de('adiado')),
      secao('Feito', de('feito')),
      secao('O que esperar', esperado(especies, m).map((x) => h('p', { className: 'jd-linha' }, h('span', {}, h('b', {}, `${x.tipo === 'flor' ? 'Flor' : 'Colheita'}: ${x.esp.n}`), x.r ? h('small', {}, x.r) : null), selo(x.ok)))),
      feitos.length ? secao('Registros do mês', [h('ul', { className: 'jd-hist' }, feitos.map((f) => h('li', {}, `${mostrarData(f.d)}: ${TAREFAS[f.t] || f.t}, ${nomes.get(f.a) || itens().find((i) => i.id === f.a)?.nome || especie(f.a.replace('grama:', ''))?.n || 'planta fora do modelo'}`)))]) : null,
      plantar.length ? h('details', { className: 'jd-fontes', 'data-chave': 'plantar', open: abertas.has('plantar') }, h('summary', {}, `Época de plantar: ${plantar.length} espécies do catálogo`),
        h('ul', {}, plantar.map((x) => h('li', {}, x.esp.n, x.esp.inv ? ' (invasora em SC, só com controle)' : '', x.ok ? '' : ' · a confirmar')))) : null,
    ].filter(Boolean));
  }
  const andarMes = (n) => () => { const d = new Date(mes.ano, mes.mes - 1 + n, 1); mes = { ano: d.getFullYear(), mes: d.getMonth() + 1 }; pintarCalendario(); $('jardim-mes').parentElement.scrollTop = 0; };

  // ---------- ligações ----------
  function pintarTudo() {
    quadro = 0;
    pintarAba();
    pintarFicha();
    pintarFotos();
    if (!editando($('jardim-mes'))) pintarCalendario();
  }
  function pintarLogo() { if (!quadro) quadro = requestAnimationFrame(pintarTudo); }

  $('jardim-anos').replaceChildren(...ALVOS.map(([v, t]) => h('button', { type: 'button', 'data-anos': v, 'aria-pressed': String(v === '0'), onclick: () => { quando = v; pintarCrescimento(); pintarFicha(); } }, t)));
  $('jardim-hoje').addEventListener('click', () => { quando = '0'; pintarCrescimento(); pintarFicha(); });
  $('jardim-busca').addEventListener('input', (e) => { filtro = e.target.value; pintarAba(); });
  $('btn-jardim-calendario').addEventListener('click', (e) => { const d = new Date(); mes = { ano: d.getFullYear(), mes: d.getMonth() + 1 }; pintarCalendario(); window.kitui?.sheet('sheet-jardim', true, e); });
  $('jardim-antes').addEventListener('click', andarMes(-1));
  $('jardim-depois').addEventListener('click', andarMes(1));
  window.addEventListener('terreno:item', (e) => {
    gravarCampos();
    item = itens().find((i) => i.id === e.detail.id) || null;
    buscando = false;
    campos.length = 0;
    document.activeElement?.blur?.();
    // O segundo toque que abriu a ficha ainda vira um clique: não pode acertar um botão dela.
    const f = $('ficha-item');
    f.style.pointerEvents = 'none';
    setTimeout(() => { f.style.pointerEvents = ''; }, 350);
    f.querySelector('#ficha-levantamento').open = item?.tipo === 'canteiro';
    pintarFicha(true);
    $('ficha-item').scrollTop = 0;
  });
  $('ficha-fechar').addEventListener('click', () => { gravarCampos(); item = null; pintarFicha(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) gravarCampos(); else if (jardim.aberto) { pintarLogo(); jardim.sincronizar(); } });
  window.addEventListener('pagehide', gravarCampos);
  window.addEventListener('online', () => { if (jardim.aberto) jardim.sincronizar(); });
  setInterval(() => { if (!document.hidden && jardim.aberto) jardim.sincronizar(); }, 60000);

  return {
    get aberto() { return jardim.aberto; },
    abrirAba: () => abrirAba('jardim'),
    /** Conta e sítio abertos agora; sem conta, tudo do caderno some da tela e da memória. */
    situar({ conta, projeto }) {
      if (!conta) {
        item = null; mes = null; par = null; quando = '0'; buscando = false; gramasAbertas = false; campos.length = 0;
        for (const u of enderecos.values()) URL.revokeObjectURL(u);
        enderecos.clear();
        for (const id of ['sheet-jardim', 'sheet-jardim-fotos']) if ($(id).classList.contains('on')) window.kitui?.sheet(id, false);
      }
      const pronto = jardim.abrir(conta, projeto).catch((err) => registrarErro('caderno do jardim', err));
      if (!conta) pintarTudo();
      return pronto;
    },
    /** O modelo abriu ou fechou: as plantas do caderno mudam. */
    modeloMudou: pintarLogo,
    pendentes: () => jardim.pendentes(),
    esquecer: () => jardim.esquecer(),
    jardim,
  };
}