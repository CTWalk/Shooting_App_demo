CREATE TABLE IF NOT EXISTS schema_migrations (
  version integer PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app_meta (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  version integer NOT NULL,
  next_order_number integer NOT NULL CHECK (next_order_number > 0)
);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text NOT NULL,
  password text NOT NULL,
  role text NOT NULL CHECK (role IN ('customer', 'support', 'operations')),
  name text NOT NULL,
  position integer NOT NULL UNIQUE
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  description text NOT NULL,
  requires_size_picker boolean NOT NULL,
  shipping_class text NOT NULL CHECK (shipping_class IN ('standard', 'bulky', 'hazmat')),
  is_hazmat boolean NOT NULL,
  image_kind text NOT NULL,
  image_label text NOT NULL,
  position integer NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS product_variants (
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant text NOT NULL,
  stock integer NOT NULL CHECK (stock >= 0),
  position integer NOT NULL,
  PRIMARY KEY (product_id, variant),
  UNIQUE (product_id, position)
);

CREATE TABLE IF NOT EXISTS coupons (
  code text PRIMARY KEY,
  label text NOT NULL,
  discount_type text NOT NULL CHECK (discount_type IN ('percent', 'shipping')),
  discount_value numeric(12,2) NOT NULL CHECK (discount_value >= 0),
  minimum_subtotal numeric(12,2) NOT NULL CHECK (minimum_subtotal >= 0),
  valid_shipping_methods text[] NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'expired', 'ops_only')),
  position integer NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS cart_lines (
  line_id text PRIMARY KEY,
  product_id text NOT NULL,
  variant text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  position integer NOT NULL UNIQUE,
  FOREIGN KEY (product_id, variant) REFERENCES product_variants(product_id, variant)
);

CREATE TABLE IF NOT EXISTS current_coupon (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  code text NOT NULL,
  status text NOT NULL CHECK (status IN ('applied', 'rejected')),
  reason text NOT NULL
);

CREATE TABLE IF NOT EXISTS checkout (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  address_name text NOT NULL,
  address_line text NOT NULL,
  city text NOT NULL,
  shipping_method text NOT NULL CHECK (shipping_method IN ('standard', 'express')),
  quote_status text NOT NULL CHECK (quote_status IN ('idle', 'pending', 'ready')),
  quote_value numeric(12,2) CHECK (quote_value >= 0),
  payment_complete boolean NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  customer_name text NOT NULL,
  email text NOT NULL,
  subtotal numeric(12,2) NOT NULL CHECK (subtotal >= 0),
  discount numeric(12,2) NOT NULL CHECK (discount >= 0),
  shipping numeric(12,2) NOT NULL CHECK (shipping >= 0),
  tax numeric(12,2) NOT NULL CHECK (tax >= 0),
  total numeric(12,2) NOT NULL CHECK (total >= 0),
  status text NOT NULL,
  payment_status text NOT NULL,
  fulfillment_status text NOT NULL,
  return_status text NOT NULL,
  refund_status text NOT NULL,
  shipping_method text NOT NULL CHECK (shipping_method IN ('standard', 'express')),
  position integer NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  position integer NOT NULL,
  product_id text NOT NULL REFERENCES products(id),
  product_name text NOT NULL,
  variant text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  PRIMARY KEY (order_id, position)
);

CREATE TABLE IF NOT EXISTS support_notes (
  order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  position integer NOT NULL,
  note text NOT NULL CHECK (length(note) > 0),
  PRIMARY KEY (order_id, position)
);

CREATE TABLE IF NOT EXISTS inventory_events (
  position integer PRIMARY KEY,
  product_id text NOT NULL REFERENCES products(id),
  variant text NOT NULL,
  quantity_before integer NOT NULL CHECK (quantity_before >= 0),
  quantity_after integer NOT NULL CHECK (quantity_after >= 0),
  reason text NOT NULL,
  updated_by text NOT NULL,
  timestamp timestamptz NOT NULL,
  FOREIGN KEY (product_id, variant) REFERENCES product_variants(product_id, variant)
);

CREATE TABLE IF NOT EXISTS app_events (
  position integer PRIMARY KEY,
  timestamp timestamptz NOT NULL,
  role text NOT NULL,
  route text NOT NULL,
  event_type text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  details jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_receipts (
  position integer PRIMARY KEY,
  event_id text NOT NULL,
  order_ref text NOT NULL REFERENCES orders(id),
  status text NOT NULL CHECK (status IN ('paid', 'failed')),
  received_at timestamptz NOT NULL
);

INSERT INTO schema_migrations(version) VALUES (1)
ON CONFLICT (version) DO NOTHING;
