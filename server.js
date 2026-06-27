const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");
const {
  initialize: initializeDatabase,
  loadState,
  resetState: resetDatabaseState,
  saveState
} = require("./db");

const root = __dirname;
const angularBrowserRoot = path.join(root, "dist", "commerceops", "browser");
const angularFlatRoot = path.join(root, "dist", "commerceops");
const config = Object.freeze({
  port: Number(process.env.PORT || 4173),
  webhookOutUrl: process.env.WEBHOOK_OUT_URL || "",
  webhookOutSecret: process.env.WEBHOOK_OUT_SECRET || "",
  webhookInSecret: process.env.WEBHOOK_IN_SECRET || "",
  webhookOutEvents: new Set(String(process.env.WEBHOOK_OUT_EVENTS || "order_placed,refund_succeeded,payment_webhook_received").split(",").map((value) => value.trim()).filter(Boolean)),
  notifySlackWebhook: process.env.NOTIFY_SLACK_WEBHOOK || "",
  notifyTelegramToken: process.env.NOTIFY_TELEGRAM_TOKEN || "",
  notifyTelegramChat: process.env.NOTIFY_TELEGRAM_CHAT || "",
  notifyTelegramBaseUrl: process.env.NOTIFY_TELEGRAM_BASE_URL || "https://api.telegram.org"
});
const port = config.port;
const sessionCookieName = "commerceops_session";

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml"
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function roundMoney(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

async function resetState(context = {}) {
  const state = await resetDatabaseState();
  logEvent(state, "scenario_reset", {
    entityType: "app",
    entityId: "commerceops",
    role: context.role,
    route: context.route
  });
  await saveState(state);
  return state;
}

function productById(state, id) {
  return state.products.find((product) => product.id === id);
}

function orderById(state, id) {
  return state.orders.find((order) => order.id === id);
}

function safeUser(user) {
  if (!user) {
    return null;
  }
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name
  };
}

