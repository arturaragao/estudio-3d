# Estúdio 3D — Casa & Sítio

Visualizador e editor híbrido local-first para ambientes 3D (Gaussian Splat `.spz`/`.ply`, Malha `.glb` e planta/móveis em escala métrica).

- **Privacidade:** nenhum scan ou foto da casa é enviado para servidores externos. Os arquivos abrem direto do navegador (arrastar e soltar ou seletor local).
- **Compatibilidade:** roda em WebGL2 (Three.js + Spark 2.4 carregado sob demanda) no PC (inclusive RX 550) e no celular.
- **Novo na v0.23.3:** dois cliques no chão mostram a espécie da grama/forração; arraste invertido no modo caminhada.
- **v0.23.2:** abre direto no Sítio; platô fora da tela.
- **v0.21.0:** casa mobiliada dentro do modelo do terreno, para entrar e sair andando.
- **v0.20.1:** telhado de quatro águas na planta da casa.
- **v0.20.0:** telhado e teto alto na planta, fachada em 3D, botão Telhado e versões da casa.
- **v0.19.0:** interior da casa de campo, com entrada direta pelo menu do projeto e pelo modo Sítio.
- **v0.18.1:** quartos, banheiros, lavanderia e sacada do apartamento refeitos.
- **v0.18.0:** caderno do jardim: ficha de cada planta, fotos por ano, calendário de cuidados e crescimento estimado.
- **v0.17.0:** o sítio em modelo fiel na conta Google (caminhar, ficha das plantas, camadas, hora do sol) e abertura sem internet.
- **Novo na v0.16.1:** com a conta Google, o apartamento (planta, móveis, cenários, medidas e cópias) sincroniza sozinho entre celular e computador; sem internet, envia depois.
- **Novo na v0.16.0:** tela com a cena inteira e barras grafite (ferramentas à esquerda, menu do projeto, fita do sol, catálogo embaixo) e folgas ao arrastar móvel.
- **Novo na v0.15.1:** contorno quase invisível, quinas arredondadas e sombra de canto em todo o apê; TV encostada no painel; selecionar móvel, parede, piso ou cômodo pede dois cliques (ou dois toques), então arrastar só gira a vista.
- **Novo na v0.15.0:** sala e cozinha do apto conciliadas com o vídeo, cada peça separada (mover, trocar, apagar, desfazer); luz de dia e de noite com sombra suave quando a câmera para; vista de cima com paredes cortadas; projeto antigo recebe a sala nova com cópia guardada e "Voltar como estava".
- **Novo na v0.14.0:** dois cliques num móvel abrem trocar, girar, duplicar e apagar; arraste com encaixe na parede e nos vizinhos; desfazer e refazer (Ctrl+Z, Ctrl+Y); dois cliques numa parede ou piso escolhem material e cor só naquela face; planta 2D com cotas e áreas em PNG e SVG; abas visíveis no computador.
- **Novo na v0.5.0:** teto e luminárias do apê (trilhos, pendente, plafons) com luz de dia, fim de tarde e noite; foto realista por traçado de raios (three-gpu-pathtracer, sob demanda); encaixe do scan na planta (deslocar, girar, escala pela trena) e paredes transparentes por cima do scan; roteiro do Colab `colab/video-para-splat.ipynb`.
- **Novo na v0.4.0:** aba Planta; apto montado pela planta de aprovação (pé-direito 2,70 m, bancada 2,03 m, portas e janelas da tabela de esquadrias); dois toques num cômodo para selecionar, arraste para mover, puxe as bolinhas para redimensionar (encaixa em 5 cm e nas paredes vizinhas); medidas úteis, cor, piso, portas, janelas e vãos por cômodo; link `?planta=apto-2q&aba=plan&comodo=sacada`.
- **Novo na v0.3.0–0.3.1:** planta de vários cômodos (paredes, portas, janelas e vãos), esboço de um apartamento de 2 quartos com medidas editáveis, cor de parede e piso por cômodo, novo cômodo, nomes e áreas na vista de planta; link direto `?planta=apto-2q&camera=top`.
- **Recursos (v0.1.0):**
  - Sala de Exemplo em escala métrica real (`5,20 × 4,10 × 2,70 m`)
  - Trena 3D (distância em metros) e medição de área (`m²`)
  - Caixas de recorte 3D (`SplatEdit` SDF para esconder móveis reais)
  - Catálogo de móveis em metros + blocos paramétricos + importação `.glb` + status de reforma (*Manter / Demolir / Novo*) + detecção simples de colisão
  - Simulador solar real para Blumenau e Itajaí (SC)
