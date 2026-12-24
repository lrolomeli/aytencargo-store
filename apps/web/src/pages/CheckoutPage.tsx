import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LogIn, Package } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, ApiError, errorMessage } from '../lib/api';
import { formatMxn } from '../lib/format';
import type {
  Fulfillment,
  MeResponse,
  Order,
  ProfileResponse,
  PublicStoreResponse,
} from '../lib/types';

function cartKey(slug: string): string {
  return `aytencargo-store:cart:${slug}`;
}

function loadCart(slug: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(cartKey(slug));
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const clean: Record<string, number> = {};
    for (const [productId, quantity] of Object.entries(parsed)) {
      if (typeof quantity === 'number' && Number.isInteger(quantity) && quantity > 0) {
        clean[productId] = quantity;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function CheckoutPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [cart] = useState<Record<string, number>>(() => loadCart(slug));
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [fulfillment, setFulfillment] = useState<Fulfillment>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [initializedPhone, setInitializedPhone] = useState(false);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });

  const isUnauthorized = meQuery.error instanceof ApiError && meQuery.error.status === 401;
  const me = isUnauthorized ? undefined : meQuery.data;

  const storeQuery = useQuery({
    queryKey: ['public-store', slug],
    queryFn: () => apiFetch<PublicStoreResponse>(`/api/public/businesses/${slug}/store`),
    retry: false,
  });

  const profileQuery = useQuery({
    queryKey: ['customer-profile'],
    queryFn: () => apiFetch<ProfileResponse>('/api/customer/profile'),
    enabled: Boolean(me?.user),
  });

  useEffect(() => {
    if (me?.user && !customerName) setCustomerName(me.user.displayName);
  }, [me?.user, customerName]);

  useEffect(() => {
    if (!initializedPhone && profileQuery.data?.profile) {
      setCustomerPhone(profileQuery.data.profile.phone ?? '');
      setDeliveryAddress(profileQuery.data.profile.address ?? '');
      setInitializedPhone(true);
    }
  }, [initializedPhone, profileQuery.data]);

  const store = storeQuery.data;

  useEffect(() => {
    if (!store) return;
    if (store.business.pickupEnabled) setFulfillment('pickup');
    else if (store.business.deliveryEnabled) setFulfillment('delivery');
  }, [store]);

  const cartItems = useMemo(
    () =>
      (store?.products ?? [])
        .filter((product) => (cart[product.id] ?? 0) > 0)
        .map((product) => ({ product, quantity: cart[product.id]! })),
    [store?.products, cart],
  );
  const total = cartItems.reduce(
    (sum, item) => sum + item.product.priceCents * item.quantity,
    0,
  );

  const loginHref = `/api/auth/login?return_to=${encodeURIComponent(location.pathname)}`;

  if (meQuery.isLoading || storeQuery.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-ayten-ink-soft">
        Cargando checkout…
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
            <h1 className="mt-4 font-display text-4xl leading-none">Inicia sesión para comprar</h1>
            <p className="mt-3 text-sm leading-relaxed text-ayten-ink-soft">
              Puedes explorar las tiendas sin cuenta, pero para crear tu pedido necesitas entrar o
              crear tu cuenta Aytencargo.
            </p>
            <a href={loginHref} className="btn-primary mt-6 w-full">
              Entrar o crear cuenta
            </a>
            <Link to={`/${slug}`} className="btn-secondary mt-3 w-full">
              Volver a la tienda
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-20 text-center">
          <div className="card p-8">
            <h1 className="font-display text-4xl leading-none">Tienda no disponible</h1>
            <p className="mt-3 text-sm text-ayten-ink-soft">{errorMessage(storeQuery.error)}</p>
            <Link to="/" className="btn-primary mt-6">
              Explorar tiendas
            </Link>
          </div>
        </main>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-20 text-center">
          <div className="card p-8">
            <Package size={30} className="mx-auto text-ayten-teal" />
            <h1 className="mt-4 font-display text-4xl leading-none">Tu carrito está vacío</h1>
            <p className="mt-3 text-sm text-ayten-ink-soft">
              Agrega productos de la tienda para armar tu pedido.
            </p>
            <Link to={`/${slug}`} className="btn-primary mt-6">
              Ir a la tienda
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!customerName.trim() || !customerPhone.trim()) {
      setError('Escribe tu nombre y teléfono');
      return;
    }
    if (fulfillment === 'delivery' && !deliveryAddress.trim()) {
      setError('Escribe la dirección de entrega');
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiFetch<{ order: Order }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          slug,
          items: cartItems.map(({ product, quantity }) => ({
            productId: product.id,
            quantity,
          })),
          fulfillment,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deliveryAddress: fulfillment === 'delivery' ? deliveryAddress.trim() : null,
          deliveryNotes: deliveryNotes.trim() || null,
        }),
      });
      window.localStorage.removeItem(cartKey(slug));
      navigate(`/mis-pedidos?ok=${encodeURIComponent(data.order.code)}`);
    } catch (caught) {
      setError(errorMessage(caught));
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 md:px-8 md:py-12">
        <Link to={`/${slug}`} className="inline-flex items-center gap-2 text-xs font-semibold text-ayten-ink-soft hover:text-ayten-ink">
          <ArrowLeft size={14} />
          Volver a la tienda
        </Link>
        <div className="mt-5">
          <p className="eyebrow">Checkout</p>
          <h1 className="mt-2 font-display text-4xl leading-none md:text-5xl">
            Completa tu pedido en {store.business.title}
          </h1>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <form className="card space-y-5 p-6" onSubmit={(event) => void submit(event)}>
            {error && (
              <p className="rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
                {error}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="checkout-name">Nombre</label>
                <input
                  id="checkout-name"
                  className="input"
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  maxLength={120}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="checkout-phone">WhatsApp / teléfono</label>
                <input
                  id="checkout-phone"
                  className="input"
                  inputMode="tel"
                  placeholder="3312345678"
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  maxLength={40}
                  required
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="checkout-email">Correo</label>
              <input id="checkout-email" className="input" value={me.user.email} readOnly />
            </div>

            <div>
              <p className="label">¿Cómo quieres recibir tu pedido?</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {store.business.pickupEnabled && (
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                      fulfillment === 'pickup'
                        ? 'border-ayten-teal bg-ayten-teal/5'
                        : 'border-ayten-line bg-white/55'
                    }`}
                  >
                    <input
                      type="radio"
                      name="fulfillment"
                      checked={fulfillment === 'pickup'}
                      onChange={() => setFulfillment('pickup')}
                      className="mt-1 accent-ayten-teal"
                    />
                    <span>
                      <span className="block font-semibold">Recoger en tienda</span>
                      <span className="mt-0.5 block text-xs text-ayten-ink-soft">
                        Coordina con el negocio por WhatsApp.
                      </span>
                    </span>
                  </label>
                )}
                {store.business.deliveryEnabled && (
                  <label
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                      fulfillment === 'delivery'
                        ? 'border-ayten-teal bg-ayten-teal/5'
                        : 'border-ayten-line bg-white/55'
                    }`}
                  >
                    <input
                      type="radio"
                      name="fulfillment"
                      checked={fulfillment === 'delivery'}
                      onChange={() => setFulfillment('delivery')}
                      className="mt-1 accent-ayten-teal"
                    />
                    <span>
                      <span className="block font-semibold">Entrega a domicilio</span>
                      <span className="mt-0.5 block text-xs text-ayten-ink-soft">
                        El negocio coordina la entrega contigo.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>

            {fulfillment === 'delivery' && (
              <div>
                <label className="label" htmlFor="checkout-address">Dirección de entrega</label>
                <textarea
                  id="checkout-address"
                  className="input min-h-[90px] resize-y"
                  value={deliveryAddress}
                  onChange={(event) => setDeliveryAddress(event.target.value)}
                  maxLength={600}
                  required
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor="checkout-notes">Notas para el negocio (opcional)</label>
              <textarea
                id="checkout-notes"
                className="input min-h-[70px] resize-y"
                value={deliveryNotes}
                onChange={(event) => setDeliveryNotes(event.target.value)}
                maxLength={600}
                placeholder="Referencias, horario o indicaciones especiales."
              />
            </div>

            <p className="rounded-xl border border-ayten-line bg-white/55 px-4 py-3 text-xs leading-relaxed text-ayten-ink-soft">
              Este pedido no requiere pago en línea. El negocio te contactará por WhatsApp para
              confirmar disponibilidad, pago y entrega.
            </p>

            <button type="submit" className="btn-primary w-full" disabled={submitting}>
              {submitting ? 'Enviando pedido…' : 'Confirmar pedido'}
            </button>
          </form>

          <aside className="card h-fit p-6">
            <p className="eyebrow">Resumen</p>
            <h2 className="mt-2 font-display text-3xl">{store.business.title}</h2>
            <div className="mt-5 space-y-3">
              {cartItems.map(({ product, quantity }) => (
                <div key={product.id} className="flex items-start justify-between gap-3 text-sm">
                  <span>
                    <span className="font-semibold">{quantity}×</span> {product.name}
                  </span>
                  <span className="shrink-0 text-ayten-ink-soft">
                    {formatMxn(product.priceCents * quantity)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-ayten-line pt-4">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                Total
              </span>
              <span className="font-display text-3xl">{formatMxn(total)}</span>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
