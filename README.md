# Commerce AI Agent

Shopi is a ready-to-run commerce website assistant inspired by the unified shopping experience shown in Amazon Rufus. It handles three use cases in one agent:

- general conversation
- text-based product recommendation
- image-based product search against a predefined catalog

## Why this stack

- **Node.js for the full app:** I chose a single Node service so the frontend, agent API and catalog logic can ship as one small deployment unit. That keeps local setup simple, reduces moving parts and makes the project easy to run in a take-home setting.
- **Plain HTML, CSS, and JavaScript on the frontend:** the UI does not need a heavy client framework for this scope. A lightweight frontend loads quickly, is easy to understand and can be dropped into an existing commerce experience without introducing a large build toolchain.
- **A predefined local catalog:** the assignment explicitly limits recommendations and image search to a fixed catalog, so storing product data locally is the most direct way to keep the agent grounded. This avoids invented products and makes the recommendation behaviour predictable.
- **Tool-based agent orchestration:** instead of hardcoding separate chat, recommendation and image-search flows, the app uses one agent with catalog tools. That mirrors the product goal of a single assistant that can move naturally between general conversation and shopping tasks.
- **OpenAI Responses API for multimodal reasoning:** this stack supports text plus image input in one agent loop, which fits the requirement for one assistant handling both conversational requests and image-based product search.
- **Container-friendly deployment:** the app is structured so it can run locally with `npm start` or be shipped as a simple Node container, which keeps deployment straightforward for demos and review.

## Architecture

1. The browser sends the current message, optional conversation history and an optional uploaded image as a base64 data URL to `POST /api/chat`.
2. The backend sends the request to a single agent with tool definitions for `search_catalog` and `get_product_details`.
3. The agent either responds directly for general chat or calls catalog tools to ground product discovery.
4. Tool outputs are sent back into the same agent turn so the final response contains shopper-friendly text plus concrete catalog items.
5. The frontend renders the assistant message and product cards in a commerce-oriented UI.

## Project structure

```text
.
|-- data/catalog.json
|-- docs/api.md
|-- public/
|   |-- app.js
|   |-- index.html
|   |-- styles.css
|   `-- catalog/*.svg
|-- src/server/
|   |-- agent.mjs
|   |-- catalog.mjs
|   `-- search.mjs
|-- server.mjs
`-- Dockerfile
```

## Local run

1. Copy `.env.example` to `.env`.
2. Set `OPENAI_API_KEY` if you want full multimodal agent behaviour.
3. Start the app:

```bash
npm start
```

4. Open `http://localhost:3000`.

## Environment variables

| Variable | Required | Default | Purpose |
|---|---|---:|---|
| `OPENAI_API_KEY` | No | - | Enables full AI chat plus image understanding |
| `OPENAI_MODEL` | No | `gpt-4.1-mini` | Model used for agent orchestration |
| `PORT` | No | `3000` | HTTP server port |

## Deployment

This repo is prepared for container deployment.

### Docker

```bash
docker build -t commerce-ai-agent .
docker run -p 3000:3000 --env-file .env commerce-ai-agent
```

### Hosting notes

- Any platform that can run a Node container will work.
- Because the frontend is static and served by the same process, there is no separate asset host to configure.
- For production, set `OPENAI_API_KEY` as a secret in your hosting platform.

## API documentation

Detailed endpoint documentation lives in [docs/api.md].

## Product catalog behaviour

- Recommendations are limited to items in `data/catalog.json`.
- Image search does not perform vector retrieval; instead, the agent inspects the uploaded image and converts visual cues into grounded catalog tool calls.
- The same backend agent handles general chat, text recommendations and image search.

## Design choices

- I used a warm editorial UI with clear conversation and results zones so the assistant feels more like a storefront concierge than a raw chatbot.
- Product artwork is included as local SVG assets so the repo is self-contained.
- The API shape is intentionally simple so it can be swapped into a bigger commerce backend later.

## Suggested next steps

- Replace the sample catalog with live inventory.
- Add pricing, availability and personalization signals from the commerce backend.
- Persist conversation history per shopper session.
- Add analytics for prompt intent, click-through rate and conversion lift.
