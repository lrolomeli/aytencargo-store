import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { forbidden } from '../../lib/errors';
import {
  authenticate,
  loadBusinessAccess,
  requireCsrf,
} from '../../plugins/auth';
import {
  createDeliveryJob,
  getCourierProfile,
  isDeliveryAdmin,
  listAdminCouriers,
  listAvailableCouriers,
  listCourierJobs,
  updateCourierJobStatus,
  updateCourierStatus,
  upsertCourierProfile,
} from './delivery.service';

function requireDeliveryAdmin(request: FastifyRequest): void {
  if (!request.auth || !isDeliveryAdmin(request.auth.user.email)) {
    throw forbidden('FORBIDDEN_ROLE', 'No tienes permisos de administrador de Delivery');
  }
}

const slugParams = z.object({ slug: z.string().min(1).max(80) });
const orderParams = z.object({
  slug: z.string().min(1).max(80),
  orderId: z.string().uuid(),
});
const jobParams = z.object({ id: z.string().uuid() });
const courierParams = z.object({ userId: z.string().uuid() });

const profileSchema = z.object({
  phone: z.string().trim().min(1).max(40),
  vehicle: z.string().trim().max(120).default(''),
  feeCents: z.coerce.number().int().min(0).max(999_999_999),
  isAvailable: z.boolean().optional(),
});

const jobStatusSchema = z.object({
  status: z.enum(['picked_up', 'delivered']),
});

const adminCourierSchema = z.object({
  status: z.enum(['approved', 'rejected', 'suspended', 'pending']),
  adminNotes: z.string().trim().max(500).optional(),
});

const assignSchema = z.object({
  courierUserId: z.string().uuid(),
});

export async function deliveryRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/courier/profile',
    { preHandler: [authenticate] },
    async (request) => {
      return { profile: await getCourierProfile(request.auth!.user.id) };
    },
  );

  app.patch(
    '/api/courier/profile',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const body = profileSchema.parse(request.body ?? {});
      return { profile: await upsertCourierProfile(request.auth!.user.id, body) };
    },
  );

  app.get(
    '/api/courier/jobs',
    { preHandler: [authenticate] },
    async (request) => {
      return { jobs: await listCourierJobs(request.auth!.user.id) };
    },
  );

  app.patch(
    '/api/courier/jobs/:id',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const { id } = jobParams.parse(request.params);
      const body = jobStatusSchema.parse(request.body ?? {});
      const job = await updateCourierJobStatus(request.auth!.user.id, id, body.status);
      return { job };
    },
  );

  app.get(
    '/api/admin/couriers',
    { preHandler: [authenticate] },
    async (request) => {
      requireDeliveryAdmin(request);
      return { couriers: await listAdminCouriers() };
    },
  );

  app.patch(
    '/api/admin/couriers/:userId',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      requireDeliveryAdmin(request);
      const { userId } = courierParams.parse(request.params);
      const body = adminCourierSchema.parse(request.body ?? {});
      const courier = await updateCourierStatus(userId, body);
      return { courier };
    },
  );

  app.get(
    '/api/admin/businesses/:slug/couriers',
    { preHandler: [authenticate] },
    async (request) => {
      const { slug } = slugParams.parse(request.params);
      await loadBusinessAccess(request, slug);
      return { couriers: await listAvailableCouriers() };
    },
  );

  app.post(
    '/api/admin/businesses/:slug/orders/:orderId/delivery',
    { preHandler: [authenticate, requireCsrf] },
    async (request, reply) => {
      const { slug, orderId } = orderParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      const body = assignSchema.parse(request.body ?? {});
      const job = await createDeliveryJob(access.business, orderId, body.courierUserId);
      return reply.code(201).send({ job });
    },
  );
}
