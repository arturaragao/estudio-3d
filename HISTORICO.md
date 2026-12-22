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

## v0.5.0 (19/12/2026)
- `src/lighting.js`: luminárias por `plan.lights` (trilho, pendente, plafon; sem sombra para ser leve) e tetos (só no passeio). Modos `LIGHT_MODES` dia/tarde/noite mexem em sol, céu, exposição e luzes internas. O sol mira o centro da planta.
- Foto realista: `three-gpu-pathtracer@0.0.23` (último compatível com three 0.175; o 0.0.24+ pede three ≥0.180) com `three-mesh-bvh@0.8.3`, importado só ao apertar o botão. Durante a foto troca o ambiente PMREM por `GradientEquirectTexture`, esconde grade, seleção, linhas e splat; 160 passadas; PNG salvo do canvas logo após a última passada.
- Encaixe do scan: `setSplatTransform` (x, y, z, giro, escala) salvo no projeto (`splat`); escala pela trena = escala × real/medido; malha "Transparente" (paredes a 22 %) para ver o scan por baixo; a trena tenta medir em cima do splat.
- `colab/video-para-splat.ipynb` v1 (não rodado ainda): quadros nítidos → 8 vistas por quadro 360 → pycolmap sequencial → gsplat `simple_trainer.py --save_ply` → `.ply` no Drive.
- URL: `luz=noite`, `foto=1`.

## Próximos passos
1. Ajustar o esboço com as medidas de trena.
2. Notebook Colab: vídeo 360 (.insv exportado em equirretangular) → quadros nítidos → alinhamento → Gaussian splat `.spz` na escala da trena, aberto por cima da planta.
3. Malha do scan, móvel a partir de foto (TRELLIS.2/Hunyuan3D em Spaces grátis), render com traçado de raios, catálogo de decoração.

## v0.5.1 (21/12/2026)
- Foto realista: `setScene` síncrono (o `setSceneAsync` da 0.0.23 exige `setBVHWorker` e falhava).
- Link `?luz=`: cada parâmetro tem seu próprio try; erros vão para `window.__erros` e `<pre id="debug-erros" hidden>` (a conferência por dump-dom lê); a luz é reaplicada 300 ms depois, caso a restauração do projeto recarregue a cena. Noite mais escura (ambiente 0,03).
- Kit UI v3: `vendor/kit-ui.css/js` atualizados; modo Mesa no PC (tela ≥900 px com mouse) e busca de comandos Ctrl/Cmd K (abas, câmeras, luz, foto realista). `overflow: clip` no lugar de `hidden`.

## v0.5.2 (21/12/2026)
- Conferência no notebook (Edge headless): `?luz=noite` agora marca Noite e o fundo escurece; foto realista não dá mais o erro do `setBVHWorker` (no headless a placa trava em 0 passadas, conferir num navegador de verdade).
- Kit UI v3: o trilho do `.seg` só andava no clique; um MutationObserver em `aria-pressed` o acompanha quando o código troca a opção.

## v0.6.0–0.6.1 (21/12/2026)
- Vídeo 360 da X3 (2 min, 4K) lido pelo Colab; 164 vistas comuns tiradas no notebook com OpenCV; inventário de 68 itens por cômodo feito pelo Antigravity (Helium alto).
- 18 tipos novos de móvel na fábrica (feitos pelo Antigravity, revisados): tv, painel-tv, rack, cadeira, banqueta, cama-solteiro, criado, guarda-roupa, comoda, estante, carrinho, planta, arvore-natal, quadro, espelho, tapete, cortina, ventilador; no máximo 11 malhas cada.
- Peças de parede: `elevation` (m até a base) salvo no projeto; padrão por tipo em `WALL_LIFT` (tv 1,05, quadro 1,35, espelho 0,8). Medida mínima caiu para 1 cm (tapete, quadro).
- Colisão ignora tapetes e peças em alturas diferentes (árvore sobre a mesa, TV sobre o rack).
- Preset "Apto 2 quartos": 41 móveis, plantas e decoração com posições aproximadas, todos movíveis.
- 0.6.1: ajustes de posição depois da conferência (cortinas, espelho acima do carrinho, sofá dentro da sala).

## v0.7.0 (21/12/2026)
- Primeiro móvel fiel: `sofa-capa`, modelado no Claude 3D Builds a partir das vistas do vídeo (2,20 × 0,95 × 0,90 m; dois módulos, capa, mantas com franja, quatro almofadas) e convertido sem IA para `assets/moveis/sofa-capa.glb`.
- `REAL_MODELS` (geometry.js) liga um tipo de móvel ao `.glb`; o bloco genérico aparece até carregar e fica se o arquivo falhar. A cor do móvel pinta só a parte `tint`.
- Só modelos desenhados entram em `assets/moveis`; scans continuam fora do repositório.

