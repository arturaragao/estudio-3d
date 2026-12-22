#!/usr/bin/env node
// Envia os arquivos de uma pasta para um projeto do Estúdio 3D.
// Uso: node subir.mjs <pasta> <id> [nome] [tipo]
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_PADRAO = 'https://estudio-api.artur123452010.workers.dev';
const LIMITE_ARQUIVO = 24 * 1024 * 1024;
const TIPOS = {
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ply': 'application/octet-stream',
  '.splat': 'application/octet-stream',
  '.ksplat': 'application/octet-stream',
  '.spz': 'application/octet-stream',
};
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

export async function subir({
  pasta, id, nome, tipo, chave, base = URL_PADRAO,
  buscar = fetch, esperas = [0, 5000, 15000, 30000, 30000], log = console.log,
}) {
  // Validado antes para o fetch nunca citar a chave numa mensagem de erro.
  if (!/^[\x21-\x7e]+$/.test(chave)) throw new Error('Chave vazia ou com caractere inválido.');

  async function api(metodo, caminho, corpo, contentType) {
    for (let i = 1; ; i++) {
      let resposta;
      try {
        resposta = await buscar(base.replace(/\/+$/, '') + caminho, {
          method: metodo,
          body: corpo,
          redirect: 'error',
          headers: { 'X-Chave-Estudio': chave, ...(contentType && { 'Content-Type': contentType }) },
        });
      } catch (e) {
        if (i >= 3) throw new Error(`${metodo} ${caminho}: falha de rede (${e.cause?.code || e.message})`);
      }
      if (resposta?.ok) return resposta.json();
      if (resposta && (i >= 3 || (resposta.status !== 429 && resposta.status < 500))) {
        throw new Error(`${metodo} ${caminho}: HTTP ${resposta.status}`);
      }
      await dormir(1500 * i);
    }
  }

  const nomes = readdirSync(pasta, { withFileTypes: true })
    .filter((f) => f.isFile() && Object.hasOwn(TIPOS, extname(f.name).toLowerCase()))
    .map((f) => f.name)
    .sort();
  if (!nomes.length) throw new Error('Nenhum arquivo com extensão aceita na pasta.');

  const projeto = `/projetos/${encodeURIComponent(id)}`;
  const acharProjeto = async () => (await api('GET', '/projetos')).projetos.find((p) => p.id === id);
  const antes = await acharProjeto();
  if ((nome && antes?.nome !== nome) || (tipo && antes?.tipo !== tipo)) {
    await api('PUT', projeto, JSON.stringify({ nome: nome || undefined, tipo: tipo || undefined }), 'application/json');
  }

  const esperados = new Map(); // nome -> sha
  let falhas = 0;
  for (const arquivo of nomes) {
    const bytes = readFileSync(join(pasta, arquivo));
    const sha = createHash('sha256').update(bytes).digest('hex');
    try {
      if (bytes.length > LIMITE_ARQUIVO) throw new Error('maior que 24 MB');
      if (antes?.arquivos.find((a) => a.nome === arquivo)?.sha === sha) {
        log(`igual, pulado: ${arquivo}`);
      } else {
        const caminho = `${projeto}/arquivos/${encodeURIComponent(arquivo)}`;
        await api('PUT', caminho, bytes, TIPOS[extname(arquivo).toLowerCase()]);
        log(`enviado: ${arquivo} (${bytes.length} bytes)`);
      }
      esperados.set(arquivo, sha);
    } catch (e) {
      falhas++;
      log(`FALHOU: ${arquivo}: ${e.message}`);
    }
  }

  // O KV pode levar um tempo para mostrar a última gravação.
  let faltam = [];
  for (const espera of esperas) {
    await dormir(espera);
    const depois = await acharProjeto();
    faltam = [...esperados].filter(([n, sha]) => depois?.arquivos.find((a) => a.nome === n)?.sha !== sha).map(([n]) => n);
    if (depois && !faltam.length) break;
  }
  if (faltam.length) log(`NÃO CONFERE no servidor: ${faltam.join(', ')}`);
  const ok = !falhas && !faltam.length;
  log(ok ? `OK: ${esperados.size} arquivo(s) conferido(s) no projeto ${id}.` : 'Envio incompleto.');
  return ok;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [pasta, id, nome, tipo] = process.argv.slice(2);
  try {
    if (!pasta || !id) throw new Error('Uso: node subir.mjs <pasta> <id> [nome] [tipo]');
    let chave;
    try {
      chave = readFileSync(join(homedir(), '.estudio', 'chave.txt'), 'utf8').trim();
    } catch {
      throw new Error('Não consegui ler ~/.estudio/chave.txt');
    }
    const ok = await subir({ pasta, id, nome, tipo, chave, base: process.env.ESTUDIO_API || URL_PADRAO });
    process.exitCode = ok ? 0 : 1;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
