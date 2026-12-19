# Colab: vídeo → splat

`video-para-splat.ipynb` transforma a gravação (Insta360 X4 exportada em equirretangular, ou vídeo comum do celular) num Gaussian splat `.ply` para abrir no Estúdio 3D.

Abrir no Colab: https://colab.research.google.com/github/arturaragao/estudio-3d/blob/main/colab/video-para-splat.ipynb

Etapas: quadros nítidos → 8 vistas por quadro 360 (py360convert) → alinhamento COLMAP (pycolmap, matching sequencial) → treino `gsplat` (`simple_trainer.py --save_ply`) → `.ply` no Drive. Escala acertada no Estúdio com a medida de trena.

Versão 1: ainda não rodada de ponta a ponta. Nenhum vídeo ou scan vai para este repositório.
