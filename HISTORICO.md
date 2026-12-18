# Histórico do Estúdio 3D (decisões técnicas)

Resumo para retomar o projeto em outra conversa ou computador. Contexto pessoal fica na memória privada (repo `memoria`, `areas/mapeamento-3d.md`).

## v0.3.0–0.3.2 (18/12/2026)
- Planta de vários cômodos: `src/floorplan.js` (funções puras e testadas), `src/plan-builder.js` (Three.js), `src/plan-presets.js` (esboço "Apto 2 quartos", medidas estimadas).
- Convenção: x para o Leste, z para o Sul; cômodo = retângulo {x, z, w, d}; cada cômodo desenha as próprias paredes para dentro (meia espessura), então a cor é por cômodo e parede dividida não se duplica.
- Aberturas (porta, janela, vão, porta de vidro) pelo ponto central sobre a linha da parede; valem para os dois cômodos que dividem a parede. Vão com altura menor que o pé-direito ganha verga.
- Peças fixas (marcenaria, eletros) como blocos simples na planta; móveis do esboço entram como móveis editáveis (status Manter).
- Projeto salvo (`estudio-3d/v1`) agora leva `plan`; desfazer reconstrói a planta.
- Link direto: `?planta=apto-2q&camera=top|orbit|walk`.
- Conferência visual: o navegador da nuvem do Claude não tem WebGL2; conferir pelo PC (Edge headless com `--enable-unsafe-swiftshader --screenshot --dump-dom`).
- Regra: repo público só com código; scans, vídeos e nomes/endereços reais nunca entram aqui.

## v0.4.0 (18/12/2026)
- Preset `apto-2q` refeito pela planta de aprovação: coordenadas no eixo das paredes (wallT 0,12), cotas úteis da planta, esquadrias da tabela (P01 60×210, P03 70×210, P04 80×210, J01 50×50/180, J02 60×60/170, J03 120×100/130, J04 120×120/110, J05 150×120/110, PJ2 150×230), pé-direito 2,70 m e bancada 2,03 m medidos no local. Cotas que não fecharam ficam em `PLAN_PENDING`.
- Porta com `into` decide para qual cômodo a folha abre.
- Aba Planta: seleção por toque (raycast no piso), arraste com captura do ponteiro antes do OrbitControls (listener em captura + stopImmediatePropagation), alças nas 4 paredes, `snapRect` (5 cm + paredes vizinhas a 12 cm), `setRoomRect` (aberturas exclusivas e peças fixas acompanham; móveis acompanham via `moveFurnitureInRect`). Medidas na interface são úteis (eixo − espessura).
- Parâmetros de URL: `planta`, `aba`, `camera`, `comodo`.

## Próximos passos
1. Ajustar o esboço com as medidas de trena.
2. Notebook Colab: vídeo 360 (.insv exportado em equirretangular) → quadros nítidos → alinhamento → Gaussian splat `.spz` na escala da trena, aberto por cima da planta.
3. Malha do scan, móvel a partir de foto (TRELLIS.2/Hunyuan3D em Spaces grátis), render com traçado de raios, catálogo de decoração.
