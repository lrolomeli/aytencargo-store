export type MemberRole = 'owner' | 'admin' | 'staff';

export interface BusinessRow {
  id: string;
  platform_business_id: string | null;
  slug: string;
  name: string;
  title: string;
  description: string;
  is_published: boolean;
  published_at: Date | null;
  pickup_enabled: boolean;
  delivery_enabled: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'out_for_delivery'
  | 'delivered'
  | 'canceled';

export type Fulfillment = 'pickup' | 'delivery';

export interface OrderRow {
  id: string;
  code: string;
  business_id: string;
  customer_user_id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  fulfillment: Fulfillment;
  delivery_address: string | null;
  delivery_notes: string | null;
  status: OrderStatus;
  subtotal_cents: number;
  total_cents: number;
  created_at: Date;
  updated_at: Date;
  confirmed_at: Date | null;
  canceled_at: Date | null;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_sku: string | null;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
  image_url: string | null;
}
