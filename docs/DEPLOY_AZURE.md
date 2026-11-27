# Despliegue de Deep Dive en Azure App Service

Esta guía explica, paso a paso, cómo publicar Deep Dive (Next.js 15) en
**Azure App Service** usando GitHub Actions. Hay dos modos:

| Modo | Qué se despliega | Secretos mínimos |
| --- | --- | --- |
| `node` (por defecto) | Web App Linux con runtime **Node 20** + zip del build *standalone* | `AZURE_WEBAPP_NAME`, `AZURE_WEBAPP_PUBLISH_PROFILE` |
| `container` | **Web App for Containers** con la imagen del `Dockerfile` (publicada en Azure Container Registry) | los anteriores + `ACR_LOGIN_SERVER`, `ACR_USERNAME`, `ACR_PASSWORD` |

Archivos relacionados:

- `next.config.ts` → `output: 'standalone'` (genera `.next/standalone/server.js`).
- `Dockerfile` → build multi-etapa (Node 20 + pnpm) y runtime mínimo.
- `.dockerignore`
- `.github/workflows/azure-app-service.yml`
- `lib/learn/progress/migration.sql` → tablas de progreso (medallas, cupones, rachas).

---

## 1. Requisitos previos

1. Una suscripción de Azure y la CLI instalada (`az login`).
2. Una base de datos **PostgreSQL** (recomendado: *Azure Database for PostgreSQL – Flexible Server*).
3. Un repositorio en GitHub con este código.

## 2. Crear los recursos en Azure

```bash
# Variables (cámbialas a tu gusto)
RG=deep-dive-rg
LOC=westeurope
PLAN=deep-dive-plan
APP=deep-dive-app            # debe ser único en *.azurewebsites.net

az group create -n $RG -l $LOC

# Plan Linux. B1 o superior: el plan Free (F1) NO permite "Always On".
az appservice plan create -g $RG -n $PLAN --is-linux --sku B1
```

### Opción A – Runtime Node (modo `node`)

```bash
az webapp create -g $RG -p $PLAN -n $APP --runtime "NODE:20-lts"
# El zip contiene server.js en la raíz:
az webapp config set -g $RG -n $APP --startup-file "node server.js"
```

### Opción B – Contenedor (modo `container`)

```bash
ACR=deepdiveacr$RANDOM
az acr create -g $RG -n $ACR --sku Basic --admin-enabled true
az webapp create -g $RG -p $PLAN -n $APP \
  --deployment-container-image-name $ACR.azurecr.io/deep-dive:latest
az webapp config container set -g $RG -n $APP \
  --docker-registry-server-url https://$ACR.azurecr.io \
  --docker-registry-server-user $(az acr credential show -n $ACR --query username -o tsv) \
  --docker-registry-server-password $(az acr credential show -n $ACR --query "passwords[0].value" -o tsv)
# La imagen escucha en el puerto 3000:
az webapp config appsettings set -g $RG -n $APP --settings WEBSITES_PORT=3000
```

## 3. Ajustes obligatorios para los duelos en vivo (SSE)

Los duelos (`/duel`) usan **Server-Sent Events** (conexiones HTTP largas) y
guardan las salas **en memoria**. Por eso:

```bash
# 1) Always On: evita que la app se duerma y corte las conexiones SSE.
az webapp config set -g $RG -n $APP --always-on true

# 2) ARR affinity (sesión pegajosa): el jugador vuelve siempre a la misma instancia.
az webapp update -g $RG -n $APP --client-affinity-enabled true

# 3) Web sockets (no los usamos hoy, pero conviene activarlos si migras a WebSockets).
az webapp config set -g $RG -n $APP --web-sockets-enabled true
```

> ⚠️ **Varias instancias (scale-out):** las salas viven en la memoria de un
> proceso. Con ARR affinity ambos jugadores deben caer en la misma instancia, lo
> cual **no está garantizado** si son dos navegadores distintos. Para más de una
> instancia sustituye `MemoryDuelStore`
> (`app/(learn)/api/duel/_lib/store.ts`) por una implementación basada en
> **Azure Web PubSub**, **Azure SignalR Service** o **Redis** (Azure Cache for
> Redis: un hash por sala + canal pub/sub `duel:<código>`). La interfaz
> `DuelStore` ya está separada para que el cambio sea local. Mientras tanto,
> mantén el plan en **1 instancia**.

## 4. Variables de entorno (App Settings)

> **Importante (runtime Node):** en *Configuración → Variables de entorno* añade
> `SCM_DO_BUILD_DURING_DEPLOYMENT=false` y `ENABLE_ORYX_BUILD=false`. El paquete
> ya llega compilado con sus dependencias; si Azure (Oryx) lo recompila, reemplaza
> `node_modules` y la app falla con `Cannot find module 'styled-jsx/package.json'`.

Configúralas en *Portal → App Service → Configuración → Variables de entorno*
o con la CLI:

```bash
az webapp config appsettings set -g $RG -n $APP --settings \
  YOUTUBE_API_KEY="<tu clave de YouTube Data API v3>" \
  GOOGLE_GENERATIVE_AI_API_KEY="<tu clave gratuita de Gemini>" \
  LEARN_DATA_DIR=/home/data \
  WEBSITES_ENABLE_APP_SERVICE_STORAGE=true
```

