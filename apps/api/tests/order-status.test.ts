import { describe, expect, it } from 'vitest';
import { canTransition } from '../src/lib/order-status';

describe('order status transitions', () => {
  it('permite confirmar o cancelar un pedido pendiente', () => {
    expect(canTransition('pending', 'confirmed')).toBe(true);
    expect(canTransition('pending', 'canceled')).toBe(true);
  });

  it('no permite saltar de pendiente a entregado', () => {
    expect(canTransition('pending', 'delivered')).toBe(false);
  });

  it('no permite cambiar un pedido entregado o cancelado', () => {
    expect(canTransition('delivered', 'canceled')).toBe(false);
    expect(canTransition('canceled', 'confirmed')).toBe(false);
  });
});
