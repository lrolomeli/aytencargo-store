export type MemberRole = 'owner' | 'admin' | 'staff';

export interface BusinessRow {
  id: string;
  platform_business_id: string | null;
  slug: string;
  name: string;
  title: string;
  description: string;
  pickup_address: string;
  contact_phone: string;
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
  store_product_id: string | null;
  tracked_stock: boolean;
  product_name: string;
  product_sku: string | null;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
  image_url: string | null;
}

export interface StoreProductRow {
  id: string;
  business_id: string;
  catalog_product_id: string;
  is_active: boolean;
  price_cents: number;
  compare_at_price_cents: number | null;
  track_stock: boolean;
  stock: number;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

export type CourierStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface CourierProfileRow {
  user_id: string;
  phone: string;
  vehicle: string;
  fee_cents: number;
  is_available: boolean;
  status: CourierStatus;
  admin_notes: string;
  created_at: Date;
  updated_at: Date;
  approved_at: Date | null;
}

export type DeliveryJobStatus = 'assigned' | 'picked_up' | 'delivered' | 'canceled';

export interface DeliveryJobRow {
  id: string;
  order_id: string;
  business_id: string;
  courier_user_id: string;
  pickup_address: string;
  pickup_phone: string;
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  delivery_notes: string | null;
  items_summary: Array<{ name: string; quantity: number }>;
  fee_cents: number;
  status: DeliveryJobStatus;
  assigned_at: Date;
  picked_up_at: Date | null;
  delivered_at: Date | null;
  canceled_at: Date | null;
  created_at: Date;
  updated_at: Date;
}
