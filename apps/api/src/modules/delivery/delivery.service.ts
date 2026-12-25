import { env } from '../../config/env';
import { query, queryOne, withTransaction } from '../../db/client';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type {
  BusinessRow,
  CourierProfileRow,
  CourierStatus,
  DeliveryJobRow,
  DeliveryJobStatus,
  OrderItemRow,
  OrderRow,
} from '../../types/domain';

export interface CourierProfileDto {
  userId: string;
  name: string;
  email: string;
  phone: string;
  vehicle: string;
  feeCents: number;
  isAvailable: boolean;
  status: CourierStatus;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
}

export interface DeliveryJobDto {
  id: string;
  orderId: string;
  orderCode: string;
  orderStatus: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  pickupAddress: string;
  pickupPhone: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  deliveryNotes: string | null;
  itemsSummary: Array<{ name: string; quantity: number }>;
  feeCents: number;
  status: DeliveryJobStatus;
  assignedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  canceledAt: string | null;
  courierUserId: string;
  courierName: string;
  courierPhone: string;
}

type CourierJoinedRow = CourierProfileRow & {
  display_name: string;
  email: string;
};

type DeliveryJobJoinedRow = DeliveryJobRow & {
  order_code: string;
  order_status: string;
  business_name: string;
  business_slug: string;
  courier_name: string;
  courier_phone: string;
};

export function isDeliveryAdmin(email: string): boolean {
  return env.deliveryAdminEmails.includes(email.trim().toLowerCase());
}

function mapCourier(row: CourierJoinedRow): CourierProfileDto {
  return {
    userId: row.user_id,
    name: row.display_name,
    email: row.email,
    phone: row.phone,
    vehicle: row.vehicle,
    feeCents: row.fee_cents,
    isAvailable: row.is_available,
    status: row.status,
    adminNotes: row.admin_notes,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    approvedAt: row.approved_at?.toISOString() ?? null,
  };
}

function mapJob(row: DeliveryJobJoinedRow, courierPhoneFallback = ''): DeliveryJobDto {
  return {
    id: row.id,
    orderId: row.order_id,
    orderCode: row.order_code,
    orderStatus: row.order_status,
    businessId: row.business_id,
    businessName: row.business_name,
    businessSlug: row.business_slug,
    pickupAddress: row.pickup_address,
    pickupPhone: row.pickup_phone,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    deliveryAddress: row.delivery_address,
    deliveryNotes: row.delivery_notes,
    itemsSummary: row.items_summary ?? [],
    feeCents: row.fee_cents,
    status: row.status,
    assignedAt: row.assigned_at.toISOString(),
    pickedUpAt: row.picked_up_at?.toISOString() ?? null,
    deliveredAt: row.delivered_at?.toISOString() ?? null,
    canceledAt: row.canceled_at?.toISOString() ?? null,
    courierUserId: row.courier_user_id,
    courierName: row.courier_name,
    courierPhone: row.courier_phone || courierPhoneFallback,
  };
}

async function findCourierProfile(userId: string): Promise<CourierProfileDto | null> {
  const row = await queryOne<CourierJoinedRow>(
    `
      select cp.*, pp.display_name, pp.email
      from courier_profiles cp
      join platform_profiles pp on pp.id = cp.user_id
      where cp.user_id = $1
      limit 1
    `,
    [userId],
  );
  return row ? mapCourier(row) : null;
}

export async function getCourierProfile(userId: string): Promise<CourierProfileDto | null> {
  return findCourierProfile(userId);
}

export async function upsertCourierProfile(
  userId: string,
  input: { phone: string; vehicle: string; feeCents: number; isAvailable?: boolean },
): Promise<CourierProfileDto> {
  const existing = await findCourierProfile(userId);
  if (!existing) {
    await query(
      `
        insert into courier_profiles (user_id, phone, vehicle, fee_cents, is_available, status)
        values ($1, $2, $3, $4, false, 'pending')
      `,
      [userId, input.phone.trim(), input.vehicle.trim(), input.feeCents],
    );
  } else {
    const canToggle = existing.status === 'approved' && input.isAvailable !== undefined;
    await query(
      `
        update courier_profiles
        set phone = $2,
            vehicle = $3,
            fee_cents = $4,
            is_available = case when $5 = true then $6 else is_available end,
            updated_at = now()
        where user_id = $1
      `,
      [
        userId,
        input.phone.trim(),
        input.vehicle.trim(),
        input.feeCents,
        canToggle,
        input.isAvailable ?? false,
      ],
    );
  }
  return (await findCourierProfile(userId))!;
}