function parseCookies(req) {
  return String(req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce((cookies, part) => {
      const index = part.indexOf("=");
      if (index === -1) {
        return cookies;
      }
      const key = decodeURIComponent(part.slice(0, index));
      const value = decodeURIComponent(part.slice(index + 1));
      cookies[key] = value;
      return cookies;
    }, {});
}

function makeSessionId() {
  return `sess-${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

function getSession(req, state) {
  const sessionId = parseCookies(req)[sessionCookieName];
  if (!sessionId || !state.sessions) {
    return null;
  }
  const session = state.sessions[sessionId];
  if (!session) {
    return null;
  }
  const user = state.users.find((item) => item.id === session.userId);
  if (!user) {
    return null;
  }
  return { sessionId, session, user };
}

function setSessionCookie(res, sessionId) {
  res.setHeader("Set-Cookie", `${sessionCookieName}=${encodeURIComponent(sessionId)}; HttpOnly; SameSite=Lax; Path=/`);
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

async function requireRole(req, res, state, roles) {
  const auth = getSession(req, state);
  if (!auth) {
    sendError(res, 401, "Login required.", state);
    return null;
  }
  const allowed = Array.isArray(roles) ? roles : [roles];
  if (!allowed.includes(auth.user.role)) {
    logEvent(state, "auth_role_denied", {
      role: auth.user.role,
      route: req.headers["x-commerceops-route"] || "",
      entityType: "auth",
      entityId: auth.user.id,
      requiredRole: allowed.join(",")
    });
    await saveState(state);
    sendError(res, 403, "This account cannot perform that action.", state);
    return null;
  }
  return auth;
}

function getCartLines(state) {
  return state.cart.map((item) => {
    const product = productById(state, item.productId);
    return {
      ...item,
      product,
      lineTotal: product ? roundMoney(product.price * item.quantity) : 0,
      available: product ? Number(product.stockByVariant[item.variant] || 0) : 0
    };
  });
}

function cartSubtotal(state) {
  return roundMoney(getCartLines(state).reduce((sum, line) => sum + line.lineTotal, 0));
}

function cartHasHazmat(state) {
  return state.cart.some((item) => productById(state, item.productId)?.isHazmat);
}

function cartHasBulky(state) {
  return state.cart.some((item) => productById(state, item.productId)?.shippingClass === "bulky");
}

function cartHasUnavailable(state) {
  return state.cart.some((item) => {
    const product = productById(state, item.productId);
    return !product || Number(product.stockByVariant[item.variant] || 0) < item.quantity;
  });
}

function baseShippingQuote(state, method) {
  if (!state.cart.length) {
    return 0;
  }
  if (method === "express") {
    return cartHasBulky(state) ? 31 : 19.95;
  }
  return cartHasBulky(state) ? 14.5 : 9.95;
}

function getSummary(state, mode = "cart") {
  const subtotal = cartSubtotal(state);
  const coupon = state.coupon;
  let itemDiscount = 0;
  let shippingBeforeDiscount = mode === "checkout" && state.checkout.quoteStatus === "ready"
    ? Number(state.checkout.quoteValue || 0)
    : baseShippingQuote(state, state.checkout.shippingMethod);
  let shippingDiscount = 0;
  let couponMessage = "";

  if (!state.cart.length) {
    shippingBeforeDiscount = 0;
  }

  if (coupon?.status === "applied" && coupon.code === "SAVE10") {
    itemDiscount = roundMoney(subtotal * 0.1);
    couponMessage = "SAVE10 reduced item subtotal by 10 percent.";
  }

  if (coupon?.status === "applied" && coupon.code === "FREESHIP") {
    if (state.checkout.shippingMethod === "standard") {
      shippingDiscount = shippingBeforeDiscount;
      couponMessage = "FREESHIP removed standard shipping.";
    } else {
      couponMessage = "FREESHIP only applies to standard shipping.";
    }
  }

  if (coupon?.status === "rejected") {
    couponMessage = coupon.reason;
  }

  const shipping = Math.max(0, roundMoney(shippingBeforeDiscount - shippingDiscount));
  const taxable = Math.max(0, subtotal - itemDiscount + shipping);
  const tax = roundMoney(taxable * 0.08);
  const total = roundMoney(taxable + tax);

  return {
    subtotal,
    itemDiscount,
    shippingBeforeDiscount,
    shippingDiscount,
    shipping,
    tax,
    total,
    couponMessage
  };
}

function getContext(req, body = {}, state) {
  const context = body._context || {};
  const auth = getSession(req, state);
  return {
    role: auth?.user.role || context.role || req.headers["x-commerceops-role"] || "unknown",
    route: context.route || req.headers["x-commerceops-route"] || ""
  };
}

function logEvent(state, eventType, details = {}) {
  const event = {
    timestamp: new Date().toISOString(),
    role: details.role || "unknown",
    route: details.route || "",
    eventType,
    entityType: details.entityType || "",
    entityId: details.entityId || "",
    details
  };
  state.events.push(event);
  if (config.webhookOutUrl && config.webhookOutEvents.has(eventType)) {
    void deliverWebhook(event);
  }
}

function signBody(rawBody, secret) {
  return `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

function validSignature(rawBody, signature, secret) {
  if (!secret || typeof signature !== "string") {
    return false;
  }
  const expected = Buffer.from(signBody(rawBody, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function postJson(urlString, body, headers = {}, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        ...headers
      },
      timeout: timeoutMs
    }, (res) => {
      res.resume();
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.statusCode);
        } else {
          reject(new Error(`Webhook returned ${res.statusCode}.`));
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("Webhook timed out.")));
    req.on("error", reject);
    req.end(body);
  });
}

