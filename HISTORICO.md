# Histórico do Estúdio 3D (decisões técnicas)

Resumo para retomar o projeto em outra conversa ou computador. Contexto pessoal fica na memória privada (repo `memoria`, `areas/mapeamento-3d.md`).

## v0.23.3 (29/12/2026): seleção do chão e olhar invertido
- No modo `modelo-fiel`, `itemEm` passa a checar primeiro as plantas, depois a zona do chão sob o raio (`zonaEm`) para abrir a ficha da grama/forração quando o modelo fornece metadados, e por fim os canteiros. `_gestos` inverte o sentido de arraste horizontal/vertical no modo caminhada.

## v0.23.2 (29/12/2026): abre no Sítio, platô escondido
- Sem `ambiente`, `planta` ou `pacote` no endereço, o app abre na aba Sítio e pede o último sítio (não a praia). O platô (caixa, painel e o chip "Meus desenhos e platô") fica escondido; o código continua.

## v0.23.1 (29/12/2026): modelo sempre aberto e vista de cima por modelo
- `modelo.json` pode ter `"sempre": true`: o painel esconde "Ver o terreno simples" e o modelo fica ligado. `vistas.topo` (metros) é a altura da vista de cima; sem ela continua 150 m, como no sítio.

## v0.23.0 (29/12/2026): aba Praia
- O menu do projeto tem três abas: Apê (modo casa), Sítio e Praia. Praia e Sítio usam o mesmo modo terreno; a aba Praia abre o projeto da conta cujo id tem "praia", e a aba Sítio abre o último projeto de terreno que não é a praia. Cliques feitos pelo próprio código só trocam o modo, sem trocar de terreno. Endereço: `?ambiente=praia`. A aba marcada segue o projeto aberto (`marcarAbas`).

## v0.22.2 (24/12/2026): cortina xadrez, sofá-cama listrado e fogão a lenha
- Peças desenhadas em `src/moveis-apto.js`. Os riscos da cortina são uma segunda malha transparente: a cor do material continua sendo a do pano. No sofá a trama é branca com risco escuro, em metros (`emPlano`).

## v0.22.1 (24/12/2026): cor dos tecidos
- A trama do tecido era pintada com a cor da peça e o material multiplicava a mesma cor de novo: tudo saía mais escuro. A trama ficou neutra e a cor vem só do material, também quando a peça muda de cor no painel.

## v0.22.0 (24/12/2026): casa reformada dentro do terreno
- Arquivo opcional `reforma.json` (com um binário) no projeto do sítio: traz o exterior e os cômodos novos, a planta da reforma e a colisão. Os cômodos que já existem são montados por `montarInterior` com essa planta. Sem o arquivo, nada muda. A escolha fica no painel Terreno.
- Falha ao baixar ou validar a reforma não toca no modelo do terreno. Trocar ou reenviar descarta a anterior antes de montar.
- Dois andares: a altura só filtra os pisos da reforma; nos outros vale a recusa de degrau alto de sempre.
- "Editar planta" volta para a casa de hoje: a reforma é só para ver.
- Noite: vidros e luminárias emissivos, com 16 lâmpadas calculadas no shader (8 no celular).

## v0.21.0 (23/12/2026): casa mobiliada dentro do terreno
- O interior de `casa.json` é montado com as peças do modo Casa (`casa-dentro.js`), fundido por aparência e posto na cena do modelo fiel. É uma cópia só para ver: nada desse caminho grava projeto. Mudou o arquivo, o interior é refeito.
- O pacote do modelo pode trazer `casa` no índice e `casa: 'sem' | 'com'` nas malhas: o que some e o que só aparece com o interior. Por fora vale a casca do pacote; por dentro, a planta. Regras puras em `casa-encaixe.js`. Site antigo ignora esses campos; pacote antigo, sem eles, abre a casa à parte como na 0.19.0. A ordem entre publicar o site e enviar o pacote é livre.
- Colisão: saem as paredes cheias que o pacote marca, entram as da planta (abertas nas portas) e os móveis, com folga para portas estreitas.
- Luz: a cena é uma só. Os materiais de dentro recebem uma luz de preenchimento, fraca de dia e forte à noite. O interior só é montado perto da casa e some de longe; os móveis somem antes, mais cedo no celular.
- Empate de superfícies coplanares: o interior é empurrado para trás (polygonOffset). Puxar o pacote para a frente fazia o forro furar a telha de longe.

