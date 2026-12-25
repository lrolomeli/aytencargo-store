# Guía para trabajar en aytencargo-store

Tienda en línea y Delivery integrado por negocio
(`https://store.aytencargo.com`). Stack Fastify + PostgreSQL + React/Vite +
Tailwind; Keycloak como IdP.

## Reglas clave

- Los productos, fotos y categorías viven en **Catálogo**; Store guarda su
  selección (`store_products`) con precio propio y stock opcional local.
- Cualquiera puede navegar sin cuenta; para comprar se requiere sesión
  (`as_session`). El checkout usa `customer_profiles` y pedidos locales.
- Las mutaciones requieren CSRF (`x-csrf-token` con cookie `as_csrf`).
- `owner`/`admin` gestionan productos, pedidos, envíos y ajustes; `staff` solo
  consulta pedidos y ajustes.
- Stock: si `trackStock=true`, validar y descontar `store_products.stock` en la
  misma transacción del pedido; si es `false`, vender sin límite. Cancelar
  repone stock.
- Delivery: solo pedidos Store con `fulfillment='delivery'` y status `ready` sin
  envío activo pueden asignarse a un repartidor aprobado y disponible. El
  negocio paga la tarifa directo al repartidor; la plataforma solo la registra.
- Repartidores: cuenta Aytencargo normal (`/repartidor`), perfil con teléfono,
  vehículo, tarifa y disponibilidad; admin en `/admin/repartidores` según
  `DELIVERY_ADMIN_EMAILS`.
- Sin pagos en línea por ahora; el negocio coordina por WhatsApp.
- No hacer commit automáticamente; preguntar antes.
- Correr `pnpm build` y `pnpm test` antes de cerrar cambios.

## Rutas

- `/` marketplace de tiendas publicadas.
- `/:slug` tienda pública.
- `/:slug/checkout` checkout (requiere cuenta).
- `/:slug/panel` panel del negocio (owner/admin/staff).
- `/mis-pedidos` historial del cliente.
- `/repartidor` panel del repartidor.
- `/admin/repartidores` aprobación de repartidores (admin Delivery).
