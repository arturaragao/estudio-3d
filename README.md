# Estúdio 3D — Casa & Sítio

Visualizador e editor híbrido local-first para ambientes 3D (Gaussian Splat `.spz`/`.ply`, Malha `.glb` e planta/móveis em escala métrica).

- **Privacidade:** nenhum scan ou foto da casa é enviado para servidores externos. Os arquivos abrem direto do navegador (arrastar e soltar ou seletor local).
- **Compatibilidade:** roda em WebGL2 (Three.js + Spark 2.4 carregado sob demanda) no PC (inclusive RX 550) e no celular.
- **Recursos (v0.1.0):**
  - Sala de Exemplo em escala métrica real (`5,20 × 4,10 × 2,70 m`)
  - Trena 3D (distância em metros) e medição de área (`m²`)
  - Caixas de recorte 3D (`SplatEdit` SDF para esconder móveis reais)
  - Catálogo de móveis em metros + blocos paramétricos + importação `.glb` + status de reforma (*Manter / Demolir / Novo*) + detecção simples de colisão
  - Simulador solar real para Blumenau e Itajaí (SC)
