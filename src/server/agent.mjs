import { getCatalog } from "./catalog.mjs";
import { getProductDetails, searchCatalog } from "./search.mjs";

const OPENAI_API_URL = "https://api.openai.com/v1/responses";

function getModelName() {
  return process.env.OPENAI_MODEL || "gpt-4.1-mini";
}

const TOOLS = [
  {
    type: "function",
    name: "search_catalog",
    description:
      "Search the predefined commerce catalog and return the best matching products for a shopper request.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Natural language shopper request or extracted intent."
        },
        category: {
          type: "string",
          description: "Optional category filter such as apparel, footwear, accessories, or outerwear."
        },
        type: {
          type: "string",
          description: "Optional product type filter such as t-shirt, shorts, sneakers, backpack, or jacket."
        },
        colors: {
          type: "array",
          items: { type: "string" },
          description: "Preferred colors inferred from the user message or image."
        },
        maxPrice: {
          type: "number",
          description: "Maximum preferred price."
        },
        minPrice: {
          type: "number",
          description: "Minimum preferred price."
        },
        limit: {
          type: "number",
          description: "Maximum number of matches to return."
        }
      },
      required: ["query"]
    }
  },
  {
    type: "function",
    name: "get_product_details",
    description:
      "Fetch complete product details for one or more catalog products after recommendation or comparison.",
    parameters: {
      type: "object",
      properties: {
        productIds: {
          type: "array",
          items: { type: "string" },
          description: "Catalog product ids."
        }
      },
      required: ["productIds"]
    }
  }
];

function systemPrompt() {
  return [
    "You are Shopi, an AI shopping agent for a commerce website.",
    "You support three user experiences in one conversation: general conversation, text-based product recommendations, and image-based catalog search.",
    "Stay grounded in the predefined catalog. Never invent products or claim inventory outside the catalog.",
    "When the shopper asks for products, call search_catalog first. Use get_product_details if you need richer details after a search.",
    "If an image is provided, inspect it and infer the likely product category, product type, colors, style and use case, then use those clues to search the catalog.",
    "Be concise, warm, and practical. Mention why recommended items fit the request.",
    "If no strong match exists, say so clearly and suggest the closest options in the catalog.",
    "Always return JSON with keys message, products, suggestedPrompts, and mode.",
    "For mode, use one of general, recommendation, or image-search."
  ].join(" ");
}

function buildMessageContent(role, text) {
  if (role === "assistant") {
    return [
      {
        type: "output_text",
        text
      }
    ];
  }

  return [
    {
      type: "input_text",
      text
    }
  ];
}

function buildUserInput({ history = [], message, image }) {
  const input = history
    .filter((item) => item?.role && item?.content)
    .slice(-8)
    .map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: buildMessageContent(
        item.role === "assistant" ? "assistant" : "user",
        item.content
      )
    }));

  const content = [];

  content.push({
    type: "input_text",
    text: "Return valid JSON with keys message, products, suggestedPrompts, and mode."
  });

  if (message?.trim()) {
    content.push({
      type: "input_text",
      text: message.trim()
    });
  }

  if (image?.dataUrl) {
    content.push({
      type: "input_image",
      image_url: image.dataUrl,
      detail: "high"
    });
  }

  input.push({
    role: "user",
    content
  });

  return input;
}

function buildDefaultMessage({ mode = "general", products = [], requestMessage = "" }) {
  const normalizedMessage = requestMessage.toLowerCase();

  if (/(your name|who are you|what can you do)/i.test(normalizedMessage)) {
    return "I'm Shopi, your boutique shopping assistant. I can chat with you, recommend products from this catalog, compare options, and use an uploaded image to find similar items.";
  }

  if (products.length) {
    const leadName = products[0]?.name;

    if (leadName) {
      return `I found ${products.length} boutique pick${products.length === 1 ? "" : "s"} for you, starting with ${leadName}.`;
    }

    return `I found ${products.length} boutique pick${products.length === 1 ? "" : "s"} for you.`;
  }

  if (mode === "image-search") {
    return "I reviewed your image and searched the boutique catalog for the closest matches.";
  }

  return "I can help with recommendations, comparisons, and visual search across this boutique catalog.";
}

function parseJsonResponse(text, fallbackProducts = [], requestMessage = "") {
  try {
    const parsed = JSON.parse(text);
    const products = Array.isArray(parsed.products) ? parsed.products : fallbackProducts;
    const mode = parsed.mode ?? (products.length ? "recommendation" : "general");

    return {
      message:
        typeof parsed.message === "string" && parsed.message.trim()
          ? parsed.message.trim()
          : buildDefaultMessage({ mode, products, requestMessage }),
      products,
      suggestedPrompts: Array.isArray(parsed.suggestedPrompts)
        ? parsed.suggestedPrompts
        : [],
      mode
    };
  } catch {
    const mode = fallbackProducts.length ? "recommendation" : "general";

    return {
      message:
        typeof text === "string" && text.trim()
          ? text.trim()
          : buildDefaultMessage({ mode, products: fallbackProducts, requestMessage }),
      products: fallbackProducts,
      suggestedPrompts: [],
      mode
    };
  }
}

