import type { DeliveryJobStatus, OrderStatus } from './types';

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'canceled'],
  confirmed: ['preparing', 'canceled'],
  preparing: ['ready', 'canceled'],
  ready: ['out_for_delivery', 'delivered', 'canceled'],
  out_for_delivery: ['delivered', 'canceled'],
  delivered: [],
  canceled: [],
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmado',
  preparing: 'Preparando',
  ready: 'Listo',
  out_for_delivery: 'En camino',
  delivered: 'Entregado',
  canceled: 'Cancelado',
};

export const DELIVERY_STATUS_LABEL: Record<DeliveryJobStatus, string> = {
  assigned: 'Asignado',
  picked_up: 'Recogido',
  delivered: 'Entregado',
  canceled: 'Cancelado',
};

export const ORDER_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: 'Confirmar pedido',
  preparing: 'Preparar',
  ready: 'Marcar listo',
  out_for_delivery: 'En camino',
  delivered: 'Marcar entregado',
  canceled: 'Cancelar pedido',
};

export const ORDER_STATUS_CLASS: Record<OrderStatus, string> = {
  pending: 'bg-ayten-mustard/20 text-ayten-ink',
  confirmed: 'bg-ayten-blue/15 text-ayten-blue',
  preparing: 'bg-ayten-teal/10 text-ayten-teal',
  ready: 'bg-ayten-teal/15 text-ayten-teal-deep',
  out_for_delivery: 'bg-ayten-blue/15 text-ayten-blue',
  delivered: 'bg-ayten-teal/15 text-ayten-teal-deep',
  canceled: 'bg-ayten-clay/10 text-ayten-clay',
};
