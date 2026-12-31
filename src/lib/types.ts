import type { SlotKey } from "./slots";

export type Lang = 0 | 1;

export interface Localized {
  fa: string;
  en: string;
}

export interface ColorDef {
  id: string;
  name: Localized;
  hex: string;
}

export interface CategoryDTO {
  key: string;
  name: Localized;
  order: number;
  count?: number;
}

export interface ProductDTO {
  id: string;
  kind: string;
  name: Localized;
  price: number;
  sku?: string;
  oldPrice?: number;
  reorder?: number;
  featured?: boolean;
  color: string;
  colors: string[];
  brand: string;
  info: Localized;
  image: string | null;
  images: string[];
  /** short compressed videos shown in the product page gallery */
  videos?: string[];
  stock: Record<string, Record<string, number>>;
  createdAt?: string;
  /** placement slots chosen in the admin panel; undefined for products created before slots existed */
  slots?: SlotKey[];
  /** allow this product to also appear in more than one non-"all" section */
  allowReuse?: boolean;
  /** average review stars (0–5) and number of published reviews */
  rating?: { avg: number; count: number };
}

export interface Promo {
  eyebrow: string;
  fa: string;
  en: string;
}

export interface SupportSettings {
  phone: string;
  email: string;
  instagram: string;
  telegram: string;
  hours: string;
}

export interface SiteSettings {
  promos: Promo[];
  support: SupportSettings;
  shippingNote: Localized;
  /** monthly AI try-on tokens per user (editable in the admin panel) */
  tryonLimit: number;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "customer";
  username?: string;
  createdAt?: string;
  /** false for accounts created with Google only (no password set yet) */
  hasPassword?: boolean;
  /** default delivery address saved from the account page */
  address?: Partial<Address>;
}

export interface CartItem {
  id: string;
  color: string;
  size: string;
  qty: number;
}

export interface Address {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  postalCode: string;
  note?: string;
}

export interface OrderItem {
  id: string;
  name: Localized;
  color: string;
  size: string;
  qty: number;
  price: number;
}

export interface OrderDTO {
  code: string;
  email: string;
  items: OrderItem[];
  total: number;
  status: number;
  received: boolean;
  date: string;
  customer?: Address;
}

export interface ProductComment {
  id: string;
  productId: string;
  name: string;
  text: string;
  stars: number;
  date: string;
}

export interface SupportTicket {
  id: string;
  q: string;
  lang: "fa" | "en";
  reply: string | null;
  date: string;
}

export interface DeliveryReview {
  id: string;
  code: string;
  text: string;
  date: string;
}

export interface CustomerDTO {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
  orders: number;
}

export interface AdminOverview {
  stats: {
    sales: number;
    orders: number;
    customers: number;
    products: number;
    lowStock: number;
    unanswered: number;
  };
  products: ProductDTO[];
  orders: OrderDTO[];
  tickets: SupportTicket[];
  comments: ProductComment[];
  deliveryReviews: DeliveryReview[];
  customers: CustomerDTO[];
  categories: CategoryDTO[];
  settings: SiteSettings;
}
