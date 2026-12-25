import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bike, Check, LogIn, MapPin, Phone } from 'lucide-react';
import { SiteHeader } from '../components/SiteHeader';
import { apiFetch, ApiError, errorMessage } from '../lib/api';
import { formatCentsInput, formatDate, formatMxn, parsePriceInput } from '../lib/format';
import { DELIVERY_STATUS_LABEL } from '../lib/order-status';
import type {
  CourierProfile,
  DeliveryJob,
  MeResponse,
  ProfileResponse,
} from '../lib/types';

export function CourierPage() {
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [fee, setFee] = useState('');
  const [initialized, setInitialized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyJob, setBusyJob] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
  });
  const isUnauthorized = meQuery.error instanceof ApiError && meQuery.error.status === 401;
  const me = isUnauthorized ? undefined : meQuery.data;

  const profileQuery = useQuery({
    queryKey: ['courier-profile'],
    queryFn: () => apiFetch<{ profile: CourierProfile | null }>('/api/courier/profile'),
    enabled: Boolean(me?.user),
  });
  const jobsQuery = useQuery({
    queryKey: ['courier-jobs'],
    queryFn: () => apiFetch<{ jobs: DeliveryJob[] }>('/api/courier/jobs'),
    enabled: Boolean(me?.user),
    refetchInterval: 5000,
  });

  const profile = profileQuery.data?.profile ?? null;

  useEffect(() => {
    if (!profile || initialized) return;
    setPhone(profile.phone);
    setVehicle(profile.vehicle);
    setFee(formatCentsInput(profile.feeCents));
    setInitialized(true);
  }, [profile, initialized]);

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['courier-profile'] }),
      queryClient.invalidateQueries({ queryKey: ['courier-jobs'] }),
    ]);
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (!phone.trim()) {
      setError('Escribe tu teléfono');
      return;
    }
    const feeCents = parsePriceInput(fee);
    if (feeCents === null) {
      setError('Escribe una tarifa válida por envío');
      return;
    }
    setSaving(true);
    try {
      await apiFetch<{ profile: CourierProfile }>('/api/courier/profile', {
        method: 'PATCH',
        body: JSON.stringify({ phone: phone.trim(), vehicle: vehicle.trim(), feeCents }),
      });
      await refreshAll();
      setMessage('Perfil de repartidor guardado');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  const toggleAvailability = async () => {
    if (!profile) return;
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/api/courier/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          phone: profile.phone,
          vehicle: profile.vehicle,
          feeCents: profile.feeCents,
          isAvailable: !profile.isAvailable,
        }),
      });
      await refreshAll();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const advanceJob = async (job: DeliveryJob, status: 'picked_up' | 'delivered') => {
    setBusyJob(job.id);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/api/courier/jobs/${job.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshAll();
      setMessage(
        status === 'picked_up'
          ? 'Entrega marcada como recogida'
          : 'Entrega marcada como entregada',
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusyJob(null);
    }
  };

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
            <h1 className="mt-4 font-display text-4xl leading-none">Repartidor</h1>
            <p className="mt-3 text-sm leading-relaxed text-ayten-ink-soft">
              Inicia sesión con tu cuenta Aytencargo para registrarte como repartidor o consultar
              tus entregas.
            </p>
            <a
              href={`/api/auth/login?return_to=${encodeURIComponent('/repartidor')}`}
              className="btn-primary mt-6 w-full"
            >
              Entrar
            </a>
          </div>
        </main>
      </div>
    );
  }

  const jobs = jobsQuery.data?.jobs ?? [];
  const activeJobs = jobs.filter(
    (job) => job.status === 'assigned' || job.status === 'picked_up',
  );
  const recentJobs = jobs.filter(
    (job) => job.status === 'delivered' || job.status === 'canceled',
  );

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 md:px-8 md:py-12">
        <p className="eyebrow">Delivery</p>
        <h1 className="mt-2 font-display text-4xl leading-none md:text-5xl">
          Panel de repartidor
        </h1>
        <p className="mt-3 text-sm text-ayten-ink-soft">
          Hola {me.user.displayName || me.user.email}. Configura tu tarifa y disponibilidad para que
          los negocios puedan elegirte.
        </p>

        {error && (
          <p className="mt-5 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
            {error}
          </p>
        )}
        {message && (
          <p className="mt-5 flex items-center gap-2 rounded-xl border border-ayten-teal/25 bg-ayten-teal/10 px-4 py-3 text-sm text-ayten-teal-deep">
            <Check size={16} />
            {message}
          </p>
        )}

        <div className="mt-8 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="space-y-5">
            <form className="card space-y-4 p-6" onSubmit={(event) => void saveProfile(event)}>
              <div>
                <p className="eyebrow">Perfil</p>
                <h2 className="mt-2 font-display text-3xl">Datos de repartidor</h2>
              </div>

              {profile && (
                <div
                  className={`rounded-2xl border px-4 py-3 text-sm ${
                    profile.status === 'approved'
                      ? 'border-ayten-teal/25 bg-ayten-teal/10 text-ayten-teal-deep'
                      : profile.status === 'pending'
                        ? 'border-ayten-mustard/40 bg-ayten-mustard/15 text-ayten-ink'
                        : 'border-ayten-clay/30 bg-ayten-clay/10 text-ayten-clay'
                  }`}
                >
                  {profile.status === 'approved' && 'Tu cuenta de repartidor está aprobada.'}
                  {profile.status === 'pending' && 'Tu solicitud está pendiente de aprobación por un administrador.'}
                  {profile.status === 'rejected' && 'Tu solicitud fue rechazada.'}
                  {profile.status === 'suspended' && 'Tu cuenta de repartidor está suspendida.'}
                  {profile.adminNotes ? ` Nota: ${profile.adminNotes}` : ''}
                </div>
              )}

              <div>
                <label className="label" htmlFor="courier-phone">Teléfono / WhatsApp</label>
                <input
                  id="courier-phone"
                  className="input"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  maxLength={40}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="courier-vehicle">Vehículo</label>
                <input
                  id="courier-vehicle"
                  className="input"
                  placeholder="Moto, bicicleta, auto…"
                  value={vehicle}
                  onChange={(event) => setVehicle(event.target.value)}
                  maxLength={120}
                />
              </div>
              <div>
                <label className="label" htmlFor="courier-fee">Tarifa por envío (MXN)</label>
                <input
                  id="courier-fee"
                  className="input"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={fee}
                  onChange={(event) => setFee(event.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-primary w-full" disabled={saving}>
                {saving ? 'Guardando…' : profile ? 'Guardar perfil' : 'Enviar solicitud de repartidor'}
              </button>
            </form>

            {profile?.status === 'approved' && (
              <div className="card p-6">
                <p className="eyebrow">Disponibilidad</p>
                <h2 className="mt-2 font-display text-3xl">
                  {profile.isAvailable ? 'Estás disponible' : 'No estás disponible'}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ayten-ink-soft">
                  Cuando estás disponible, los negocios pueden elegirte para entregar un pedido.
                  Al recibir una entrega pasarás automáticamente a ocupado hasta terminarla.
                </p>
                <button
                  type="button"
                  className={profile.isAvailable ? 'btn-secondary mt-4 w-full' : 'btn-primary mt-4 w-full'}
                  onClick={() => void toggleAvailability()}
                >
                  {profile.isAvailable ? 'Poner como no disponible' : 'Ponerme disponible'}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <p className="eyebrow">Entregas</p>
              <h2 className="mt-2 font-display text-3xl">Pedidos asignados</h2>
            </div>

            {jobsQuery.isLoading && <p className="text-sm text-ayten-ink-soft">Cargando entregas…</p>}

            {jobsQuery.data && activeJobs.length === 0 && (
              <div className="card p-6 text-sm text-ayten-ink-soft">
                No tienes entregas activas por ahora. Mantén tu disponibilidad activa para que los
                negocios puedan elegirte.
              </div>
            )}

            {activeJobs.map((job) => (
              <article key={job.id} className="card space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
                      {job.orderCode} · {job.businessName}
                    </p>
                    <h3 className="mt-1 font-display text-2xl leading-tight">
                      Entrega a {job.customerName}
                    </h3>
                  </div>
                  <span className="pill bg-ayten-blue/15 text-ayten-blue">
                    {DELIVERY_STATUS_LABEL[job.status]}
                  </span>
                </div>
                <div className="space-y-1.5 text-sm text-ayten-ink-soft">
                  <p className="flex items-start gap-2">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-ayten-teal" />
                    <span>
                      <strong className="text-ayten-ink">Recoger:</strong> {job.pickupAddress}
                      {job.pickupPhone ? ` · ${job.pickupPhone}` : ''}
                    </span>
                  </p>
                  <p className="flex items-start gap-2">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-ayten-clay" />
                    <span>
                      <strong className="text-ayten-ink">Entregar:</strong> {job.deliveryAddress}
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone size={14} /> Cliente: {job.customerPhone}
                  </p>
                </div>
                <div className="rounded-xl border border-ayten-line bg-white/55 px-3 py-2 text-xs leading-relaxed text-ayten-ink-soft">
                  {job.itemsSummary.map((item, index) => (
                    <span key={`${job.id}-${index}`} className="mr-3 inline-block">
                      {item.quantity}× {item.name}
                    </span>
                  ))}
                  {job.deliveryNotes && <p className="mt-1">Notas: {job.deliveryNotes}</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ayten-line pt-3">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">
                      Tarifa de envío (pago directo del negocio)
                    </p>
                    <p className="font-display text-2xl">{formatMxn(job.feeCents)}</p>
                  </div>
                  {job.status === 'assigned' ? (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busyJob !== null}
                      onClick={() => void advanceJob(job, 'picked_up')}
                    >
                      {busyJob === job.id ? 'Actualizando…' : 'Marcar recogido'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busyJob !== null}
                      onClick={() => void advanceJob(job, 'delivered')}
                    >
                      {busyJob === job.id ? 'Actualizando…' : 'Marcar entregado'}
                    </button>
                  )}
                </div>
              </article>
            ))}

            {recentJobs.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="eyebrow">Historial reciente</p>
                {recentJobs.slice(0, 8).map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-ayten-line bg-white/40 px-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">
                        {job.orderCode} · {job.businessName}
                      </p>
                      <p className="mt-0.5 text-xs text-ayten-ink-soft">
                        {formatDate(job.assignedAt)} · {DELIVERY_STATUS_LABEL[job.status]}
                      </p>
                    </div>
                    <span className="font-semibold">{formatMxn(job.feeCents)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
