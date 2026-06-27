const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Run `docker compose up -d postgres` and set DATABASE_URL.");
}

const pool = new Pool({ connectionString: databaseUrl });
const schemaPath = path.join(__dirname, "db", "schema.sql");
const seedPath = path.join(__dirname, "data", "seed-state.json");

const number = (value) => value === null ? null : Number(value);
const iso = (value) => value instanceof Date ? value.toISOString() : value;

async function migrate() {
  await pool.query(fs.readFileSync(schemaPath, "utf8"));
}

async function initialize() {
  await migrate();
  const { rows } = await pool.query("SELECT EXISTS (SELECT 1 FROM app_meta) AS seeded");
  if (!rows[0].seeded) {
    await resetState();
  }
}

async function resetState() {
  const state = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  state.sessions = {};
  await saveState(state);
  return state;
}

async function loadState() {
  const client = await pool.connect();
  try {
    const meta = await client.query("SELECT version, next_order_number FROM app_meta WHERE singleton");
    const users = await client.query("SELECT id, email, password, role, name FROM users ORDER BY position");
    const sessions = await client.query("SELECT id, user_id, created_at FROM sessions");
    const products = await client.query("SELECT * FROM products ORDER BY position");
    const variants = await client.query("SELECT product_id, variant, stock FROM product_variants ORDER BY product_id, position");
    const coupons = await client.query("SELECT * FROM coupons ORDER BY position");
    const cart = await client.query("SELECT line_id, product_id, variant, quantity FROM cart_lines ORDER BY position");
    const currentCoupon = await client.query("SELECT code, status, reason FROM current_coupon WHERE singleton");
    const checkout = await client.query("SELECT * FROM checkout WHERE singleton");
    const orders = await client.query("SELECT * FROM orders ORDER BY position");
    const items = await client.query("SELECT * FROM order_items ORDER BY order_id, position");
    const notes = await client.query("SELECT order_id, note FROM support_notes ORDER BY order_id, position");
    const inventoryEvents = await client.query("SELECT * FROM inventory_events ORDER BY position");
    const events = await client.query("SELECT * FROM app_events ORDER BY position");
    const webhookReceipts = await client.query("SELECT * FROM webhook_receipts ORDER BY position");

    const variantsByProduct = new Map();
    for (const row of variants.rows) {
      const list = variantsByProduct.get(row.product_id) || [];
      list.push(row);
      variantsByProduct.set(row.product_id, list);
    }
    const itemsByOrder = new Map();
    for (const row of items.rows) {
      const list = itemsByOrder.get(row.order_id) || [];
      list.push(row);
      itemsByOrder.set(row.order_id, list);
    }
    const notesByOrder = new Map();
    for (const row of notes.rows) {
      const list = notesByOrder.get(row.order_id) || [];
      list.push(row.note);
      notesByOrder.set(row.order_id, list);
    }
    const checkoutRow = checkout.rows[0];

    return {
      version: meta.rows[0].version,
      nextOrderNumber: meta.rows[0].next_order_number,
      users: users.rows,
      sessions: Object.fromEntries(sessions.rows.map((row) => [row.id, {
        userId: row.user_id,
        createdAt: iso(row.created_at)
      }])),
      products: products.rows.map((row) => {
        const productVariants = variantsByProduct.get(row.id) || [];
        return {
          id: row.id,
          name: row.name,
          category: row.category,
          price: number(row.price),
          description: row.description,
          variants: productVariants.map((item) => item.variant),
          stockByVariant: Object.fromEntries(productVariants.map((item) => [item.variant, item.stock])),
          requiresSizePicker: row.requires_size_picker,
          shippingClass: row.shipping_class,
          isHazmat: row.is_hazmat,
          imageKind: row.image_kind,
          imageLabel: row.image_label
        };
      }),
      coupons: coupons.rows.map((row) => ({
        code: row.code,
        label: row.label,
        discountType: row.discount_type,
        discountValue: number(row.discount_value),
        minimumSubtotal: number(row.minimum_subtotal),
        validShippingMethods: row.valid_shipping_methods,
        status: row.status
      })),
      orders: orders.rows.map((row) => ({
        id: row.id,
        customerName: row.customer_name,
        email: row.email,
        items: (itemsByOrder.get(row.id) || []).map((item) => ({
          productId: item.product_id,
          productName: item.product_name,
          variant: item.variant,
          quantity: item.quantity,
          price: number(item.price)
        })),
        subtotal: number(row.subtotal),
        discount: number(row.discount),
        shipping: number(row.shipping),
        tax: number(row.tax),
        total: number(row.total),
        status: row.status,
        paymentStatus: row.payment_status,
        fulfillmentStatus: row.fulfillment_status,
        returnStatus: row.return_status,
        refundStatus: row.refund_status,
        shippingMethod: row.shipping_method,
        supportNotes: notesByOrder.get(row.id) || []
      })),
      inventoryEvents: inventoryEvents.rows.map((row) => ({
        productId: row.product_id,
        variant: row.variant,
        quantityBefore: row.quantity_before,
        quantityAfter: row.quantity_after,
        reason: row.reason,
        updatedBy: row.updated_by,
        timestamp: iso(row.timestamp)
      })),
      cart: cart.rows.map((row) => ({
        lineId: row.line_id,
        productId: row.product_id,
        variant: row.variant,
        quantity: row.quantity
      })),
      coupon: currentCoupon.rows[0] || null,
      checkout: {
        addressName: checkoutRow.address_name,
        addressLine: checkoutRow.address_line,
        city: checkoutRow.city,
        shippingMethod: checkoutRow.shipping_method,
        quoteStatus: checkoutRow.quote_status,
        quoteValue: number(checkoutRow.quote_value),
        paymentComplete: checkoutRow.payment_complete
      },
      events: events.rows.map((row) => ({
        timestamp: iso(row.timestamp),
        role: row.role,
        route: row.route,
        eventType: row.event_type,
        entityType: row.entity_type,
        entityId: row.entity_id,
        details: row.details
      })),
      webhookReceipts: webhookReceipts.rows.map((row) => ({
        eventId: row.event_id,
        orderRef: row.order_ref,
        status: row.status,
        at: iso(row.received_at)
      }))
    };
  } finally {
    client.release();
  }
}

