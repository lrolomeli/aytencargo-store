import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { authenticate, loadBusinessAccess, requireCsrf } from '../../plugins/auth';
import {
  addStoreProduct,
  listAdminStoreProducts,
  removeStoreProduct,
  updateStoreProduct,
} from './store-products.service';

const slugParams = z.object({ slug: z.string().min(1).max(80) });
const productParams = slugParams.extend({ productId: z.string().uuid() });
const MAX_PRICE_CENTS = 999_999_999;

const addSchema = z.object({
  catalogProductId: z.string().uuid(),
  priceCents: z.coerce.number().int().min(0).max(MAX_PRICE_CENTS),
  compareAtPriceCents: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_PRICE_CENTS)
    .nullable()
    .optional(),
  trackStock: z.boolean().optional().default(false),
  stock: z.coerce.number().int().min(0).max(999_999).optional().default(0),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.coerce.number().int().min(0).max(99999).optional().default(0),
});

const updateSchema = z.object({
  priceCents: z.coerce.number().int().min(0).max(MAX_PRICE_CENTS).optional(),
  compareAtPriceCents: z.coerce
    .number()
    .int()
    .min(0)
    .max(MAX_PRICE_CENTS)
    .nullable()
    .optional(),
  trackStock: z.boolean().optional(),
  stock: z.coerce.number().int().min(0).max(999_999).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(99999).optional(),
});

export async function storeProductsRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/admin/businesses/:slug/products',
    { preHandler: [authenticate] },
    async (request) => {
      const { slug } = slugParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug);
      return listAdminStoreProducts(access.business);
    },
  );

  app.post(
    '/api/admin/businesses/:slug/products',
    { preHandler: [authenticate, requireCsrf] },
    async (request, reply) => {
      const { slug } = slugParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      const body = addSchema.parse(request.body ?? {});
      const product = await addStoreProduct(access.business, body);
      return reply.code(201).send({ product });
    },
  );

  app.patch(
    '/api/admin/businesses/:slug/products/:productId',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const { slug, productId } = productParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      const body = updateSchema.parse(request.body ?? {});
      const product = await updateStoreProduct(access.business, productId, body);
      return { product };
    },
  );

  app.delete(
    '/api/admin/businesses/:slug/products/:productId',
    { preHandler: [authenticate, requireCsrf] },
    async (request) => {
      const { slug, productId } = productParams.parse(request.params);
      const access = await loadBusinessAccess(request, slug, ['owner', 'admin']);
      await removeStoreProduct(access.business, productId);
      return { ok: true };
    },
  );
}
