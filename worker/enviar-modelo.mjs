#!/usr/bin/env node
// Envia o pacote do modelo fiel (modelo.json + modelo-*.bin) para um projeto da conta, guardando a versão anterior.
//   node worker/enviar-modelo.mjs conferir <pasta>        só confere, sem internet
//   node worker/enviar-modelo.mjs enviar <pasta> <id>     envia e confirma no servidor
//   node worker/enviar-modelo.mjs voltar <id>             troca a versão atual pela anterior (rodar de novo desfaz)
// A chave é lida de ~/.estudio/chave.txt só na hora de falar com o servidor e nunca é mostrada.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LIMITE_ARQUIVO, NOME_MODELO, NOME_REFORMA, TETOS, validarModelo } from '../src/modelo-pacote.js';

export const NOME_ANTERIOR = 'modelo-anterior.json';
const URL_PADRAO = 'https://estudio-api.artur123452010.workers.dev';
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const mb = (b) => `${(b / 1048576).toFixed(1)} MB`;

/** Lê a pasta e confere nomes, tamanhos e somas. Devolve { texto, modelo, arquivos: [{ nome, sha, bytes }] }. */
export function conferirPasta(pasta) {
  const texto = readFileSync(join(pasta, NOME_MODELO), 'utf8');
  const modelo = validarModelo(texto);
  if (Buffer.byteLength(texto) > LIMITE_ARQUIVO) throw new Error(`${NOME_MODELO} passa de ${mb(LIMITE_ARQUIVO)}`);
  let total = Buffer.byteLength(texto);
  const arquivos = modelo.arquivos.map(({ nome, sha, tamanho }) => {
    const bytes = readFileSync(join(pasta, nome));
    if (bytes.length !== tamanho || createHash('sha256').update(bytes).digest('hex') !== sha) throw new Error(`${nome} não confere com o ${NOME_MODELO}`);
    total += bytes.length;
    return { nome, sha, bytes };
  });
  if (total > TETOS.pacote) throw new Error(`Pacote com ${mb(total)}; o combinado é até ${mb(TETOS.pacote)}`);
  return { texto, modelo, arquivos, total };
}

