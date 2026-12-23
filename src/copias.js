/**
 * Cópias do projeto antes de uma mudança grande (sala nova, voltar atrás). Cada uma tem a própria chave e nunca é
 * sobrescrita. `armazem` é o localStorage (ou um igual nos testes).
 */
const PREFIXO = 'estudio3d_copia_';
const semHora = (t) => t.replace(/"savedAt":\s*"[^"]*",?/, '');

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
export function guardarCopia(armazem, texto, agora = Date.now()) {
  try {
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