export async function listAdminCouriers(): Promise<CourierProfileDto[]> {
  const rows = await query<CourierJoinedRow>(
    `
      select cp.*, pp.display_name, pp.email
      from courier_profiles cp
      join platform_profiles pp on pp.id = cp.user_id
      order by case cp.status when 'pending' then 0 when 'approved' then 1 else 2 end,
               cp.created_at asc
    `,
  );
  return rows.map(mapCourier);
}

export async function updateCourierStatus(
  userId: string,
  input: { status: CourierStatus; adminNotes?: string },
): Promise<CourierProfileDto> {
  const row = await queryOne<CourierProfileRow>(
    `
      update courier_profiles
      set status = $2,
          admin_notes = coalesce($3, admin_notes),
          is_available = case when $2 = 'approved' then is_available else false end,
          approved_at = case when $2 = 'approved' then coalesce(approved_at, now()) else approved_at end,
          updated_at = now()
      where user_id = $1
      returning *
    `,
    [userId, input.status, input.adminNotes ?? null],
  );
  if (!row) throw notFound('COURIER_NOT_FOUND', 'Repartidor no encontrado');
  return (await findCourierProfile(userId))!;
}

export async function listAvailableCouriers() {
  const rows = await query<CourierJoinedRow>(
    `
      select cp.*, pp.display_name, pp.email
      from courier_profiles cp
      join platform_profiles pp on pp.id = cp.user_id
      where cp.status = 'approved'
        and cp.is_available = true
        and not exists (
          select 1 from delivery_jobs dj
          where dj.courier_user_id = cp.user_id
            and dj.status in ('assigned', 'picked_up')
        )
      order by cp.fee_cents asc, pp.display_name asc
    `,
  );
  return rows.map(mapCourier);
}

const JOB_SELECT = `
  select
    dj.*,
    o.code as order_code,
    o.status as order_status,
    b.name as business_name,
    b.slug as business_slug,
    pp.display_name as courier_name,
    coalesce(cp.phone, '') as courier_phone
  from delivery_jobs dj
  join orders o on o.id = dj.order_id
  join businesses b on b.id = dj.business_id
  join platform_profiles pp on pp.id = dj.courier_user_id
  left join courier_profiles cp on cp.user_id = dj.courier_user_id
`;

export async function listCourierJobs(userId: string): Promise<DeliveryJobDto[]> {
  const rows = await query<DeliveryJobJoinedRow>(
    `${JOB_SELECT} where dj.courier_user_id = $1 order by dj.assigned_at desc limit 30`,
    [userId],
  );
  return rows.map((row) => mapJob(row));
}

export async function getDeliveryJob(jobId: string): Promise<DeliveryJobDto> {
  const row = await queryOne<DeliveryJobJoinedRow>(
    `${JOB_SELECT} where dj.id = $1 limit 1`,
    [jobId],
  );
  if (!row) throw notFound('DELIVERY_NOT_FOUND', 'Entrega no encontrada');
  return mapJob(row);
}

