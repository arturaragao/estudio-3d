# Estúdio 3D: guia para o Claude

Repositório público: só código e modelos desenhados. Scans, vídeos, nomes e endereços nunca entram aqui.
Histórico e decisões: `HISTORICO.md`. Toda publicação sobe a versão em todos os arquivos que a citam. Testes: `node --test`.

## Móveis fiéis (Claude 3D Builds)
- Modelar a partir de foto e medida, sem inventar o que não aparece; exportar STL por peça e converter para `assets/moveis/<nome>.glb` (metros, Y para cima, frente +Z, pivô no centro da base, material com o nome da cor em hexadecimal).
- Registrar em `REAL_MODELS` e `FURNITURE_CATALOG` (`src/geometry.js`), com `fallback` genérico e `tint` (cor que o usuário pode trocar); depois trocar o `kind` em `src/plan-presets.js`.
- Conferir com o navegador sem janela antes de publicar.
