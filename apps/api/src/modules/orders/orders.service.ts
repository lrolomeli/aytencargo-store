import { randomBytes, randomUUID } from 'node:crypto';
import { query, queryOne, withTransaction } from '../../db/client';
import { badRequest, conflict, notFound } from '../../lib/errors';
import {
  commitStock,
  getCatalogWithSync,
  releaseStock,
  reserveStock,
} from '../../lib/catalog-client';
import { canTransition } from '../../lib/order-status';
import type {
  BusinessRow,
  Fulfillment,
  OrderItemRow,
  OrderRow,
  OrderStatus,
} from '../../types/domain';

export interface OrderItemDto {
  id: string;
  productId: string;
  productName: string;
  productSku: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  imageUrl: string | null;
}

export interface OrderDto {
  id: string;
  code: string;
  businessId: string;
  businessSlug: string | null;
  businessName: string | null;
  customerUserId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  fulfillment: Fulfillment;
  deliveryAddress: string | null;
  deliveryNotes: string | null;
  status: OrderStatus;
  subtotalCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  canceledAt: string | null;
  items: OrderItemDto[];
}

type OrderWithBusinessRow = OrderRow & {
  business_slug: string | null;
  business_name: string | null;
};

function mapItem(row: OrderItemRow): OrderItemDto {
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name,
    productSku: row.product_sku,
    unitPriceCents: row.unit_price_cents,
    quantity: row.quantity,
    lineTotalCents: row.line_total_cents,
    imageUrl: row.image_url,
  };
}

function mapOrder(row: OrderWithBusinessRow, items: OrderItemDto[]): OrderDto {
  return {
    id: row.id,
    code: row.code,
    businessId: row.business_id,
    businessSlug: row.business_slug,
    businessName: row.business_name,
    customerUserId: row.customer_user_id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email,
    fulfillment: row.fulfillment,
    deliveryAddress: row.delivery_address,
    deliveryNotes: row.delivery_notes,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    confirmedAt: row.confirmed_at?.toISOString() ?? null,
    canceledAt: row.canceled_at?.toISOString() ?? null,
    items,
  };
}

async function loadItemsByOrder(orderIds: string[]): Promise<Map<string, OrderItemDto[]>> {
  const map = new Map<string, OrderItemDto[]>();
  if (orderIds.length === 0) return map;
  const rows = await query<OrderItemRow>(
    'select * from order_items where order_id = any($1::uuid[]) order by created_at asc',
    [orderIds],
  );
  for (const row of rows) {
    const list = map.get(row.order_id) ?? [];
    list.push(mapItem(row));
    map.set(row.order_id, list);
  }
  return map;
}

async function hydrateOrders(rows: OrderWithBusinessRow[]): Promise<OrderDto[]> {
  const items = await loadItemsByOrder(rows.map((row) => row.id));
  return rows.map((row) => mapOrder(row, items.get(row.id) ?? []));
}

const ORDER_SELECT = `
  select
    o.*,
    b.slug as business_slug,
    b.name as business_name
  from orders o
  join businesses b on b.id = o.business_id
`;

export interface CreateOrderInput {
  slug: string;
  items: Array<{ productId: string; quantity: number }>;
  fulfillment: Fulfillment;
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string | null;
  deliveryNotes?: string | null;
}

function normalizeItems(items: CreateOrderInput['items']) {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.quantity);
  }
  return [...totals.entries()].map(([productId, quantity]) => ({ productId, quantity }));
}