export async function createDeliveryJob(
  business: BusinessRow,
  orderId: string,
  courierUserId: string,
): Promise<DeliveryJobDto> {
  if (!business.pickup_address.trim() || !business.contact_phone.trim()) {
    throw badRequest(
      'PICKUP_ADDRESS_REQUIRED',
      'Configura la dirección de recogida y el teléfono de contacto en Ajustes',
    );
  }

  const jobId = await withTransaction(async (client) => {
    const orderResult = await client.query<OrderRow>(
      'select * from orders where id = $1 and business_id = $2 limit 1 for update',
      [orderId, business.id],
    );
    const order = orderResult.rows[0];
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Pedido no encontrado');
    if (order.fulfillment !== 'delivery' || !order.delivery_address?.trim()) {
      throw badRequest('ORDER_NOT_DELIVERABLE', 'Este pedido no tiene entrega a domicilio');
    }
    if (order.status !== 'ready') {
      throw badRequest('ORDER_NOT_READY', 'Marca el pedido como listo antes de enviarlo con Delivery');
    }

    const activeJob = await client.query<{ id: string }>(
      `select id from delivery_jobs
       where order_id = $1 and status in ('assigned', 'picked_up', 'delivered')
       limit 1`,
      [order.id],
    );
    if ((activeJob.rowCount ?? 0) > 0) {
      throw conflict('DELIVERY_EXISTS', 'Este pedido ya tiene un repartidor asignado');
    }

    const courierResult = await client.query<CourierJoinedRow>(
      `
        select cp.*, pp.display_name, pp.email
        from courier_profiles cp
        join platform_profiles pp on pp.id = cp.user_id
        where cp.user_id = $1
        limit 1
        for update of cp
      `,
      [courierUserId],
    );
    const courier = courierResult.rows[0];
    if (!courier || courier.status !== 'approved' || !courier.is_available) {
      throw conflict('COURIER_NOT_AVAILABLE', 'El repartidor ya no está disponible');
    }
    const courierBusy = await client.query<{ id: string }>(
      `select id from delivery_jobs
       where courier_user_id = $1 and status in ('assigned', 'picked_up')
       limit 1`,
      [courierUserId],
    );
    if ((courierBusy.rowCount ?? 0) > 0) {
      throw conflict('COURIER_NOT_AVAILABLE', 'El repartidor ya tiene una entrega activa');
    }

    const itemsResult = await client.query<OrderItemRow>(
      'select * from order_items where order_id = $1 order by created_at asc',
      [order.id],
    );
    const itemsSummary = itemsResult.rows.map((item) => ({
      name: item.product_name,
      quantity: item.quantity,
    }));

    const inserted = await client.query<DeliveryJobRow>(
      `
        insert into delivery_jobs (
          order_id, business_id, courier_user_id,
          pickup_address, pickup_phone,
          customer_name, customer_phone,
          delivery_address, delivery_notes,
          items_summary, fee_cents, status
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 'assigned')
        returning *
      `,
      [
        order.id,
        business.id,
        courierUserId,
        business.pickup_address.trim(),
        business.contact_phone.trim(),
        order.customer_name,
        order.customer_phone,
        order.delivery_address,
        order.delivery_notes,
        JSON.stringify(itemsSummary),
        courier.fee_cents,
      ],
    );
    await client.query(
      'update courier_profiles set is_available = false, updated_at = now() where user_id = $1',
      [courierUserId],
    );
    return inserted.rows[0]!.id;
  });

  return getDeliveryJob(jobId);
}

export async function updateCourierJobStatus(
  userId: string,
  jobId: string,
  nextStatus: 'picked_up' | 'delivered',
): Promise<DeliveryJobDto> {
  await withTransaction(async (client) => {
    const result = await client.query<DeliveryJobRow & { order_status: string }>(
      `
        select dj.*, o.status as order_status
        from delivery_jobs dj
        join orders o on o.id = dj.order_id
        where dj.id = $1 and dj.courier_user_id = $2
        limit 1
        for update of dj, o
      `,
      [jobId, userId],
    );
    const job = result.rows[0];
    if (!job) throw notFound('DELIVERY_NOT_FOUND', 'Entrega no encontrada');
    if (nextStatus === 'picked_up') {
      if (job.status !== 'assigned') {
        throw badRequest('INVALID_DELIVERY_STATUS', 'La entrega ya fue recogida o finalizada');
      }
      if (!['ready', 'out_for_delivery'].includes(job.order_status)) {
        throw badRequest('ORDER_NOT_READY', 'El pedido aún no está listo para recoger');
      }
      await client.query(
        `update delivery_jobs
         set status = 'picked_up', picked_up_at = now(), updated_at = now()
         where id = $1`,
        [job.id],
      );
      await client.query(
        `update orders set status = 'out_for_delivery', updated_at = now()
         where id = $1 and status in ('ready', 'out_for_delivery')`,
        [job.order_id],
      );
      return;
    }

    if (job.status !== 'picked_up') {
      throw badRequest('INVALID_DELIVERY_STATUS', 'Primero debes marcar la entrega como recogida');
    }
    await client.query(
      `update delivery_jobs
       set status = 'delivered', delivered_at = now(), updated_at = now()
       where id = $1`,
      [job.id],
    );
    await client.query(
      `update orders set status = 'delivered', updated_at = now()
       where id = $1 and status in ('ready', 'out_for_delivery')`,
      [job.order_id],
    );
    await client.query(
      `update courier_profiles
       set is_available = (status = 'approved'), updated_at = now()
       where user_id = $1`,
      [userId],
    );
  });

  return getDeliveryJob(jobId);
}
