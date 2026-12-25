import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { MapPin, Minus, Package, Plus, Search, ShoppingBag, Store } from 'lucide-react';
import { Modal } from '../components/Modal';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, ApiError, errorMessage } from '../lib/api';
import { formatMxn } from '../lib/format';
import type { PublicStoreResponse } from '../lib/types';

function cartKey(slug: string): string {
  return `aytencargo-store:cart:${slug}`;
}

function loadCart(slug: string): Record<string, number> {
  if (typeof window === 'undefined') return {};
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

export function StorefrontPage() {
  const { slug = '' } = useParams();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [cart, setCart] = useState<Record<string, number>>(() => loadCart(slug));
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    setCart(loadCart(slug));
    setSearch('');
    setCategoryFilter('all');
    setCartOpen(false);
  }, [slug]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(cartKey(slug), JSON.stringify(cart));
    }
  }, [cart, slug]);

  const storeQuery = useQuery({
    queryKey: ['public-store', slug],
    queryFn: () => apiFetch<PublicStoreResponse>(`/api/public/businesses/${slug}/store`),
    retry: false,
  });

  const store = storeQuery.data;
  const products = store?.products ?? [];
  const categories = store?.categories ?? [];

  useEffect(() => {
    if (store?.business.title) document.title = `${store.business.title} — Store`;
    return () => {
      document.title = 'Aytencargo Store — Tienda en línea para tu negocio';
    };
  }, [store?.business.title]);

  const visibleCategories = useMemo(() => {
    const used = new Set(products.map((product) => product.categoryId).filter(Boolean));
    return categories.filter((category) => used.has(category.id));
  }, [categories, products]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((product) => {
      if (categoryFilter !== 'all' && product.categoryId !== categoryFilter) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        product.description.toLowerCase().includes(term) ||
        (product.categoryName ?? '').toLowerCase().includes(term)
      );
    });
  }, [products, search, categoryFilter]);

  const cartItems = useMemo(
    () =>
      products
        .filter((product) => (cart[product.id] ?? 0) > 0)
        .map((product) => ({ product, quantity: cart[product.id]! })),
    [products, cart],
  );
  const cartCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cartItems.reduce(
    (sum, item) => sum + item.product.priceCents * item.quantity,
    0,
  );

  const setQuantity = (productId: string, quantity: number) => {
    setCart((current) => {
      const next = { ...current };
      if (quantity <= 0) delete next[productId];
      else next[productId] = quantity;
      return next;
    });
  };

  const addProduct = (productId: string, trackStock: boolean, stock: number | null) => {
    const limit = trackStock ? (stock ?? 0) : 99;
    setCart((current) => {
      const currentQty = current[productId] ?? 0;
      if (currentQty >= limit) return current;
      return { ...current, [productId]: currentQty + 1 };
    });
  };

  if (storeQuery.isLoading) {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-ayten-ink-soft">
        Cargando tienda…
      </div>
    );
  }

  if (!store) {
    const notFound = storeQuery.error instanceof ApiError && storeQuery.error.status === 404;
    return (
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-20 text-center">
          <div className="card p-8">
            <Store size={32} className="mx-auto text-ayten-teal" />
            <h1 className="mt-4 font-display text-4xl leading-none">
              {notFound ? 'Esta tienda no está disponible' : 'No se pudo abrir la tienda'}
            </h1>
            <p className="mt-3 text-sm text-ayten-ink-soft">
              {notFound
                ? 'Puede que el negocio aún no haya publicado su tienda o que el enlace haya cambiado.'
                : errorMessage(storeQuery.error)}
            </p>
            <Link to="/" className="btn-primary mt-6">
              Explorar tiendas
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 pb-28 md:px-8 md:py-14">
        <section className="max-w-3xl">
          <p className="eyebrow">Tienda en línea</p>
          <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight md:text-7xl">
            {store.business.title}
          </h1>
          {store.business.description && (
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ayten-ink-soft">
              {store.business.description}
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {store.business.pickupEnabled && (
              <span className="pill border border-ayten-line bg-white/60 text-ayten-ink-soft">
                Recoger en tienda
              </span>
            )}
            {store.business.deliveryEnabled && (
              <span className="pill border border-ayten-line bg-white/60 text-ayten-ink-soft">
                <MapPin size={11} className="mr-1" /> Entrega a domicilio
              </span>
            )}
          </div>
        </section>

        <section className="mt-10 space-y-4">
          <div className="relative max-w-md">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ayten-ink-soft/55" />
            <input
              className="input bg-white/75 pl-10"
              placeholder="Buscar productos…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          {visibleCategories.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`shrink-0 rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                  categoryFilter === 'all'
                    ? 'border-ayten-ink bg-ayten-ink text-ayten-paper'
                    : 'border-ayten-line bg-white/55 text-ayten-ink-soft hover:border-ayten-ink hover:text-ayten-ink'
                }`}
              >
                Todos
              </button>
              {visibleCategories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setCategoryFilter(category.id)}
                  className={`shrink-0 rounded-full border px-4 py-2 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                    categoryFilter === category.id
                      ? 'border-ayten-ink bg-ayten-ink text-ayten-paper'
                      : 'border-ayten-line bg-white/55 text-ayten-ink-soft hover:border-ayten-ink hover:text-ayten-ink'
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="mt-8">
          {products.length === 0 ? (
            <div className="card p-10 text-center">
              <Package size={30} className="mx-auto text-ayten-teal" />
              <h2 className="mt-4 font-display text-3xl">Esta tienda todavía no tiene productos</h2>
              <p className="mt-2 text-sm text-ayten-ink-soft">
                El negocio está preparando su catálogo. Vuelve pronto.
              </p>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="card p-8 text-center text-sm text-ayten-ink-soft">
              No encontramos productos con esa búsqueda o categoría.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const qty = cart[product.id] ?? 0;
                const soldOut = product.trackStock && (product.stock ?? 0) <= 0;
                const lowStock =
                  product.trackStock && !soldOut && (product.stock ?? 0) <= 5;
                return (
                  <article
                    key={product.id}
                    className={`group flex flex-col overflow-hidden rounded-3xl border border-ayten-line bg-ayten-card/90 shadow-card ${
                      soldOut ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-ayten-paper-deep/70">
                      {product.images[0] ? (
                        <img
                          src={product.images[0].url}
                          alt={product.name}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-ayten-ink-soft/35">
                          <Package size={40} />
                        </div>
                      )}
                      {soldOut && (
                        <span className="absolute left-3 top-3 rounded-full bg-ayten-ink px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ayten-paper">
                          Agotado
                        </span>
                      )}
                      {lowStock && (
                        <span className="absolute left-3 top-3 rounded-full bg-ayten-mustard/90 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ayten-ink">
                          Últimas piezas
                        </span>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      {product.categoryName && (
                        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ayten-teal">
                          {product.categoryName}
                        </p>
                      )}
                      <h2 className="mt-2 font-display text-2xl leading-tight">{product.name}</h2>
                      {product.description && (
                        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ayten-ink-soft">
                          {product.description}
                        </p>
                      )}
                      <div className="mt-auto pt-5">
                        <div className="flex items-end justify-between gap-3">
                          <div>
                            <p className="font-display text-2xl leading-none">
                              {formatMxn(product.priceCents)}
                            </p>
                            {product.compareAtPriceCents !== null &&
                              product.compareAtPriceCents > product.priceCents && (
                                <p className="mt-1 text-xs text-ayten-ink-soft line-through">
                                  {formatMxn(product.compareAtPriceCents)}
                                </p>
                              )}
                          </div>
                          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ayten-ink-soft">
                            {product.trackStock ? `${product.stock ?? 0} disp.` : 'Disponible'}
                          </span>
                        </div>

                        {soldOut ? (
                          <button type="button" className="btn-secondary mt-4 w-full !py-2.5" disabled>
                            Agotado
                          </button>
                        ) : qty > 0 ? (
                          <div className="mt-4 flex items-center justify-between rounded-full border border-ayten-line bg-white/70 p-1">
                            <button
                              type="button"
                              className="grid h-8 w-8 place-items-center rounded-full text-ayten-ink hover:bg-ayten-paper-deep"
                              onClick={() => setQuantity(product.id, qty - 1)}
                              aria-label="Quitar uno"
                            >
                              <Minus size={15} />
                            </button>
                            <span className="font-mono text-xs">{qty}</span>
                            <button
                              type="button"
                              className="grid h-8 w-8 place-items-center rounded-full text-ayten-ink hover:bg-ayten-paper-deep disabled:opacity-40"
                              onClick={() => addProduct(product.id, product.trackStock, product.stock)}
                              disabled={
                                product.trackStock && qty >= (product.stock ?? 0)
                              }
                              aria-label="Agregar uno"
                            >
                              <Plus size={15} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn-primary mt-4 w-full !py-2.5"
                            onClick={() => addProduct(product.id, product.trackStock, product.stock)}
                          >
                            <Plus size={15} />
                            Agregar al carrito
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ayten-line bg-ayten-paper/95 px-5 py-3 backdrop-blur-md">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                {cartCount} {cartCount === 1 ? 'artículo' : 'artículos'}
              </p>
              <p className="font-display text-xl leading-none">{formatMxn(cartTotal)}</p>
            </div>
            <button type="button" className="btn-primary" onClick={() => setCartOpen(true)}>
              <ShoppingBag size={16} />
              Ver carrito
            </button>
          </div>
        </div>
      )}

      {cartOpen && (
        <Modal title="Tu carrito" onClose={() => setCartOpen(false)}>
          {cartItems.length === 0 ? (
            <p className="text-sm text-ayten-ink-soft">Tu carrito está vacío.</p>
          ) : (
            <div className="space-y-4">
              {cartItems.map(({ product, quantity }) => (
                <div key={product.id} className="flex gap-3 rounded-2xl border border-ayten-line bg-white/55 p-3">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-ayten-paper-deep/70">
                    {product.images[0] ? (
                      <img src={product.images[0].url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-ayten-ink-soft/40">
                        <Package size={20} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-tight">{product.name}</p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ayten-ink-soft">
                      {formatMxn(product.priceCents)} c/u
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="grid h-7 w-7 place-items-center rounded-full border border-ayten-line"
                          onClick={() => setQuantity(product.id, quantity - 1)}
                          aria-label="Quitar uno"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="w-6 text-center text-sm">{quantity}</span>
                        <button
                          type="button"
                          className="grid h-7 w-7 place-items-center rounded-full border border-ayten-line disabled:opacity-40"
                          onClick={() => addProduct(product.id, product.trackStock, product.stock)}
                          disabled={
                            product.trackStock && quantity >= (product.stock ?? 0)
                          }
                          aria-label="Agregar uno"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <p className="font-semibold">{formatMxn(product.priceCents * quantity)}</p>
                    </div>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-ayten-line pt-4">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">Total</span>
                <span className="font-display text-2xl">{formatMxn(cartTotal)}</span>
              </div>
              <p className="text-xs leading-relaxed text-ayten-ink-soft">
                Para completar tu pedido necesitas iniciar sesión o crear tu cuenta Aytencargo.
                El negocio te contactará por WhatsApp para confirmar disponibilidad y entrega.
              </p>
              <Link
                to={`/${slug}/checkout`}
                onClick={() => setCartOpen(false)}
                className="btn-primary w-full"
              >
                Continuar al checkout
              </Link>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
