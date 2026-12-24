import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  authenticate,
  loadBusinessAccess,
  requireCsrf,
} from '../../plugins/auth';
import {
  createOrder,
  getCustomerProfile,
  getOrderForCustomer,
  listBusinessOrders,
  listCustomerOrders,
  updateCustomerProfile,
  updateOrderStatus,
} from './orders.service';

const slugParams = z.object({ slug: z.string().min(1).max(80) });
const orderParams = z.object({
  slug: z.string().min(1).max(80),
  orderId: z.string().uuid(),
});
const orderIdParams = z.object({ id: z.string().uuid() });

const createOrderSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.coerce.number().int().min(1).max(999),
      }),
    )
    .min(1),
  fulfillment: z.enum(['pickup', 'delivery']),
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().min(1).max(40),
  deliveryAddress: z.string().trim().max(600).nullable().optional(),
  deliveryNotes: z.string().trim().max(600).nullable().optional(),
});

const profileSchema = z.object({
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(600).optional(),
});

const statusSchema = z.object({
  status: z.enum([
    'pending',
    'confirmed',
    'preparing',
    'ready',
    'out_for_delivery',
    'delivered',
    'canceled',
  ]),
});

export async function ordersRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/customer/profile',
    { preHandler: [authenticate] },
    async (request) => {
      return { profile: await getCustomerProfile(request.auth!.user.id) };
    },
  );

  app.patch(
    '/api/customer/profile',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const body = profileSchema.parse(request.body ?? {});
      return { profile: await updateCustomerProfile(request.auth!.user.id, body) };
    },
  );

  app.post(
    '/api/orders',
    {
      preHandler: [authenticate, requireCsrf],
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = createOrderSchema.parse(request.body ?? {});
      const order = await createOrder(request.auth!.user, body);
      return reply.code(201).send({ order });
    },
  );

  app.get(
    '/api/orders',
    { preHandler: [authenticate] },
    async (request) => {
      return { orders: await listCustomerOrders(request.auth!.user.id) };
    },
  );

  app.get(
    '/api/orders/:id',
    { preHandler: [authenticate] },
    async (request) => {
      const { id } = orderIdParams.parse(request.params);
      return { order: await getOrderForCustomer(request.auth!.user.id, id) };
    },
  );

  app.get(
    '/api/admin/businesses/:slug/orders',
    { preHandler: [authenticate] },
    async (request) => {
      const { slug } = slugParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug);
      return { orders: await listBusinessOrders(access.business.id) };
    },
  );

  app.patch(
    '/api/admin/businesses/:slug/orders/:orderId',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const { slug, orderId } = orderParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      const { status } = statusSchema.parse(request.body ?? {});
      const order = await updateOrderStatus(access.business, orderId, status);
      return { order };
    },
  );
}