## v0.20.1 (23/12/2026): telhado de quatro águas
- Novo tipo em `plan.telhados`: `tipo: 'quatro-aguas'` com `aguas: {n,s,w,e}` (cada uma `{base, inclinacao}`; lado sem água vira empena) e `frontao` por lado sem água. A altura é a menor entre as águas presentes; a união com os outros telhados segue a regra de sempre (vale o mais alto). Planta sem o tipo novo não muda.

## v0.20.0 (23/12/2026): telhado, fachada e versões da casa
- Contrato da planta: `teto: 'telhado'`, `grupo`, `degraus`, `mureta`, `guarda` no cômodo; `telhados`, `claraboias`, `fachada`, `esquadria` na planta; fixo `pilar-madeira`. Geometria pura em `telhado.js` (testável no Node), malhas em `casca.js`. `teto: 'telhado'` vence `forro` só na forma do teto; o acabamento do forro continua.
- Versões da casa: `versao-<id>.json` no projeto da conta, abertas pelo mesmo modo Casa. `casa-conta.js` agora tem uma pendência e uma fila de cópias por arquivo; `casa.json` mantém as chaves da 0.19.0.
- Corrigido junto: os dados do apartamento nunca recebem a planta da casa do sítio (defeito da 0.18.1).

## v0.19.0 (23/12/2026): interior da casa de campo
- A casa do sítio (casa.json da conta) abre por "Entrar na casa": o projeto que estava aberto não é regravado nem enviado enquanto se está dentro, e volta ao sair. casa.json só sobe com a casa aberta por esse caminho. Mudança ainda não confirmada na conta fica no aparelho (`casa-conta.js`): sobe ao reabrir; se outro aparelho mudou antes, a pessoa escolhe e a outra versão fica em cópia.
- Genérico na planta: `forro` do cômodo (liso ou duas águas com caibros), materiais `lambri`, `diagonal` e `pedra`, `cor`/`grade` nas aberturas, vão com peitoril, `spawn.olhar`, fixo `pedra`.
- Móveis rústicos procedurais em `moveis-apto.js`. Os dados da casa ficam fora do repositório.
## v0.18.1 (23/12/2026): quartos, banheiros, lavanderia e sacada
- Migração só troca peça intocada, mantendo os ids; peça que a pessoa mexeu fica, com cópia de segurança antes.
- Motor: móveis carregados em lote, cores lisas fundidas numa malha, e peça de parede some só com a parede das costas dela.

## v0.18.0 (23/12/2026): caderno do jardim
- `src/jardim-*.js`: registros só acrescentados; cada aparelho grava o próprio `jd-<aparelho>.json` e juntar é união. Edição simultânea mostra as duas.
- Foto e anotação só contam como guardadas quando a listagem da conta as mostra; antes disso nunca saem do aparelho.
- O Worker tem índice próprio para projetos `jardim-*` (`indice-jardim`), para foto nunca derrubar entrada do sítio ou do apê.
- Dado sem fonte sai "a confirmar"; catálogo é de espécies em geral, nada do sítio fica no repositório.

