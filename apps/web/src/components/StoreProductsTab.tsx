import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Plus, Trash2 } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { formatCentsInput, parsePriceInput } from '../lib/format';
import type {
  AdminStoreProductsResponse,
  CatalogProduct,
  StoreProduct,
} from '../lib/types';
import { Modal } from './Modal';

function ProductThumb({ product }: { product: CatalogProduct | null }) {
  return (
    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-ayten-line bg-ayten-paper-deep/70">
      {product?.images[0] ? (
        <img src={product.images[0].url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center text-ayten-ink-soft/40">
          <Package size={22} />
        </div>
      )}
    </div>
  );
}

function StoreProductEditor({
  slug,
  product,
  canEdit,
  onChanged,
}: {
  slug: string;
  product: StoreProduct;
  canEdit: boolean;
  onChanged: () => Promise<void>;
}) {
  const [price, setPrice] = useState(formatCentsInput(product.priceCents));
  const [compareAt, setCompareAt] = useState(formatCentsInput(product.compareAtPriceCents));
  const [trackStock, setTrackStock] = useState(product.trackStock);
  const [stock, setStock] = useState(String(product.stock));
  const [isActive, setIsActive] = useState(product.isActive);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setError(null);
    const priceCents = parsePriceInput(price);
    if (priceCents === null) {
      setError('Precio inválido');
      return;
    }
    let compareAtPriceCents: number | null = null;
    if (compareAt.trim()) {
      compareAtPriceCents = parsePriceInput(compareAt);
      if (compareAtPriceCents === null) {
        setError('Precio anterior inválido');
        return;
      }
    }
    const stockNumber = Number(stock);
    if (!Number.isInteger(stockNumber) || stockNumber < 0) {
      setError('Inventario inválido');
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/admin/businesses/${slug}/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          priceCents,
          compareAtPriceCents,
          trackStock,
          stock: stockNumber,
          isActive,
        }),
      });
      await onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('¿Quitar este producto de la tienda? El producto seguirá en Catálogo.')) return;
    setBusy(true);
    try {
      await apiFetch(`/api/admin/businesses/${slug}/products/${product.id}`, {
        method: 'DELETE',
      });
      await onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };

  const productName = product.catalogProduct?.name ?? 'Producto no disponible en Catálogo';

  return (
    <article className="card p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <ProductThumb product={product.catalogProduct} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl leading-tight">{productName}</h2>
              {!product.catalogProduct && (
                <span className="pill bg-ayten-clay/10 text-ayten-clay">Eliminado de Catálogo</span>
              )}
              {!isActive && (
                <span className="pill bg-ayten-paper-deep text-ayten-ink-soft">Oculto</span>
              )}
            </div>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ayten-ink-soft">
              {product.catalogProduct?.categoryName ?? 'Sin categoría'}
              {product.catalogProduct?.sku ? ` · ${product.catalogProduct.sku}` : ''}
            </p>
            {product.catalogProduct?.description && (
              <p className="mt-2 line-clamp-2 text-sm text-ayten-ink-soft">
                {product.catalogProduct.description}
              </p>
            )}
          </div>
        </div>

        <div className="grid shrink-0 gap-3 sm:grid-cols-2 lg:w-[380px]">
          <div>
            <label className="label">Precio en Store (MXN)</label>
            <input
              className="input !py-2"
              inputMode="decimal"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div>
            <label className="label">Precio anterior</label>
            <input
              className="input !py-2"
              inputMode="decimal"
              placeholder="Opcional"
              value={compareAt}
              onChange={(event) => setCompareAt(event.target.value)}
              disabled={!canEdit}
            />
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-ayten-line bg-white/60 px-3 py-2 text-xs">
            <input
              type="checkbox"
              checked={trackStock}
              onChange={(event) => setTrackStock(event.target.checked)}
              disabled={!canEdit}
              className="h-4 w-4 accent-ayten-teal"
            />
            Controlar inventario
          </label>
          <div className="flex items-center gap-2">
            <input
              className="input !py-2"
              type="number"
              min={0}
              step={1}
              value={stock}
              onChange={(event) => setStock(event.target.value)}
              disabled={!canEdit || !trackStock}
              aria-label="Stock"
            />
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-ayten-ink-soft">
              stock
            </span>
          </div>
        </div>
      </div>

      {error && (
        <p className="mt-3 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-3 py-2 text-xs text-ayten-clay">
          {error}
        </p>
      )}

      {canEdit && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ayten-line/70 pt-3">
          <label className="flex items-center gap-2 text-sm text-ayten-ink-soft">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="h-4 w-4 accent-ayten-teal"
            />
            Visible en tienda
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-ghost !px-2 !py-1.5 text-ayten-clay hover:bg-ayten-clay/10 hover:text-ayten-clay"
              onClick={() => void remove()}
              disabled={busy}
              aria-label="Quitar de la tienda"
            >
              <Trash2 size={15} />
            </button>
            <button type="button" className="btn-secondary !px-4 !py-2" onClick={() => void save()} disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

export function StoreProductsTab({ slug, canEdit }: { slug: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [addError, setAddError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ['store-products', slug],
    queryFn: () => apiFetch<AdminStoreProductsResponse>(`/api/admin/businesses/${slug}/products`),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['store-products', slug] });
  const selected = productsQuery.data?.products ?? [];
  const catalogProducts = productsQuery.data?.catalogProducts ?? [];
  const selectedIds = useMemo(
    () => new Set(selected.map((product) => product.catalogProductId)),
    [selected],
  );
  const availableToAdd = catalogProducts.filter(
    (product) => product.isActive && !selectedIds.has(product.id),
  );

  const add = async (product: CatalogProduct) => {
    setAddError(null);
    const priceCents = parsePriceInput(prices[product.id] ?? '');
    if (priceCents === null) {
      setAddError('Escribe un precio válido para el producto');
      return;
    }
    setAddingId(product.id);
    try {
      await apiFetch(`/api/admin/businesses/${slug}/products`, {
        method: 'POST',
        body: JSON.stringify({
          catalogProductId: product.id,
          priceCents,
          trackStock: false,
          stock: 0,
          isActive: true,
        }),
      });
      await refresh();
      setPrices((current) => ({ ...current, [product.id]: '' }));
    } catch (caught) {
      setAddError(errorMessage(caught));
    } finally {
      setAddingId(null);
    }
  };

  return (
    <section className="mt-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-ayten-ink-soft">
          Elige productos de Catálogo para venderlos en tu tienda. Aquí defines el precio en línea y
          si llevan control de inventario; los nombres, fotos y descripciones se administran en Catálogo.
        </p>
        {canEdit && (
          <button type="button" className="btn-primary" onClick={() => setAddOpen(true)}>
            <Plus size={16} />
            Agregar producto
          </button>
        )}
      </div>

      {productsQuery.isLoading && <p className="text-sm text-ayten-ink-soft">Cargando productos…</p>}
      {productsQuery.error && (
        <p className="rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
          {errorMessage(productsQuery.error)}
        </p>
      )}
      {productsQuery.data && selected.length === 0 && (
        <div className="card p-10 text-center">
          <Package size={32} className="mx-auto text-ayten-teal" />
          <h2 className="mt-4 font-display text-3xl">Tu tienda aún no tiene productos</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ayten-ink-soft">
            Agrega productos desde Catálogo, define su precio en línea y decide si controlas su inventario.
          </p>
          {canEdit && (
            <button type="button" className="btn-primary mt-5" onClick={() => setAddOpen(true)}>
              <Plus size={16} />
              Agregar producto
            </button>
          )}
        </div>
      )}

      <div className="space-y-3">
        {selected.map((product) => (
          <StoreProductEditor
            key={product.id}
            slug={slug}
            product={product}
            canEdit={canEdit}
            onChanged={async () => {
              await refresh();
            }}
          />
        ))}
      </div>

      {addOpen && (
        <Modal title="Agregar producto de Catálogo" onClose={() => setAddOpen(false)} wide>
          {addError && (
            <p className="mb-4 rounded-xl border border-ayten-clay/30 bg-ayten-clay/10 px-4 py-3 text-sm text-ayten-clay">
              {addError}
            </p>
          )}
          {availableToAdd.length === 0 ? (
            <p className="text-sm text-ayten-ink-soft">
              No hay más productos disponibles en Catálogo. Créalos primero en Catálogo.
            </p>
          ) : (
            <div className="space-y-3">
              {availableToAdd.map((product) => (
                <div
                  key={product.id}
                  className="flex flex-col gap-3 rounded-2xl border border-ayten-line bg-white/55 p-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <ProductThumb product={product} />
                    <div className="min-w-0">
                      <p className="font-semibold leading-tight">{product.name}</p>
                      <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ayten-ink-soft">
                        {product.categoryName ?? 'Sin categoría'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      className="input !w-32 !py-2"
                      inputMode="decimal"
                      placeholder="Precio"
                      value={prices[product.id] ?? ''}
                      onChange={(event) =>
                        setPrices((current) => ({ ...current, [product.id]: event.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="btn-secondary !px-4 !py-2"
                      disabled={addingId !== null}
                      onClick={() => void add(product)}
                    >
                      {addingId === product.id ? 'Agregando…' : 'Agregar'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </section>
  );
}
