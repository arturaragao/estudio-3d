import { NOME_MODELO, faltamBaixar, sha256, validarModelo } from './modelo-pacote.js?v=0.17.0';
import { toLocal } from './site-pack.js?v=0.17.0';

/** Abre, guarda no aparelho e controla o modelo fiel do terreno: camadas, ficha das plantas e avisos. */
const ROTULOS = { construcoes: 'Construções', arvores: 'Árvores', canteiros: 'Canteiros', agua: 'Água', cercas: 'Cercas', chao: 'Chão' };
const $ = (id) => document.getElementById(id);
const num = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const mb = (b) => `${num(Math.round(b / 1e5) / 10)} MB`;

/**
 * engine: motor 3D; ler(chave) e gravar(valor, chave): banco do aparelho; situacao(): { projeto, pack, noSitio, remotos, baixar, logado }
 * remotos = arquivos do projeto na conta (null = ainda não se sabe); baixar(nome) devolve um Blob, ou null sem acesso.
 */
export function criarModeloUI({ engine, ler, gravar, situacao, avisar = () => {}, registrarErro = () => {}, aoErroDeConta = () => {} }) {
  let aberta = ''; // projeto:sha do modelo na cena
  let rodando = false;
  let deNovo = false;
  const falhou = new Set();

  const estado = (texto) => { $('modelo-estado').textContent = texto; };
  function pintar() {
    const m = engine.modelo;
    const tem = Boolean(m?.etapa);
    $('modelo-controles').hidden = !tem;
    if (!tem) return;
    $('btn-modelo-ligar').textContent = engine.modeloQuerido ? 'Ver o terreno simples' : 'Ver o modelo fiel';
    for (const b of document.querySelectorAll('[data-camada]')) b.setAttribute('aria-pressed', String(m.grupos[b.dataset.camada].visible));
    $('btn-modelo-desenhos').setAttribute('aria-pressed', String(engine.modeloDesenhos));
    $('btn-modelo-luz').hidden = !m.porHora;
  }
  const carga = (texto) => {
    $('modelo-carga').hidden = !texto;
    $('modelo-carga').textContent = texto || '';
  };

  $('modelo-camadas').innerHTML = Object.entries(ROTULOS).map(([k, r]) => `<button type="button" class="chip" data-camada="${k}" aria-pressed="true">${r}</button>`).join('')
    + '<button type="button" class="chip" id="btn-modelo-desenhos" aria-pressed="false">Meus desenhos e platô</button>';
  $('modelo-camadas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-camada]');
    if (!b || !engine.modelo) return;
    engine.modelo.mostrarCamada(b.dataset.camada, b.getAttribute('aria-pressed') !== 'true');
    pintar();
  });
  $('btn-modelo-desenhos').addEventListener('click', () => { engine.mostrarDesenhos(!engine.modeloDesenhos); pintar(); });
  $('btn-modelo-ligar').addEventListener('click', () => { engine.quererModelo(!engine.modeloQuerido); fecharFicha(); pintar(); });
  $('btn-modelo-luz').addEventListener('click', () => { engine.modelo?.luzOriginal(); pintar(); });
  // Mexer no platô ou no paisagismo mostra os desenhos sozinho.
  for (const id of ['plat-elev', 'plat-w', 'plat-d', 'plat-x', 'plat-z']) $(id).addEventListener('input', () => { engine.mostrarDesenhos(true); pintar(); });
  document.addEventListener('click', (e) => { if (e.target.closest?.('#pais-editar')) { engine.mostrarDesenhos(true); pintar(); } });
  for (const id of ['sun-month', 'sun-hour']) $(id).addEventListener('input', () => queueMicrotask(pintar));

  // Caminhar no celular: segurar os botões; arrastar olha em volta.
  for (const [id, tecla] of [['andar-frente', 'KeyW'], ['andar-tras', 'KeyS']]) {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); engine.keysPressed.add(tecla); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => engine.keysPressed.delete(tecla));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  engine.aoMudarModelo = () => {
    $('andar-botoes').hidden = !(engine.modeloAtivo() && engine.modelo.andando);
    if (!engine.modeloAtivo()) fecharFicha();
    pintar();
  };

  // ---------- ficha ----------
  function fecharFicha() { $('ficha-item').hidden = true; }
  function abrirFicha(a) {
    if (!a) return fecharFicha();
    const f = $('ficha-item');
    f.dataset.item = a.id; // identificador fixo: fotos por ano, adubo e poda se ligam por ele
    $('ficha-nome').textContent = a.nome;
    const linhas = [
      ['Código', a.cod],
      ['Porte', a.tipo === 'canteiro' ? `Canteiro de ${num(a.copa)} m` : `${num(a.altura)} m de altura, copa de ${num(a.copa)} m`],
      ['Identificação', a.certeza || (a.tipo === 'canteiro' ? 'Canteiro, sem espécie definida' : 'A confirmar')],
      ['Posição', a.posicao],
      ['Fonte', a.fonte],
    ];
    $('ficha-linhas').replaceChildren(...linhas.filter(([, v]) => v).flatMap(([t, v]) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = t;
      dd.textContent = v;
      return [dt, dd];
    }));
    f.hidden = false;
    window.dispatchEvent(new CustomEvent('terreno:item', { detail: { id: a.id, cod: a.cod, tipo: a.tipo } }));
  }
  $('ficha-fechar').addEventListener('click', fecharFicha);
  engine.cb.onItemTerreno = abrirFicha;

  // ---------- carga ----------
  async function conferir() {
    const s = situacao();
    if (!s.pack || !s.projeto) {
      if (aberta) { engine.fecharModelo(); aberta = ''; }
      estado(s.logado ? 'Nenhum sítio aberto da sua conta.' : 'Entre com o Google para ver o modelo do seu sítio.');
      return pintar();
    }
    const chave = `modelo:${s.projeto}`;
    let guardado = await ler(chave).catch(() => null);
    const remoto = s.remotos?.find((a) => a.nome === NOME_MODELO);
    if (s.remotos && !remoto) {
      if (guardado) await apagarCopia(chave, guardado);
      if (aberta) { engine.fecharModelo(); aberta = ''; }
      estado('Este sítio ainda não tem modelo fiel na sua conta. O terreno aparece como antes.');
      return pintar();
    }
    if (!s.noSitio) return pintar(); // só carrega quando a pessoa abre o sítio
    let novo = null;
    if (remoto && remoto.sha !== guardado?.sha && !falhou.has(remoto.sha)) {
      const blob = await s.baixar(NOME_MODELO);
      if (blob) novo = { texto: await blob.text(), sha: remoto.sha };
    }
    const alvo = novo || guardado;
    if (!alvo) {
      estado(s.remotos ? 'Reconecte sua conta para baixar o modelo.' : 'O modelo ainda não está neste aparelho. Conecte a internet e entre na conta uma vez.');
      return pintar();
    }
    if (`${s.projeto}:${alvo.sha}` === aberta) return pintar();
    try {
      await montar(s, alvo, chave, guardado);
    } catch (err) {
      if (novo) falhou.add(novo.sha);
      registrarErro('modelo do sítio', err);
      if (err?.codigo === 'auth') aoErroDeConta(err);
      carga('');
      engine.fecharModelo();
      aberta = '';
      estado(`Não deu para abrir o modelo agora (${err.message}). O terreno aparece como antes.`);
      if (novo && guardado) deNovo = true; // volta para a cópia boa que já estava no aparelho
    }
    return pintar();
  }

  async function montar(s, alvo, chave, guardado) {
    const modelo = validarModelo(alvo.texto);
    const t0 = performance.now();
    const noAparelho = new Map();
    for (const a of modelo.arquivos) {
      const b = await ler(`modelo-arq:${a.sha}`).catch(() => null);
      if (b) noAparelho.set(a.sha, b);
    }
    const faltam = faltamBaixar(modelo, noAparelho);
    const total = faltam.reduce((t, a) => t + a.tamanho, 0);
    carga(total ? `Baixando o sítio (${mb(total)}, só na primeira vez)…` : 'Abrindo o sítio…');
    estado('Carregando…');
    const novos = [];
    const obter = async (a) => {
      const g = noAparelho.get(a.sha);
      if (g) return new Uint8Array(await g.arrayBuffer());
      const blob = await s.baixar(a.nome);
      if (!blob) throw new Error('arquivo sem acesso');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes.length !== a.tamanho || (await sha256(bytes)) !== a.sha) throw new Error('arquivo chegou incompleto');
      novos.push([blob, `modelo-arq:${a.sha}`]);
      return bytes;
    };
    const { x, z } = toLocal(s.pack, modelo.encaixe.E, modelo.encaixe.N);
    const local = { x, y: modelo.encaixe.cota - s.pack.baseH, z, giro: modelo.encaixe.giro };
    const tempos = [];
    await engine.abrirModelo(modelo, local, obter, (etapa, etapas) => {
      tempos.push(Math.round(performance.now() - t0));
      carga(etapa < etapas ? 'Chão e casa prontos. Plantando…' : '');
      pintar();
    });
    aberta = `${s.projeto}:${alvo.sha}`;
    engine.modeloTempos = tempos;
    const plantas = modelo.itens.filter((i) => i.tipo !== 'canteiro').length;
    estado(`${plantas} plantas e ${modelo.itens.length - plantas} canteiros com ficha. Dois cliques numa planta abrem a ficha.`);
    try {
      for (const n of novos) await gravar(...n);
      const arqs = modelo.arquivos.map((a) => a.sha);
      if (!guardado || guardado.sha !== alvo.sha) await gravar({ ...alvo, arqs }, chave);
      for (const sha of guardado?.arqs || []) if (!arqs.includes(sha)) await gravar(null, `modelo-arq:${sha}`);
    } catch (err) {
      registrarErro('modelo do sítio: guardar no aparelho', err);
      avisar('Sem espaço para guardar o sítio neste aparelho; ele abre pela internet');
    }
  }

  async function apagarCopia(chave, guardado) {
    for (const sha of guardado?.arqs || []) await gravar(null, `modelo-arq:${sha}`);
    await gravar(null, chave);
  }

  return {
    /** Confere o que deve estar na cena. Pode ser chamado à vontade: junta os pedidos. */
    async atualizar() {
      if (rodando) { deNovo = true; return; }
      rodando = true;
      try {
        do { deNovo = false; await conferir(); } while (deNovo);
      } catch (err) {
        registrarErro('modelo do sítio', err);
      } finally {
        rodando = false;
      }
    },
    async esquecer(projeto) {
      const chave = `modelo:${projeto}`;
      await apagarCopia(chave, await ler(chave).catch(() => null)).catch(() => {});
    },
    tentarDeNovo() { falhou.clear(); },
  };
}