async function deliverWebhook(event) {
  const body = JSON.stringify({
    id: crypto.randomUUID(),
    type: event.eventType,
    occurredAt: event.timestamp,
    data: event
  });
  const delays = [0, 250, 1000];
  let lastError;
  for (const wait of delays) {
    if (wait) {
      await delay(wait);
    }
    try {
      await postJson(config.webhookOutUrl, body, {
        "X-Signature": signBody(body, config.webhookOutSecret)
      });
      return;
    } catch (error) {
      lastError = error;
    }
  }
  console.error(`Outbound webhook failed after ${delays.length} attempts: ${lastError?.message || "unknown error"}`);
}

function publicState(state) {
  const copy = clone(state);
  if (Array.isArray(copy.users)) {
    copy.users = copy.users.map(safeUser);
  }
  copy.sessions = undefined;
  return {
    ...copy,
    summaries: {
      cart: getSummary(state, "cart"),
      checkout: getSummary(state, "checkout")
    }
  };
}

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function sendState(res, state, extra = {}) {
  sendJson(res, 200, { ...extra, state: publicState(state) });
}

function sendError(res, status, message, state) {
  sendJson(res, status, {
    error: message,
    state: state ? publicState(state) : undefined
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      chunks.push(chunk);
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error("Request body too large."));
        req.destroy();
      }
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      if (!raw.length) {
        resolve({ body: {}, raw });
        return;
      }
      try {
        resolve({ body: JSON.parse(raw.toString("utf8")), raw });
      } catch (error) {
        const invalid = new Error("Invalid JSON body.");
        invalid.statusCode = 400;
        reject(invalid);
      }
    });
    req.on("error", reject);
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safePathFrom(basePath, urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const clean = decoded === "/" ? "/index.html" : decoded;
  const resolved = path.resolve(basePath, "." + clean);
  const normalized = path.normalize(resolved);
  const normalizedBase = path.normalize(basePath);
  const relative = path.relative(normalizedBase, normalized);
  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    return null;
  }
  return normalized;
}

function staticRoots() {
  if (fs.existsSync(path.join(angularBrowserRoot, "index.html"))) {
    return [angularBrowserRoot, root];
  }
  if (fs.existsSync(path.join(angularFlatRoot, "index.html"))) {
    return [angularFlatRoot, root];
  }
  return [root];
}

function fallbackIndexPath() {
  return path.join(staticRoots()[0], "index.html");
}

function routeParam(pathname, pattern) {
  const pathParts = pathname.split("/").filter(Boolean);
  const patternParts = pattern.split("/").filter(Boolean);
  if (pathParts.length !== patternParts.length) {
    return null;
  }
  const params = {};
  for (let index = 0; index < patternParts.length; index += 1) {
    const expected = patternParts[index];
    const actual = pathParts[index];
    if (expected.startsWith(":")) {
      params[expected.slice(1)] = actual;
    } else if (expected !== actual) {
      return null;
    }
  }
  return params;
}

function updateCheckoutFromBody(state, body) {
  const checkout = body.checkout || body;
  if (typeof checkout.addressName === "string") {
    state.checkout.addressName = checkout.addressName;
  }
  if (typeof checkout.addressLine === "string") {
    state.checkout.addressLine = checkout.addressLine;
  }
  if (typeof checkout.city === "string") {
    state.checkout.city = checkout.city;
  }
  if (typeof checkout.shippingMethod === "string") {
    state.checkout.shippingMethod = checkout.shippingMethod;
  }
}

