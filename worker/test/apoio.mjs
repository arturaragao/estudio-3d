// KV em memória para os testes.
export function criarKV() {
  const dados = new Map();
  return {
    dados,
    falhas429: 0,
    async get(chave, tipo) {
      const v = dados.get(chave);
      if (v === undefined) return null;
      if (tipo === 'json') return JSON.parse(v);
      return tipo === 'stream' ? new Blob([v]).stream() : v;
    },
    async put(chave, valor) {
      if (this.falhas429 > 0) {
        this.falhas429--;
        throw new Error('KV PUT failed: 429 Too Many Requests');
      }
      dados.set(chave, typeof valor === 'string' ? valor : valor.slice());
    },
    async delete(chave) {
      dados.delete(chave);
    },
  };
}
