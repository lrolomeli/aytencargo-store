# Aytencargo Store

Tienda en línea y **Delivery integrado** por negocio dentro de la plataforma
Aytencargo. El negocio elige productos de Catálogo, define su precio en Store y
si controla inventario, recibe pedidos y puede asignar repartidores aprobados a
pedidos listos con entrega.

- Dominio: `https://store.aytencargo.com`
- Marketplace: `https://store.aytencargo.com/`
- Tienda pública: `https://store.aytencargo.com/:slug`
- Panel del negocio: `https://store.aytencargo.com/:slug/panel`
- Modo repartidor: `https://store.aytencargo.com/repartidor`
- Admin de repartidores: `https://store.aytencargo.com/admin/repartidores`
- Productos: viven en **Catálogo**; Store los consume por su API interna y
  guarda su propio precio, stock opcional y disponibilidad.
- Identidad: Keycloak (`store`) + plataforma Aytencargo.
- Gratis por ahora. Sin pagos en línea: el negocio coordina por WhatsApp y paga
  la tarifa del repartidor directamente.

## Stack

- API: Node 22, Fastify 5, TypeScript, PostgreSQL 16, Zod.
- Web: React 19, Vite, TailwindCSS, TanStack Query, React Router.
- Identidad: OIDC Authorization Code + PKCE contra Keycloak y
  `GET /api/apps/context`.

## Funcionalidad

- Marketplace público con todas las tiendas publicadas y tienda por negocio.
- Carrito local por tienda y checkout con entrega o recolección; comprar
  requiere cuenta Aytencargo.
- Productos de Store: selección de productos de Catálogo con precio propio,
  precio anterior opcional, stock opcional (`trackStock`) e inventario local.
- Pedidos con snapshot de compra y confirmación por WhatsApp desde el panel.
- Stock local descontado atómicamente al crear el pedido y repuesto al
  cancelar.
- Delivery integrado: el negocio configura dirección de recogida y teléfono,
  elige un repartidor aprobado y disponible para pedidos `ready` con entrega,
  y el repartidor marca `picked_up` / `delivered`. El pedido avanza
  `ready → out_for_delivery → delivered`.
- Los repartidores usan su cuenta Aytencargo en `/repartidor`; un admin de
  Delivery aprueba/suspende cuentas en `/admin/repartidores`.
- La plataforma solo registra la tarifa del envío; el negocio paga directo al
  repartidor.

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
- PostgreSQL: localhost:5438 (`aytencargo_store`)
- Catálogo local en `http://localhost:3002`; `CATALOG_INTERNAL_TOKEN` debe
  coincidir con `INTERNAL_API_TOKEN` de Catálogo.
- Keycloak: cliente `store`; `OIDC_CLIENT_SECRET` debe coincidir con
  `STORE_OIDC_CLIENT_SECRET` de `aytencargo-web`.
- `DELIVERY_ADMIN_EMAILS` es una lista separada por comas de correos que pueden
  aprobar repartidores en `/admin/repartidores`.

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
RESTAURANT_URL=https://restaurante.aytencargo.com
DELIVERY_ADMIN_EMAILS=<correos separados por coma>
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
  `GET/POST/PATCH/DELETE /api/admin/businesses/:slug/products[/:productId]`,
  `GET /api/admin/businesses/:slug/orders`,
  `PATCH /api/admin/businesses/:slug/orders/:orderId`,
  `GET /api/admin/businesses/:slug/couriers`,
  `POST /api/admin/businesses/:slug/orders/:orderId/delivery`.
- Delivery: `GET/PATCH /api/courier/profile`, `GET /api/courier/jobs`,
  `PATCH /api/courier/jobs/:jobId`, `GET /api/admin/couriers`,
  `PATCH /api/admin/couriers/:userId`.
- Auth: `/api/auth/login`, `/api/auth/callback`, `/api/auth/me`, `/api/auth/logout`.
