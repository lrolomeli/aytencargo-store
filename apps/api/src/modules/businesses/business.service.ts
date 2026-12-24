import { env } from '../../config/env';
import { query, queryOne } from '../../db/client';
import { notFound } from '../../lib/errors';
import { getCatalogWithSync } from '../../lib/catalog-client';
import type { BusinessRow } from '../../types/domain';

const PUBLIC_BUSINESS_COLUMNS = `
  id, slug, name, title, description, is_published, published_at,
  pickup_enabled, delivery_enabled, is_active, created_at, updated_at
`;

function mapBusiness(business: BusinessRow) {
  return {
    id: business.id,
    platformBusinessId: business.platform_business_id,
    slug: business.slug,
    name: business.name,
    title: business.title,
    description: business.description,
    isPublished: business.is_published,
    publishedAt: business.published_at?.toISOString() ?? null,
    pickupEnabled: business.pickup_enabled,
    deliveryEnabled: business.delivery_enabled,
    createdAt: business.created_at.toISOString(),
    updatedAt: business.updated_at.toISOString(),
  };
}

export async function findBusinessBySlug(
  slug: string,
  options: { publicOnly?: boolean } = {},
): Promise<BusinessRow | null> {
  const publishedFilter = options.publicOnly ? 'and is_published = true' : '';
  return queryOne<BusinessRow>(
    `select * from businesses where slug = $1 and is_active = true ${publishedFilter} limit 1`,
    [slug],
  );
}

export async function getAdminBusiness(slug: string) {
  const business = await findBusinessBySlug(slug);
  if (!business) throw notFound('BUSINESS_NOT_FOUND', 'Negocio no encontrado');

  return {
    platformUrl: env.PLATFORM_URL,
    catalogUrl: env.CATALOG_URL,
    walletUrl: env.WALLET_URL,
    business: mapBusiness(business),
  };
}

export interface UpdateStoreSettingsInput {
  title?: string;
  description?: string;
  pickupEnabled?: boolean;
  deliveryEnabled?: boolean;
  isPublished?: boolean;
}

export async function updateStoreSettings(
  businessId: string,
  input: UpdateStoreSettingsInput,
): Promise<BusinessRow> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let index = 1;
  const add = (column: string, value: unknown) => {
    fields.push(`${column} = $${index}`);
    values.push(value);
    index += 1;
  };
  if (input.title !== undefined) add('title', input.title.trim());
  if (input.description !== undefined) add('description', input.description.trim());
  if (input.pickupEnabled !== undefined) add('pickup_enabled', input.pickupEnabled);
  if (input.deliveryEnabled !== undefined) add('delivery_enabled', input.deliveryEnabled);
  if (input.isPublished !== undefined) {
    add('is_published', input.isPublished);
    if (input.isPublished) fields.push('published_at = coalesce(published_at, now())');
    else fields.push('published_at = null');
  }

  if (fields.length === 0) {
    const current = await queryOne<BusinessRow>(
      'select * from businesses where id = $1 limit 1',
      [businessId],
    );
    if (!current) throw notFound('BUSINESS_NOT_FOUND', 'Negocio no encontrado');
    return current;
  }

  fields.push('updated_at = now()');
  values.push(businessId);
  const row = await queryOne<BusinessRow>(
    `update businesses set ${fields.join(', ')} where id = $${index} returning *`,
    values,
  );
  if (!row) throw notFound('BUSINESS_NOT_FOUND', 'Negocio no encontrado');
  return row;
}

export async function listPublicStores() {
  const rows = await query<BusinessRow>(
    `
      select ${PUBLIC_BUSINESS_COLUMNS}
      from businesses
      where is_active = true and is_published = true
      order by created_at asc
    `,
  );
  return rows.map((business) => ({
    id: business.id,
    slug: business.slug,
    name: business.name,
    title: business.title || business.name,
    description: business.description,
    pickupEnabled: business.pickup_enabled,
    deliveryEnabled: business.delivery_enabled,
  }));
}

export async function getPublicStore(slug: string) {
  const business = await findBusinessBySlug(slug, { publicOnly: true });
  if (!business) throw notFound('STORE_NOT_FOUND', 'Esta tienda no está disponible');

  let catalog;
  try {
    catalog = await getCatalogWithSync(business);
  } catch (error) {
    // La tienda sigue disponible aunque Catálogo no responda; el panel mostrará el error.
    if (error && typeof error === 'object' && 'statusCode' in error && (error as { statusCode: number }).statusCode === 503) {
      catalog = { business: null, categories: [], products: [] } as never;
    } else {
      throw error;
    }
  }

  return {
    business: {
      id: business.id,
      platformBusinessId: business.platform_business_id,
      slug: business.slug,
      name: business.name,
      title: business.title || business.name,
      description: business.description,
      pickupEnabled: business.pickup_enabled,
      deliveryEnabled: business.delivery_enabled,
    },
    categories: catalog.categories ?? [],
    products: catalog.products ?? [],
  };
}
