-- D1 databases "timeline-studio-license" (real sales) and "timeline-studio-license-test" (Stripe test mode).
-- All times are Unix seconds.
CREATE TABLE IF NOT EXISTS licenses (
  key TEXT PRIMARY KEY,              -- TLS-XXXXX-XXXXX-XXXXX-XXXXX (TST-... in the test copy)
  tier TEXT NOT NULL,                -- boardroom, execution
  email TEXT,
  source TEXT NOT NULL,              -- stripe, or gift for keys given away by hand
  status TEXT NOT NULL,              -- active, ended
  reason TEXT,                       -- why it ended: canceled, unpaid, refunded
  access_until INTEGER,              -- works until then (includes days of grace); NULL = no end
  period_end INTEGER,                -- end of the trial or the paid year, shown to the customer
  renews INTEGER NOT NULL DEFAULT 0, -- 1 = will be charged again at period_end
  trial INTEGER NOT NULL DEFAULT 0,
  refunded_until INTEGER,            -- end of the latest period that was paid back in full
  customer TEXT,                     -- Stripe cus_...
  subscription TEXT UNIQUE,          -- Stripe sub_...
  created_at INTEGER NOT NULL,
  synced_at INTEGER NOT NULL DEFAULT 0,  -- last time Stripe was asked about it
  emailed_at INTEGER,                -- the key was sent to the customer
  email_tries INTEGER NOT NULL DEFAULT 0,
  recovered_at INTEGER,              -- last "send me my key" email
  founder INTEGER NOT NULL DEFAULT 0 -- 1 = pays the founder price in the first year (added 2026-12-30)
  ,refund_cents INTEGER              -- paid back; set once, starts the refund email (0 = not in dollars; added 2026-12-30)
  ,refund_mailed_at INTEGER          -- (added 2026-12-30)
  ,refund_of INTEGER                 -- the payment that was paid back, in cents (added 2026-12-30)
  ,cancel_mail INTEGER               -- cancellation email: below 0 = to be sent, above 0 = sent (added 2026-12-30)
);
CREATE INDEX IF NOT EXISTS licenses_email ON licenses (email);
CREATE INDEX IF NOT EXISTS licenses_synced ON licenses (synced_at);
-- Every checkout that was opened, so that people who tried and didn't finish are counted too. No names or addresses.
CREATE TABLE IF NOT EXISTS checkouts (
  session TEXT PRIMARY KEY,          -- Stripe cs_...
  state TEXT NOT NULL,               -- started, completed, expired
  founder INTEGER NOT NULL,          -- 1 = offered the founder price
  started_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS config (name TEXT PRIMARY KEY, value TEXT NOT NULL);
