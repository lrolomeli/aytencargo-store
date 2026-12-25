import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bike,
  Check,
  ClipboardList,
  Copy,
  ExternalLink,
  LogOut,
  MessageCircle,
  Package,
  Settings,
} from 'lucide-react';
import { AppSwitcher } from '../components/AppSwitcher';
import { AssignCourierModal } from '../components/AssignCourierModal';
import { StoreProductsTab } from '../components/StoreProductsTab';
import { apiFetch, ApiError, errorMessage } from '../lib/api';
import { formatDate, formatMxn, normalizeWhatsAppPhone } from '../lib/format';
import {
  DELIVERY_STATUS_LABEL,
  ORDER_ACTION_LABEL,
  ORDER_STATUS_CLASS,
  ORDER_STATUS_LABEL,
  ORDER_TRANSITIONS,
} from '../lib/order-status';
import type {
  AdminBusinessResponse,
  MeResponse,
  Order,
  OrderStatus,
} from '../lib/types';

type Tab = 'productos' | 'pedidos' | 'ajustes';

const ROLE_LABEL: Record<string, string> = {
  owner: 'Dueño',
  admin: 'Admin',
  staff: 'Staff',
};

function whatsappHref(order: Order, businessName: string): string {
  const items = order.items
    .map((item) => `• ${item.quantity}× ${item.productName} — ${formatMxn(item.lineTotalCents)}`)
    .join('\n');
  const message = `Hola ${order.customerName}, te escribo de ${businessName} por tu pedido ${order.code}:\n${items}\nTotal: ${formatMxn(order.totalCents)}\n¿Me confirmas tu pedido?`;
  return `https://wa.me/${normalizeWhatsAppPhone(order.customerPhone)}?text=${encodeURIComponent(message)}`;
}