async function callOpenAI(body) {
  const response = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorText}`);
  }

  return response.json();
}

function executeTool(name, argumentsJson) {
  const args = argumentsJson ? JSON.parse(argumentsJson) : {};

  if (name === "search_catalog") {
    return searchCatalog(args);
  }

  if (name === "get_product_details") {
    return getProductDetails(args.productIds);
  }

  throw new Error(`Unsupported tool: ${name}`);
}

function buildToolOutputItems(responseOutput) {
  const toolItems = [];
  let latestProducts = [];

  for (const item of responseOutput) {
    if (item.type !== "function_call") {
      continue;
    }

    const output = executeTool(item.name, item.arguments);

    if (item.name === "search_catalog") {
      latestProducts = output.items;
    }

    if (item.name === "get_product_details" && Array.isArray(output)) {
      latestProducts = output;
    }

    toolItems.push({
      type: "function_call_output",
      call_id: item.call_id,
      output: JSON.stringify(output)
    });
  }

  return {
    toolItems,
    latestProducts
  };
}

function buildFallbackReply({ message, image }) {
  const normalizedMessage = (message || "").toLowerCase();
  const initialQuery = message || (image ? "image-based product search" : "shopping help");

  if (!image && /(your name|who are you|what can you do)/i.test(normalizedMessage)) {
    return {
      message:
        "I’m Shopi, the shopping agent for this storefront. I can answer basic questions, recommend products from the catalog, and, when an OpenAI API key is configured, analyze an uploaded image to find similar catalog items.",
      products: [],
      suggestedPrompts: [
        "Recommend me a t-shirt for sports",
        "Show me sneakers for walking",
        "Find a backpack for commuting"
      ],
      mode: "general"
    };
  }

  const budgetMatch =
    normalizedMessage.match(/under\s+\$?(\d+)/i) ||
    normalizedMessage.match(/below\s+\$?(\d+)/i) ||
    normalizedMessage.match(/less than\s+\$?(\d+)/i);

  const catalogTypes = [
    "t-shirt",
    "shirt",
    "tank top",
    "hoodie",
    "biker shorts",
    "shorts",
    "sneakers",
    "coat",
    "jacket",
    "tote bag",
    "bag",
    "backpack",
    "water bottle"
  ];
  const matchedType = catalogTypes.find((type) => normalizedMessage.includes(type));
  const inferredType =
    matchedType === "shirt"
      ? "t-shirt"
      : matchedType === "bag" || matchedType === "backpack"
        ? "tote bag"
        : matchedType === "shorts"
          ? "biker shorts"
          : matchedType === "jacket"
            ? "coat"
            : matchedType;
  const inferredCategory =
    inferredType === "coat"
      ? "outerwear"
      : inferredType === "sneakers"
        ? "footwear"
        : inferredType === "tote bag" || inferredType === "water bottle"
          ? "accessories"
          : inferredType
            ? "apparel"
            : "";

  const searchResults = searchCatalog({
    query: initialQuery,
    category: inferredCategory,
    type: inferredType,
    maxPrice: budgetMatch ? Number(budgetMatch[1]) : undefined,
    limit: image ? 3 : 4
  });

  if (!searchResults.items.length) {
    return {
      message: image
        ? "I can only reason over uploaded images when an OpenAI API key is configured. Add a short text hint or configure the key, then I can match the image against the catalog."
        : "I can help with product discovery in this catalog, but I need a little more detail. Try a request like 'Recommend a breathable running shirt under $40.'",
      products: [],
      suggestedPrompts: [
        "Recommend a breathable shirt for the gym",
        "Show sneakers for travel and walking",
        "Find a backpack for commuting"
      ],
      mode: image ? "image-search" : "general"
    };
  }

  return {
    message: image
      ? "I can only analyze uploaded images when an OpenAI API key is configured, but these are the closest catalog matches based on your request."
      : "Here are a few strong catalog matches based on your request.",
    products: searchResults.items,
    suggestedPrompts: [
      "Compare the top two options",
      "Show me a cheaper alternative",
      "Recommend something in another color"
    ],
    mode: image ? "image-search" : "recommendation"
  };
}

export async function runCommerceAgent({ history = [], message, image }) {
  if (!process.env.OPENAI_API_KEY) {
    return buildFallbackReply({ message, image });
  }

  let response = await callOpenAI({
    model: getModelName(),
    instructions: systemPrompt(),
    tools: TOOLS,
    input: buildUserInput({ history, message, image }),
    text: {
      format: {
        type: "json_object"
      }
    }
  });

  let latestProducts = [];

  for (let step = 0; step < 4; step += 1) {
    const { toolItems, latestProducts: nextProducts } = buildToolOutputItems(
      response.output ?? []
    );

    if (nextProducts.length) {
      latestProducts = nextProducts;
    }

    if (!toolItems.length) {
      return parseJsonResponse(response.output_text, latestProducts, message || "");
    }

    response = await callOpenAI({
      model: getModelName(),
      instructions: systemPrompt(),
      tools: TOOLS,
      previous_response_id: response.id,
      input: toolItems,
      text: {
        format: {
          type: "json_object"
        }
      }
    });
  }

  return parseJsonResponse(response.output_text, latestProducts, message || "");
}

export function getCatalogPreview() {
  return getCatalog().map(({ id, name, type, price, image, colors, useCases }) => ({
    id,
    name,
    type,
    price,
    image,
    colors,
    useCases
  }));
}
