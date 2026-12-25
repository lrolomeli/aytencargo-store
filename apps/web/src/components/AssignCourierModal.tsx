import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bike, Phone } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { formatMxn } from '../lib/format';
import type { CourierProfile, Order } from '../lib/types';
import { Modal } from './Modal';

export function AssignCourierModal({
  slug,
  order,
  onClose,
  onAssigned,
}: {
  slug: string;
  order: Order;
  onClose: () => void;
  onAssigned: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const couriersQuery = useQuery({
    queryKey: ['available-couriers', slug],
    queryFn: () =>
      apiFetch<{ couriers: CourierProfile[] }>(`/api/admin/businesses/${slug}/couriers`),
  });

  const assign = async (courier: CourierProfile) => {
    setBusy(courier.userId);
    setError(null);
    try {
      await apiFetch(`/api/admin/businesses/${slug}/orders/${order.id}/delivery`, {
        method: 'POST',
        body: JSON.stringify({ courierUserId: courier.userId }),
      });
      await onAssigned();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(null);
    }
  };

  const couriers = couriersQuery.data?.couriers ?? [];

  return (
    <Modal title={`Enviar pedido ${order.code} con Delivery`} onClose={onClose}>
      <p className="text-sm leading-relaxed text-ayten-ink-soft">
        Elige un repartidor disponible. El negocio paga directamente al repartidor la tarifa del envío.
      </p>
      {error && (
        <p className="mt-4 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
          {error}
        </p>
      )}
      {couriersQuery.isLoading && <p className="mt-5 text-sm text-ayten-ink-soft">Cargando repartidores…</p>}
      {couriersQuery.error && (
        <p className="mt-5 text-sm text-ayten-clay">{errorMessage(couriersQuery.error)}</p>
      )}
      {couriersQuery.data && couriers.length === 0 && (
        <div className="mt-5 rounded-2xl border border-dashed border-ayten-line bg-white/45 p-6 text-center text-sm text-ayten-ink-soft">
          No hay repartidores aprobados y disponibles en este momento.
        </div>
      )}
      <div className="mt-5 space-y-3">
        {couriers.map((courier) => (
          <div
            key={courier.userId}
            className="flex flex-col gap-3 rounded-2xl border border-ayten-line bg-white/55 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p className="font-semibold">{courier.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ayten-ink-soft">
                {courier.vehicle && (
                  <span className="inline-flex items-center gap-1">
                    <Bike size={13} /> {courier.vehicle}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Phone size={13} /> {courier.phone}
                </span>
              </p>
              <p className="mt-2 font-display text-2xl leading-none">
                {formatMxn(courier.feeCents)}
                <span className="ml-2 font-sans text-[10px] font-medium uppercase tracking-[0.1em] text-ayten-ink-soft">
                  tarifa de envío
                </span>
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              disabled={busy !== null}
              onClick={() => void assign(courier)}
            >
              {busy === courier.userId ? 'Asignando…' : 'Elegir repartidor'}
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
