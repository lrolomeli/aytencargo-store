import { describe, expect, it } from 'vitest';
import { slugify, validateSlug } from '../src/lib/slug';

describe('slug helpers', () => {
  it('genera slugs sin acentos ni espacios', () => {
    expect(slugify('Café del Centro')).toBe('cafe-del-centro');
  });

  it('rechaza slugs reservados', () => {
    expect(() => validateSlug('store')).toThrow();
    expect(() => validateSlug('checkout')).toThrow();
  });
});
