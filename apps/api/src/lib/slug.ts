const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'app',
  'auth',
  'b',
  'c',
  'login',
  'logout',
  'platform',
  'registro',
  'signup',
  'staff',
  'wallet',
  'catalogo',
  'catalogo-panel',
  'panel',
  'store',
  'checkout',
  'mis-pedidos',
  'www',
  'mail',
  'soporte',
  'ayuda',
  'precios',
  'privacidad',
  'terminos',
]);

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60);
}

export function validateSlug(slug: string): string {
  const normalized = slugify(slug);
  if (!normalized || normalized.length < 2) {
    throw new Error('El enlace debe tener al menos 2 caracteres');
  }
  if (RESERVED_SLUGS.has(normalized)) {
    throw new Error('Ese enlace está reservado');
  }
  return normalized;
}