## v0.16.1 (23/12/2026): apartamento salvo na conta
- `src/sincronia.js`: projeto, ajustes (encaixe do scan, custo do m²) e cópias vão para o projeto `estudio-estado` no mesmo servidor, sem mudar o Worker.
- O Worker não tem gravação condicional: cada aparelho grava só o próprio `ap-<aparelho>.json`, com vetor de versão; cópias são `copia-<quando>-<hash>.json` (a conta guarda as 10 mais novas; o aparelho baixa 3 sozinho e o resto a pedido). Ninguém sobrescreve ninguém; mudança nos dois lados pergunta e guarda a outra em cópia.
- Formato novo do arquivo: subir `versao`; o Estúdio antigo então não aplica nem grava.
- Testes: `tests/sincronia.test.mjs` usa o Worker de verdade com KV em memória.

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

## v0.15.2 (23/12/2026)
- 39 móveis em `.glb` (`assets/moveis`, `REAL_MODELS`), com contorno sutil: suíte, quarto, sacada, cozinha, banheiros, sala, decoração e 6 peças externas; itens no catálogo.
- Peças suspensas na altura certa; espelhos e vidros em tom claro.
- Na 0.16.0: sala e cozinha do apê seguem com o desenho da 0.15.1 onde ficou melhor (`PECAS_APROVADAS`, pelo nome de fábrica); o `.glb` continua no catálogo. Categorias "Banho e lavanderia" e "Área externa".

## v0.15.1 (23/12/2026)
- Contorno (`src/malhas.js`): sem cor própria, só escurece o que está embaixo (mistura `ZeroFactor`/`OneMinusSrcAlpha`), some com a distância e não existe em material macio (rugosidade ≥ 0,86).
- `src/luz-suave.js` (serve para qualquer cena, inclusive a casa do sítio): desenha numa tela intermediária e escurece cantos e vãos pela profundidade, puxando para o quente. Nível 2 no PC, 1 no celular, cai sozinho se a placa ficar lenta (`src/ritmo.js`). `solSuave` põe a borda macia no sol; o mapa de sombra virou `PCFShadowMap`, que aceita `radius`.
- `src/refino.js`: com a câmera parada, metade do sol entra só pelas janelas (parede faz sombra) e a luz sem sombra quase some. Mostra o resultado pela mesma tela da luz suave.
- Quinas: `RoundedBoxGeometry` nos móveis, portas, rodapés e bancadas. Ela guarda `parameters` 1×1×1: medida real em `userData.medidas`.
- Seleção com dois cliques (`src/toque.js`) para móvel, parede, piso e cômodo; um clique fora solta; só o móvel já selecionado arrasta.
- `encostarTv` em `atualizarProjeto`: só a TV (e a cor do painel) exatamente como saíram na 0.15.0.

## v0.15.0 (22/12/2026)
- Sala e cozinha do apto pelas medidas do vídeo; marcenaria e eletros deixaram de ser peças fixas e viraram móveis (`src/moveis-apto.js`). Medidas pendentes de trena em `PLAN_PENDING`.
- Visual: `src/refino.js` soma passadas com a câmera parada (sol, céu e uma lâmpada por vez); em movimento, luz simples. `src/malhas.js` funde por material e desenha o contorno; `src/arestas.js` tira o risco das emendas. Extrusão sem chanfro perde as tampas no three 0.175: usar chanfro de tamanho zero.
- `giroSol: 158` na planta: azimute para onde aponta o alto do desenho.
- Projeto antigo (`atualizarProjeto`): só troca o que está como saiu de fábrica (`src/apto-antigo.js`). Paredes ou aberturas da sala mexidas, ou lista curta demais para saber o que foi apagado: nada muda e a aba Explorar oferece (`salaPendente`). Sempre com cópia antes (`src/copias.js`, uma chave por cópia); sem cópia, não atualiza.
- Mesa e cadeiras são um conjunto: mexeu em uma, ficam todas onde a pessoa pôs.
- Controles de scan (Splat, Malha) só aparecem com scan carregado.

## v0.14.1 (22/12/2026)
- Selo de versão no canto e folha "O que há de novo" (`src/novidades.js` lê `version.json` e `novidades.json`). A cada versão, atualizar `novidades.json`: o teste cobra.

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

## v0.11.0 (22/12/2026)
## Andares e cenários de ampliação (ramo cenarios)

