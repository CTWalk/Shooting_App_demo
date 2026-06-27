import { ApiState, CartLine, Product } from "./models";

export function money(value: number | null | undefined): string {
  return `$${Number(value || 0).toFixed(2)}`;
}

export function totalStock(product: Product): number {
  return Object.values(product.stockByVariant).reduce((sum, value) => sum + Number(value || 0), 0);
}

export function productForLine(state: ApiState | null, line: CartLine): Product | undefined {
  return state?.products.find((product) => product.id === line.productId);
}

export function lineTotal(state: ApiState | null, line: CartLine): number {
  const product = productForLine(state, line);
  return product ? product.price * line.quantity : 0;
}

export function cartCount(state: ApiState | null): number {
  return state?.cart.reduce((sum, line) => sum + line.quantity, 0) ?? 0;
}

export function variantAvailable(product: Product, variant: string): boolean {
  return Number(product.stockByVariant[variant] || 0) > 0;
}
