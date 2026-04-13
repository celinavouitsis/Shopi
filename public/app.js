const conversation = document.querySelector("#conversation");
const composer = document.querySelector("#composer");
const messageInput = document.querySelector("#message-input");
const imageInput = document.querySelector("#image-input");
const imagePreview = document.querySelector("#image-preview");
const imagePreviewWrap = document.querySelector("#image-preview-wrap");
const clearImageButton = document.querySelector("#clear-image");
const agentStatus = document.querySelector("#agent-status");
const productResults = document.querySelector("#product-results");
const quickActions = document.querySelector("#quick-actions");
const catalogGrid = document.querySelector("#catalog-grid");
const catalogCount = document.querySelector("#catalog-count");

const messageTemplate = document.querySelector("#message-template");
const productTemplate = document.querySelector("#product-template");

const state = {
  history: [],
  image: null
};

const starterPrompts = [
  "What's your name and what can you do?",
  "Recommend a cute workout top for Pilates.",
  "Show me a tote bag for commuting.",
  "Find pink sneakers for walking and travel."
];

function appendMessage(role, text, imageUrl = null) {
  const fragment = messageTemplate.content.cloneNode(true);
  const article = fragment.querySelector(".message");
  article.classList.add(role === "assistant" ? "assistant" : "user");
  fragment.querySelector(".message-role").textContent =
    role === "assistant" ? "Shopi" : "You";

  const textNode = fragment.querySelector(".message-text");
  const imageNode = fragment.querySelector(".message-image");
  textNode.textContent = text;

  if (imageUrl) {
    imageNode.src = imageUrl;
    imageNode.classList.remove("hidden");
  }

  conversation.appendChild(fragment);
  conversation.scrollTop = conversation.scrollHeight;
  state.history.push({ role, content: text });
}

function renderProducts(products) {
  productResults.innerHTML = "";

  if (!products.length) {
    productResults.innerHTML = `
      <div class="empty-state">
        <p>No recommendations yet.</p>
        <small>Try asking for another style, occasion, or budget.</small>
      </div>
    `;
    return;
  }

  for (const product of products) {
    const fragment = productTemplate.content.cloneNode(true);
    fragment.querySelector(".product-image").src = product.image;
    fragment.querySelector(".product-image").alt = product.name;
    fragment.querySelector(".product-type").textContent = product.type;
    fragment.querySelector(".product-price").textContent = `$${product.price}`;
    fragment.querySelector(".product-name").textContent = product.name;
    fragment.querySelector(".product-use").textContent = product.useCases.join(" - ");

    const tags = fragment.querySelector(".product-tags");
    [...product.colors.slice(0, 2), ...product.style.slice(0, 2)].forEach((tag) => {
      const pill = document.createElement("span");
      pill.className = "tag-pill";
      pill.textContent = tag;
      tags.appendChild(pill);
    });

    productResults.appendChild(fragment);
  }
}

function setStatus(text, busy = false) {
  agentStatus.textContent = text;
  agentStatus.classList.toggle("busy", busy);
}

function buildQuickActions(prompts = starterPrompts) {
  quickActions.innerHTML = "";

  prompts.forEach((prompt) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "quick-action";
    button.textContent = prompt;
    button.addEventListener("click", () => {
      messageInput.value = prompt;
      messageInput.focus();
    });
    quickActions.appendChild(button);
  });
}

async function loadCatalog() {
  const response = await fetch("/api/catalog");
  const payload = await response.json();
  catalogCount.textContent = `${payload.items.length} items`;

  payload.items.forEach((product) => {
    const card = document.createElement("article");
    card.className = "catalog-mini-card";
    card.innerHTML = `
      <img src="${product.image}" alt="${product.name}" />
      <div>
        <p>${product.name}</p>
        <small>${product.type} - $${product.price}</small>
      </div>
    `;
    catalogGrid.appendChild(card);
  });
}

function setImagePreview(dataUrl) {
  state.image = dataUrl;
  imagePreview.src = dataUrl;
  imagePreviewWrap.classList.remove("hidden");
}

function clearImage() {
  state.image = null;
  imageInput.value = "";
  imagePreview.src = "";
  imagePreviewWrap.classList.add("hidden");
}

function submitComposer() {
  composer.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
}

imageInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  setImagePreview(dataUrl);
});

clearImageButton.addEventListener("click", clearImage);

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitComposer();
  }
});

composer.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = messageInput.value.trim();

  if (!message && !state.image) {
    return;
  }

  if (message) {
    appendMessage("user", message, state.image);
  } else {
    appendMessage("user", "Please search the boutique catalog using this image.", state.image);
  }

  setStatus("Thinking", true);
  messageInput.value = "";

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        history: state.history.slice(0, -1),
        message,
        image: state.image ? { dataUrl: state.image } : null
      })
    });

    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload.detail || payload.error || "Unknown error");
    }

    const products = payload.products || [];
    const baseMessage =
      typeof payload.message === "string" && payload.message.trim()
        ? payload.message.trim()
        : products.length > 0
          ? "I found a few recommendations for you."
          : "I'm here to help.";

    const assistantMessage =
      products.length > 0
        ? `${baseMessage} I've placed the recommendations in the right panel for you to review.`
        : baseMessage;

    appendMessage("assistant", assistantMessage);
    renderProducts(products);

    if (Array.isArray(payload.suggestedPrompts) && payload.suggestedPrompts.length) {
      buildQuickActions(payload.suggestedPrompts);
    }
  } catch (error) {
    appendMessage(
      "assistant",
      `Something went wrong while contacting the agent: ${error.message}`
    );
  } finally {
    setStatus("Ready", false);
    clearImage();
  }
});

buildQuickActions();
loadCatalog();
appendMessage(
  "assistant",
  "I'm Shopi. I can answer shopping questions, recommend products from this boutique catalog and use an uploaded image to find similar items."
);