- **Dois andares:** cômodo aceita `andar` (0 térreo, 1 superior) e `escada: true`; planta aceita `laje` (padrão 0,12 m); abertura, luz e peça fixa aceitam `andar`. O superior sobe para pé-direito + laje, com piso na espessura da laje; paredes, aberturas, vizinhança, sobreposição e encaixe só entre cômodos do mesmo andar. Escada reta simples (espelho ~18 cm, piso até 28 cm) ocupa o retângulo do cômodo. Luzes e tetos por andar.
- **Cenários:** `cenarios: [{id, nome, descricao, adiciona, remove, altera}]` sobre a planta atual (`src/scenarios.js`, funções puras: applyScenario, planParaVista, compararCenario, contarComodos).
- **Aba Planta:** seletor Térreo / Superior / Os dois (só aparece se houver andar de cima), seletor de cenário ("Atual" + cada um), "mostrar diferença" (removidos em vermelho translúcido) e cartão de comparação: área por andar, m² novos, quartos/suítes/banheiros pelos nomes e custo = m² novos × valor por m² editável (padrão R$ 3.000, guardado no aparelho), com aviso de estimativa grosseira e de engenheiro para segundo andar. Cômodos novos ou alterados ganham piso verde-claro. Tela em `src/cenarios-ui.js`.
- **Planta guardada continua a base:** o cenário e o andar só mudam o que a tela mostra; trocar cor de parede/piso vale para a base. `sanitizePlan` preserva andar, laje, escada e cenários, então tudo sobe junto no casa.json do sítio.
- **Modo Sítio:** a casa do pacote segue o andar e o cenário escolhidos (reaplica ao voltar ao Sítio).
- Testes novos em `tests/cenarios.test.mjs` (planta inventada).

