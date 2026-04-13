import catalog from "../../data/catalog.json" with { type: "json" };

export function getCatalog() {
  return catalog;
}

export function getProductById(productId) {
  return catalog.find((product) => product.id === productId) ?? null;
}
