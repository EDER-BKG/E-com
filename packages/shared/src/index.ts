export const ORDER_STATUSES = [
  "PENDING_CONTACT",
  "AWAITING_PAYMENT",
  "PAID",
  "SENT_TO_SUPPLIER",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
  "PAYMENT_FAILED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const DEFAULT_CURRENCY = "XOF";
