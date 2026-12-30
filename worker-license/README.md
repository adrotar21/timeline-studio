# License keys and checkout

A Cloudflare Worker that opens the Stripe checkout, makes a license key for whoever finishes it, emails it, and tells the
app whether a key is good. It never receives timelines. Stripe is the authority on who has paid; see the comment at the
top of `license-worker.js`.

| | Real sales | Test copy |
|---|---|---|
| Worker and D1 database | `timeline-studio-license` | `timeline-studio-license-test` |
| Address | `https://license.timelinestudio.io` | `https://timeline-studio-license-test.adamjdrotar.workers.dev` |
| Stripe mode, keys | live, `TLS-…` | test, `TST-…` |
| Asked by | the app | Cloudflare preview copies of the app (`*.timeline-studio-c9l.pages.dev`) |

The GitHub Pages copy never calls either.

## What happens

1. The pricing page posts a form to `/buy`. The Worker opens a Stripe checkout: 30 days free, then $99 for the first year for
   the first 100 customers ($149 for later ones), then $149 a year. Stripe sells as merchant of record (Managed Payments).
2. After paying, the buyer lands on `/thanks`, which shows the key and a button that opens the app with it (`#license=…`).
   Stripe also tells the Worker (`/stripe`). Whichever comes first makes the key; there is never a second one.
3. The key is emailed. `/recover` sends it again.
   The email and the thank-you page say what the customer pays later (`priceLine()`): Stripe's own email only names the first year's price.
   When a price changes, change the pricing page too; a test compares the two if the website's folder is next to this one.
4. The app asks `/v1/check` when a key is entered, every 3 days, and when its date has passed.

| In Stripe | The key |
|---|---|
| Trial, paid year | works, plus 3 days while Stripe charges |
| Canceled | works until the end of the trial or paid year. We email the customer what happens and until when, because Link sends nothing and goes on listing the plan (seen on 2026-12-30). Not for refunds, which have their own email, and not when a card kept failing |
| Card failed | works for 14 more days while Stripe retries; a new card brings it back |
| Paid back (85% or more, so keeping the processing fees counts too), dispute lost | ends at once, and **the Worker cancels the subscription**, so nothing is charged again. After a refund it emails the customer that both happened |
| Paid back in part | no change, the subscription goes on |

Only a clear "no" takes a plan away. When Stripe, the database or the connection is down, the app leaves the plan as it is,
for up to 30 days past its date. Missed messages from Stripe are caught by an hourly run (each license is looked at daily).

## Settings

Secrets (Workers & Pages > the Worker > Settings > Variables and Secrets, type **Secret**):

- `STRIPE_KEY`: `sk_live_…` or a restricted `rk_live_…` for the real one, `sk_test_…` for the test copy. A key of the wrong kind
  is never used. A restricted key needs write access to Products, Prices, Coupons, Checkout Sessions, Webhook Endpoints and Subscriptions, and
  read access to Invoices, Customers and Charges.
- `RESEND_KEY`: sends the emails, from the domain verified at resend.com.

Everything in Stripe (product, price, coupon, webhook) is made by the Worker itself within an hour of getting its key, or at the first
checkout. `GET /v1/status` tells whether it is ready. The last error is in the database: `SELECT value FROM config WHERE name = 'last_error'`.

```toml
name = "timeline-studio-license"          # or timeline-studio-license-test
main = "license-worker.js"
compatibility_date = "2026-06-01"
workers_dev = false                       # true for the test copy, which has no domain
routes = [{ pattern = "license.timelinestudio.io", custom_domain = true }]
[vars]
MODE = "live"                             # test
BASE = "https://license.timelinestudio.io"
SITE = "https://timelinestudio.io"
APP_ORIGIN = "https://app.timelinestudio.io"   # the test copy points to a preview copy of the app
SUPPORT = "support@timelinestudio.io"     # forwards to the owner's inbox (Cloudflare > Email Routing), as does adam@
MAIL_FROM = "Timeline Studio <support@timelinestudio.io>"
# MANAGED = "off"    sell without Managed Payments
# SALES = "off"      stop new checkouts; existing keys keep working
[observability]
enabled = false                           # keep logs and Logpush off: requests hold keys and addresses
[triggers]
crons = ["17 * * * *"]                    # 23 for the test copy
[[d1_databases]]
binding = "DB"
database_name = "timeline-studio-license"
[[ratelimits]]
name = "CHECK_LIMITER"
namespace_id = "7306"                     # 7304 for the test copy
simple = { limit = 60, period = 60 }
[[ratelimits]]
name = "BUY_LIMITER"
namespace_id = "7307"                     # 7305
simple = { limit = 10, period = 60 }
```

Deploying through the API: send `keep_bindings: ["secret_text"]`, or the secrets are lost. Put a change on the test copy first.

## By hand (D1 console)

```sql
-- How many tried to buy, and how many finished
SELECT state, COUNT(*) FROM checkouts GROUP BY state;
-- Who has a license
SELECT key, email, status, reason, trial, renews, datetime(period_end, 'unixepoch') AS until FROM licenses ORDER BY created_at DESC;
-- Give a key away (20 random characters from 0-9 and A-Z without I, L, O, U). Without access_until it never ends
INSERT INTO licenses (key, tier, email, source, status, created_at) VALUES ('TLS-…', 'boardroom', 'name@example.com', 'gift', 'active', unixepoch());
-- End a gift
UPDATE licenses SET status = 'ended', reason = 'canceled' WHERE key = 'TLS-…';
```

A key bought through Stripe is ended in Stripe, not here: the next daily look would bring it back.

## Tests

- `node tests/license/test_license_worker.js` (part of `run-all.js`): this code against a real SQLite database and a stand-in Stripe
- `node tests/license/e2e/buy.mjs`: from the pricing button to the unlocked app and beyond, in a real browser (needs Playwright)

## Limits

Cloudflare's free plan allows 100,000 requests a day for the whole account, shared with live editing and the AI connector. When they
run out, keys can't be checked or bought until 00:00 UTC; the app keeps everyone's plan, and Stripe sends its messages again.
