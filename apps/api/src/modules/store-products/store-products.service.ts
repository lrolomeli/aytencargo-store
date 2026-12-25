import { query, queryOne } from '../../db/client';
import { badRequest, conflict, notFound } from '../../lib/errors';
import {
  getCatalogWithSync,
  type CatalogProduct,
  type CatalogResponse,
} from '../../lib/catalog-client';
import type { BusinessRow, StoreProductRow } from '../../types/domain';

export interface StoreProductDto {
  id: string;
  catalogProductId: string;
  catalogProduct: CatalogProduct | null;
  priceCents: number;
  compareAtPriceCents: number | null;
  trackStock: boolean;
  stock: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicStoreProduct {
  id: string;
  storeProductId: string;
  categoryId: string | null;
  categoryName: string | null;
  name: string;
  description: string;
  sku: string | null;
  priceCents: number;
  compareAtPriceCents: number | null;
  trackStock: boolean;
  stock: number | null;
  images: CatalogProduct['images'];
}

export interface CheckoutProductSnapshot {
  storeProductId: string;
  productId: string;
  name: string;
  sku: string | null;
  priceCents: number;
  imageUrl: string | null;
  trackStock: boolean;
  stock: number;
}

function mapStoreProduct(
  row: StoreProductRow,
  catalogProduct: CatalogProduct | null,
): StoreProductDto {
  return {
    id: row.id,
    catalogProductId: row.catalog_product_id,
    catalogProduct,
    priceCents: row.price_cents,
    compareAtPriceCents: row.compare_at_price_cents,
    trackStock: row.track_stock,
    stock: row.stock,
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function loadSelection(business: BusinessRow): Promise<{
  catalog: CatalogResponse;
  rows: StoreProductRow[];
}> {
  const [catalog, rows] = await Promise.all([
    getCatalogWithSync(business),
    query<StoreProductRow>(
      'select * from store_products where business_id = $1 order by sort_order asc, created_at asc',
      [business.id],
    ),
  ]);
  return { catalog, rows };
}

export async function listAdminStoreProducts(business: BusinessRow) {
  const { catalog, rows } = await loadSelection(business);
  const map = new Map(catalog.products.map((product) => [product.id, product]));
  return {
    products: rows.map((row) =>
      mapStoreProduct(row, map.get(row.catalog_product_id) ?? null),
    ),
    catalogProducts: catalog.products,
  };
}

export async function getStoreProduct(
  business: BusinessRow,
  storeProductId: string,
): Promise<StoreProductDto> {
  const row = await queryOne<StoreProductRow>(
    'select * from store_products where id = $1 and business_id = $2 limit 1',
    [storeProductId, business.id],
  );
  if (!row) throw notFound('STORE_PRODUCT_NOT_FOUND', 'Producto de la tienda no encontrado');
  const catalog = await getCatalogWithSync(business);
  const catalogProduct =
    catalog.products.find((product) => product.id === row.catalog_product_id) ?? null;
  return mapStoreProduct(row, catalogProduct);
}

export interface AddStoreProductInput {
  catalogProductId: string;
  priceCents: number;
  compareAtPriceCents?: number | null;
  trackStock?: boolean;
  stock?: number;
  isActive?: boolean;
  sortOrder?: number;
}

export async function addStoreProduct(
  business: BusinessRow,
  input: AddStoreProductInput,
): Promise<StoreProductDto> {
  const catalog = await getCatalogWithSync(business);
  const catalogProduct = catalog.products.find(
    (product) => product.id === input.catalogProductId,
  );
  if (!catalogProduct) {
    throw badRequest('CATALOG_PRODUCT_NOT_FOUND', 'El producto no existe en Catálogo');
  }
  try {
    const row = await queryOne<StoreProductRow>(
      `
        insert into store_products (
          business_id, catalog_product_id, is_active, price_cents,
          compare_at_price_cents, track_stock, stock, sort_order
        )
        values ($1, $2, $3, $4, $5, $6, $7, $8)
        returning *
      `,
      [
        business.id,
        input.catalogProductId,
        input.isActive ?? true,
        input.priceCents,
        input.compareAtPriceCents ?? null,
        input.trackStock ?? false,
        input.stock ?? 0,
        input.sortOrder ?? 0,
      ],
    );
    return mapStoreProduct(row!, catalogProduct);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw conflict('STORE_PRODUCT_EXISTS', 'Este producto ya está en tu tienda');
    }
    throw error;
  }
}

export interface UpdateStoreProductInput {
  priceCents?: number;
  compareAtPriceCents?: number | null;
  trackStock?: boolean;
  stock?: number;
  isActive?: boolean;
  sortOrder?: number;
}

export async function updateStoreProduct(
  business: BusinessRow,
  storeProductId: string,
  input: UpdateStoreProductInput,
): Promise<StoreProductDto> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let index = 1;
  const add = (column: string, value: unknown) => {
    fields.push(`${column} = $${index}`);
    values.push(value);
    index += 1;
  };
  if (input.priceCents !== undefined) add('price_cents', input.priceCents);
  if (input.compareAtPriceCents !== undefined) {
    add('compare_at_price_cents', input.compareAtPriceCents);
  }
  if (input.trackStock !== undefined) add('track_stock', input.trackStock);
  if (input.stock !== undefined) add('stock', input.stock);
  if (input.isActive !== undefined) add('is_active', input.isActive);
  if (input.sortOrder !== undefined) add('sort_order', input.sortOrder);

  if (fields.length === 0) return getStoreProduct(business, storeProductId);
  fields.push('updated_at = now()');
  values.push(storeProductId, business.id);
  const row = await queryOne<StoreProductRow>(
    `update store_products
     set ${fields.join(', ')}
     where id = $${index} and business_id = $${index + 1}
     returning *`,
    values,
  );
  if (!row) throw notFound('STORE_PRODUCT_NOT_FOUND', 'Producto de la tienda no encontrado');
  const catalog = await getCatalogWithSync(business);
  const catalogProduct =
    catalog.products.find((product) => product.id === row.catalog_product_id) ?? null;
  return mapStoreProduct(row, catalogProduct);
}

export async function removeStoreProduct(
  business: BusinessRow,
  storeProductId: string,
): Promise<void> {
  const row = await queryOne<{ id: string }>(
    'delete from store_products where id = $1 and business_id = $2 returning id',
    [storeProductId, business.id],
  );
  if (!row) throw notFound('STORE_PRODUCT_NOT_FOUND', 'Producto de la tienda no encontrado');
}

export async function getPublicStoreCatalog(business: BusinessRow) {
  const { catalog, rows } = await loadSelection(business);
  const catalogMap = new Map(catalog.products.map((product) => [product.id, product]));
  const products: PublicStoreProduct[] = [];
  for (const row of rows) {
    if (!row.is_active) continue;
    const product = catalogMap.get(row.catalog_product_id);
    if (!product || !product.isActive) continue;
    products.push({
      id: product.id,
      storeProductId: row.id,
      categoryId: product.categoryId,
      categoryName: product.categoryName,
      name: product.name,
      description: product.description,
      sku: product.sku,
      priceCents: row.price_cents,
      compareAtPriceCents: row.compare_at_price_cents,
      trackStock: row.track_stock,
      stock: row.track_stock ? row.stock : null,
      images: product.images,
    });
  }
  return { categories: catalog.categories, products };
}

export async function getCheckoutProductMap(
  business: BusinessRow,
): Promise<Map<string, CheckoutProductSnapshot>> {
  const { catalog, rows } = await loadSelection(business);
  const catalogMap = new Map(catalog.products.map((product) => [product.id, product]));
  const map = new Map<string, CheckoutProductSnapshot>();
  for (const row of rows) {
    if (!row.is_active) continue;
    const product = catalogMap.get(row.catalog_product_id);
    if (!product || !product.isActive) continue;
    map.set(product.id, {
      storeProductId: row.id,
      productId: product.id,
      name: product.name,
      sku: product.sku,
      priceCents: row.price_cents,
      imageUrl: product.images[0]?.url ?? null,
      trackStock: row.track_stock,
      stock: row.stock,
    });
  }
  return map;
}
