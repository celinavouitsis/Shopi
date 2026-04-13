import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "./src/server/load-env.mjs";
import { getCatalogPreview, runCommerceAgent } from "./src/server/agent.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, "public");
const port = Number(process.env.PORT || 3000);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function json(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

async function parseBody(request) {
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

async function serveStatic(request, response) {
  const requestPath = request.url === "/" ? "/index.html" : request.url;
  const filePath = path.join(publicDir, requestPath.replace(/\?.*$/, ""));

  if (!filePath.startsWith(publicDir)) {
    json(response, 403, { error: "Forbidden" });
    return;
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath);
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream"
    });
    response.end(content);
  } catch {
    json(response, 404, { error: "Not found" });
  }
}

const server = createServer(async (request, response) => {
  if (!request.url) {
    json(response, 400, { error: "Invalid request" });
    return;
  }

  if (request.method === "GET" && request.url === "/api/catalog") {
    json(response, 200, { items: getCatalogPreview() });
    return;
  }

  if (request.method === "POST" && request.url === "/api/chat") {
    try {
      const body = await parseBody(request);
      const result = await runCommerceAgent({
        history: body.history,
        message: body.message,
        image: body.image
      });

      json(response, 200, result);
    } catch (error) {
      json(response, 500, {
        error: "Agent request failed",
        detail: error instanceof Error ? error.message : String(error)
      });
    }
    return;
  }

  if (request.method === "GET") {
    await serveStatic(request, response);
    return;
  }

  json(response, 405, { error: "Method not allowed" });
});

server.listen(port, () => {
  console.log(`Commerce AI agent listening on http://localhost:${port}`);
});
