import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, Store } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, errorMessage } from '../lib/api';
import type { StoresResponse } from '../lib/types';

export function MarketplacePage() {
  const storesQuery = useQuery({
    queryKey: ['public-stores'],
    queryFn: () => apiFetch<StoresResponse>('/api/public/businesses'),
  });

  const stores = storesQuery.data?.businesses ?? [];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 md:px-8 md:py-14">
        <section className="max-w-3xl">
          <p className="eyebrow">Marketplace local</p>
          <h1 className="mt-4 font-display text-5xl leading-[0.95] tracking-tight md:text-7xl">
            Compra en negocios <em className="font-light italic text-ayten-teal">de tu ciudad.</em>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-ayten-ink-soft">
            Explora las tiendas de Aytencargo, arma tu pedido y coordina la entrega o recolección
            directamente con el negocio.
          </p>
        </section>

        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Tiendas</p>
              <h2 className="mt-2 font-display text-3xl leading-none">Negocios disponibles</h2>
            </div>
            {stores.length > 0 && (
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                {stores.length} {stores.length === 1 ? 'tienda' : 'tiendas'}
              </p>
            )}
          </div>

          {storesQuery.isLoading && <p className="text-sm text-ayten-ink-soft">Cargando tiendas…</p>}
          {storesQuery.error && (
            <p className="rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
              {errorMessage(storesQuery.error)}
            </p>
          )}

          {storesQuery.data && stores.length === 0 && (
            <div className="card p-10 text-center">
              <Store size={32} className="mx-auto text-ayten-teal" />
              <h3 className="mt-4 font-display text-3xl">Todavía no hay tiendas publicadas</h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-ayten-ink-soft">
                Cuando un negocio publique su Store, aparecerá aquí para que sus clientes puedan
                explorarlo y hacer pedidos.
              </p>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {stores.map((store) => (
              <Link
                key={store.id}
                to={`/${store.slug}`}
                className="card group flex flex-col gap-4 p-6 transition hover:-translate-y-0.5 hover:border-ayten-teal/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-ayten-teal/10 text-ayten-teal">
                    <Store size={20} />
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full border border-ayten-line text-ayten-ink-soft transition group-hover:border-ayten-teal group-hover:text-ayten-teal">
                    <ArrowRight size={16} />
                  </span>
                </div>
                <div>
                  <h3 className="font-display text-3xl leading-none">{store.title || store.name}</h3>
                  {store.description && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ayten-ink-soft">
                      {store.description}
                    </p>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  {store.pickupEnabled && (
                    <span className="pill border border-ayten-line bg-white/55 text-ayten-ink-soft">
                      Recoger en tienda
                    </span>
                  )}
                  {store.deliveryEnabled && (
                    <span className="pill border border-ayten-line bg-white/55 text-ayten-ink-soft">
                      <MapPin size={11} className="mr-1" /> Entrega
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-ayten-line/70">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-5 py-6 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-ayten-ink-soft sm:flex-row sm:text-left md:px-8">
          <span>Store hecho con Aytencargo</span>
          <a href="https://aytencargo.com" className="hover:text-ayten-ink">
            aytencargo.com
          </a>
        </div>
      </footer>
    </div>
  );
}
