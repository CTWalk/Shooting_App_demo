export type Role = "customer" | "support" | "operations";

export interface User {
  id: string;
  email: string;
  role: Role;
  name: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  description: string;
  variants: string[];
  stockByVariant: Record<string, number>;
  requiresSizePicker: boolean;
  shippingClass: "standard" | "bulky" | "hazmat";
  isHazmat: boolean;
  imageKind: string;
  imageLabel: string;
}

export interface CouponState {
  code: string;
  status: "applied" | "rejected";
  reason: string;
}

export interface CartLine {
  lineId: string;
  productId: string;
  variant: string;
  quantity: number;
}

export interface CheckoutState {
  addressName: string;
  addressLine: string;
  city: string;
  shippingMethod: "standard" | "express";
  quoteStatus: "idle" | "pending" | "ready";
  quoteValue: number | null;
  paymentComplete: boolean;
}

export interface OrderItem {
  productId: string;
  productName: string;
  variant: string;
  quantity: number;
  price: number;
}

export interface Order {
  id: string;
  customerName: string;
  email: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  status: string;
  paymentStatus: string;
  fulfillmentStatus: string;
  returnStatus: string;
  refundStatus: string;
  shippingMethod: "standard" | "express";
  supportNotes: string[];
}

export interface InventoryEvent {
  productId: string;
  variant: string;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  updatedBy: string;
  timestamp: string;
}

export interface AuditEvent {
  timestamp: string;
  role: string;
  route: string;
  eventType: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
}

export interface Summary {
  subtotal: number;
  itemDiscount: number;
  shippingBeforeDiscount: number;
  shippingDiscount: number;
  shipping: number;
  tax: number;
  total: number;
  couponMessage: string;
}

export interface ApiState {
  version: number;
  nextOrderNumber: number;
  users?: User[];
  products: Product[];
  coupons: unknown[];
  orders: Order[];
  inventoryEvents: InventoryEvent[];
  cart: CartLine[];
  coupon: CouponState | null;
  checkout: CheckoutState;
  events: AuditEvent[];
  summaries: {
    cart: Summary;
    checkout: Summary;
  };
}

export interface ApiResponse {
  state?: ApiState;
  user?: User | null;
  authenticated?: boolean;
  message?: string;
  order?: Order;
  orders?: Order[];
  error?: string;
}
