const http = require("http");
const https = require("https");
const crypto = require("crypto");

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function validSignature(body, signature, secret) {
  if (!secret || typeof signature !== "string") {
    return false;
  }
  const expected = Buffer.from(`sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`);
  const actual = Buffer.from(signature);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function postJson(urlString, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      },
      timeout: 2000
    }, (response) => {
      response.resume();
      response.on("end", () => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve();
        } else {
          reject(new Error(`Chat endpoint returned ${response.statusCode}.`));
        }
      });
    });
    request.on("timeout", () => request.destroy(new Error("Chat endpoint timed out.")));
    request.on("error", reject);
    request.end(body);
  });
}

function messageFor(event) {
  if (event.type === "order_placed") {
    return `✅ Order ${event.data.entityId} placed — total $${Number(event.data.details.total).toFixed(2)}`;
  }
  if (event.type === "refund_succeeded") {
    return `💸 Refund issued for ${event.data.entityId}`;
  }
  return "";
}

function createNotifyServer(env = process.env) {
  const secret = env.WEBHOOK_OUT_SECRET || "";
  const slackUrl = env.NOTIFY_SLACK_WEBHOOK || "";
  const telegramToken = env.NOTIFY_TELEGRAM_TOKEN || "";
  const telegramChat = env.NOTIFY_TELEGRAM_CHAT || "";
  const telegramBase = env.NOTIFY_TELEGRAM_BASE_URL || "https://api.telegram.org";

  return http.createServer(async (req, res) => {
    if (req.method !== "POST" || req.url !== "/") {
      res.writeHead(404).end();
      return;
    }
    const raw = await readBody(req);
    if (!validSignature(raw, req.headers["x-signature"], secret)) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid signature." }));
      return;
    }
    let event;
    try {
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      res.writeHead(400).end();
      return;
    }
    const text = messageFor(event);
    const deliveries = [];
    if (text && slackUrl) {
      deliveries.push(postJson(slackUrl, { text }));
    }
    if (text && telegramToken && telegramChat) {
      deliveries.push(postJson(`${telegramBase}/bot${telegramToken}/sendMessage`, {
        chat_id: telegramChat,
        text
      }));
    }
    const results = await Promise.allSettled(deliveries);
    const failed = results.find((result) => result.status === "rejected");
    res.writeHead(failed ? 502 : 200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(failed ? { error: failed.reason.message } : { delivered: deliveries.length }));
  });
}

function start(env = process.env) {
  const server = createNotifyServer(env);
  const port = Number(env.NOTIFY_PORT || 4175);
  server.listen(port, () => console.log(`Notify receiver listening on http://127.0.0.1:${port}`));
  return server;
}

module.exports = { createNotifyServer, messageFor, start };

if (require.main === module) {
  start();
}
