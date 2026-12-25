import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

interface AppSwitcherProps {
  platformUrl: string;
  catalogUrl: string;
  walletUrl: string;
  restaurantUrl: string;
  platformBusinessId: string | null;
  businessName?: string;
  slug: string;
}

const ICON_PATHS: Record<string, string[]> = {
  wallet: [
    'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z',
    'M4 9h16',
    'M15 14h2',
  ],
  catalogo: [
    'M4 7.5 12 4l8 3.5v9L12 20l-8-3.5v-9Z',
    'M4 7.5 12 11l8-3.5',
    'M12 11v9',
  ],
  restaurant: [
    'M6 3v8a3 3 0 0 0 6 0V3',
    'M9 11v10',
    'M17 3v18',
    'M17 3c-2 2-2 5 0 7',
  ],
  store: [
    'M4 9.5 5.5 5h13L20 9.5',
    'M5 9.5V19h14V9.5',
    'M9 19v-5h6v5',
  ],
};

function AppGlyph({ appKey, color }: { appKey: string; color: string }) {
  return (
    <span
      className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
      style={{ color, backgroundColor: `${color}1a` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {(ICON_PATHS[appKey] ?? ICON_PATHS.store).map((path) => (
          <path key={path} d={path} />
        ))}
      </svg>
    </span>
  );
}

function BrandGlyph() {
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-ayten-teal/10 text-ayten-teal" aria-hidden="true">
      <svg viewBox="0 0 64 40" className="h-7 w-10" fill="none">
        <circle cx="17" cy="20" r="11" stroke="currentColor" strokeWidth="5" />
        <path d="M30 20h24m-8-8 8 8-8 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function AppSwitcher({
  platformUrl,
  catalogUrl,
  walletUrl,
  restaurantUrl,
  platformBusinessId,
  businessName,
  slug,
}: AppSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const platform = platformUrl.replace(/\/+$/, '');
  const catalog = catalogUrl.replace(/\/+$/, '');
  const wallet = walletUrl.replace(/\/+$/, '');
  const restaurant = restaurantUrl.replace(/\/+$/, '');
  const businessId = platformBusinessId ? encodeURIComponent(platformBusinessId) : null;
  const centralHref = businessId ? `${platform}/mi-negocio?negocio=${businessId}` : null;
  const catalogHref = businessId ? `${catalog}/api/auth/login?business_id=${businessId}` : null;
  const walletHref = businessId ? `${wallet}/api/auth/login?business_id=${businessId}` : null;
  const restaurantHref = businessId ? `${restaurant}/api/auth/login?business_id=${businessId}` : null;
  const storeHref = `/${slug}/panel`;
  const tileClass = 'flex flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center transition-colors';

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Cambiar de app"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="as-app-switcher"
        title="Apps"
        onClick={() => setOpen((value) => !value)}
        className={`grid h-10 w-10 place-items-center rounded-full border transition ${
          open ? 'border-ayten-ink bg-ayten-ink text-ayten-paper' : 'border-ayten-line bg-white/70 text-ayten-ink-soft hover:border-ayten-ink hover:text-ayten-ink'
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
          {[4, 12, 20].flatMap((cy) =>
            [4, 12, 20].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.9" />),
          )}
        </svg>
      </button>

      {open && (
        <div
          id="as-app-switcher"
          role="dialog"
          aria-label="Apps de Aytencargo"
          className="fixed inset-x-4 top-20 z-50 rounded-3xl border border-ayten-line bg-ayten-paper p-3 shadow-card sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+12px)] sm:w-[21rem]"
        >
          <div className="flex items-baseline justify-between gap-3 px-2 pb-2">
            <p className="eyebrow">Apps</p>
            {businessName && (
              <p className="truncate font-mono text-[9px] uppercase tracking-[0.12em] text-ayten-ink-soft">{businessName}</p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {centralHref ? (
              <a href={centralHref} onClick={() => setOpen(false)} className={`${tileClass} hover:bg-white/75`}>
                <BrandGlyph />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Aytencargo</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Panel central</span>
              </a>
            ) : (
              <button type="button" disabled className={`${tileClass} cursor-not-allowed opacity-55`}>
                <BrandGlyph />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Aytencargo</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Panel central</span>
              </button>
            )}

            {walletHref ? (
              <a href={walletHref} onClick={() => setOpen(false)} className={`${tileClass} hover:bg-white/75`}>
                <AppGlyph appKey="wallet" color="#1c6b64" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Wallet</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </a>
            ) : (
              <button type="button" disabled className={`${tileClass} cursor-not-allowed opacity-55`}>
                <AppGlyph appKey="wallet" color="#1c6b64" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Wallet</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </button>
            )}

            {catalogHref ? (
              <a href={catalogHref} onClick={() => setOpen(false)} className={`${tileClass} hover:bg-white/75`}>
                <AppGlyph appKey="catalogo" color="#c45a35" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Catálogo</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </a>
            ) : (
              <button type="button" disabled className={`${tileClass} cursor-not-allowed opacity-55`}>
                <AppGlyph appKey="catalogo" color="#c45a35" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Catálogo</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </button>
            )}

            <a href={storeHref} onClick={() => setOpen(false)} aria-current="page" className={`${tileClass} bg-white/70 ring-2 ring-ayten-teal/35 hover:bg-white/90`}>
              <AppGlyph appKey="store" color="#2d5a86" />
              <span className="text-xs font-semibold leading-tight text-ayten-ink">Store</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Panel</span>
            </a>

            {restaurantHref ? (
              <a href={restaurantHref} onClick={() => setOpen(false)} className={`${tileClass} hover:bg-white/75`}>
                <AppGlyph appKey="restaurant" color="#dfa63c" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Restaurante</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </a>
            ) : (
              <button type="button" disabled className={`${tileClass} cursor-not-allowed opacity-55`}>
                <AppGlyph appKey="restaurant" color="#dfa63c" />
                <span className="text-xs font-semibold leading-tight text-ayten-ink">Restaurante</span>
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">Abrir</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
