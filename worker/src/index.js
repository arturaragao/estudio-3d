// Servidor do Estúdio 3D: projetos e arquivos no KV (binding ESTUDIO_KV).
// Chaves do KV: "indice" (JSON com versão e projetos) e "a/<id>/<nome>/<sha>" (bytes).
// O sha na chave garante que os bytes lidos sempre batem com o ETag do índice.
// O KV tem consistência eventual e não tem transação: dois envios simultâneos podem
// perder uma entrada do índice. Por isso o cliente envia um arquivo por vez.

// Client ID público (o mesmo do Rádio/Dieta); não é segredo.
const CLIENT_ID = '52135680165-osm3mvv6adf2id28e67u5s67rs1kf6js.apps.googleusercontent.com';
const CONTA_HASH = '8da5de73979aaf963331499e86f5f2d6bac40cd119791c38e0a59302a42ad676';
const LIMITE_ARQUIVO = 24 * 1024 * 1024;
const CACHE_TOKEN_MS = 10 * 60 * 1000;
const ESPERAS_429_MS = [1100, 1500, 2500];
const REGEX_ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const REGEX_NOME = /^[\p{L}\p{N}][\p{L}\p{N}_. ()-]{0,79}$/u;
const enc = new TextEncoder();

async function sha256Hex(bytes) {
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Compara os hashes byte a byte, sem sair no primeiro diferente.
async function chaveOk(recebida, segredo) {
  const esperado = String(segredo || '').trim();
  if (esperado.length < 16 || !recebida) return false;
  const [a, b] = await Promise.all([sha256Hex(enc.encode(recebida.trim())), sha256Hex(enc.encode(esperado))]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function cabecalhos(request) {
  const origem = request.headers.get('Origin') || '';
  const permitida = origem === 'https://arturaragao.github.io'
    || /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(origem);
  return {
    Vary: 'Origin',
    'Cache-Control': 'private, no-cache',
    'X-Content-Type-Options': 'nosniff',
    ...(permitida && {
      'Access-Control-Allow-Origin': origem,
      'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Chave-Estudio, If-None-Match',
      'Access-Control-Expose-Headers': 'ETag',
      'Access-Control-Max-Age': '86400',
    }),
  };
}

// Lê o corpo contando os bytes reais; devolve null se passar do limite.
async function lerCorpo(request, limite) {
  if (Number(request.headers.get('Content-Length')) > limite) return null;
  const partes = [];
  let total = 0;
  for await (const parte of request.body || []) {
    total += parte.byteLength;
    if (total > limite) return null;
    partes.push(parte);
  }
  const bytes = new Uint8Array(total);
  let pos = 0;
  for (const parte of partes) {
    bytes.set(parte, pos);
    pos += parte.byteLength;
  }
  return bytes;
}

// O KV aceita 1 gravação por segundo por chave: no 429, espera e tenta de novo.
async function comRetentativa(operacao) {
  for (let i = 0; ; i++) {
    try {
      return await operacao();
    } catch (e) {
      if (i >= ESPERAS_429_MS.length || !String(e?.message).includes('429')) throw e;
      await new Promise((r) => setTimeout(r, ESPERAS_429_MS[i]));
    }
  }
}

// O jardim grava muito (fotos, anotações): índice só dele, para nunca derrubar entrada do sítio ou do apê.
const CHAVES_INDICE = ['indice', 'indice-jardim'];
const indiceDe = (id) => CHAVES_INDICE[id.startsWith('jardim-') ? 1 : 0];

async function lerIndice(kv, chave) {
  return (await kv.get(chave, 'json')) || { v: 0, em: null, projetos: [] };
}

async function lerTudo(kv) {
  const partes = await Promise.all(CHAVES_INDICE.map((c) => lerIndice(kv, c)));
  const { v, em } = partes.reduce((a, b) => (b.v > a.v ? b : a));
  return { v, em, projetos: partes.flatMap((p) => p.projetos) };
}

// mudar(indice, agora) altera o índice; se devolver false, nada é gravado.
function alterarIndice(kv, id, mudar) {
  const chave = indiceDe(id);
  return comRetentativa(async () => {
    const indice = await lerIndice(kv, chave);
    const agora = new Date().toISOString();
    if (mudar(indice, agora) === false) return null;
    // Baseada no relógio para não repetir número se o índice lido estiver atrasado.
    indice.v = Math.max(indice.v + 1, Date.now());
    indice.em = agora;
    await kv.put(chave, JSON.stringify(indice));
    return indice;
  });
}

function projetoDe(indice, id, agora) {
  let projeto = indice.projetos.find((p) => p.id === id);
  if (!projeto) {
    projeto = { id, nome: id, tipo: '', em: agora, arquivos: [] };
    indice.projetos.push(projeto);
  }
  return projeto;
}

const chaveBytes = (id, nome, sha) => `a/${id}/${nome}/${sha}`;

// Falha ao apagar só deixa um valor órfão no KV; não invalida a gravação já feita.
const apagarBytes = (kv, chave) => comRetentativa(() => kv.delete(chave)).catch(() => {});

export function criarWorker(contaHash = CONTA_HASH) {
  const autorizados = new Map(); // sha256 do token -> validade em ms

  async function tokenOk(token) {
    const hashToken = await sha256Hex(enc.encode(token));
    const agora = Date.now();
    if (autorizados.get(hashToken) > agora) return true;
    autorizados.delete(hashToken);

    const idToken = token.startsWith('eyJ') && token.split('.').length === 3;
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?${idToken ? 'id_token' : 'access_token'}=${encodeURIComponent(token)}`);
    if (!r.ok) return false;
    let info = await r.json();
    if (info.aud !== CLIENT_ID && info.azp !== CLIENT_ID) return false;
    const validade = info.exp ? Number(info.exp) * 1000 : agora + Number(info.expires_in) * 1000;
    if (!(validade > agora)) return false;
    if (!idToken) {
      const u = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!u.ok) return false;
      info = await u.json();
    }
    if (String(info.email_verified) !== 'true') return false;
    const email = String(info.email || '').trim().toLowerCase();
    if (!email || (await sha256Hex(enc.encode(`dieta-auth-v1:${email}`))) !== contaHash) return false;

    if (autorizados.size >= 200) autorizados.clear();
    autorizados.set(hashToken, Math.min(agora + CACHE_TOKEN_MS, validade));
    return true;
  }

  async function autorizado(request, env) {
    if (await chaveOk(request.headers.get('X-Chave-Estudio'), env.CHAVE_ESTUDIO)) return true;
    const auth = request.headers.get('Authorization') || '';
    return auth.startsWith('Bearer ') && tokenOk(auth.slice(7).trim());
  }

  async function atender(request, env) {
    const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...cabecalhos(request) },
    });
    const erro = (status, mensagem) => json({ erro: mensagem }, status);
    const metodo = request.method;

    if (metodo === 'OPTIONS') return new Response(null, { status: 204, headers: cabecalhos(request) });
    const { pathname } = new URL(request.url);
    if (pathname === '/health' && metodo === 'GET') return json({ ok: true });
    if (!(await autorizado(request, env))) return erro(401, 'Não autorizado.');

    const kv = env.ESTUDIO_KV;
    if (pathname === '/versao' && metodo === 'GET') {
      const { v, em } = await lerTudo(kv);
      return json({ v, em });
    }
    if (pathname === '/projetos' && metodo === 'GET') {
      const { v, projetos } = await lerTudo(kv);
      return json({ v, projetos });
    }

    let partes;
    try {
      partes = pathname.split('/').slice(1).map(decodeURIComponent);
    } catch {
      return erro(400, 'Endereço inválido.');
    }
    const [raiz, id, sub, nome] = partes;
    if (raiz !== 'projetos' || !(partes.length === 2 || (partes.length === 4 && sub === 'arquivos'))) {
      return erro(404, 'Rota inexistente.');
    }
    if (!REGEX_ID.test(id) || id.includes('..')) return erro(400, 'Id inválido.');

    if (partes.length === 2) {
      if (metodo !== 'PUT') return erro(404, 'Rota inexistente.');
      let dados;
      try {
        dados = JSON.parse(new TextDecoder().decode(await lerCorpo(request, 4096)));
      } catch {
        return erro(400, 'JSON inválido.');
      }
      const campos = {};
      for (const [campo, max] of [['nome', 120], ['tipo', 40]]) {
        const valor = dados?.[campo];
        if (valor === undefined) continue;
        if (typeof valor !== 'string' || !valor.trim() || valor.length > max) return erro(400, `Campo ${campo} inválido.`);
        campos[campo] = valor.trim();
      }
      if (!Object.keys(campos).length) return erro(400, 'Informe nome ou tipo.');
      const indice = await alterarIndice(kv, id, (i, agora) => {
        Object.assign(projetoDe(i, id, agora), campos, { em: agora });
      });
      return json({ ok: true, v: indice.v });
    }

    if (!REGEX_NOME.test(nome) || nome.includes('..')) return erro(400, 'Nome de arquivo inválido.');
    const acharArquivo = (i) => i.projetos.find((p) => p.id === id)?.arquivos.find((a) => a.nome === nome);

    if (metodo === 'GET') {
      const arquivo = acharArquivo(await lerIndice(kv, indiceDe(id)));
      if (!arquivo) return erro(404, 'Arquivo não encontrado.');
      const headers = { ...cabecalhos(request), ETag: `"${arquivo.sha}"`, 'Content-Type': arquivo.tipo };
      const conhecidos = (request.headers.get('If-None-Match') || '')
        .split(',').map((s) => s.trim().replace(/^W\//, '').replaceAll('"', ''));
      if (conhecidos.includes(arquivo.sha)) return new Response(null, { status: 304, headers });
      const bytes = await kv.get(chaveBytes(id, nome, arquivo.sha), 'stream');
      if (!bytes) return erro(503, 'Arquivo ainda propagando; tente de novo.');
      return new Response(bytes, { headers });
    }

    if (metodo === 'PUT') {
      const bytes = await lerCorpo(request, LIMITE_ARQUIVO);
      if (!bytes) return erro(413, 'Arquivo grande demais (máx. 24 MB).');
      const sha = await sha256Hex(bytes);
      const tipo = (request.headers.get('Content-Type') || 'application/octet-stream').slice(0, 100);
      // Primeiro os bytes, depois o índice.
      await comRetentativa(() => kv.put(chaveBytes(id, nome, sha), bytes));
      let anterior;
      const indice = await alterarIndice(kv, id, (i, agora) => {
        const projeto = projetoDe(i, id, agora);
        const novo = { nome, tamanho: bytes.byteLength, tipo, em: agora, sha };
        const pos = projeto.arquivos.findIndex((a) => a.nome === nome);
        anterior = projeto.arquivos[pos]?.sha;
        if (pos < 0) projeto.arquivos.push(novo);
        else projeto.arquivos[pos] = novo;
        projeto.em = agora;
      });
      if (anterior && anterior !== sha) await apagarBytes(kv, chaveBytes(id, nome, anterior));
      return json({ ok: true, v: indice.v, sha });
    }

    if (metodo === 'DELETE') {
      let sha;
      const indice = await alterarIndice(kv, id, (i, agora) => {
        const arquivo = acharArquivo(i);
        if (!arquivo) return false;
        sha = arquivo.sha;
        const projeto = projetoDe(i, id, agora);
        projeto.arquivos = projeto.arquivos.filter((a) => a !== arquivo);
        projeto.em = agora;
      });
      if (!indice) return erro(404, 'Arquivo não encontrado.');
      await apagarBytes(kv, chaveBytes(id, nome, sha));
      return json({ ok: true, v: indice.v });
    }

    return erro(404, 'Rota inexistente.');
  }

  return {
    async fetch(request, env) {
      try {
        return await atender(request, env);
      } catch (e) {
        const ocupado = String(e?.message).includes('429');
        return new Response(JSON.stringify({ erro: ocupado ? 'Muitas gravações; tente de novo.' : 'Erro interno.' }), {
          status: ocupado ? 429 : 500,
          headers: { 'Content-Type': 'application/json; charset=utf-8', ...cabecalhos(request) },
        });
      }
    },
  };
}

export default criarWorker();
