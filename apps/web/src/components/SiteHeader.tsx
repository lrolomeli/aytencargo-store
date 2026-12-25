import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, ShoppingBag } from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { MeResponse } from '../lib/types';
import { BrandMark } from './BrandMark';

export function SiteHeader() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });

  const me = meQuery.data;
  const isLoggedIn = Boolean(me?.user) && !(meQuery.error instanceof ApiError && meQuery.error.status === 401);

  const loginHref = `/api/auth/login?return_to=${encodeURIComponent(`${location.pathname}${location.search}`)}`;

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

  return (
    <header className="border-b border-ayten-line/80 bg-ayten-paper/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-4 md:px-8">
        <Link to="/" className="flex items-center gap-3 text-ayten-ink" aria-label="Aytencargo Store">
          <span className="text-ayten-teal">
            <BrandMark />
          </span>
          <span className="font-display text-2xl leading-none">aytencargo</span>
          <span className="hidden rounded-full bg-ayten-teal/10 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ayten-teal sm:inline">
            Store
          </span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          <Link to="/" className="btn-ghost !px-2.5 !py-1.5 text-xs">
            Explorar
          </Link>
          {isLoggedIn ? (
            <>
              <Link to="/mis-pedidos" className="btn-ghost !px-2.5 !py-1.5 text-xs">
                <ShoppingBag size={15} />
                <span className="hidden sm:inline">Mis pedidos</span>
              </Link>
              {me?.memberships[0] && (
                <Link
                  to={`/${me.memberships[0].slug}/panel`}
                  className="hidden rounded-full border border-ayten-line bg-white/60 px-3 py-1.5 text-xs font-medium text-ayten-ink-soft sm:inline-flex"
                >
                  Mi panel
                </Link>
              )}
              <Link to="/repartidor" className="btn-ghost !px-2.5 !py-1.5 text-xs">
                Repartidor
              </Link>
              {me?.user.isDeliveryAdmin && (
                <Link to="/admin/repartidores" className="hidden rounded-full border border-ayten-line bg-white/60 px-3 py-1.5 text-xs font-medium text-ayten-ink-soft md:inline-flex">
                  Admin envíos
                </Link>
              )}
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-ghost !px-2.5 !py-1.5 text-xs"
                aria-label="Salir"
                title="Salir"
              >
                <LogOut size={15} />
              </button>
            </>
          ) : (
            <a href={loginHref} className="btn-primary !px-4 !py-2 !text-[10px]">
              Entrar
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
