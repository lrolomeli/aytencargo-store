import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Check, Shield, Phone, X } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, ApiError, errorMessage } from '../lib/api';
import { formatMxn } from '../lib/format';
import type { CourierProfile, MeResponse } from '../lib/types';

const STATUS_LABEL: Record<CourierProfile['status'], string> = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  rejected: 'Rechazado',
  suspended: 'Suspendido',
};

export function AdminCouriersPage() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });
  const isUnauthorized = meQuery.error instanceof ApiError && meQuery.error.status === 401;
  const me = isUnauthorized ? undefined : meQuery.data;

  useEffect(() => {
    if (!isUnauthorized) return;
    window.location.assign(
      `/api/auth/login?return_to=${encodeURIComponent('/admin/repartidores')}`,
    );
  }, [isUnauthorized]);

  const couriersQuery = useQuery({
    queryKey: ['admin-couriers'],
    queryFn: () => apiFetch<{ couriers: CourierProfile[] }>('/api/admin/couriers'),
    enabled: Boolean(me?.user.isDeliveryAdmin),
  });

  const changeStatus = async (
    courier: CourierProfile,
    status: CourierProfile['status'],
  ) => {
    if (status === 'suspended' && !window.confirm(`¿Suspender a ${courier.name}?`)) return;
    try {
      await apiFetch(`/api/admin/couriers/${courier.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-couriers'] });
    } catch (caught) {
      window.alert(errorMessage(caught));
    }
  };

  const couriers = couriersQuery.data?.couriers ?? [];

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 md:px-8 md:py-12">
        <p className="eyebrow">Administración</p>
        <h1 className="mt-2 font-display text-4xl leading-none md:text-5xl">
          Repartidores
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ayten-ink-soft">
          Aprueba o suspende cuentas de repartidor. Los repartidores usan su cuenta Aytencargo y
          definen su propia tarifa por envío.
        </p>

        {meQuery.isLoading && <p className="mt-8 text-sm text-ayten-ink-soft">Cargando…</p>}
        {me && !me.user.isDeliveryAdmin && (
          <div className="card mt-8 p-8 text-center">
            <Shield size={30} className="mx-auto text-ayten-clay" />
            <h2 className="mt-4 font-display text-3xl">Acceso restringido</h2>
            <p className="mt-2 text-sm text-ayten-ink-soft">
              Esta sección solo está disponible para administradores de Delivery.
            </p>
          </div>
        )}

        {me?.user.isDeliveryAdmin && (
          <>
            {couriersQuery.isLoading && (
              <p className="mt-8 text-sm text-ayten-ink-soft">Cargando repartidores…</p>
            )}
            {couriersQuery.error && (
              <p className="mt-8 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
                {errorMessage(couriersQuery.error)}
              </p>
            )}
            {couriersQuery.data && couriers.length === 0 && (
              <div className="card mt-8 p-10 text-center">
                <Bike size={32} className="mx-auto text-ayten-teal" />
                <h2 className="mt-4 font-display text-3xl">Aún no hay repartidores</h2>
                <p className="mt-2 text-sm text-ayten-ink-soft">
                  Cuando una cuenta Aytencargo se registre como repartidor aparecerá aquí.
                </p>
              </div>
            )}
            <div className="mt-8 space-y-3">
              {couriers.map((courier) => (
                <article key={courier.userId} className="card p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-2xl leading-tight">{courier.name}</h2>
                        <span
                          className={`pill ${
                            courier.status === 'approved'
                              ? 'bg-ayten-teal/10 text-ayten-teal'
                              : courier.status === 'pending'
                                ? 'bg-ayten-mustard/20 text-ayten-ink'
                                : 'bg-ayten-clay/10 text-ayten-clay'
                          }`}
                        >
                          {STATUS_LABEL[courier.status]}
                        </span>
                        {courier.status === 'approved' && (
                          <span className="pill border border-ayten-line bg-white/60 text-ayten-ink-soft">
                            {courier.isAvailable ? 'Disponible' : 'No disponible'}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-ayten-ink-soft">{courier.email}</p>
                      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ayten-ink-soft">
                        <span className="inline-flex items-center gap-1">
                          <Phone size={13} /> {courier.phone || 'Sin teléfono'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Bike size={13} /> {courier.vehicle || 'Sin vehículo'}
                        </span>
                        <span>Tarifa: {formatMxn(courier.feeCents)}</span>
                      </p>
                      {courier.adminNotes && (
                        <p className="mt-2 text-xs text-ayten-ink-soft">Nota: {courier.adminNotes}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {courier.status !== 'approved' && (
                        <button
                          type="button"
                          className="btn-primary !px-4 !py-2"
                          onClick={() => void changeStatus(courier, 'approved')}
                        >
                          <Check size={15} />
                          Aprobar
                        </button>
                      )}
                      {courier.status !== 'rejected' && courier.status !== 'approved' && (
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => void changeStatus(courier, 'rejected')}
                        >
                          <X size={15} />
                          Rechazar
                        </button>
                      )}
                      {courier.status === 'approved' && (
                        <button
                          type="button"
                          className="btn-danger"
                          onClick={() => void changeStatus(courier, 'suspended')}
                        >
                          Suspender
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
