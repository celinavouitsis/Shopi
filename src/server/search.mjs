import { getCatalog, getProductById } from "./catalog.mjs";

const FIELD_WEIGHTS = {
  name: 6,
  type: 5,
  category: 4,
  style: 4,
  useCases: 5,
  colors: 3,
  features: 2,
  materials: 1,
  keywords: 5,
  audience: 2
};

const TOKEN_ALIASES = {
  tshirt: "t-shirt",
  tee: "t-shirt",
  shirt: "t-shirt",
  top: "tank top",
  sneakers: "sneakers",
  shoes: "sneakers",
  sneaker: "sneakers",
  gym: "training",
  sport: "sports",
  sporty: "sports",
  workout: "training",
  travelling: "travel",
  commuting: "commuting",
  tote: "tote bag",
  bag: "tote bag",
  biker: "biker shorts",
  shorts: "biker shorts",
  trench: "coat",
  jacket: "coat"
};

function normalizeToken(token) {
  const cleaned = token.trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
  return TOKEN_ALIASES[cleaned] ?? cleaned;
}

function tokenize(text = "") {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[\s,./!?;:()[\]{}"'`]+/)
        .map(normalizeToken)
        .filter(Boolean)
    )
  );
}

function collectProductText(product) {
  return {
    name: tokenize(product.name),
    type: tokenize(product.type),
    category: tokenize(product.category),
    style: product.style.flatMap(tokenize),
    useCases: product.useCases.flatMap(tokenize),
    colors: product.colors.flatMap(tokenize),
    features: product.features.flatMap(tokenize),
    materials: product.materials.flatMap(tokenize),
    keywords: product.keywords.flatMap(tokenize),
    audience: product.audience.flatMap(tokenize)
  };
}

function scoreProduct(product, intentTokens, filters = {}) {
  const productText = collectProductText(product);
  let score = 0;

  for (const token of intentTokens) {
    for (const [field, weight] of Object.entries(FIELD_WEIGHTS)) {
      if (productText[field].includes(token)) {
        score += weight;
      }
    }
  }

  if (filters.category && product.category === filters.category) {
    score += 8;
  }

  if (filters.type && product.type === filters.type) {
    score += 10;
  }

  if (filters.maxPrice && product.price <= filters.maxPrice) {
    score += 4;
  }

  if (filters.minPrice && product.price >= filters.minPrice) {
    score += 2;
  }

  if (filters.colors?.length) {
    const colorMatches = filters.colors.filter((color) =>
      product.colors.includes(color)
    ).length;
    score += colorMatches * 4;
  }

  return score;
}

export function searchCatalog({
  query = "",
  category = "",
  type = "",
  colors = [],
  maxPrice,
  minPrice,
  limit = 4
} = {}) {
  const intentTokens = tokenize([query, category, type, colors.join(" ")].join(" "));

  const scored = getCatalog()
    .map((product) => ({
      product,
      score: scoreProduct(product, intentTokens, {
        category,
        type,
        colors: colors.map(normalizeToken),
        maxPrice,
        minPrice
      })
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.product.price - right.product.price)
    .slice(0, limit)
    .map((entry) => ({
      ...entry.product,
      score: entry.score
    }));

  return {
    totalMatches: scored.length,
    items: scored
  };
}

export function getProductDetails(productIds = []) {
  return productIds
    .map((productId) => getProductById(productId))
    .filter(Boolean);
}
