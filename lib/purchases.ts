/** Internal supplier used when receive stock has no supplier picker. */
export const STOCK_IN_SUPPLIER = "Stock in";

export function purchaseSupplierLabel(name: string | null | undefined) {
  if (!name || name === STOCK_IN_SUPPLIER) return null;
  return name;
}
