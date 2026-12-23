/**
 * Casa do sítio mudada no aparelho e ainda não confirmada na conta. A pendência fica guardada no aparelho,
 * com o sha da conta de onde a mudança partiu, para sobreviver a fechar a página antes do envio.
 * Conta mudada por outro aparelho desde essa base: como no projeto, ficam as duas versões, a pessoa escolhe
 * e a que não for escolhida vira cópia.
 *
 * Uma por arquivo do sítio (casa.json ou versao-<id>.json).
 *
 * ler(chave) e gravar(valor, chave): armazenamento do aparelho (gravar null apaga). resumo(texto): sha do conteúdo.
 */
const ATRASO_DA_LISTAGEM_MS = 3 * 60 * 1000; // a conta pode listar por um tempo o que este aparelho acabou de substituir

export function criarCasaPendente({ ler, gravar, resumo, agora = () => Date.now(), arquivo = 'casa.json' }) {
  const fim = arquivo === 'casa.json' ? '' : `:${arquivo}`; // casa.json usa as chaves que já existem nos aparelhos
  const PENDENTE = `casa-pendente${fim}`;
  const COPIAS = `casa-copias${fim}`;
  let estado = { pendente: null, trocados: [] }; // pendente: { projeto, texto, base, outra?: { texto, sha } }
  let copias = [];
  let fila = Promise.resolve();
  const pronta = (async () => {
    const [e, c] = [await ler(PENDENTE), await ler(COPIAS)];
    if (e) estado = { pendente: estado.pendente || e.pendente, trocados: e.trocados || [] };
    if (c) copias = c.itens || [];
  })().catch(() => {});
  const guardar = () => {
    const foto = structuredClone(estado);
    fila = fila.catch(() => {}).then(() => gravar(foto.pendente || foto.trocados.length ? foto : null, PENDENTE));
    return fila;
  };
  const guardarCopias = () => gravar(copias.length ? { itens: copias } : null, COPIAS);
  const doProjeto = (projeto) => (estado.pendente?.projeto === projeto ? estado.pendente : null);

  return {
    pronta,
    atual: () => estado.pendente,
    temCopia: () => copias.length > 0,

    /** `base`: sha da conta que este aparelho tinha; só vale na primeira mudança ainda não enviada. */
    mudou(projeto, texto, base) {
      const p = doProjeto(projeto);
      estado.pendente = p ? { ...p, texto } : { projeto, texto, base };
      return guardar();
    },

    /** O que fazer com a pendência diante do sha que está na conta: 'nada' | 'subir' | 'feito' | 'conflito'. */
    async conferir(projeto, naConta) {
      await pronta;
      const p = doProjeto(projeto);
      if (!p) return 'nada';
      if (naConta && naConta === await resumo(p.texto)) {
        estado.pendente = null;
        await guardar();
        return 'feito';
      }
      if (p.outra) return 'conflito';
      const atrasada = estado.trocados.some((t) => t.sha === naConta && agora() - t.em < ATRASO_DA_LISTAGEM_MS);
      return !naConta || naConta === p.base || atrasada ? 'subir' : 'conflito';
    },

    /** Guarda a versão da conta até a pessoa escolher. */
    conflitar(texto, sha) {
      if (!estado.pendente) return Promise.resolve();
      estado.pendente = { ...estado.pendente, outra: { texto, sha } };
      return guardar();
    },

    /** `texto` chegou à conta com o sha dado. */
    subiu(texto, sha) {
      const p = estado.pendente;
      if (!p) return Promise.resolve();
      estado.trocados = [...estado.trocados.filter((t) => agora() - t.em < ATRASO_DA_LISTAGEM_MS), { sha: p.base, em: agora() }].filter((t) => t.sha).slice(-10);
      estado.pendente = p.texto === texto ? null : { projeto: p.projeto, texto: p.texto, base: sha };
      return guardar();
    },

    /** 'aqui' ou 'conta'. A outra vai para as cópias antes de qualquer mudança; sem espaço, lança e nada muda. */
    async escolher(qual) {
      const p = estado.pendente;
      if (!p?.outra) return null;
      const antes = copias;
      copias = [...copias, { texto: qual === 'aqui' ? p.outra.texto : p.texto, em: agora() }].slice(-10);
      try {
        await guardarCopias();
      } catch (e) {
        copias = antes;
        throw e;
      }
      estado.pendente = qual === 'aqui' ? { projeto: p.projeto, texto: p.texto, base: p.outra.sha } : null;
      await guardar();
      return { qual, texto: qual === 'aqui' ? p.texto : p.outra.texto };
    },

    /** Troca a versão aberta pela última cópia guardada (a aberta passa a ser a cópia). */
    async trocarCopia(aberta) {
      const c = copias.at(-1);
      if (!c) return null;
      const antes = copias;
      copias = [...copias.slice(0, -1), { texto: aberta, em: agora() }];
      try {
        await guardarCopias();
      } catch (e) {
        copias = antes;
        throw e;
      }
      return c.texto;
    },

    /** Apagar deste aparelho: some também a pendência e as cópias. */
    esquecer() {
      estado = { pendente: null, trocados: [] };
      copias = [];
      return Promise.all([guardar(), guardarCopias()]);
    },
  };
}