## Paisagismo do Modo Sítio (ramo `paisagismo`, sem número de versão)
- Visual: contorno do lote fino, tracejado e claro (botão para esconder no painel Paisagismo); foto com leve ajuste de saturação (1,12) e contraste (1,06) no shader; cúpula de céu em degradê, névoa de distância (o motor aplica `fog` da cena só no Modo Sítio) e a borda da grade some em degradê na cor do horizonte; curvas de nível mais suaves sobre a foto; marcadores de ponto menores. Sombras do sol: mapa 2048 no sítio, sol mais longe conforme o tamanho do terreno (sombra cobre tudo).
- Camadas (`src/site-layers.js`, puro e testado): áreas (grama, brita, terra, água, horta, calçada), linhas (cerca, muro, caminho, estrada) e objetos (árvore, arbusto, palmeira, portão, poste, caixa-d'água), em UTM. Validação que descarta item ruim e dá id único; edição imutável com desfazer/refazer; espécies padrão do litoral de SC (pitangueira, jabuticabeira, araçá, goiabeira, aroeira-vermelha, ipê-amarelo, palmito-juçara, limoeiro, laranjeira, bananeira, grama-amendoim como área), editáveis e salvas no próprio arquivo; objeto sem medida usa a da espécie.
- Desenho (`src/site-paisagem.js`): áreas com textura procedural assentadas no relevo (opacidade ajustável), caminhos/estradas como faixas, muro como parede, cerca com mourões e fios; árvores low-poly (tronco + copa em camadas) em InstancedMesh com cor por espécie; portão, poste e caixa-d'água simples.
- Edição (`src/site-editor.js`, monta o próprio painel em `#paisagismo`): "Editar sítio" com modos Escolher, Planta, Área, Linha e Apagar; tocar para pôr, arrastar para mover (a câmera para durante o arraste), desenhar área (fecha no primeiro ponto ou no botão) e linha; editar altura/copa/espécie/data de plantio; Ctrl+Z/Ctrl+Y, Delete, Esc.
- Sombra por estação: com uma planta escolhida, sombras de 21/12 (laranja) e 21/06 (azul) às 9h, 12h e 15h, calculadas com `computeSunPosition` para Itajaí e projetadas no relevo (marcha do raio até o chão); diz se cada sombra chega na casa (construções do pacote e caixa da planta assentada).
- Nuvem: as camadas ficam no projeto da conta como `camadas.json` (sobe 3 s depois da última edição, pela mesma fila da planta); abrir o projeto carrega sozinho; versão nova no servidor reaplica só as camadas, sem refazer o terreno; camadas feitas num pacote só do aparelho sobem ao entrar; IndexedDB guarda a cópia offline. Sem `camadas.json`, usa o campo `camadas` do terreno.json, senão nenhuma. "Exportar camadas.json" fica como cópia extra; o pacote do aparelho também aceita um `camadas.json`.
- Testes: `tests/site-layers.test.mjs` (14 casos). Não conferido na tela (sem navegador com WebGL); fumaça em Node com Three.js 0.175 real e DOM falso montou terreno, camadas, sombras e o editor (pôr, arrastar, desfazer, área, linha, apagar, espécie) sem erro.

## v0.11.1 (22/12/2026)
Primeira conferência na tela da v0.11.0 (Edge sem janela, PC e 390x844).
- `[hidden]` em `.stack` e `.conta-foto` não escondia (o `display` da classe ganhava): o editor do sítio aparecia sem "Editar sítio", com as opções de todos os modos juntas; idem "Projetos na nuvem" sem login e a foto de conta vazia.
- Seletor de andar sem marca da opção ativa (o kit só monta o trilho nos `.seg` que existem na abertura); `.seg` sem nenhuma opção ativa não marca mais a primeira.
- Andar "Superior": a câmera sobe junto com o piso (o Passeio ficava embaixo da laje e a vista de cima cortava o andar).
- Sombra por estação: rótulo não quebra mais em quatro linhas.
- Celular: barra de cima em duas linhas (o botão Desfazer cobria o "Entrar") e barra de abas inteira (a última aba ficava fora).

## v0.12.0 (22/12/2026)
Scan 3D da casa aberto da conta.
- O projeto pode ter `scan.json` (`{ "versao": 1, "nome", "arquivo", "encaixe": { x, y, z, rot, scale } }`) e o `.spz` citado (até 24 MB), nas coordenadas da planta.
- Baixa só com a planta do sítio aberta no modo Casa, guarda no IndexedDB por sha (abre sem internet) e troca sozinho quando o sha muda. Falha não insiste até o sha mudar ou a planta ser reaberta.
- Na seção do scan: "Só o scan" (padrão), "Com paredes" ou "Só a planta". Ajuste de encaixe feito na tela vale mais que o do `scan.json`.
- Spark 2.4.0 pede Three 0.180 e com o 0.175 nenhum scan aparecia (nem por arquivo); passou para o Spark 0.1.10.
- Vistas de cima (Órbita e Planta) do scan da nuvem: corte do teto e do entorno, como maquete; o Passeio mostra o scan inteiro.
- Recorte sobre scan: o Spark usa a escala do SplatEditSdf como meia medida da caixa (a opção sizes era ignorada).

## v0.13.0 (22/12/2026)
Scan da conta também nas plantas prontas.
- Projeto de tipo `planta`, com id igual ao da planta pronta (ex.: `apto-2q`), `scan.json` e o `.spz`: abre sozinho com a planta no modo Casa; sem internet, da cópia do aparelho.
- Esse projeto nunca é aberto como sítio nem recebe subidas; tocar nele em "Projetos na nuvem" abre a planta.
- O ajuste de encaixe feito na tela é guardado por planta, neste aparelho.

## v0.14.0 (22/12/2026)
Edição de móveis, acabamento por face e planta 2D.
- Clique na cena: `_pick` (studio-engine) escolhe o primeiro móvel, parede ou piso visível. Móvel abre Mobiliar (com "Trocar por", que mantém id, giro e encosto); parede ou piso abre "Acabamento".
- `src/snap.js`: encaixe na face interna da parede (15 cm), depois no vizinho (8 cm), senão grade de 5 cm. No toque só arrasta o móvel já selecionado.
- `src/surfaces.js`: `room.faces.{n,s,w,e}` e `room.floorSkin` = `{ m, c }`; texturas geradas por código com UV em metros. Sem esses campos a planta é desenhada como antes; cor ou piso do cômodo inteiro apaga a escolha por face.
- `src/planta2d.js`: SVG a 100 unidades por metro (paredes, portas com arco, janelas, símbolos, cotas, áreas); o PNG sai do próprio SVG.
- Desfazer e refazer ignoram `savedAt` ao comparar; ids repetidos de móveis (vindos do catálogo antigo) ganham sufixo.
- Passeio: sem ponto de partida dentro de um cômodo, começa no maior cômodo coberto (`walkStart`).
- O Kit UI escondia as abas no modo Mesa e deixava o aviso escondido na frente da tela; corrigido no `styles.css`.
- Sala Exemplo e scan não têm acabamento por face nem planta 2D.
- Folha fechada não recebe cliques (`.sheet:not(.on)` no styles.css); a folha "Abrir cômodo local" tinha `hidden` e nunca aparecia.

## v0.16.0 (23/12/2026): tela da proposta B
- `ui.css` por cima do kit (grafite; acento neutro na casa, verde no sítio, terracota em Paredes e Reforma por `:has()`); fontes Red Hat (OFL) em `assets/fonts`.
- Os controles só mudaram de lugar no `index.html` (mesmos IDs e `data-*`, conferidos em `tests/tela.test.mjs`). Abas novas: Pintar e Camadas. `src/ui.js` cuida de menus, Mais, recolher e tecla H.
- `src/distancias.js` (conta pura testada): folgas ao arrastar, em SVG por cima da cena, sem tocar na renderização.
- Fora desta fatia: Dividir 2D/3D, andares no topo, conversa com IA, barras próprias de plantar e chão.
- Ajuste de fidelidade: fita do sol em uma linha; catálogo com categorias, busca e miniaturas (`miniaturas.js`, cache no aparelho); ações da peça em ícones; piso métrico só ao editar planta; enquadramento no celular (`enquadrar.js`).

## v0.17.0 (23/12/2026)
- Modelo fiel do terreno: `modelo.json` (índice) + `modelo-*.bin` (gzip) no projeto da conta. Só dados: formas em inteiros com diferenças, imagens WebP, instâncias das plantas, colisão, fichas e volume de luz do céu já medido. Formato e validação em `src/modelo-pacote.js`; shaders genéricos em `src/modelo-luz.js`; cena, níveis de detalhe, caminhada e luz em `src/modelo-fiel.js`; carga, cópia no aparelho, camadas e ficha em `src/modelo-ui.js`.
- O modelo tem cena própria e usa a câmera do Estúdio; `siteGroup` (medida, platô, paisagismo) muda de cena junto. Medidas continuam pelo relevo oficial (`site-pack.js`).
- Materiais preparados com `compileAsync` já com a curva de tom e o alvo certos; sem isso o primeiro quadro travava por segundos. Reflexo e acabamento só ligam depois da carga.
- A luz é a do modelo até a pessoa mexer na hora ou no mês.
- `sw.js`: abre sem internet. Com internet tudo vem da rede, conferido (`no-cache`); cada versão tem a própria cópia, que só vale completa. Emergência: publicar `version.json` com `"sw": "desligar"` apaga as cópias e desinstala.
- A cópia do modelo no aparelho só abre com a conta que a baixou; sair fecha o modelo e a ficha; Esquecer apaga tudo.
- Tetos do pacote em `TETOS` (`src/modelo-pacote.js`).
- Envio: `worker/enviar-modelo.mjs` (conferir, enviar, voltar). O índice troca por último e a versão anterior fica guardada.
- `tests/privado.test.mjs` falha se arquivo ou coordenada de terreno real entrar no repositório.
