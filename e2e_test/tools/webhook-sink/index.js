const http = require("http");

const deliveries = [];
let failuresRemaining = 0;
let failureStatus = 500;

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/__deliveries") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(deliveries));
    return;
  }
  if (req.method === "DELETE" && req.url === "/__deliveries") {
    deliveries.length = 0;
    res.writeHead(204).end();
    return;
  }
  if (req.method === "POST" && req.url === "/__failures") {
    const body = await readJson(req);
    failuresRemaining = Math.max(0, Number(body.count || 0));
    failureStatus = Number(body.status || 500);
    res.writeHead(204).end();
    return;
  }
  if (req.method === "POST" && req.url === "/") {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      deliveries.push({
        path: req.url,
        headers: req.headers,
        body: JSON.parse(raw)
      });
      if (failuresRemaining > 0) {
        failuresRemaining -= 1;
        res.writeHead(failureStatus).end();
      } else {
        res.writeHead(204).end();
      }
    });
    return;
  }
  res.writeHead(404).end();
});

const port = Number(process.env.WEBHOOK_SINK_PORT || 4174);
server.listen(port, () => console.log(`Webhook sink listening on http://127.0.0.1:${port}`));
