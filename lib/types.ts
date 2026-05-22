// Domain entity types. Stored in MongoDB; `_id` is a string (cuid-like UUID)
// so URLs like /order/<id> stay readable and deterministic seed IDs work.

export type Role = "ADMIN" | "CHEF" | "STAFF";
export type OrderChannel = "VOICE" | "WHATSAPP" | "WEB";
export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "DELIVERED"
  | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";

export interface Restaurant {
  _id: string;
  name: string;
  phone: string | null;
  address: string | null;
  whatsappNumber: string | null;
  voiceNumber: string | null;
  isActive: boolean;
  openingTime: string | null;
  closingTime: string | null;
  timezone: string;
  currency: string;
  taxPercent: number;
  twilioSid: string | null;
  twilioToken: string | null;
  razorpayKeyId: string | null;
  razorpaySecret: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface User {
  _id: string;
  restaurantId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface Customer {
  _id: string;
  restaurantId: string;
  name: string | null;
  phone: string;
  optedOut: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Category {
  _id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
  createdAt: Date;
}

export interface MenuItem {
  _id: string;
  restaurantId: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  isVeg: boolean;
  categoryId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderItem {
  _id: string;
  menuItemId: string | null;
  name: string;
  quantity: number;
  customization: string | null;
  price: number;
}

export interface Order {
  _id: string;
  restaurantId: string;
  customerId: string | null;
  channel: OrderChannel;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  totalAmount: number;
  taxAmount: number;
  paymentLink: string | null;
  paymentProviderId: string | null;
  paymentRefId: string | null;
  specialInstructions: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

// Order with embedded customer (after lookup)
export interface OrderWithCustomer extends Order {
  customer: Customer | null;
}

// MenuItem with embedded category (after lookup)
export interface MenuItemWithCategory extends MenuItem {
  category: Category | null;
}