## v0.8.0 (21/12/2026)
- Mais três móveis fiéis do 3D Builds no apê: `rack-nicho`, `mesa-toalha` e `cadeira-concha` (medidas estimadas pelo vídeo). Cadeiras a 0,62 m do centro da mesa, como no modelo.
- `isTuckedChair` (geometry.js): cadeira encaixada sob a mesa de jantar não conta como colisão.

## v0.9.0 (21/12/2026)
- O projeto salvo no navegador guardava os blocos genéricos e escondia os móveis fiéis. `upgradeSavedFurniture` (`src/plan-presets.js`) troca os antigos ao abrir, mantendo posição, giro, cor e status mudados pela pessoa. Ao criar móvel fiel novo, incluir o antigo em `APTO_OLD_FURNITURE`.

## v0.9.0 (22/12/2026): terreno real do sítio
- `src/site-pack.js` (funções puras, testadas): lê o "pacote do sítio" (`terreno.json`: grade UTM EPSG:31982, `mdt_cm`/`mds_cm` em base64 Int16 LE em cm, -32768 = sem dado, linhas de norte para sul; `orto` com extensão; `lote`; `construcoes`; `pontos`; `planta` com origem E/N e giro). Local: x = E − centro do lote, z = −(N − centro), y = cota − cota mínima do lote. Giro da planta: horário visto de cima; se `planta.convencao` disser "anti-horário", o valor é invertido.
- `site-terrain.js`: sem pacote continua a encosta de exemplo; com pacote, malha real (até 250 × 250), foto aérea por UV da extensão (ImageBitmap com flipY), curvas de 1 m e 5 m (5 m pela cota absoluta), contorno do lote, construções extrudadas semitransparentes, pinos dos pontos e a planta assentada na cota da origem.
- Modo Sítio: "Abrir pacote do sítio" (vários arquivos de uma vez), números do lote (área, perímetro, cotas, declividade média/máxima), lista de construções, "Medir no terreno" (2 toques: no mapa, andando pelo terreno, desnível e %), platô e corte/aterro na altura real; pacote guardado no IndexedDB (`estudio3d_sitio`), "Esquecer pacote".
- Aba Planta: "Abrir planta de arquivo" (JSON no formato de PLAN_PRESETS). Cômodo com `externo: true` (garagem, varanda) só leva mureta de 1 m.
- Teste local: `?pacote=pasta/relativa&ambiente=sitio` carrega o pacote do mesmo servidor sem salvar. Dados reais nunca entram no repositório.
- Conferência no PC (Edge por CDP): corrigido nome duplicado em app.js que impedia o site de abrir (agora há teste de sintaxe de todos os módulos), vista Planta no modo Sítio, casa assentada no ponto mais alto do terreno sob ela e botões ocultos do Kit UI.

## v0.10.0 (22/12/2026): projetos salvos na conta Google
- "Entrar com Google" no topo (Google Identity Services, mesmo cliente OAuth dos outros apps; só a conta autorizada entra, conferida por hash SHA-256 com sal, sem e-mail no código). Sessão e token (com validade) no localStorage; token vencido renova sem perguntar no próximo toque, ou pelo aviso "Toque para reconectar". Sem login, tudo funciona como antes.
- `src/nuvem.js` (funções puras testadas em `tests/nuvem.test.mjs`, sem rede) fala com o servidor do Estúdio (Cloudflare Worker): lista projetos, baixa e sobe arquivos, confere `/versao`.
- Logado: o projeto do sítio (ou o último aberto) abre sozinho com `terreno.json`, `orto.jpg` e `casa.json`, pela mesma `applySiteFiles`, e fica copiado no IndexedDB para abrir sem internet. Seção "Projetos na nuvem" no Platô.
- Atualização na hora: com a aba visível, confere `/versao` a cada 20 s e ao voltar o foco; se mudou, baixa só os arquivos com sha diferente e avisa "Atualizado agora".
- Salvar na nuvem: "Editar planta da casa" abre a planta do sítio no modo Casa e cada mudança sobe como `casa.json` (3 s depois da última); abrir o pacote do aparelho (agora opção secundária) sobe os três arquivos. Servidor fora do ar: "Nuvem indisponível agora", sem quebrar o app.

## v0.10.1 (22/12/2026)
- Leituras da nuvem tentam de novo (até 6 vezes, a cada 10 s) quando o servidor responde 503 "propagando" logo após uma gravação. Envios seguem um arquivo por vez.