export async function createOrder(
  user: { id: string; email: string },
  input: CreateOrderInput,
): Promise<OrderDto> {
  const items = normalizeItems(input.items);
  if (items.length === 0) throw badRequest('EMPTY_ITEMS', 'Tu carrito está vacío');

  const business = await queryOne<BusinessRow>(
    `
      select * from businesses
      where slug = $1 and is_active = true and is_published = true
      limit 1
    `,
    [input.slug],
  );
  if (!business) {
    throw badRequest('STORE_NOT_AVAILABLE', 'Esta tienda no está disponible');
  }
  if (input.fulfillment === 'pickup' && !business.pickup_enabled) {
    throw badRequest('PICKUP_DISABLED', 'Esta tienda no permite recoger en tienda');
  }
  if (input.fulfillment === 'delivery' && !business.delivery_enabled) {
    throw badRequest('DELIVERY_DISABLED', 'Esta tienda no ofrece entrega a domicilio');
  }

  const customerName = input.customerName.trim();
  const customerPhone = input.customerPhone.trim();
  const deliveryAddress = input.deliveryAddress?.trim() || null;
  const deliveryNotes = input.deliveryNotes?.trim() || null;
  if (!customerName) throw badRequest('NAME_REQUIRED', 'Escribe tu nombre');
  if (!customerPhone) throw badRequest('PHONE_REQUIRED', 'Escribe tu teléfono');
  if (input.fulfillment === 'delivery' && !deliveryAddress) {
    throw badRequest('ADDRESS_REQUIRED', 'Escribe la dirección de entrega');
  }

  const catalog = await getCatalogWithSync(business);
  const productMap = new Map(catalog.products.map((product) => [product.id, product]));

  const snapshots: Array<{
    productId: string;
    productName: string;
    productSku: string | null;
    unitPriceCents: number;
    quantity: number;
    lineTotalCents: number;
    imageUrl: string | null;
  }> = [];

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product || !product.isActive) {
      throw badRequest(
        'PRODUCT_UNAVAILABLE',
        'Uno de los productos de tu carrito ya no está disponible',
      );
    }
    if (item.quantity > product.stock) {
      throw conflict(
        'OUT_OF_STOCK',
        `No hay suficiente inventario para ${product.name}`,
        {
          productId: product.id,
          requested: item.quantity,
          available: product.stock,
        },
      );
    }
    snapshots.push({
      productId: product.id,
      productName: product.name,
      productSku: product.sku,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
      lineTotalCents: product.priceCents * item.quantity,
      imageUrl: product.images[0]?.url ?? null,
    });
  }

  const subtotalCents = snapshots.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const orderId = randomUUID();
  const code = `PED-${randomBytes(4).toString('hex').toUpperCase()}`;

  if (business.platform_business_id) {
    await reserveStock({
      platformBusinessId: business.platform_business_id,
      externalRef: orderId,
      items: items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });
  }

  try {
    await withTransaction(async (client) => {
      await client.query(
        `
          insert into orders (
            id, code, business_id, customer_user_id,
            customer_name, customer_phone, customer_email,
            fulfillment, delivery_address, delivery_notes,
            status, subtotal_cents, total_cents
          )
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending', $11, $12)
        `,
        [
          orderId,
          code,
          business.id,
          user.id,
          customerName,
          customerPhone,
          user.email.toLowerCase(),
          input.fulfillment,
          input.fulfillment === 'delivery' ? deliveryAddress : null,
          deliveryNotes,
          subtotalCents,
          subtotalCents,
        ],
      );
      for (const snapshot of snapshots) {
        await client.query(
          `
            insert into order_items (
              order_id, product_id, product_name, product_sku,
              unit_price_cents, quantity, line_total_cents, image_url
            )
            values ($1, $2, $3, $4, $5, $6, $7, $8)
          `,
          [
            orderId,
            snapshot.productId,
            snapshot.productName,
            snapshot.productSku,
            snapshot.unitPriceCents,
            snapshot.quantity,
            snapshot.lineTotalCents,
            snapshot.imageUrl,
          ],
        );
      }
      await client.query(
        `
          insert into customer_profiles (user_id, phone, address, updated_at)
          values ($1, $2, $3, now())
          on conflict (user_id)
          do update set phone = excluded.phone,
                        address = case when excluded.address <> '' then excluded.address else customer_profiles.address end,
                        updated_at = now()
        `,
        [user.id, customerPhone, input.fulfillment === 'delivery' ? deliveryAddress ?? '' : ''],
      );
    });
  } catch (error) {
    if (business.platform_business_id) {
      await releaseStock({
        platformBusinessId: business.platform_business_id,
        externalRef: orderId,
      }).catch(() => undefined);
    }
    throw error;
  }

  return getOrderForCustomer(user.id, orderId);
}

