import { useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useSearchParams } from 'react-router-dom';
import { AdminCouriersPage } from './pages/AdminCouriersPage';
import { AdminStorePage } from './pages/AdminStorePage';
import { CheckoutPage } from './pages/CheckoutPage';
import { CourierPage } from './pages/CourierPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { StorefrontPage } from './pages/StorefrontPage';

function SsoStart() {
  const [searchParams] = useSearchParams();
  const loggedOut = searchParams.get('bye') === '1';

  useEffect(() => {
    if (loggedOut) return;
    const returnTo = searchParams.get('return_to') ?? searchParams.get('next');
    const slug = searchParams.get('slug');
    const target = new URL('/api/auth/login', window.location.origin);
    if (slug) target.searchParams.set('slug', slug);
    if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
      target.searchParams.set('return_to', returnTo);
    }
    window.location.replace(target.toString());
  }, [loggedOut, searchParams]);

  if (loggedOut) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5">
        <div className="card p-8 text-center">
          <p className="eyebrow">Aytencargo Store</p>
          <h1 className="mt-2 font-display text-3xl">Sesión cerrada</h1>
          <p className="mt-3 text-sm text-ayten-ink-soft">
            Tu sesión de Store se cerró. Puedes volver a entrar con tu cuenta de Aytencargo.
          </p>
          <a href="/api/auth/login" className="btn-primary mt-6 w-full">
            Entrar de nuevo
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center px-5 text-sm text-ayten-ink-soft">
      Redirigiendo a Aytencargo…
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 text-center">
      <div className="card p-8">
        <p className="eyebrow">Aytencargo Store</p>
        <h1 className="mt-2 font-display text-4xl">Página no encontrada</h1>
        <p className="mt-3 text-sm text-ayten-ink-soft">
          El enlace que abriste no existe o cambió.
        </p>
        <Link to="/" className="btn-primary mt-5">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MarketplacePage />} />
        <Route path="/login" element={<SsoStart />} />
        <Route path="/registro" element={<SsoStart />} />
        <Route path="/verificar" element={<SsoStart />} />
        <Route path="/recuperar" element={<SsoStart />} />
        <Route path="/restablecer" element={<SsoStart />} />
        <Route path="/platform" element={<SsoStart />} />
        <Route path="/privacidad" element={<PrivacyPage />} />
        <Route path="/mis-pedidos" element={<MyOrdersPage />} />
        <Route path="/repartidor" element={<CourierPage />} />
        <Route path="/admin/repartidores" element={<AdminCouriersPage />} />
        <Route path="/:slug/panel" element={<AdminStorePage />} />
        <Route path="/:slug/checkout" element={<CheckoutPage />} />
        <Route path="/:slug" element={<StorefrontPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