async function handleApi(req, res, url) {
  const method = req.method || "GET";
  const pathname = url.pathname;
  let body = {};
  let rawBody = Buffer.alloc(0);
  if (!["GET", "HEAD"].includes(method)) {
    ({ body, raw: rawBody } = await readBody(req));
  }

  if (method === "POST" && pathname === "/api/webhooks/payment") {
    const state = await loadState();
    if (!validSignature(rawBody, req.headers["x-signature"], config.webhookInSecret)) {
      sendError(res, 401, "Invalid webhook signature.", state);
      return true;
    }
    const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
    const orderRef = typeof body.orderRef === "string" ? body.orderRef.trim() : "";
    const status = body.status;
    if (!eventId || !orderRef || !["paid", "failed"].includes(status)) {
      sendError(res, 400, "eventId, orderRef, and a valid status are required.", state);
      return true;
    }
    const order = orderById(state, orderRef);
    if (!order) {
      sendError(res, 404, "Order not found.", state);
      return true;
    }
    const receipt = { eventId, orderRef, status, at: new Date().toISOString() };
    state.webhookReceipts.push(receipt);
    if (state.webhookReceipts.slice(0, -1).some((item) => item.eventId === eventId)) {
      await saveState(state);
      sendJson(res, 200, { duplicate: true, state: publicState(state) });
      return true;
    }
    order.paymentStatus = status;
    order.status = status === "paid" ? "paid" : "payment_failed";
    order.fulfillmentStatus = status === "paid" ? "pending" : "blocked";
    logEvent(state, "payment_webhook_received", {
      role: "payment_gateway",
      route: pathname,
      entityType: "order",
      entityId: order.id,
      eventId,
      status
    });
    await saveState(state);
    sendJson(res, 200, { applied: true, state: publicState(state) });
    return true;
  }

  if (method === "GET" && pathname === "/api/state") {
    const state = await loadState();
    const auth = getSession(req, state);
    sendState(res, state, { user: safeUser(auth?.user) });
    return true;
  }

  if (method === "GET" && pathname === "/api/auth/session") {
    const state = await loadState();
    const auth = getSession(req, state);
    sendJson(res, 200, {
      authenticated: Boolean(auth),
      user: safeUser(auth?.user),
      state: publicState(state)
    });
    return true;
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    const state = await loadState();
    state.sessions = state.sessions || {};
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = state.users.find((item) => item.email.toLowerCase() === email && item.password === password);
    if (!user) {
      sendError(res, 401, "Invalid email or password.", state);
      return true;
    }
    const sessionId = makeSessionId();
    state.sessions[sessionId] = {
      userId: user.id,
      createdAt: new Date().toISOString()
    };
    logEvent(state, "auth_login", {
      role: user.role,
      route: "/login",
      entityType: "user",
      entityId: user.id
    });
    await saveState(state);
    setSessionCookie(res, sessionId);
    sendState(res, state, { authenticated: true, user: safeUser(user), message: `Logged in as ${user.role}.` });
    return true;
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    const state = await loadState();
    const auth = getSession(req, state);
    if (auth) {
      delete state.sessions[auth.sessionId];
      logEvent(state, "auth_logout", {
        role: auth.user.role,
        route: getContext(req, body, state).route,
        entityType: "user",
        entityId: auth.user.id
      });
      await saveState(state);
    }
    clearSessionCookie(res);
    sendState(res, state, { authenticated: false, user: null, message: "Logged out." });
    return true;
  }

  if (method === "GET" && pathname === "/api/events") {
    const state = await loadState();
    sendJson(res, 200, { events: state.events, state: publicState(state) });
    return true;
  }

  if (method === "GET" && pathname === "/api/products") {
    const state = await loadState();
    sendJson(res, 200, { products: state.products, state: publicState(state) });
    return true;
  }

  if (method === "GET" && pathname === "/api/reports") {
    const state = await loadState();
    const auth = await requireRole(req, res, state, "operations");
    if (!auth) {
      return true;
    }
    logEvent(state, "reports_opened", {
      role: auth.user.role,
      route: req.headers["x-commerceops-route"] || "",
      entityType: "report",
      entityId: "operations"
    });
    await saveState(state);
    sendJson(res, 200, {
      report: {
        orderCount: state.orders.length,
        refundCount: state.orders.filter((order) => order.refundStatus === "refunded").length,
        inventoryEventCount: state.inventoryEvents.length
      },
      state: publicState(state)
    });
    return true;
  }

  if (method === "GET" && pathname === "/api/orders") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "support")) {
      return true;
    }
    const query = String(url.searchParams.get("query") || "").trim().toLowerCase();
    const orders = query
      ? state.orders.filter((order) => `${order.id} ${order.customerName} ${order.email}`.toLowerCase().includes(query))
      : state.orders;
    sendJson(res, 200, { orders, state: publicState(state) });
    return true;
  }

  if (method === "POST" && pathname === "/api/reset") {
    clearSessionCookie(res);
    const state = await loadState();
    sendState(res, await resetState(getContext(req, body, state)), { authenticated: false, user: null, message: "QA demo state reset." });
    return true;
  }

  if (method === "POST" && pathname === "/api/events") {
    const state = await loadState();
    const context = getContext(req, body, state);
    logEvent(state, body.eventType || "client_event", {
      ...(body.details || {}),
      role: body.role || context.role,
      route: body.route || context.route,
      entityType: body.entityType,
      entityId: body.entityId
    });
    await saveState(state);
    sendState(res, state);
    return true;
  }

  if (method === "POST" && pathname === "/api/cart/items") {
    const state = await loadState();
    const auth = await requireRole(req, res, state, "customer");
    if (!auth) {
      return true;
    }
    const context = getContext(req, body, state);
    const product = productById(state, body.productId);
    const variant = body.variant;
    logEvent(state, "add_to_cart_attempted", {
      role: context.role,
      route: context.route,
      entityType: "product",
      entityId: body.productId,
      variant
    });
    if (!product || !variant || Number(product.stockByVariant[variant] || 0) <= 0) {
      await saveState(state);
      sendError(res, 409, "Select an available variant before adding to cart.", state);
      return true;
    }
    const existing = state.cart.find((item) => item.productId === product.id && item.variant === variant);
    if (existing) {
      existing.quantity += 1;
    } else {
      state.cart.push({
        lineId: `line-${Date.now()}-${Math.random().toString(16).slice(2)}`,
        productId: product.id,
        variant,
        quantity: 1
      });
    }
    state.checkout.quoteStatus = "idle";
    state.checkout.quoteValue = null;
    logEvent(state, "add_to_cart_succeeded", {
      role: context.role,
      route: context.route,
      entityType: "product",
      entityId: product.id,
      variant
    });
    await saveState(state);
    sendState(res, state, { message: `${product.name} added to cart.` });
    return true;
  }

  const cartPatch = routeParam(pathname, "/api/cart/items/:lineId");
  if (cartPatch && method === "PATCH") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const item = state.cart.find((line) => line.lineId === cartPatch.lineId);
    if (!item) {
      sendError(res, 404, "Cart line not found.", state);
      return true;
    }
    const quantity = Math.max(0, Number(body.quantity || 0));
    if (quantity <= 0) {
      state.cart = state.cart.filter((line) => line.lineId !== cartPatch.lineId);
    } else {
      item.quantity = quantity;
    }
    state.checkout.quoteStatus = "idle";
    state.checkout.quoteValue = null;
    await saveState(state);
    sendState(res, state);
    return true;
  }

  if (cartPatch && method === "DELETE") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    state.cart = state.cart.filter((line) => line.lineId !== cartPatch.lineId);
    state.checkout.quoteStatus = "idle";
    state.checkout.quoteValue = null;
    await saveState(state);
    sendState(res, state);
    return true;
  }

  if (method === "POST" && pathname === "/api/coupons/apply") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const context = getContext(req, body, state);
    const code = String(body.code || "").trim().toUpperCase();
    const coupon = state.coupons.find((item) => item.code === code);
    logEvent(state, "coupon_submitted", { role: context.role, route: context.route, entityType: "coupon", entityId: code });

    if (!coupon) {
      state.coupon = { code, status: "rejected", reason: "Coupon code was not found." };
      logEvent(state, "coupon_rejected", { role: context.role, route: context.route, entityType: "coupon", entityId: code, reason: "not_found" });
    } else if (code === "WELCOME20") {
      state.coupon = { code, status: "rejected", reason: "WELCOME20 is expired; no discount was applied." };
      logEvent(state, "coupon_rejected", { role: context.role, route: context.route, entityType: "coupon", entityId: code, reason: "expired" });
    } else if (code === "BULK15") {
      state.coupon = { code, status: "rejected", reason: "BULK15 is only valid for operations-created bulk orders." };
      logEvent(state, "coupon_rejected", { role: context.role, route: context.route, entityType: "coupon", entityId: code, reason: "ops_only" });
    } else if (cartSubtotal(state) < coupon.minimumSubtotal) {
      state.coupon = { code, status: "rejected", reason: `${code} requires a subtotal of at least $${coupon.minimumSubtotal.toFixed(2)}.` };
      logEvent(state, "coupon_rejected", { role: context.role, route: context.route, entityType: "coupon", entityId: code, reason: "minimum_not_met" });
    } else {
      state.coupon = { code, status: "applied", reason: coupon.label };
      logEvent(state, "coupon_applied", { role: context.role, route: context.route, entityType: "coupon", entityId: code });
    }

    await saveState(state);
    const message = code === "WELCOME20" ? "Coupon received. Eligibility check completed." : "Coupon was checked.";
    sendState(res, state, { message });
    return true;
  }

  if (method === "POST" && pathname === "/api/checkout/shipping-quote") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const context = getContext(req, body, state);
    updateCheckoutFromBody(state, body);
    state.checkout.quoteStatus = "pending";
    state.checkout.quoteValue = null;
    logEvent(state, "shipping_quote_requested", {
      role: context.role,
      route: context.route,
      entityType: "checkout",
      entityId: state.checkout.shippingMethod,
      method: state.checkout.shippingMethod
    });
    await saveState(state);
    await delay(1300);
    const latest = await loadState();
    updateCheckoutFromBody(latest, body);
    latest.checkout.quoteStatus = "ready";
    latest.checkout.quoteValue = baseShippingQuote(latest, latest.checkout.shippingMethod);
    logEvent(latest, "shipping_quote_updated", {
      role: context.role,
      route: context.route,
      entityType: "checkout",
      entityId: latest.checkout.shippingMethod,
      method: latest.checkout.shippingMethod,
      quote: latest.checkout.quoteValue
    });
    await saveState(latest);
    sendState(res, latest);
    return true;
  }

  if (method === "POST" && pathname === "/api/checkout/start") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    updateCheckoutFromBody(state, body);
    state.checkout.quoteStatus = "idle";
    state.checkout.quoteValue = null;
    state.checkout.paymentComplete = false;
    await saveState(state);
    sendState(res, state);
    return true;
  }

  if (method === "POST" && pathname === "/api/checkout/payment-complete") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const context = getContext(req, body, state);
    updateCheckoutFromBody(state, body);
    state.checkout.paymentComplete = true;
    logEvent(state, "payment_iframe_completed", {
      role: context.role,
      route: context.route,
      entityType: "checkout",
      entityId: "payment-frame",
      payment: body.payment || {}
    });
    await saveState(state);
    sendState(res, state, { message: "Payment iframe completed." });
    return true;
  }

  if (method === "POST" && pathname === "/api/orders") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const context = getContext(req, body, state);
    updateCheckoutFromBody(state, body);
    logEvent(state, "order_place_attempted", { role: context.role, route: context.route, entityType: "checkout", entityId: "current" });

    const addressReady = state.checkout.addressName && state.checkout.addressLine && state.checkout.city;
    const shippingAllowed = !(cartHasHazmat(state) && state.checkout.shippingMethod === "express");
    if (!state.cart.length || state.checkout.quoteStatus !== "ready" || !state.checkout.paymentComplete || !addressReady || !shippingAllowed || cartHasUnavailable(state)) {
      await saveState(state);
      sendError(res, 409, "Order is not ready. Check shipping, payment, stock, and address.", state);
      return true;
    }

    const summary = getSummary(state, "checkout");
    const id = `ORD-${state.nextOrderNumber}`;
    state.nextOrderNumber += 1;
    const items = getCartLines(state).map((line) => ({
      productId: line.product.id,
      productName: line.product.name,
      variant: line.variant,
      quantity: line.quantity,
      price: line.product.price
    }));

    state.cart.forEach((item) => {
      const product = productById(state, item.productId);
      product.stockByVariant[item.variant] = Number(product.stockByVariant[item.variant] || 0) - item.quantity;
    });

    const order = {
      id,
      customerName: state.checkout.addressName,
      email: "qa.customer@example.com",
      items,
      subtotal: summary.subtotal,
      discount: roundMoney(summary.itemDiscount + summary.shippingDiscount),
      shipping: summary.shipping,
      tax: summary.tax,
      total: summary.total,
      status: "paid",
      paymentStatus: "paid",
      fulfillmentStatus: "pending",
      returnStatus: "none",
      refundStatus: "none",
      shippingMethod: state.checkout.shippingMethod,
      supportNotes: []
    };

    state.orders.unshift(order);
    state.cart = [];
    state.coupon = null;
    state.checkout = {
      addressName: "",
      addressLine: "",
      city: "",
      shippingMethod: "standard",
      quoteStatus: "idle",
      quoteValue: null,
      paymentComplete: false
    };
    logEvent(state, "order_placed", { role: context.role, route: context.route, entityType: "order", entityId: id, total: order.total });
    await saveState(state);
    sendState(res, state, { order, message: `Order ${id} placed.` });
    return true;
  }

  const orderReturn = routeParam(pathname, "/api/orders/:id/return-request");
  if (orderReturn && method === "POST") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "customer")) {
      return true;
    }
    const context = getContext(req, body, state);
    const order = orderById(state, orderReturn.id);
    if (!order || order.fulfillmentStatus !== "delivered" || order.returnStatus !== "none") {
      sendError(res, 409, "Return is not eligible.", state);
      return true;
    }
    order.returnStatus = "requested";
    order.supportNotes.push(`Customer requested return: ${String(body.reason || "").trim()}`);
    logEvent(state, "return_requested", { role: context.role, route: context.route, entityType: "order", entityId: order.id });
    await saveState(state);
    sendState(res, state);
    return true;
  }

  const orderNotes = routeParam(pathname, "/api/orders/:id/notes");
  if (orderNotes && method === "POST") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "support")) {
      return true;
    }
    const context = getContext(req, body, state);
    const order = orderById(state, orderNotes.id);
    const note = String(body.note || "").trim();
    if (!order || !note) {
      sendError(res, 400, "Order and note are required.", state);
      return true;
    }
    order.supportNotes.push(note);
    logEvent(state, "support_note_saved", { role: context.role, route: context.route, entityType: "order", entityId: order.id });
    await saveState(state);
    sendState(res, state);
    return true;
  }

  const approveReturn = routeParam(pathname, "/api/orders/:id/approve-return");
  if (approveReturn && method === "POST") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "support")) {
      return true;
    }
    const context = getContext(req, body, state);
    const order = orderById(state, approveReturn.id);
    if (!order || order.paymentStatus !== "paid" || order.fulfillmentStatus !== "delivered") {
      sendError(res, 409, "Return approval is not eligible.", state);
      return true;
    }
    order.returnStatus = "approved";
    order.supportNotes.push("Return approved by support.");
    logEvent(state, "return_approved", { role: context.role, route: context.route, entityType: "order", entityId: order.id });
    await saveState(state);
    sendState(res, state);
    return true;
  }

  const refundOrder = routeParam(pathname, "/api/orders/:id/refund");
  if (refundOrder && method === "POST") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "support")) {
      return true;
    }
    const context = getContext(req, body, state);
    const order = orderById(state, refundOrder.id);
    logEvent(state, "refund_attempted", { role: context.role, route: context.route, entityType: "order", entityId: refundOrder.id });
    if (!order || order.paymentStatus !== "paid" || !["approved", "cancelled"].includes(order.returnStatus)) {
      await saveState(state);
      sendError(res, 409, "Refund is not eligible.", state);
      return true;
    }
    order.refundStatus = "refunded";
    order.supportNotes.push("Refund issued.");
    logEvent(state, "refund_succeeded", { role: context.role, route: context.route, entityType: "order", entityId: order.id });
    await saveState(state);
    sendState(res, state);
    return true;
  }

  if (method === "PATCH" && pathname === "/api/inventory") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "operations")) {
      return true;
    }
    const context = getContext(req, body, state);
    const updates = Array.isArray(body.updates) ? body.updates : [];
    updates.forEach((update) => {
      const product = productById(state, update.productId);
      if (!product || !Object.prototype.hasOwnProperty.call(product.stockByVariant, update.variant)) {
        return;
      }
      const before = Number(product.stockByVariant[update.variant] || 0);
      const after = Math.max(0, Number(update.quantity || 0));
      if (before === after) {
        return;
      }
      product.stockByVariant[update.variant] = after;
      const event = {
        productId: product.id,
        variant: update.variant,
        quantityBefore: before,
        quantityAfter: after,
        reason: "operations_manual_update",
        updatedBy: "operations",
        timestamp: new Date().toISOString()
      };
      state.inventoryEvents.push(event);
      logEvent(state, "inventory_updated", {
        role: context.role,
        route: context.route,
        entityType: "product",
        entityId: product.id,
        variant: update.variant,
        quantityBefore: before,
        quantityAfter: after
      });
    });
    await saveState(state);
    sendState(res, state, { message: "Inventory saved." });
    return true;
  }

  const fulfillment = routeParam(pathname, "/api/orders/:id/fulfillment");
  if (fulfillment && method === "POST") {
    const state = await loadState();
    if (!await requireRole(req, res, state, "operations")) {
      return true;
    }
    const context = getContext(req, body, state);
    const order = orderById(state, fulfillment.id);
    if (!order) {
      sendError(res, 404, "Order not found.", state);
      return true;
    }
    const hasHazmat = order.items.some((item) => productById(state, item.productId)?.isHazmat);
    const blocked = hasHazmat && order.shippingMethod !== "standard";
    logEvent(state, "fulfillment_action_attempted", {
      role: context.role,
      route: context.route,
      entityType: "order",
      entityId: order.id,
      action: body.action,
      blocked
    });
    if (body.action === "fix-shipping") {
      order.shippingMethod = "standard";
      order.shipping = 9.95;
      order.supportNotes.push("Fulfillment changed hazmat shipment to standard freight.");
      await saveState(state);
      sendState(res, state);
      return true;
    }
    if (blocked) {
      await saveState(state);
      sendError(res, 409, "Resolve shipping restriction before fulfillment.", state);
      return true;
    }
    if (body.action === "packed") {
      order.fulfillmentStatus = "packed";
    } else if (body.action === "shipped") {
      order.fulfillmentStatus = "shipped";
      order.status = "shipped";
    } else {
      sendError(res, 400, "Unknown fulfillment action.", state);
      return true;
    }
    await saveState(state);
    sendState(res, state);
    return true;
  }

  sendJson(res, 404, { error: "API route not found." });
  return true;
}

function serveStatic(req, res) {
  const roots = staticRoots();
  let filePath = "";
  for (const basePath of roots) {
    const requestedPath = safePathFrom(basePath, req.url || "/");
    if (!requestedPath) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (fs.existsSync(requestedPath) && fs.statSync(requestedPath).isFile()) {
      filePath = requestedPath;
      break;
    }
  }
  if (!filePath) {
    filePath = fallbackIndexPath();
  }

  const ext = path.extname(filePath);
  res.writeHead(200, {
    "Content-Type": mimeTypes[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res);
  } catch (error) {
    sendJson(res, error.statusCode || 500, { error: error.message || "Internal server error." });
  }
});

initializeDatabase()
  .then(() => server.listen(port, () => {
    console.log(`CommerceOps QA demo running at http://localhost:${port}`);
  }))
  .catch((error) => {
    console.error(`Database startup failed: ${error.message}`);
    process.exitCode = 1;
  });
