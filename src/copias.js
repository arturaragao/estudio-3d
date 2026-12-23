/**
 * Cópias do projeto antes de uma mudança grande (sala nova, voltar atrás). Cada uma tem a própria chave e nunca é
 * sobrescrita. `armazem` é o localStorage (ou um igual nos testes).
 */
const PREFIXO = 'estudio3d_copia_';
const semHora = (t) => t.replace(/"savedAt":\s*"[^"]*",?/, '');
/** Ajustes guardados fora do projeto, mas que fazem parte dele (encaixe do scan e custo do m²). */
export const AJUSTE = /^estudio3d(_encaixe:|-custo-m2)/;

export function lerAjustes(armazem) {
  const r = {};
  for (let i = 0; i < armazem.length; i++) {
    const k = armazem.key(i);
    if (k && AJUSTE.test(k)) r[k] = armazem.getItem(k);
  }
  return r;
}

export function gravarAjustes(armazem, ajustes) {
  for (const [k, v] of Object.entries(ajustes || {})) if (AJUSTE.test(k)) armazem.setItem(k, v);
}

/** A cópia leva os ajustes do momento junto com o projeto. */
function comAjustes(armazem, texto) {
  const ajustes = lerAjustes(armazem);
  if (!Object.keys(ajustes).length) return texto;
  try {
    const p = JSON.parse(texto);
    return p && typeof p === 'object' && !p.ajustes ? JSON.stringify({ ...p, ajustes }, null, 2) : texto;
  } catch {
    return texto;
  }
}

/** Cópias guardadas, da mais nova para a mais antiga: [{ chave, quando }]. */
export function listarCopias(armazem) {
  const out = [];
  for (let i = 0; i < armazem.length; i++) {
    const chave = armazem.key(i);
    if (chave?.startsWith(PREFIXO)) out.push({ chave, quando: Number(chave.slice(PREFIXO.length)) || 0 });
  }
  return out.sort((a, b) => b.quando - a.quando);
}

/** Guarda e confere a leitura. Devolve a chave (a existente, se já houver cópia igual) ou null se não deu para gravar. */
export function guardarCopia(armazem, texto, agora = Date.now(), { comoVeio = false } = {}) {
  try {
    // cópia baixada da conta fica como veio: com os ajustes daqui ela viraria outra e subiria de novo
    if (!comoVeio) texto = comAjustes(armazem, texto);
    const igual = listarCopias(armazem).find((c) => semHora(armazem.getItem(c.chave)) === semHora(texto));
    if (igual) return igual.chave;
    let n = agora;
    while (armazem.getItem(PREFIXO + n) !== null) n++;
    armazem.setItem(PREFIXO + n, texto);
    return armazem.getItem(PREFIXO + n) === texto ? PREFIXO + n : null;
  } catch {
    return null; // sem espaço ou armazenamento bloqueado
  }
}