export function AdminStorePage() {
  const { slug = '' } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('productos');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pickupEnabled, setPickupEnabled] = useState(true);
  const [deliveryEnabled, setDeliveryEnabled] = useState(true);
  const [assignOrder, setAssignOrder] = useState<Order | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });
  const businessQuery = useQuery({
    queryKey: ['admin-business', slug],
    queryFn: () => apiFetch<AdminBusinessResponse>(`/api/admin/businesses/${slug}`),
    retry: false,
  });
  const ordersQuery = useQuery({
    queryKey: ['admin-orders', slug],
    queryFn: () => apiFetch<{ orders: Order[] }>(`/api/admin/businesses/${slug}/orders`),
    retry: false,
    enabled: Boolean(businessQuery.data),
  });

  const authError = [meQuery.error, businessQuery.error, ordersQuery.error].find(
    (error) => error instanceof ApiError && error.status === 401,
  );
  useEffect(() => {
    if (!authError) return;
    const target = new URL('/api/auth/login', window.location.origin);
    if (slug) target.searchParams.set('slug', slug);
    target.searchParams.set('return_to', `/${slug}/panel`);
    window.location.assign(target.toString());
  }, [authError, slug]);

  const businessData = businessQuery.data;
  const business = businessData?.business;

  useEffect(() => {
    if (!business) return;
    setTitle(business.title);
    setDescription(business.description);
    setPickupAddress(business.pickupAddress);
    setContactPhone(business.contactPhone);
    setPickupEnabled(business.pickupEnabled);
    setDeliveryEnabled(business.deliveryEnabled);
  }, [business?.id]);

  const logout = async () => {
    try {
      const result = await apiFetch<{ logoutUrl: string }>('/api/auth/logout', {
        method: 'POST',
      });
      queryClient.clear();
      window.location.assign(result.logoutUrl);
    } catch {
      queryClient.clear();
      window.location.assign('/?bye=1');
    }
  };

  const refreshOrders = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-orders', slug] });

  const orders = ordersQuery.data?.orders ?? [];
  const filteredOrders =
    statusFilter === 'all'
      ? orders
      : orders.filter((order) => order.status === statusFilter);
  const canEdit = businessData?.role === 'owner' || businessData?.role === 'admin';

  const publicUrl =
    typeof window !== 'undefined' && business ? `${window.location.origin}/${business.slug}` : '';

  const changeStatus = async (order: Order, status: OrderStatus) => {
    if (status === 'canceled' && !window.confirm(`¿Cancelar el pedido ${order.code}? Se repondrá el inventario.`)) {
      return;
    }
    setBusyOrder(order.id);
    setActionError(null);
    setActionMessage(null);
    try {
      await apiFetch<{ order: Order }>(`/api/admin/businesses/${slug}/orders/${order.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshOrders();
      setActionMessage(`Pedido ${order.code} actualizado`);
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setBusyOrder(null);
    }
  };

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSavingSettings(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await apiFetch<AdminBusinessResponse>(`/api/admin/businesses/${slug}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title,
          description,
          pickupAddress,
          contactPhone,
          pickupEnabled,
          deliveryEnabled,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-business', slug] });
      setActionMessage('Ajustes de la tienda guardados');
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setSavingSettings(false);
    }
  };

  const togglePublished = async () => {
    if (!business) return;
    setPublishing(true);
    setActionError(null);
    setActionMessage(null);
    try {
      await apiFetch<AdminBusinessResponse>(`/api/admin/businesses/${slug}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !business.isPublished }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-business', slug] });
      setActionMessage(business.isPublished ? 'Tienda despublicada' : 'Tienda publicada');
    } catch (caught) {
      setActionError(errorMessage(caught));
    } finally {
      setPublishing(false);
    }
  };

  const copyPublicUrl = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    setActionMessage('Enlace público copiado');
  };

  if (meQuery.isLoading || businessQuery.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-ayten-ink-soft">
        Cargando tienda…
      </div>
    );
  }

  if (
    businessQuery.error &&
    !(businessQuery.error instanceof ApiError && businessQuery.error.status === 401)
  ) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <div className="card p-7 text-center">
          <p className="eyebrow">Store</p>
          <h1 className="mt-2 font-display text-3xl">No se pudo abrir la tienda</h1>
          <p className="mt-3 text-sm text-ayten-ink-soft">{errorMessage(businessQuery.error)}</p>
          <a href={`/api/auth/login?slug=${encodeURIComponent(slug)}`} className="btn-primary mt-5">
            Iniciar sesión con otra cuenta
          </a>
        </div>
      </div>
    );
  }

  if (!businessData || !business) return null;

  const catalogManageUrl = business.platformBusinessId
    ? `${businessData.catalogUrl}/api/auth/login?business_id=${encodeURIComponent(business.platformBusinessId)}&return_to=${encodeURIComponent(`/${slug}/panel`)}`
    : businessData.catalogUrl;
  const catalogPublicUrl = `${businessData.catalogUrl}/${slug}`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-ayten-line/80 bg-ayten-paper/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to={`/${slug}/panel`}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ayten-ink text-ayten-paper"
              aria-label="Aytencargo Store"
            >
              <Package size={20} />
            </Link>
            <div className="min-w-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ayten-ink-soft">
                Store · {ROLE_LABEL[businessData.role] ?? businessData.role}
              </p>
              <p className="truncate font-display text-xl leading-tight">{business.name}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AppSwitcher
              platformUrl={businessData.platformUrl}
              catalogUrl={businessData.catalogUrl}
              walletUrl={businessData.walletUrl}
              restaurantUrl={businessData.restaurantUrl}
              platformBusinessId={business.platformBusinessId}
              businessName={business.name}
              slug={slug}
            />
            {meQuery.data?.user.isDeliveryAdmin && (
              <Link to="/admin/repartidores" className="btn-ghost">
                <Bike size={16} />
                Repartidores
              </Link>
            )}
            <a href={`/${slug}`} target="_blank" rel="noreferrer" className="btn-ghost">
              <ExternalLink size={16} />
              Ver tienda
            </a>
            <button type="button" onClick={() => void logout()} className="btn-ghost">
              <LogOut size={16} />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Panel de tienda</p>
            <h1 className="mt-2 font-display text-4xl leading-none md:text-5xl">
              Pedidos de tu negocio
            </h1>
          </div>
          <span className={`pill ${business.isPublished ? 'bg-ayten-teal/10 text-ayten-teal' : 'bg-ayten-paper-deep text-ayten-ink-soft'}`}>
            {business.isPublished ? 'Tienda publicada' : 'Borrador'}
          </span>
        </div>

        {actionError && (
          <p className="mt-5 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
            {actionError}
          </p>
        )}
        {actionMessage && (
          <p className="mt-5 flex items-center gap-2 rounded-xl border border-ayten-teal/25 bg-ayten-teal/10 px-4 py-3 text-sm text-ayten-teal-deep">
            <Check size={16} />
            {actionMessage}
          </p>
        )}

        <nav className="mt-7 flex gap-1 overflow-x-auto border-b border-ayten-line pb-3">
          {(
            [
              ['productos', 'Productos', Package],
              ['pedidos', 'Pedidos', ClipboardList],
              ['ajustes', 'Ajustes', Settings],
            ] as Array<[Tab, string, typeof Settings]>
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
                tab === id ? 'bg-ayten-ink text-ayten-paper' : 'text-ayten-ink-soft hover:text-ayten-ink'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </nav>

        {!canEdit && tab === 'pedidos' && (
          <p className="mt-5 rounded-xl border border-ayten-line bg-white/50 px-4 py-3 text-sm text-ayten-ink-soft">
            Tu rol es de solo lectura: puedes consultar pedidos, pero no cambiar su estado.
          </p>
        )}

        {tab === 'productos' && <StoreProductsTab slug={slug} canEdit={canEdit} />}

        {tab === 'pedidos' && (
          <section className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(['all', 'pending', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'canceled'] as Array<'all' | OrderStatus>).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-full border px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.1em] transition ${
                      statusFilter === status
                        ? 'border-ayten-ink bg-ayten-ink text-ayten-paper'
                        : 'border-ayten-line bg-white/55 text-ayten-ink-soft hover:border-ayten-ink'
                    }`}
                  >
                    {status === 'all' ? 'Todos' : ORDER_STATUS_LABEL[status]}
                  </button>
                ))}
              </div>
              <button type="button" className="btn-secondary !px-4 !py-2" onClick={() => void refreshOrders()}>
                Actualizar
              </button>
            </div>

            {ordersQuery.isLoading && <p className="text-sm text-ayten-ink-soft">Cargando pedidos…</p>}
            {ordersQuery.data && orders.length === 0 && (
              <div className="card p-10 text-center">
                <ClipboardList size={32} className="mx-auto text-ayten-teal" />
                <h2 className="mt-4 font-display text-3xl">Todavía no tienes pedidos</h2>
                <p className="mx-auto mt-2 max-w-md text-sm text-ayten-ink-soft">
                  Publica tu tienda y comparte el enlace para empezar a recibir pedidos.
                </p>
              </div>
            )}
            {orders.length > 0 && filteredOrders.length === 0 && (
              <div className="card p-8 text-center text-sm text-ayten-ink-soft">
                No hay pedidos con ese estado.
              </div>
            )}

            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const nextStatuses = (ORDER_TRANSITIONS[order.status] ?? []).filter(
                  (status) => !(order.fulfillment === 'delivery' && status === 'out_for_delivery'),
                );
                return (
                  <article key={order.id} className="card p-5 md:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ayten-ink-soft">
                          {order.code} · {formatDate(order.createdAt)}
                        </p>
                        <h2 className="mt-1 font-display text-2xl leading-tight">
                          {order.customerName}
                        </h2>
                        <p className="mt-1 text-sm text-ayten-ink-soft">
                          {order.customerPhone}
                          {order.customerEmail ? ` · ${order.customerEmail}` : ''}
                        </p>
                      </div>
                      <span className={`pill ${ORDER_STATUS_CLASS[order.status]}`}>
                        {ORDER_STATUS_LABEL[order.status]}
                      </span>
                    </div>

                    <div className="mt-5 grid gap-5 md:grid-cols-[1.3fr_0.7fr]">
                      <div>
                        <div className="space-y-1.5 text-sm">
                          {order.items.map((item) => (
                            <div key={item.id} className="flex justify-between gap-3">
                              <span>
                                <span className="font-semibold">{item.quantity}×</span>{' '}
                                {item.productName}
                              </span>
                              <span className="shrink-0 text-ayten-ink-soft">
                                {formatMxn(item.lineTotalCents)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-ayten-line pt-3">
                          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                            Total
                          </span>
                          <span className="font-display text-2xl">{formatMxn(order.totalCents)}</span>
                        </div>
                      </div>

                      <div className="space-y-3 rounded-2xl border border-ayten-line bg-white/50 p-4 text-sm">
                        <div>
                          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                            Entrega
                          </p>
                          <p className="mt-1 font-semibold">
                            {order.fulfillment === 'pickup' ? 'Recoger en tienda' : 'Entrega a domicilio'}
                          </p>
                          {order.fulfillment === 'delivery' && order.deliveryAddress && (
                            <p className="mt-1 text-xs leading-relaxed text-ayten-ink-soft">
                              {order.deliveryAddress}
                            </p>
                          )}
                          {order.deliveryNotes && (
                            <p className="mt-2 text-xs leading-relaxed text-ayten-ink-soft">
                              Notas: {order.deliveryNotes}
                            </p>
                          )}
                        </div>

                        {order.delivery && (
                          <div className="rounded-xl border border-ayten-line bg-ayten-paper/70 p-3 text-xs leading-relaxed">
                            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                              Delivery · {DELIVERY_STATUS_LABEL[order.delivery.status]}
                            </p>
                            <p className="mt-1 font-semibold text-ayten-ink">
                              {order.delivery.courierName}
                            </p>
                            <p className="text-ayten-ink-soft">{order.delivery.courierPhone}</p>
                            <p className="mt-1">
                              Tarifa de envío: {formatMxn(order.delivery.feeCents)} · pago directo al repartidor
                            </p>
                          </div>
                        )}

                        {canEdit &&
                          order.fulfillment === 'delivery' &&
                          order.status === 'ready' &&
                          !order.delivery && (
                            <button
                              type="button"
                              className="btn-primary w-full !py-2.5"
                              onClick={() => setAssignOrder(order)}
                            >
                              <Bike size={16} />
                              Enviar con Delivery
                            </button>
                          )}

                        {canEdit && (
                          <div className="space-y-2 border-t border-ayten-line pt-3">
                            <a
                              href={whatsappHref(order, business.name)}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary w-full !py-2.5 !normal-case !tracking-normal"
                            >
                              <MessageCircle size={16} />
                              Escribir por WhatsApp
                            </a>
                            <div className="flex flex-wrap gap-2">
                              {nextStatuses.map((next, index) => {
                                const cancel = next === 'canceled';
                                return (
                                  <button
                                    key={next}
                                    type="button"
                                    className={`${cancel ? 'btn-danger' : index === 0 ? 'btn-primary' : 'btn-secondary'} !px-4 !py-2`}
                                    disabled={busyOrder !== null}
                                    onClick={() => void changeStatus(order, next)}
                                  >
                                    {busyOrder === order.id
                                      ? 'Actualizando…'
                                      : ORDER_ACTION_LABEL[next] ?? ORDER_STATUS_LABEL[next]}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'ajustes' && (
          <section className="mt-6 grid gap-5 lg:grid-cols-2">
            <form className="card space-y-4 p-6" onSubmit={(event) => void saveSettings(event)}>
              <div>
                <p className="eyebrow">Datos de la tienda</p>
                <h2 className="mt-2 font-display text-3xl">Presentación pública</h2>
                <p className="mt-2 text-sm text-ayten-ink-soft">
                  Los productos se administran en Catálogo. Aquí defines cómo se presenta tu tienda.
                </p>
              </div>
              <div>
                <label className="label" htmlFor="store-title">Título público (opcional)</label>
                <input
                  id="store-title"
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={business.name}
                  maxLength={120}
                  disabled={!canEdit}
                />
              </div>
              <div>
                <label className="label" htmlFor="store-description">Descripción</label>
                <textarea
                  id="store-description"
                  className="input min-h-[110px] resize-y"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={2000}
                  disabled={!canEdit}
                  placeholder="Cuenta a tus clientes qué vende tu negocio, horarios o formas de entrega."
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="store-pickup-address">Dirección de recogida</label>
                  <input
                    id="store-pickup-address"
                    className="input"
                    value={pickupAddress}
                    onChange={(event) => setPickupAddress(event.target.value)}
                    maxLength={300}
                    disabled={!canEdit}
                    placeholder="Calle, número, colonia, ciudad"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="store-contact-phone">Teléfono de contacto</label>
                  <input
                    id="store-contact-phone"
                    className="input"
                    value={contactPhone}
                    onChange={(event) => setContactPhone(event.target.value)}
                    maxLength={40}
                    disabled={!canEdit}
                    placeholder="3312345678"
                  />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-ayten-ink-soft">
                La dirección de recogida y el teléfono se comparten con el repartidor cuando envías un pedido con Delivery.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-3 rounded-xl border border-ayten-line bg-white/55 px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={pickupEnabled}
                    onChange={(event) => setPickupEnabled(event.target.checked)}
                    disabled={!canEdit}
                    className="h-4 w-4 accent-ayten-teal"
                  />
                  Permitir recoger en tienda
                </label>
                <label className="flex items-center gap-3 rounded-xl border border-ayten-line bg-white/55 px-4 py-3 text-sm">
                  <input
                    type="checkbox"
                    checked={deliveryEnabled}
                    onChange={(event) => setDeliveryEnabled(event.target.checked)}
                    disabled={!canEdit}
                    className="h-4 w-4 accent-ayten-teal"
                  />
                  Permitir entrega a domicilio
                </label>
              </div>
              {canEdit && (
                <button type="submit" className="btn-primary" disabled={savingSettings}>
                  {savingSettings ? 'Guardando…' : 'Guardar ajustes'}
                </button>
              )}
            </form>

            <div className="space-y-5">
              <div className="card space-y-4 p-6">
                <div>
                  <p className="eyebrow">Publicación</p>
                  <h2 className="mt-2 font-display text-3xl">Enlace público</h2>
                  <p className="mt-2 text-sm text-ayten-ink-soft">
                    Comparte este enlace con tus clientes para que vean tu tienda y hagan pedidos.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input className="input font-mono text-xs" readOnly value={publicUrl} />
                  <button
                    type="button"
                    className="btn-secondary !px-3"
                    onClick={() => void copyPublicUrl()}
                    aria-label="Copiar enlace público"
                  >
                    <Copy size={16} />
                  </button>
                  <a href={`/${slug}`} target="_blank" rel="noreferrer" className="btn-secondary !px-3" aria-label="Abrir tienda pública">
                    <ExternalLink size={16} />
                  </a>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ayten-line bg-white/55 p-4">
                  <div>
                    <p className="font-semibold">
                      {business.isPublished ? 'Tu tienda está publicada' : 'Tu tienda está en borrador'}
                    </p>
                    <p className="mt-1 text-xs text-ayten-ink-soft">
                      {business.isPublished
                        ? 'Cualquier persona con el enlace puede verla y hacer pedidos.'
                        : 'El enlace público mostrará que la tienda no está disponible hasta publicarla.'}
                    </p>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      className={business.isPublished ? 'btn-secondary' : 'btn-primary'}
                      onClick={() => void togglePublished()}
                      disabled={publishing}
                    >
                      {publishing ? 'Actualizando…' : business.isPublished ? 'Despublicar' : 'Publicar tienda'}
                    </button>
                  )}
                </div>
              </div>

              <div className="card space-y-3 p-6">
                <p className="eyebrow">Productos</p>
                <h2 className="font-display text-3xl">Catálogo</h2>
                <p className="text-sm leading-relaxed text-ayten-ink-soft">
                  Los productos, precios, fotos y stock viven en Catálogo. Edítalos ahí y aparecerán
                  automáticamente en tu tienda.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a href={catalogManageUrl} className="btn-primary !px-4 !py-2.5">
                    Administrar productos
                  </a>
                  <a href={catalogPublicUrl} target="_blank" rel="noreferrer" className="btn-secondary !px-4 !py-2.5">
                    Ver catálogo público
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {assignOrder && (
        <AssignCourierModal
          slug={slug}
          order={assignOrder}
          onClose={() => setAssignOrder(null)}
          onAssigned={async () => {
            await refreshOrders();
          }}
        />
      )}
    </div>
  );
}
