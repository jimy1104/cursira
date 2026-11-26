# Cursira · Deep Dive

Aprende una habilidad útil en 1 día (3 como máximo): Valko busca el **mejor video corto en inglés**, lo convierte en **preguntas dentro del video**, **juegos** y un **resumen en audio**, y te premia con **medallas** y **cupones**. También puedes retar a un amigo en un **duelo en vivo**.

- `/deep-dive` – elegir habilidad
- `/learn/<slug>` – lección: Ver → Practicar → Escuchar → Listo
- `/profile` – Valko, medallas y cupones
- `/duel` – duelo en tiempo real

## Desarrollo

```bash
pnpm install
cp .env.example .env.local   # pon tu YOUTUBE_API_KEY
pnpm dev                     # http://localhost:3000
```

Sin `YOUTUBE_API_KEY` todo funciona con una lección de ejemplo marcada `[MOCK]`.

## Despliegue

Azure App Service vía GitHub Actions: ver [docs/DEPLOY_AZURE.md](docs/DEPLOY_AZURE.md).