export function criarEnvio({ id, chave, base = URL_PADRAO, buscar = fetch, esperas = [0, 5000, 15000, 30000, 30000], log = console.log }) {
  // Validada antes para o fetch nunca citar a chave numa mensagem de erro.
  if (!/^[\x21-\x7e]+$/.test(chave || '')) throw new Error('Chave vazia ou com caractere inválido.');
  const projeto = `/projetos/${encodeURIComponent(id)}`;
  const doArquivo = (nome) => `${projeto}/arquivos/${encodeURIComponent(nome)}`;

  async function api(metodo, caminho, corpo, tipo) {
    for (let i = 1; ; i++) {
      let r = null;
      try {
        r = await buscar(base.replace(/\/+$/, '') + caminho, {
          method: metodo, body: corpo, redirect: 'error', headers: { 'X-Chave-Estudio': chave, ...(tipo && { 'Content-Type': tipo }) },
        });
      } catch (e) {
        if (i >= 3) throw new Error(`${metodo} ${caminho}: falha de rede (${e.cause?.code || e.name})`);
      }
      if (r?.ok) return r;
      if (r && (i >= 3 || (r.status !== 429 && r.status < 500))) throw new Error(`${metodo} ${caminho}: HTTP ${r.status}`);
      await dormir(esperas.length > 1 ? 1500 * i : 0);
    }
  }
  const projetos = async () => (await (await api('GET', '/projetos')).json()).projetos;
  async function listar() {
    const p = (await projetos()).find((x) => x.id === id);
    if (!p) throw new Error(`O projeto "${id}" não existe na conta`);
    return new Map(p.arquivos.map((a) => [a.nome, a.sha]));
  }
  /** O servidor pode levar um tempo para mostrar a última gravação. */
  async function confirmar(esperados) {
    let faltam = [];
    for (const e of esperas) {
      await dormir(e);
      const tem = await listar();
      faltam = esperados.filter(([n, sha]) => tem.get(n) !== sha).map(([n]) => n);
      if (!faltam.length) return;
    }
    throw new Error(`O servidor não confirmou: ${faltam.join(', ')}`);
  }
  /**
   * O índice da conta é um só e não tem transação: uma gravação de outro aparelho no mesmo instante pode sumir com entradas.
   * E sem a entrada o servidor não devolve mais o arquivo. Por isso guarda tudo antes, compara depois e regrava só o que faltou.
   */
  async function comGuarda(acao) {
    const antes = await projetos();
    if (!antes.some((p) => p.id === id)) throw new Error(`O projeto "${id}" não existe na conta`);
    const copias = new Map();
    for (const p of antes) {
      for (const a of p.arquivos) {
        const r = await api('GET', `/projetos/${encodeURIComponent(p.id)}/arquivos/${encodeURIComponent(a.nome)}`);
        copias.set(`${p.id}/${a.nome}`, { bytes: Buffer.from(await r.arrayBuffer()), tipo: a.tipo || 'application/octet-stream' });
      }
    }
    log(`cópia de segurança na memória: ${copias.size} arquivos`);
    const apagados = new Set(); // o que este envio tirou de propósito
    let erro = null;
    try { await acao(apagados); } catch (e) { erro = e; }
    const sumidos = async () => {
      let faltam = [];
      for (const e of esperas) {
        await dormir(e);
        const agora = new Map((await projetos()).map((p) => [p.id, new Set(p.arquivos.map((a) => a.nome))]));
        faltam = antes.flatMap((p) => [
          ...(agora.has(p.id) ? [] : [{ p }]),
          ...p.arquivos.filter((a) => !agora.get(p.id)?.has(a.nome) && !(p.id === id && apagados.has(a.nome))).map((a) => ({ p, a })),
        ]);
        if (!faltam.length) break;
      }
      return faltam;
    };
    const faltam = await sumidos();
    for (const { p, a } of faltam) {
      const caminho = `/projetos/${encodeURIComponent(p.id)}`;
      if (!a) {
        log(`AVISO: o projeto ${p.id} sumiu do índice; recriando`);
        await api('PUT', caminho, JSON.stringify({ nome: p.nome, tipo: p.tipo }), 'application/json');
        continue;
      }
      log(`AVISO: ${p.id}/${a.nome} sumiu do índice; regravando`);
      const c = copias.get(`${p.id}/${a.nome}`);
      await api('PUT', `${caminho}/arquivos/${encodeURIComponent(a.nome)}`, c.bytes, c.tipo);
    }
    if (faltam.length) {
      const ainda = await sumidos();
      if (ainda.length) throw new Error(`Continua faltando no índice: ${ainda.map(({ p, a }) => `${p.id}${a ? `/${a.nome}` : ''}`).join(', ')}. Rode de novo antes de mexer na conta`);
    }
    if (erro) throw erro;
    log('conferido: nada do que existia antes sumiu');
  }
  const shaDe = (t) => createHash('sha256').update(t).digest('hex');
  const lerTexto = async (nome) => (await api('GET', doArquivo(nome))).text();
  const subir = (nome, corpo, tipo) => api('PUT', doArquivo(nome), corpo, tipo);

  return {
    enviar: (pacote) => comGuarda(async (apagados) => {
      const tem = await listar();
      for (const a of pacote.arquivos) {
        if (tem.get(a.nome) === a.sha) { log(`já está lá: ${a.nome}`); continue; }
        await subir(a.nome, a.bytes, 'application/octet-stream');
        log(`enviado: ${a.nome} (${mb(a.bytes.length)})`);
      }
      // O índice só troca depois que os arquivos dele estão confirmados: quem abrir no meio vê a versão antiga inteira.
      await confirmar(pacote.arquivos.map((a) => [a.nome, a.sha]));
      const sha = shaDe(pacote.texto);
      let anterior = null;
      if (tem.get(NOME_MODELO) === sha) log('o índice já é este; nada a trocar');
      else {
        if (tem.has(NOME_MODELO)) {
          anterior = await lerTexto(NOME_MODELO);
          await subir(NOME_ANTERIOR, anterior, 'application/json');
          await confirmar([[NOME_ANTERIOR, shaDe(anterior)]]);
        }
        await subir(NOME_MODELO, pacote.texto, 'application/json');
        await confirmar([[NOME_MODELO, sha]]);
      }
      if (anterior) { // sai o que não serve nem à versão atual, nem à anterior, nem à casa de reforma
        const reforma = tem.has(NOME_REFORMA) ? JSON.parse(await lerTexto(NOME_REFORMA)).arquivos : [];
        const usados = new Set([...pacote.modelo.arquivos, ...validarModelo(anterior).arquivos, ...reforma].map((a) => a.nome));
        for (const nome of tem.keys()) {
          if (!/^modelo-.+\.bin$/.test(nome) || usados.has(nome)) continue;
          apagados.add(nome);
          await api('DELETE', doArquivo(nome));
          log(`versão mais antiga apagada: ${nome}`);
        }
      }
      log(`OK: modelo no projeto ${id} (${mb(pacote.total)}).`);
    }),
    voltar: () => comGuarda(async () => {
      const tem = await listar();
      if (!tem.has(NOME_ANTERIOR)) throw new Error('Não há versão anterior guardada');
      const anterior = await lerTexto(NOME_ANTERIOR);
      const atual = await lerTexto(NOME_MODELO);
      const falta = validarModelo(anterior).arquivos.find((a) => tem.get(a.nome) !== a.sha);
      if (falta) throw new Error(`A versão anterior está incompleta (${falta.nome}); nada foi trocado`);
      await subir(NOME_MODELO, anterior, 'application/json');
      await subir(NOME_ANTERIOR, atual, 'application/json');
      await confirmar([[NOME_MODELO, shaDe(anterior)], [NOME_ANTERIOR, shaDe(atual)]]);
      log(`OK: voltou à versão anterior no projeto ${id}. Rodar de novo desfaz.`);
    }),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [acao, a, b] = process.argv.slice(2);
  try {
    const pasta = acao === 'voltar' ? null : a;
    const id = acao === 'voltar' ? a : b;
    if (!['conferir', 'enviar', 'voltar'].includes(acao) || !a || (acao === 'enviar' && !b)) throw new Error('Uso: conferir <pasta> | enviar <pasta> <id> | voltar <id>');
    const pacote = pasta && conferirPasta(pasta);
    if (pacote) console.log(`pacote certo: ${pacote.arquivos.length + 1} arquivos, ${mb(pacote.total)}, ${pacote.modelo.itens.length} itens com ficha`);
    if (acao !== 'conferir') {
      let chave;
      try { chave = readFileSync(join(homedir(), '.estudio', 'chave.txt'), 'utf8').trim(); } catch { throw new Error('Não consegui ler ~/.estudio/chave.txt'); }
      const envio = criarEnvio({ id, chave, base: process.env.ESTUDIO_API || URL_PADRAO });
      await (acao === 'enviar' ? envio.enviar(pacote) : envio.voltar());
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
