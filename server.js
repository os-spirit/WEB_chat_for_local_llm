const http = require("http");
const fs = require("fs");
const path = require("path");

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434";
const MODEL = process.env.OLLAMA_MODEL || "qwen2.5-coder:3b";
const MODEL_SUPPORTS_IMAGES = process.env.OLLAMA_SUPPORTS_IMAGES === "true";
const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 300000);

const PUBLIC_DIR = path.join(__dirname, "public");
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (error, data) => {
    if (error) {
      sendJson(res, 404, { error: "File not found" });
      return;
    }

    res.writeHead(200, { "Content-Type": contentType });
    res.end(data);
  });
}

function collectBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 15 * 1024 * 1024) {
        reject(new Error("Request body is too large."));
        req.destroy();
      }
    });

    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function stripDataUrlPrefix(value) {
  const marker = ";base64,";
  const markerIndex = value.indexOf(marker);
  return markerIndex >= 0 ? value.slice(markerIndex + marker.length) : value;
}

function postToOllama(payload) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(payload);
    const url = new URL(`${OLLAMA_URL}/api/chat`);
    const request = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
        },
      },
      (response) => {
        let responseBody = "";

        response.on("data", (chunk) => {
          responseBody += chunk;
        });

        response.on("end", () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(responseBody || `Ollama returned status ${response.statusCode}`));
            return;
          }

          try {
            resolve(JSON.parse(responseBody));
          } catch (error) {
            reject(new Error(`Invalid Ollama JSON response: ${error.message}`));
          }
        });
      }
    );

    request.setTimeout(OLLAMA_TIMEOUT_MS, () => {
      request.destroy(new Error(`Ollama request timed out after ${Math.round(OLLAMA_TIMEOUT_MS / 1000)} seconds.`));
    });

    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) {
    return [];
  }

  return messages
    .filter((message) => message && typeof message.role === "string" && typeof message.content === "string")
    .map((message) => {
      const normalized = {
        role: message.role,
        content: message.content,
      };

      if (Array.isArray(message.images) && MODEL_SUPPORTS_IMAGES) {
        normalized.images = message.images
          .filter((image) => image && typeof image.data === "string")
          .map((image) => stripDataUrlPrefix(image.data));
      }

      return normalized;
    });
}

async function handleChat(req, res) {
  try {
    const rawBody = await collectBody(req);
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    const messages = normalizeMessages(parsed.messages);
    const attachedImageCount = Array.isArray(parsed.messages)
      ? parsed.messages.reduce((count, message) => count + (Array.isArray(message.images) ? message.images.length : 0), 0)
      : 0;

    if (!messages.length) {
      sendJson(res, 400, { error: "No messages provided." });
      return;
    }

    const data = await postToOllama({
      model: MODEL,
      messages,
      stream: false,
    });
    sendJson(res, 200, {
      model: MODEL,
      supportsImages: MODEL_SUPPORTS_IMAGES,
      imageWarning:
        attachedImageCount > 0 && !MODEL_SUPPORTS_IMAGES
          ? `Current model ${MODEL} does not support image understanding. Attachments were kept in the UI but not analyzed by Ollama.`
          : null,
      message: data.message || { role: "assistant", content: "" },
    });
  } catch (error) {
    sendJson(res, 500, {
      error: "Unable to complete chat request.",
      details: error.message,
    });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (req.method === "GET" && url.pathname === "/api/config") {
    sendJson(res, 200, {
      model: MODEL,
      supportsImages: MODEL_SUPPORTS_IMAGES,
      ollamaUrl: OLLAMA_URL,
    });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    handleChat(req, res);
    return;
  }

  if (req.method === "GET") {
    const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
    const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
    const filePath = path.join(PUBLIC_DIR, safePath);

    if (!filePath.startsWith(PUBLIC_DIR)) {
      sendJson(res, 403, { error: "Forbidden" });
      return;
    }

    sendFile(res, filePath);
    return;
  }

  sendJson(res, 405, { error: "Method not allowed" });
});

server.listen(PORT, HOST, () => {
  console.log(`Chat UI running on http://${HOST}:${PORT}`);
  console.log(`Model: ${MODEL}`);
  console.log(`Image support: ${MODEL_SUPPORTS_IMAGES ? "enabled" : "disabled"}`);
});
