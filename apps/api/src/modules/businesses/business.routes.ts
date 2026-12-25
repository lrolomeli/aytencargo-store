import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  authenticate,
  loadBusinessAccess,
  requireCsrf,
} from '../../plugins/auth';
import {
  getAdminBusiness,
  getPublicStore,
  listPublicStores,
  updateStoreSettings,
} from './business.service';

const slugSchema = z.object({ slug: z.string().min(1).max(80) });

const updateSchema = z.object({
  title: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  pickupAddress: z.string().trim().max(300).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  pickupEnabled: z.boolean().optional(),
  deliveryEnabled: z.boolean().optional(),
  isPublished: z.boolean().optional(),
});

export async function businessRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/public/businesses', async () => {
    return { businesses: await listPublicStores() };
  });

  app.get('/api/public/businesses/:slug/store', async (request) => {
    const { slug } = slugSchema.parse(request.params);
    return getPublicStore(slug);
  });

  app.get(
    '/api/admin/businesses/:slug',
    { preHandler: [authenticate] },
    async (request) => {
      const { slug } = slugSchema.parse(request.params);
      const access = await loadBusinessAccess(request, slug);
      return {
        ...(await getAdminBusiness(slug)),
        role: access.role,
      };
    },
  );

  app.patch(
    '/api/admin/businesses/:slug',
    {
      preHandler: [authenticate, requireCsrf],
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request) => {
      const { slug } = slugSchema.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      const body = updateSchema.parse(request.body ?? {});
      await updateStoreSettings(access.business.id, body);
      return {
        ...(await getAdminBusiness(slug)),
        role: access.role,
      };
    },
  );
}
