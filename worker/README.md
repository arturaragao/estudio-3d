# estudio-api

Cloudflare Worker que guarda os projetos do Estúdio 3D no KV.

## Rotas

Todas exigem `Authorization: Bearer <token Google>` ou `X-Chave-Estudio`, menos `/health` e `OPTIONS`.

| Rota | Resultado |
|---|---|
| `GET /health` | `{ok:true}` |
| `GET /versao` | `{v,em}`; `v` cresce a cada gravação ou exclusão |
| `GET /projetos` | `{v,projetos:[{id,nome,tipo,em,arquivos:[{nome,tamanho,tipo,em,sha}]}]}` |
| `GET /projetos/:id/arquivos/:nome` | bytes; `ETag: "<sha256>"`; aceita `If-None-Match` |
| `PUT /projetos/:id/arquivos/:nome` | corpo bruto, até 24 MB; `{ok,v,sha}` |
| `PUT /projetos/:id` | `{nome,tipo}`; cria ou renomeia |
| `DELETE /projetos/:id/arquivos/:nome` | `{ok,v}` |

O token Google pode ser access token (com escopo `email`) ou ID token.
Envie um arquivo por vez: envios simultâneos podem perder entrada no índice.

## Publicar

```
npx wrangler kv namespace create ESTUDIO_KV   # colar o id em wrangler.toml
npx wrangler deploy
npx wrangler secret put CHAVE_ESTUDIO         # 16 caracteres ou mais
```

A mesma chave fica em `~/.estudio/chave.txt` no computador que envia.

## Enviar arquivos

```
node subir.mjs <pasta> <id> [nome] [tipo]
```

Só os arquivos direto na pasta. `ESTUDIO_API` troca o endereço do servidor.

## Testar

```
node --test
```
