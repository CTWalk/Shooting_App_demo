const http = require("http");

const captured = [];

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/__captured") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(captured));
    return;
  }
  if (req.method === "DELETE" && req.url === "/__captured") {
    captured.length = 0;
    res.writeHead(204).end();
    return;
  }
  if (req.method === "POST" && (req.url === "/slack/webhook" || /^\/bot[^/]+\/sendMessage$/.test(req.url))) {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      captured.push({
        path: req.url,
        headers: req.headers,
        body: JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }
  res.writeHead(404).end();
});

const port = Number(process.env.MOCK_CHAT_PORT || 4176);
server.listen(port, () => console.log(`Mock chat listening on http://127.0.0.1:${port}`));
