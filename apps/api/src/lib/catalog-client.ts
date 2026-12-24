import { env } from '../config/env';
import { AppError, serviceUnavailable } from './errors';
import type { BusinessRow } from '../types/domain';

export interface CatalogCategory {
  id: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CatalogProductImage {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
}

export interface CatalogProduct {
  id: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  description: string;
  sku: string | null;
  priceCents: number;
  compareAtPriceCents: number | null;
  stock: number;
  isActive: boolean;
  images: CatalogProductImage[];
}

export interface CatalogResponse {
  business: {
    id: string;
    slug: string;
    name: string;
    title: string;
    description: string;
    isPublished: boolean;
  };
  categories: CatalogCategory[];
  products: CatalogProduct[];
}

async function internalRequest<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const url = new URL(path, `${env.CATALOG_URL}/`).toString();
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method ?? 'GET',
      headers: {
        accept: 'application/json',
        'x-internal-token': env.CATALOG_INTERNAL_TOKEN,
        ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw serviceUnavailable('CATALOG_UNAVAILABLE', 'Catálogo no está disponible');
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const body = (payload ?? {}) as {
      error?: string;
      message?: string;
      details?: unknown;
    };
    throw new AppError(
      body.error ?? 'CATALOG_ERROR',
      body.message ?? 'No se pudo consultar Catálogo',
      response.status,
      body.details,
    );
  }

  return payload as T;
}

function absolutizeCatalogUrls(catalog: CatalogResponse): CatalogResponse {
  const base = env.CATALOG_URL.replace(/\/+$/, '');
  return {
    ...catalog,
    products: catalog.products.map((product) => ({
      ...product,
      images: product.images.map((image) => ({
        ...image,
        url: image.url.startsWith('http') ? image.url : `${base}${image.url}`,
      })),
    })),
  };
}

export async function syncCatalogBusiness(business: BusinessRow): Promise<void> {
  if (!business.platform_business_id) {
    throw new AppError(
      'PLATFORM_BUSINESS_REQUIRED',
      'El negocio no está enlazado con Aytencargo',
      400,
    );
  }
  await internalRequest('/api/internal/businesses/sync', {
    method: 'POST',
    body: {
      platformBusinessId: business.platform_business_id,
      slug: business.slug,
      name: business.name,
    },
  });
}

export async function getCatalog(platformBusinessId: string): Promise<CatalogResponse> {
  const catalog = await internalRequest<CatalogResponse>(
    `/api/internal/businesses/${encodeURIComponent(platformBusinessId)}/catalog`,
  );
  return absolutizeCatalogUrls(catalog);
}

export async function getCatalogWithSync(business: BusinessRow): Promise<CatalogResponse> {
  if (!business.platform_business_id) {
    return {
      business: {
        id: business.id,
        slug: business.slug,
        name: business.name,
        title: business.title || business.name,
        description: business.description,
        isPublished: business.is_published,
      },
      categories: [],
      products: [],
    };
  }
  try {
    return await getCatalog(business.platform_business_id);
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 404) {
      await syncCatalogBusiness(business);
      return getCatalog(business.platform_business_id);
    }
    throw error;
  }
}

export async function reserveStock(params: {
  platformBusinessId: string;
  externalRef: string;
  items: Array<{ productId: string; quantity: number }>;
}) {
  return internalRequest<{ ok: true; idempotent: boolean; status: string }>(
    '/api/internal/stock/reservations',
    { method: 'POST', body: params },
  );
}

export async function commitStock(params: {
  platformBusinessId: string;
  externalRef: string;
}) {
  return internalRequest<{ ok: true; status: string }>(
    `/api/internal/stock/reservations/${encodeURIComponent(params.externalRef)}/commit`,
    { method: 'POST', body: { platformBusinessId: params.platformBusinessId } },
  );
}

export async function releaseStock(params: {
  platformBusinessId: string;
  externalRef: string;
}) {
  return internalRequest<{ ok: true; status: string }>(
    `/api/internal/stock/reservations/${encodeURIComponent(params.externalRef)}/release`,
    { method: 'POST', body: { platformBusinessId: params.platformBusinessId } },
  );
}
