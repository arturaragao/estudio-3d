import { NOME_MODELO, NOME_REFORMA, faltamBaixar, sha256, validarModelo } from './modelo-pacote.js?v=0.23.3';
import { toLocal } from './site-pack.js?v=0.23.3';

/** Abre, guarda no aparelho e controla o modelo fiel do terreno: camadas, ficha das plantas e avisos. */
const ROTULOS = { construcoes: 'Construções', arvores: 'Árvores', canteiros: 'Canteiros', agua: 'Água', cercas: 'Cercas', chao: 'Chão' };
const $ = (id) => document.getElementById(id);
const num = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const mb = (b) => `${num(Math.round(b / 1e5) / 10)} MB`;

/**
 * engine: motor 3D; ler(chave) e gravar(valor, chave): banco do aparelho; situacao(): { projeto, pack, noSitio, remotos, baixar, logado }
 * conta = identificação de quem entrou (null = ninguém): a cópia guardada só abre para a conta que a baixou.
 * remotos = arquivos do projeto na conta (null = ainda não se sabe); baixar(nome) devolve um Blob, ou null sem acesso.
 */
export function criarModeloUI({ engine, ler, gravar, chaves, situacao, avisar = () => {}, registrarErro = () => {}, aoErroDeConta = () => {}, aoSituar = () => {}, aoMudarModelo = () => {} }) {
  let aberta = ''; // projeto:sha do modelo na cena
  let rodando = false;
  let deNovo = false;
  let vez = 0; // sobe ao sair da conta ou esquecer: o que estava em andamento para sem escrever nada
  let emCurso = Promise.resolve();
  const falhou = new Set();
  let reforma = null; // { texto, sha, nome, projeto, chave } da casa de reforma desta conta, se houver
  let querReforma = false;
  let trocando = false;

  const estado = (texto) => { $('modelo-estado').textContent = texto; };
  function pintar() {
    const m = engine.modelo;
    const tem = Boolean(m?.etapa);
    $('modelo-controles').hidden = !tem;
    if (!tem) return;
    // modelo.json com "sempre": true abre sempre no modelo, sem a troca para o terreno simples.
    const sempre = Boolean(m.modelo?.sempre);
    if (sempre && !engine.modeloQuerido) engine.quererModelo(true);
    $('btn-modelo-ligar').hidden = sempre;
    $('btn-modelo-ligar').textContent = engine.modeloQuerido ? 'Ver o terreno simples' : 'Ver o modelo fiel';
    for (const b of document.querySelectorAll('[data-camada]')) b.setAttribute('aria-pressed', String(m.grupos[b.dataset.camada].visible));
    $('btn-modelo-desenhos').setAttribute('aria-pressed', String(engine.modeloDesenhos));
    $('btn-modelo-luz').hidden = !m.porHora;
    pintarCasas();
  }
  function pintarCasas() {
    const caixa = $('modelo-casas');
    caixa.hidden = !reforma || !engine.modelo?.pronto;
    if (caixa.hidden) return;
    caixa.replaceChildren(...[[false, 'Casa de hoje'], [true, reforma.nome]].map(([qual, rotulo]) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: rotulo, disabled: trocando });
      b.setAttribute('aria-pressed', String(qual === Boolean(engine.modelo.reformaAtiva)));
      b.addEventListener('click', () => { querReforma = qual; mostrarCasa(); });
      return b;
    }));
  }

  /** Põe na cena a casa escolhida; a reforma só é baixada quando pedida pela primeira vez. */
  async function mostrarCasa() {
    const m = engine.modelo;
    if (trocando || !m?.pronto || !reforma) return pintar();
    const minha = vez;
    const alvo = reforma; // pode ser trocada ou apagada enquanto baixa
    trocando = true;
    pintarCasas();
    try {
      if (querReforma && m.reforma?.sha !== alvo.sha) {
        const s = situacao();
        const modelo = validarModelo(alvo.texto);
        carga('Abrindo a reforma…');
        const novos = [];
        await m.carregarReforma(modelo, async (a) => {
          const g = await ler(`modelo-arq:${a.sha}`).catch(() => null);
          if (g) return new Uint8Array(await g.arrayBuffer());
          const blob = await s.baixar(a.nome);
          if (minha !== vez) throw new Error('interrompido');
          if (!blob) throw new Error('arquivo sem acesso');
          const bytes = new Uint8Array(await blob.arrayBuffer());
          if (bytes.length !== a.tamanho || (await sha256(bytes)) !== a.sha) throw new Error('arquivo chegou incompleto');
          novos.push([blob, `modelo-arq:${a.sha}`]);
          return bytes;
        });
        if (minha !== vez || engine.modelo !== m || !m.reforma) return;
        m.reforma.sha = alvo.sha;
        for (const n of novos) await gravar(...n).catch((err) => registrarErro('reforma: guardar no aparelho', err));
      }
      if (minha !== vez || engine.modelo !== m) return;
      if (reforma?.sha !== alvo.sha) return m.soltarReforma();
      m.usarReforma(querReforma);
      aoMudarModelo();
    } catch (err) {
      if (minha !== vez) return;
      querReforma = false;
      registrarErro('casa de reforma', err);
      avisar(`Não deu para abrir a reforma (${err.message})`);
    } finally {
      trocando = false;
      carga('');
      if (minha === vez) pintar();
      if (minha === vez && querReforma && reforma && reforma.sha !== alvo.sha) mostrarCasa();
    }
  }

  /** Há casa de reforma no projeto (ou já guardada aqui)? Só o índice é baixado agora. */
  async function conferirReforma(s, minha) {
    // Nada daqui pode derrubar o terreno já aberto: a falha é só da reforma.
    const falha = (err) => {
      registrarErro('casa de reforma', err);
      if (err?.codigo === 'auth') aoErroDeConta(err);
    };
    try {
      const chave = `modelo:${s.projeto}:reforma`;
      const antigo = await ler(chave).catch(() => null);
      const guardado = antigo?.conta === s.conta ? antigo : null;
      const remoto = s.remotos?.find((a) => a.nome === NOME_REFORMA);
      let alvo = guardado;
      if (s.remotos && !remoto) {
        if (antigo) await apagarCopia(chave, antigo);
        alvo = null;
      } else if (remoto && remoto.sha !== guardado?.sha && !falhou.has(remoto.sha)) {
        try {
          const blob = await s.baixar(NOME_REFORMA);
          if (blob) alvo = { texto: await blob.text(), sha: remoto.sha, conta: s.conta };
        } catch (err) { falha(err); }
      }
      if (minha !== vez) return;
      let modelo = null;
      try {
        if (alvo) modelo = validarModelo(alvo.texto);
      } catch (err) {
        falhou.add(alvo.sha);
        falha(err);
      }
      reforma = modelo && { sha: alvo.sha, texto: alvo.texto, nome: modelo.reforma.nome, projeto: s.projeto };
      if (modelo && alvo !== guardado) {
        const arqs = modelo.arquivos.map((a) => a.sha);
        await gravar({ ...alvo, arqs }, chave);
        for (const sha of guardado?.arqs || []) if (!arqs.includes(sha)) await gravar(null, `modelo-arq:${sha}`);
      }
    } catch (err) {
      falha(err);
    }
    if (minha !== vez) return;
    if (!reforma) { querReforma = false; engine.modelo?.soltarReforma?.(); }
    else if (querReforma && engine.modelo?.reforma?.sha !== reforma.sha) await mostrarCasa();
    pintar();
  }
  const carga = (texto) => {
    $('modelo-carga').hidden = !texto;
    $('modelo-carga').textContent = texto || '';
  };

  $('modelo-camadas').innerHTML = Object.entries(ROTULOS).map(([k, r]) => `<button type="button" class="chip" data-camada="${k}" aria-pressed="true">${r}</button>`).join('')
    + '<button type="button" class="chip" id="btn-modelo-desenhos" aria-pressed="false" hidden>Meus desenhos e platô</button>';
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
    aoMudarModelo();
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
      ['Porte', a.tipo === 'solo' ? 'Forração / cobertura do chão' : a.tipo === 'canteiro' ? `Canteiro de ${num(a.copa)} m` : `${num(a.altura)} m de altura, copa de ${num(a.copa)} m`],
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
  function fechar() {
    engine.fecharModelo();
    aberta = '';
    reforma = null;
    querReforma = false;
    fecharFicha();
    carga('');
    pintar();
  }

  async function conferir() {
    const s = situacao();
    const minha = vez;
    aoSituar(s);
    if (!s.conta) {
      if (aberta || engine.modelo) fechar();
      estado('Entre com o Google para ver o modelo do seu sítio.');
      return pintar();
    }
    if (reforma && reforma.projeto !== s.projeto) { reforma = null; querReforma = false; engine.modelo?.soltarReforma?.(); }
    if (!s.pack || !s.projeto) {
      if (aberta) { engine.fecharModelo(); aberta = ''; }
      estado('Nenhum sítio aberto da sua conta.');
      return pintar();
    }
    const chave = `modelo:${s.projeto}`;
    const antigo = await ler(chave).catch(() => null);
    const guardado = antigo?.conta === s.conta ? antigo : null;
    if (minha !== vez) return;
    const remoto = s.remotos?.find((a) => a.nome === NOME_MODELO);
    if (s.remotos && !remoto) {
      if (antigo) await apagarCopia(chave, antigo);
      await apagarCopia(`${chave}:reforma`, await ler(`${chave}:reforma`).catch(() => null)); // sem o modelo, a cópia da reforma não serve
      reforma = null;
      querReforma = false;
      if (aberta) { engine.fecharModelo(); aberta = ''; }
      estado('Este sítio ainda não tem modelo fiel na sua conta. O terreno aparece como antes.');
      return pintar();
    }
    if (!s.noSitio) return pintar(); // só carrega quando a pessoa abre o sítio
    let novo = null;
    if (remoto && remoto.sha !== guardado?.sha && !falhou.has(remoto.sha)) {
      const blob = await s.baixar(NOME_MODELO);
      if (blob) novo = { texto: await blob.text(), sha: remoto.sha, conta: s.conta };
      if (minha !== vez) return;
    }
    const alvo = novo || guardado;
    if (!alvo) {
      estado(s.remotos ? 'Reconecte sua conta para baixar o modelo.' : 'O modelo ainda não está neste aparelho. Conecte a internet e entre na conta uma vez.');
      return pintar();
    }
    if (`${s.projeto}:${alvo.sha}` === aberta) return conferirReforma(s, minha);
    try {
      await montar(s, alvo, chave, antigo, minha);
      if (minha === vez) await conferirReforma(s, minha);
    } catch (err) {
      if (minha !== vez) return; // saiu da conta no meio: já foi fechado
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

  async function montar(s, alvo, chave, guardado, minha) {
    const valer = () => { if (minha !== vez) throw new Error('interrompido'); };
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
      valer();
      if (!blob) throw new Error('arquivo sem acesso');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes.length !== a.tamanho || (await sha256(bytes)) !== a.sha) throw new Error('arquivo chegou incompleto');
      novos.push([blob, `modelo-arq:${a.sha}`]);
      return bytes;
    };
    valer();
    const { x, z } = toLocal(s.pack, modelo.encaixe.E, modelo.encaixe.N);
    const local = { x, y: modelo.encaixe.cota - s.pack.baseH, z, giro: modelo.encaixe.giro };
    const tempos = [];
    await engine.abrirModelo(modelo, local, obter, (etapa, etapas) => {
      tempos.push(Math.round(performance.now() - t0));
      carga(etapa < etapas ? 'Chão e casa prontos. Plantando…' : '');
      pintar();
    });
    valer();
    aberta = `${s.projeto}:${alvo.sha}`;
    engine.modeloTempos = tempos;
    aoMudarModelo();
    const plantas = modelo.itens.filter((i) => i.tipo !== 'canteiro').length;
    estado(`${plantas} plantas e ${modelo.itens.length - plantas} canteiros com ficha. Dois cliques numa planta abrem a ficha.`);
    try {
      for (const n of novos) { valer(); await gravar(...n); }
      valer();
      const arqs = modelo.arquivos.map((a) => a.sha);
      if (guardado?.sha !== alvo.sha || guardado.conta !== alvo.conta) await gravar({ ...alvo, arqs }, chave);
      for (const sha of guardado?.arqs || []) if (!arqs.includes(sha)) await gravar(null, `modelo-arq:${sha}`);
    } catch (err) {
      if (minha !== vez) return;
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
      emCurso = (async () => {
        try {
          do { deNovo = false; await conferir(); } while (deNovo);
        } catch (err) {
          registrarErro('modelo do sítio', err);
        } finally {
          rodando = false;
        }
      })();
      await emCurso;
    },
    /** Antes de editar a planta: ela é a da casa de hoje, então é ela que volta para a cena. */
    casaDeHoje() {
      querReforma = false;
      engine.modelo?.usarReforma?.(false);
      pintar();
    },
    /** Espera a carga em andamento terminar (ou falhar). */
    esperar: () => emCurso,
    /** Saiu da conta: tira da tela na hora, mesmo no meio da carga. A cópia fica, mas só abre para a mesma conta. */
    sair() {
      vez++;
      aoSituar({ conta: null, projeto: null });
      fechar();
      estado('Entre com o Google para ver o modelo do seu sítio.');
      if (rodando) deNovo = true;
    },
    /** Apaga do aparelho tudo do modelo, de qualquer projeto, inclusive restos de versões antigas. */
    async esquecer() {
      vez++;
      fechar();
      await emCurso; // uma gravação que já tinha começado termina antes de apagar
      for (const k of await chaves()) if (/^modelo(-arq)?:/.test(k)) await gravar(null, k);
    },
    tentarDeNovo() { falhou.clear(); },
  };
}
