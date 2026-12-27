-- Shopline production schema (Neon Postgres)

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stores (
  id text PRIMARY KEY,
  slug text UNIQUE NOT NULL,
  name text NOT NULL,
  owner_lang text NOT NULL DEFAULT 'hi-IN',
  next_order_no integer NOT NULL DEFAULT 1041,
  whatsapp_number text,
  whatsapp_phone_number_id text,
  whatsapp_notify_number text,
  voice_clone_id text,
  voice_clone_lang text,
  voice_clone_created_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS store_members (
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id text REFERENCES stores(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name text NOT NULL,
  aliases jsonb NOT NULL DEFAULT '[]'::jsonb,
  unit text NOT NULL DEFAULT 'pcs',
  price numeric(12,2) NOT NULL DEFAULT 0,
  stock numeric(12,3) NOT NULL DEFAULT 0,
  low_stock_at numeric(12,3) NOT NULL DEFAULT 1,
  category text NOT NULL DEFAULT 'General',
  expiry date,
  embedding jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS products_store_idx ON products(store_id);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  code text NOT NULL,
  customer_name text NOT NULL DEFAULT 'Customer',
  customer_phone text,
  customer_lang text NOT NULL DEFAULT 'hi-IN',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'confirmed',
  notes text,
  customer_text text,
  shop_note text,
  prism jsonb,
  channel text NOT NULL DEFAULT 'web',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_store_created_idx ON orders(store_id, created_at DESC);

CREATE TABLE IF NOT EXISTS khata (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  customer text NOT NULL,
  amount numeric(12,2) NOT NULL,
  kind text NOT NULL CHECK(kind IN ('credit','payment')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS khata_store_idx ON khata(store_id, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'web',
  external_key text NOT NULL,
  customer_name text NOT NULL DEFAULT 'Customer',
  customer_lang text NOT NULL DEFAULT 'hi-IN',
  draft jsonb,
  suggestions jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, channel, external_key)
);
CREATE INDEX IF NOT EXISTS conversations_store_idx ON conversations(store_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL,
  kind text NOT NULL DEFAULT 'text',
  text text NOT NULL,
  lang text,
  prism jsonb,
  order_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages(conversation_id, created_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  window_start bigint NOT NULL,
  count integer NOT NULL
);

-- Production upgrade: channels, encrypted WhatsApp credentials, stock QR & movements
ALTER TABLE stores ADD COLUMN IF NOT EXISTS whatsapp_access_token_enc text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS whatsapp_app_secret_enc text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS voice_agent_token text;
CREATE UNIQUE INDEX IF NOT EXISTS stores_voice_agent_token_idx ON stores(voice_agent_token) WHERE voice_agent_token IS NOT NULL;

ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode text;
CREATE INDEX IF NOT EXISTS products_barcode_idx ON products(store_id, barcode);

CREATE TABLE IF NOT EXISTS stock_movements (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  delta numeric(12,3) NOT NULL,
  reason text NOT NULL DEFAULT 'adjustment',
  source text NOT NULL DEFAULT 'console',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_movements_store_idx ON stock_movements(store_id, created_at DESC);

-- WhatsApp inbound dedupe (Meta retries webhooks; wamid must be processed once)
CREATE TABLE IF NOT EXISTS whatsapp_inbound_messages (
  message_id text PRIMARY KEY,
  store_id text REFERENCES stores(id) ON DELETE CASCADE,
  from_phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_inbound_created_idx ON whatsapp_inbound_messages(created_at);


-- Content Studio instant voice cloning for shopkeeper reminders (idempotent for existing DBs)
ALTER TABLE stores ADD COLUMN IF NOT EXISTS voice_clone_id text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS voice_clone_lang text;
ALTER TABLE stores ADD COLUMN IF NOT EXISTS voice_clone_created_at timestamptz;


-- Shared Shopline WhatsApp line: customer phone → last active shop, and nullable store_id for help replies
ALTER TABLE whatsapp_inbound_messages ALTER COLUMN store_id DROP NOT NULL;
CREATE TABLE IF NOT EXISTS whatsapp_shared_routes (
  phone text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_shared_routes_updated_idx ON whatsapp_shared_routes(updated_at);

-- Customer relationships (CRM): every WhatsApp/phone contact per store, enriched from orders & khata
CREATE TABLE IF NOT EXISTS customers (
  id text PRIMARY KEY,
  store_id text NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  phone text NOT NULL,
  name text NOT NULL DEFAULT '',
  whatsapp_name text,
  lang text,
  channel text NOT NULL DEFAULT 'whatsapp',
  notes text,
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  marketing_opt_in boolean NOT NULL DEFAULT true,
  last_contact_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (store_id, phone)
);
CREATE INDEX IF NOT EXISTS customers_store_last_idx ON customers(store_id, last_contact_at DESC);
