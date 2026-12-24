export interface Membership {
  businessId: string;
  slug: string;
  name: string;
  role: 'owner' | 'admin' | 'staff';
  isPublished: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  isPlatformAdmin: boolean;
  emailVerified: boolean;
}

export interface MeResponse {
  user: AuthUser;
  memberships: Membership[];
}

export interface AdminBusinessResponse {
  platformUrl: string;
  catalogUrl: string;
  walletUrl: string;
  role: 'owner' | 'admin' | 'staff';
  business: {
    id: string;
    platformBusinessId: string | null;
    slug: string;
    name: string;
    title: string;
    description: string;
    isPublished: boolean;
    publishedAt: string | null;
    pickupEnabled: boolean;
    deliveryEnabled: boolean;
    createdAt: string;
    updatedAt: string;
  };
}

export interface CustomerProfile {
  phone: string;
  address: string;
}

export interface ProfileResponse {
  profile: CustomerProfile | null;
}

export interface PublicStoreBusiness {
  id: string;
  platformBusinessId: string | null;
  slug: string;
  name: string;
  title: string;
  description: string;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
}

export interface StoreListItem {
  id: string;
  slug: string;
  name: string;
  title: string;
  description: string;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
}

export interface StoresResponse {
  businesses: StoreListItem[];
}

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

export interface PublicStoreResponse {
  business: PublicStoreBusiness;
  categories: CatalogCategory[];
  products: CatalogProduct[];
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

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  imageUrl: string | null;
}

export interface Order {
  id: string;
  code: string;
  businessId: string;
  businessSlug: string | null;
  businessName: string | null;
  customerUserId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  fulfillment: Fulfillment;
  deliveryAddress: string | null;
  deliveryNotes: string | null;
  status: OrderStatus;
  subtotalCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
  canceledAt: string | null;
  items: OrderItem[];
}