export async function getOrderForCustomer(userId: string, orderId: string): Promise<OrderDto> {
  const row = await queryOne<OrderWithBusinessRow>(
    `${ORDER_SELECT} where o.id = $1 and o.customer_user_id = $2 limit 1`,
    [orderId, userId],
  );
  if (!row) throw notFound('ORDER_NOT_FOUND', 'Pedido no encontrado');
  const [order] = await hydrateOrders([row]);
  return order!;
}

export async function listCustomerOrders(userId: string): Promise<OrderDto[]> {
  const rows = await query<OrderWithBusinessRow>(
    `${ORDER_SELECT} where o.customer_user_id = $1 order by o.created_at desc`,
    [userId],
  );
  return hydrateOrders(rows);
}

export async function listBusinessOrders(businessId: string): Promise<OrderDto[]> {
  const rows = await query<OrderWithBusinessRow>(
    `${ORDER_SELECT} where o.business_id = $1 order by o.created_at desc`,
    [businessId],
  );
  return hydrateOrders(rows);
}

export async function updateOrderStatus(
  business: BusinessRow,
  orderId: string,
  nextStatus: OrderStatus,
): Promise<OrderDto> {
  const current = await queryOne<OrderRow>(
    'select * from orders where id = $1 and business_id = $2 limit 1',
    [orderId, business.id],
  );
  if (!current) throw notFound('ORDER_NOT_FOUND', 'Pedido no encontrado');
  if (current.status === nextStatus) {
    return getOrderByIdForBusiness(business.id, orderId);
  }
  if (!canTransition(current.status, nextStatus)) {
    throw badRequest(
      'INVALID_STATUS_TRANSITION',
      'No se puede cambiar el pedido a ese estado',
    );
  }

  if (business.platform_business_id) {
    if (nextStatus === 'confirmed' && current.status === 'pending') {
      await commitStock({
        platformBusinessId: business.platform_business_id,
        externalRef: orderId,
      }).catch((error) => {
        console.warn('No se pudo confirmar la reserva de inventario', error);
      });
    }
    if (nextStatus === 'canceled') {
      await releaseStock({
        platformBusinessId: business.platform_business_id,
        externalRef: orderId,
      });
    }
  }

  await query(
    `
      update orders
      set status = $2,
          updated_at = now(),
          confirmed_at = case when $2 = 'confirmed' then coalesce(confirmed_at, now()) else confirmed_at end,
          canceled_at = case when $2 = 'canceled' then coalesce(canceled_at, now()) else canceled_at end
      where id = $1 and business_id = $3
    `,
    [orderId, nextStatus, business.id],
  );
  return getOrderByIdForBusiness(business.id, orderId);
}

async function getOrderByIdForBusiness(businessId: string, orderId: string): Promise<OrderDto> {
  const row = await queryOne<OrderWithBusinessRow>(
    `${ORDER_SELECT} where o.id = $1 and o.business_id = $2 limit 1`,
    [orderId, businessId],
  );
  if (!row) throw notFound('ORDER_NOT_FOUND', 'Pedido no encontrado');
  const [order] = await hydrateOrders([row]);
  return order!;
}

export async function getCustomerProfile(userId: string) {
  const row = await queryOne<{ phone: string; address: string }>(
    'select phone, address from customer_profiles where user_id = $1 limit 1',
    [userId],
  );
  return row ? { phone: row.phone, address: row.address } : null;
}

export async function updateCustomerProfile(
  userId: string,
  input: { phone?: string; address?: string },
) {
  const row = await queryOne<{ phone: string; address: string }>(
    `
      insert into customer_profiles (user_id, phone, address, updated_at)
      values ($1, $2, $3, now())
      on conflict (user_id)
      do update set phone = coalesce($2, customer_profiles.phone),
                    address = coalesce($3, customer_profiles.address),
                    updated_at = now()
      returning phone, address
    `,
    [userId, input.phone ?? null, input.address ?? null],
  );
  return { phone: row!.phone, address: row!.address };
}
