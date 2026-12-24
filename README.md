# Aytencargo Store

Tienda en línea por negocio dentro de la plataforma Aytencargo. Permite ver
productos sin cuenta, crear pedidos con cuenta Aytencargo y confirmar por
WhatsApp desde el panel del negocio.

- Dominio: `https://store.aytencargo.com`
- Marketplace: `https://store.aytencargo.com/`
- Tienda pública: `https://store.aytencargo.com/:slug`
- Panel del negocio: `https://store.aytencargo.com/:slug/panel`
- Productos: viven en **Catálogo**; Store los consume por su API interna.
- Identidad: Keycloak (`store`) + plataforma Aytencargo.
- Sin pagos en línea por ahora (se agregan después por pasarela/negocio).

## Stack

- API: Node 22, Fastify 5, TypeScript, PostgreSQL 16, Zod.
- Web: React 19, Vite, TailwindCSS, TanStack Query, React Router.
- Identidad: OIDC Authorization Code + PKCE contra Keycloak y
  `GET /api/apps/context`.

## Funcionalidad

- Cualquiera explora tiendas y productos sin iniciar sesión.
- Para comprar se requiere cuenta Aytencargo (Keycloak).
- Carrito local por tienda y checkout con entrega o recolección.
- Pedido `pending`; el negocio lo confirma/prepara/entrega o cancela desde el
  panel y puede escribir al cliente por WhatsApp con mensaje precargado.
- Stock reservado atómicamente en Catálogo al crear el pedido y liberado al
  cancelar.
- Columna `delivery` lista para conectar Delivery en la siguiente fase.

## Desarrollo local

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:migrate
pnpm dev
```

- Web: http://localhost:5176
- API: http://localhost:3003
- PostgreSQL: localhost:5438 (`aytencargo_store`).
- Catálogo local en `http://localhost:3002`; `CATALOG_INTERNAL_TOKEN` debe
  coincidir con `INTERNAL_API_TOKEN` de Catálogo.
- Keycloak: cliente `store`; `OIDC_CLIENT_SECRET` debe coincidir con
  `STORE_OIDC_CLIENT_SECRET` de `aytencargo-web`.

## Deploy

```bash
pnpm run deploy
```

Usa `infra/docker-compose.prod.yml`, red `edge-store`, backup de PostgreSQL y
volumen `store_pgdata`. La API aplica migraciones al arrancar.

Variables críticas de producción:

```env
APP_URL=https://store.aytencargo.com
PUBLIC_BASE_URL=https://store.aytencargo.com
PLATFORM_URL=https://aytencargo.com
CATALOG_URL=https://catalogo.aytencargo.com
WALLET_URL=https://wallet.aytencargo.com
CATALOG_INTERNAL_TOKEN=<mismo INTERNAL_API_TOKEN de Catálogo>
OIDC_ISSUER=https://auth.aytencargo.com/realms/aytencargo
OIDC_CLIENT_ID=store
OIDC_CLIENT_SECRET=<mismo STORE_OIDC_CLIENT_SECRET de aytencargo-web>
OIDC_REDIRECT_URI=https://store.aytencargo.com/api/auth/callback
DB_PASSWORD=<password fuerte>
COOKIE_SECURE=true
TRUST_PROXY=true
```

## Endpoints principales

- Público: `GET /api/public/businesses`, `GET /api/public/businesses/:slug/store`.
- Cliente: `GET/PATCH /api/customer/profile`, `POST /api/orders`, `GET /api/orders`,
  `GET /api/orders/:id`.
- Panel: `GET/PATCH /api/admin/businesses/:slug`,
  `GET /api/admin/businesses/:slug/orders`,
  `PATCH /api/admin/businesses/:slug/orders/:orderId`.
- Auth: `/api/auth/login`, `/api/auth/callback`, `/api/auth/me`, `/api/auth/logout`.
