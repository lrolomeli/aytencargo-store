import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, LogIn } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, ApiError } from '../lib/api';
import { formatDate, formatMxn } from '../lib/format';
import { DELIVERY_STATUS_LABEL, ORDER_STATUS_CLASS, ORDER_STATUS_LABEL } from '../lib/order-status';
import type { MeResponse, Order } from '../lib/types';

export function MyOrdersPage() {
  const [searchParams] = useSearchParams();
  const okCode = searchParams.get('ok');

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });
  const isUnauthorized = meQuery.error instanceof ApiError && meQuery.error.status === 401;
  const me = isUnauthorized ? undefined : meQuery.data;

  const ordersQuery = useQuery({
    queryKey: ['my-orders'],
    queryFn: () => apiFetch<{ orders: Order[] }>('/api/orders'),
    enabled: Boolean(me?.user),
  });

  const orders = ordersQuery.data?.orders ?? [];

  if (meQuery.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-ayten-ink-soft">
        Cargando…
      </div>
    );
  }

  if (isUnauthorized || !me) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-20 text-center">
          <div className="card p-8">
            <LogIn size={30} className="mx-auto text-ayten-teal" />
            <h1 className="mt-4 font-display text-4xl leading-none">Mis pedidos</h1>
            <p className="mt-3 text-sm text-ayten-ink-soft">
              Inicia sesión con tu cuenta Aytencargo para ver tus pedidos.
            </p>
            <a
              href={`/api/auth/login?return_to=${encodeURIComponent('/mis-pedidos')}`}
              className="btn-primary mt-6 w-full"
            >
              Entrar
            </a>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 md:px-8 md:py-14">
        <p className="eyebrow">Cuenta</p>
        <h1 className="mt-2 font-display text-5xl leading-none">Mis pedidos</h1>
        <p className="mt-3 text-sm text-ayten-ink-soft">
          Historial de tus pedidos en las tiendas de Aytencargo.
        </p>

        {okCode && (
          <p className="mt-6 flex items-center gap-2 rounded-xl border border-ayten-teal/25 bg-ayten-teal/10 px-4 py-3 text-sm text-ayten-teal-deep">
            <Check size={16} />
            Pedido {okCode} creado. El negocio te contactará por WhatsApp para confirmar tu compra.
          </p>
        )}

        {ordersQuery.isLoading && <p className="mt-8 text-sm text-ayten-ink-soft">Cargando pedidos…</p>}

        {ordersQuery.data && orders.length === 0 && (
          <div className="card mt-8 p-10 text-center">
            <h2 className="font-display text-3xl">Todavía no tienes pedidos</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-ayten-ink-soft">
              Explora las tiendas disponibles y haz tu primer pedido.
            </p>
            <Link to="/" className="btn-primary mt-5">
              Explorar tiendas
            </Link>
          </div>
        )}

        <div className="mt-8 space-y-4">
          {orders.map((order) => (
            <article key={order.id} className="card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ayten-ink-soft">
                    {order.code} · {formatDate(order.createdAt)}
                  </p>
                  <h2 className="mt-1 font-display text-2xl leading-tight">
                    {order.businessSlug ? (
                      <Link to={`/${order.businessSlug}`} className="hover:text-ayten-teal">
                        {order.businessName ?? order.businessSlug}
                      </Link>
                    ) : (
                      order.businessName
                    )}
                  </h2>
                </div>
                <span className={`pill ${ORDER_STATUS_CLASS[order.status]}`}>
                  {ORDER_STATUS_LABEL[order.status]}
                </span>
              </div>

              <div className="mt-4 space-y-1.5 text-sm">
                {order.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-3">
                    <span>
                      {item.quantity}× {item.productName}
                    </span>
                    <span className="text-ayten-ink-soft">{formatMxn(item.lineTotalCents)}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-ayten-line pt-4">
                <div className="text-xs leading-relaxed text-ayten-ink-soft">
                  <p>
                    {order.fulfillment === 'pickup'
                      ? 'Recoger en tienda'
                      : `Entrega a domicilio · ${order.deliveryAddress ?? ''}`}
                  </p>
                  {order.status === 'pending' && (
                    <p>El negocio te contactará por WhatsApp para confirmar tu pedido.</p>
                  )}
                  {order.delivery && (
                    <p className="mt-1">
                      Repartidor: {order.delivery.courierName} · {DELIVERY_STATUS_LABEL[order.delivery.status]} · Pago directo al repartidor {formatMxn(order.delivery.feeCents)}
                    </p>
                  )}
                </div>
                <p className="font-display text-2xl">{formatMxn(order.totalCents)}</p>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