async function saveState(state) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // ponytail: whole-state writes keep the existing business logic; use targeted repositories if concurrent throughput matters.
    await client.query("TRUNCATE webhook_receipts, app_events, inventory_events, support_notes, order_items, orders, cart_lines, current_coupon, checkout, sessions, product_variants, products, coupons, users, app_meta RESTART IDENTITY CASCADE");

    await client.query(
      "INSERT INTO app_meta(singleton, version, next_order_number) VALUES (true, $1, $2)",
      [state.version, state.nextOrderNumber]
    );
    for (const [position, user] of state.users.entries()) {
      await client.query(
        "INSERT INTO users(id, email, password, role, name, position) VALUES ($1, $2, $3, $4, $5, $6)",
        [user.id, user.email, user.password, user.role, user.name, position]
      );
    }
    for (const [id, session] of Object.entries(state.sessions || {})) {
      await client.query(
        "INSERT INTO sessions(id, user_id, created_at) VALUES ($1, $2, $3)",
        [id, session.userId, session.createdAt]
      );
    }
    for (const [position, product] of state.products.entries()) {
      await client.query(
        `INSERT INTO products(
          id, name, category, price, description, requires_size_picker,
          shipping_class, is_hazmat, image_kind, image_label, position
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          product.id, product.name, product.category, product.price, product.description,
          product.requiresSizePicker, product.shippingClass, product.isHazmat,
          product.imageKind, product.imageLabel, position
        ]
      );
      for (const [variantPosition, variant] of product.variants.entries()) {
        await client.query(
          "INSERT INTO product_variants(product_id, variant, stock, position) VALUES ($1, $2, $3, $4)",
          [product.id, variant, product.stockByVariant[variant], variantPosition]
        );
      }
    }
    for (const [position, coupon] of state.coupons.entries()) {
      await client.query(
        `INSERT INTO coupons(
          code, label, discount_type, discount_value, minimum_subtotal,
          valid_shipping_methods, status, position
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          coupon.code, coupon.label, coupon.discountType, coupon.discountValue,
          coupon.minimumSubtotal, coupon.validShippingMethods, coupon.status, position
        ]
      );
    }
    for (const [position, line] of state.cart.entries()) {
      await client.query(
        "INSERT INTO cart_lines(line_id, product_id, variant, quantity, position) VALUES ($1, $2, $3, $4, $5)",
        [line.lineId, line.productId, line.variant, line.quantity, position]
      );
    }
    if (state.coupon) {
      await client.query(
        "INSERT INTO current_coupon(singleton, code, status, reason) VALUES (true, $1, $2, $3)",
        [state.coupon.code, state.coupon.status, state.coupon.reason]
      );
    }
    await client.query(
      `INSERT INTO checkout(
        singleton, address_name, address_line, city, shipping_method,
        quote_status, quote_value, payment_complete
      ) VALUES (true, $1, $2, $3, $4, $5, $6, $7)`,
      [
        state.checkout.addressName, state.checkout.addressLine, state.checkout.city,
        state.checkout.shippingMethod, state.checkout.quoteStatus,
        state.checkout.quoteValue, state.checkout.paymentComplete
      ]
    );
    for (const [position, order] of state.orders.entries()) {
      await client.query(
        `INSERT INTO orders(
          id, customer_name, email, subtotal, discount, shipping, tax, total,
          status, payment_status, fulfillment_status, return_status, refund_status,
          shipping_method, position
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          order.id, order.customerName, order.email, order.subtotal, order.discount,
          order.shipping, order.tax, order.total, order.status, order.paymentStatus,
          order.fulfillmentStatus, order.returnStatus, order.refundStatus,
          order.shippingMethod, position
        ]
      );
      for (const [itemPosition, item] of order.items.entries()) {
        await client.query(
          `INSERT INTO order_items(
            order_id, position, product_id, product_name, variant, quantity, price
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [order.id, itemPosition, item.productId, item.productName, item.variant, item.quantity, item.price]
        );
      }
      for (const [notePosition, note] of order.supportNotes.entries()) {
        await client.query(
          "INSERT INTO support_notes(order_id, position, note) VALUES ($1, $2, $3)",
          [order.id, notePosition, note]
        );
      }
    }
    for (const [position, event] of state.inventoryEvents.entries()) {
      await client.query(
        `INSERT INTO inventory_events(
          position, product_id, variant, quantity_before, quantity_after,
          reason, updated_by, timestamp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          position, event.productId, event.variant, event.quantityBefore,
          event.quantityAfter, event.reason, event.updatedBy, event.timestamp
        ]
      );
    }
    for (const [position, event] of state.events.entries()) {
      await client.query(
        `INSERT INTO app_events(
          position, timestamp, role, route, event_type, entity_type, entity_id, details
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          position, event.timestamp, event.role, event.route, event.eventType,
          event.entityType, event.entityId, event.details
        ]
      );
    }
    for (const [position, receipt] of state.webhookReceipts.entries()) {
      await client.query(
        `INSERT INTO webhook_receipts(position, event_id, order_ref, status, received_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [position, receipt.eventId, receipt.orderRef, receipt.status, receipt.at]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function close() {
  await pool.end();
}

module.exports = { close, initialize, loadState, migrate, resetState, saveState };

if (require.main === module) {
  const command = process.argv[2] || "migrate";
  const action = command === "reset" ? async () => {
    await initialize();
    await resetState();
  } : migrate;
  action()
    .then(() => console.log(`Database ${command} complete.`))
    .finally(close);
}
