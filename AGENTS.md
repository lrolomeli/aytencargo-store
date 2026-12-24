# Guía para trabajar en aytencargo-store

Tienda en línea por negocio (`https://store.aytencargo.com`). Stack Fastify +
PostgreSQL + React/Vite + Tailwind; Keycloak como IdP.

## Reglas clave

- Los productos, precios, fotos y stock viven en **Catálogo**; Store solo guarda
  pedidos con snapshot de compra y datos de contacto/entrega.
- Cualquiera puede navegar sin cuenta; para comprar se requiere sesión
  (`as_session`).
- Las mutaciones requieren CSRF (`x-csrf-token` con cookie `as_csrf`).
- `owner`/`admin` gestionan pedidos y ajustes; `staff` solo consulta.
- Stock: reservar en Catálogo al crear pedido, confirmar al confirmar pedido,
  liberar al cancelar.
- Sin pagos en línea por ahora; el negocio coordina por WhatsApp.
- No hacer commit automáticamente; preguntar antes.
- Correr `pnpm build` y `pnpm test` antes de cerrar cambios.

## Rutas

- `/` marketplace de tiendas publicadas.
- `/:slug` tienda pública.
- `/:slug/checkout` checkout (requiere cuenta).
- `/:slug/panel` panel del negocio (owner/admin/staff).
- `/mis-pedidos` historial del cliente.