| Variable | Obligatoria | Para qué sirve |
| --- | --- | --- |
| `YOUTUBE_API_KEY` | Sí | Búsqueda y curación de vídeos (YouTube Data API v3). Sin ella se muestra una lección de ejemplo. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | No | Clave gratuita de Gemini (aistudio.google.com/apikey). Mejora la elección de videos y escribe las preguntas con IA. `DEEPDIVE_MODEL` cambia el modelo (por defecto `gemini-3.8-flash`). |
| `POSTGRES_URL` | No | Tablas de progreso `LearnProgress` / `LearnAttempt`. Sin ella el progreso se guarda en un archivo JSON (usa `LEARN_DATA_DIR=/home/data`). |
| `LEARN_DATA_DIR` | No | Carpeta del almacén JSON de respaldo. En App Service usa `/home/data` (persistente). |
| `LEARN_PROGRESS_STORE` | No | `file` fuerza el almacén JSON aunque exista `POSTGRES_URL`. |
| `WEBSITES_PORT` | Solo contenedor | Puerto interno de la imagen (`3000`). |
| `WEBSITES_ENABLE_APP_SERVICE_STORAGE` | No | `true` monta `/home` persistente dentro del contenedor. |

> Nunca subas valores reales al repositorio. `.env.local` está en `.gitignore`.

## 5. Base de datos y migraciones

El `Dockerfile` y el workflow **solo compilan** (`next build`); no migran.
Ejecuta las migraciones una vez (y tras cada cambio de esquema) desde tu equipo
o desde un job manual:

```bash
# Tablas de Deep Dive (progreso, medallas, cupones)
psql "postgres://..." -f lib/learn/progress/migration.sql
```

El script SQL es idempotente (`CREATE TABLE IF NOT EXISTS`). Si la tabla
`LearnProgress` no existe, la app no se cae: avisa en el log y usa el almacén
JSON en `LEARN_DATA_DIR`.

En *Azure Database for PostgreSQL* recuerda permitir el acceso desde los
servicios de Azure (Networking → *Allow public access from any Azure service*)
o usar integración con VNet.

## 6. Secretos de GitHub Actions

En GitHub: *Settings → Secrets and variables → Actions*.

1. Descarga el perfil de publicación:
   *Portal → App Service → Información general → Descargar perfil de publicación*
   (si está deshabilitado, activa *Configuración → General → SCM Basic Auth*).
2. Crea los secretos:

| Secreto | Valor |
| --- | --- |
| `AZURE_WEBAPP_NAME` | Nombre de la Web App (p. ej. `deep-dive-app`) |
| `AZURE_WEBAPP_PUBLISH_PROFILE` | Contenido XML completo del perfil de publicación |
| `ACR_LOGIN_SERVER` | *(solo contenedor)* `miacr.azurecr.io` |
| `ACR_USERNAME` / `ACR_PASSWORD` | *(solo contenedor)* credenciales de admin del ACR |

3. (Opcional) Crea la **variable** de repositorio `DEPLOY_MODE` con `node` o
   `container`. Sin ella se usa `node`.
4. El workflow usa el *environment* `production`: puedes añadir aprobaciones
   manuales en *Settings → Environments*.

## 7. Desplegar

- Cada `push` a `main` despliega automáticamente.
- También puedes lanzarlo a mano: *Actions → Deploy to Azure App Service →
  Run workflow* (y elegir `node` o `container`).

Qué hace el workflow:

1. `pnpm install --frozen-lockfile`
2. `next build` con `output: 'standalone'`
3. **Modo node:** copia `public/` y `.next/static/` dentro de
   `.next/standalone/`, lo comprime y lo publica con `azure/webapps-deploy`.
   **Modo container:** construye el `Dockerfile`, sube la imagen al ACR y
   actualiza la Web App con la nueva etiqueta (`github.sha`).

## 8. Probar en local con Docker

```bash
docker build -t deep-dive .
docker run --rm -p 3000:3000 \
  -e YOUTUBE_API_KEY=... \
  -v "$PWD/.data:/home/data" \
  deep-dive
# http://localhost:3000/deep-dive  ·  /profile  ·  /duel
```

## 9. Comprobaciones tras el despliegue

- `https://<app>.azurewebsites.net/` redirige a `/deep-dive`.
- `/profile` muestra a Valko y la cartera de cupones.
- Abre `/duel` en dos navegadores, crea una sala, comparte el código y verifica
  que ambos ven la cuenta atrás. Si las respuestas no llegan en tiempo real:
  revisa **Always On**, **ARR affinity** y que haya **una sola instancia**.
- Logs en vivo: `az webapp log tail -g $RG -n $APP`.

## 10. Problemas frecuentes

| Síntoma | Causa probable / solución |
| --- | --- |
| La app no arranca (contenedor) | Falta `WEBSITES_PORT=3000`. |
| La app no arranca (Node) | Falta el *startup command* `node server.js`. |
| Las lecciones salen como `[MOCK]` | Falta `YOUTUBE_API_KEY` o la cuota diaria se agotó. |
| Los duelos se cortan a los ~4 min | Activa Always On; el SSE manda un *ping* cada 15 s para mantener viva la conexión. |
| Un jugador no ve al otro | Hay más de una instancia o ARR affinity está desactivado (ver §3). |
| El progreso se pierde al reiniciar | No hay `POSTGRES_URL` y `LEARN_DATA_DIR` no apunta a `/home/...`. |
