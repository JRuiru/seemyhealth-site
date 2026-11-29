# SeeMyHealth Website

Premium medical-grade health monitoring device ecommerce site. See `ARCHITECTURE.md` for the full architecture plan.

## Tech Stack

- **Framework:** Astro 7 (fully static build — every page prerendered; no SSR adapter)
- **Styling:** Tailwind CSS 4 (theme in `src/styles/global.css`)
- **Animations:** GSAP 3.15 + ScrollTrigger + Lenis smooth scroll
- **Hosting:** Cloudflare Pages + Workers
- **Media:** Cloudflare Images (`imagedelivery.net/NnC2JvU8j4bgBbmedVhjJg`) + Cloudflare Stream
- **Commerce:** Shopify headless (Storefront API via BFF Worker, Customer Account API via OAuth PKCE)
- **Email:** Klaviyo + SendGrid (templates in separate ReactSend project)

## Commands

```bash
# Astro frontend (Cloudflare Pages)
npm run dev          # Dev server
npm run build        # Production build (prod line: www.seemyhealth.ai)
npm run build:dev    # Dev-line build (dev.seemyhealth.ai): noindex, no GA, dev-store variant ids
npx wrangler pages deploy dist --project-name seemyhealth-site  # Deploy frontend

# BFF Worker (Cloudflare Worker)
cd workers/bff
npm run dev           # Local dev (port 8787)
npx wrangler deploy --config wrangler.jsonc  # Deploy worker (prod)
npx wrangler deploy --config wrangler.jsonc --env dev  # Deploy worker (dev line)

# links.seemyhealth.ai Worker (app links: association files, /i/{token}, /r/{code}, fallback pages, OG cards)
npm run links:generate   # path table + Apple association file from cmh-golang's link-paths.json
npm run links:check      # fails on drift, or a link path with no page kind
npm run links:test       # builds the pages and cards, runs the Worker locally against a stub backend
npm run links:dev        # wrangler dev --local (needs --var API_BASE / LINKS_PREVIEW_SECRET for /i/)
npx wrangler deploy -c workers/links/wrangler.jsonc --env=""   # deploy by hand (CI deploys it on a push to main that touches workers/links, links/ or the deploy workflow)

npm test              # BFF unit tests (node:test, no network)

# Shopify product seed (one-time)
SHOPIFY_STORE_DOMAIN=shop.seemyhealth.ai SHOPIFY_ADMIN_TOKEN=shpat_xxx npx tsx scripts/seed-products.ts
```

**Important:** The site build is fully static — there is no Astro SSR worker. The store's
server side is the separate BFF Worker (`workers/bff`, routed at `/api/*`); Astro pages are
prerendered shells with React islands that call it. If SSR pages are ever needed, re-add
`@astrojs/cloudflare` — and remove any root vite version override first (a pinned override
once silently downgraded Astro's own vite requirement and broke the build).

## Project Structure

```
src/
  components/     # Astro components (homepage sections, product page sections, nav, footer)
  components/commerce/  # Cart, variant selector, add-to-cart (React islands)
  data/           # products.ts — single source of truth for all 5 devices
  layouts/        # Layout.astro — base HTML template
  lib/shopify/    # Frontend cart client (talks to BFF Worker, never directly to Shopify)
  pages/          # index, app, shop, about, support, privacy, terms, attributions, products/[slug]
  scripts/        # animations.ts — all GSAP/ScrollTrigger/Lenis animations
  styles/         # global.css — Tailwind theme + custom properties
workers/
  bff/            # Cloudflare Worker BFF — API proxy for Shopify cart/webhooks
  links/          # links.seemyhealth.ai Worker: app-link association files, invite previews, fallback pages
links/            # the links pages' Astro source (astro.links.config.mjs builds it into workers/links/dist)
scripts/
  seed-products.ts  # One-time Shopify product creation via Admin API
```

## Products (6 devices)

| Device | Slug | Color | Variants | Shopify ID | Stream ID |
|--------|------|-------|----------|------------|-----------|
| Ring One | ring-one | #F97316 | Phantom Black / Aurora Gold × sizes 6–13 | 7643546812529 | 11598e9e76e389bfaebbccb7c0c5a5fb |
| The Scale | scale | #3B82F6 | Obsidian Black / Frost White | 7643546878065 | 20a7b78a3a620e0cbb8b861bb65af913 |
| Scale Pro | scale-pro | #3B82F6 | Obsidian Black / Frost White | 7643546943601 | — |
| BP Monitor | bp-monitor | #EF4444 | Carbon Black / Opal White | 7643547009137 | 1d73637dabb39e29daa4e516a616da0e |
| Hydra One | hydra-one | #06B6D4 | Abyss Black / Glacier White | 7643547041905 | 09fe15a09d3e2ad17189fbc7d758bc52 |
| Hema One | hema-one | #A855F7 | Single variant | 7643547074673 | 8f576ad01105f0b3c8ff5495c066906e |

## App Links (links.seemyhealth.ai)

Every URL the backend hands out (invites, push taps, a practice's QR, the payment return) is on
`links.seemyhealth.ai`, served by its own Worker (`workers/links`), never by this site's Pages project:
seemyhealth.ai claims no app links and has no association files. The paths (54 today) come from cmh-golang's
`link-paths.json` (vendored as `workers/links/link-paths.json`); `src/page-kinds.ts` maps each to a
page kind, and `npm run links:check` fails a path with no kind. `/i/{token}` (an invitation's restricted preview), `/c/{handle}` (a person's connection invite: the Worker fills in the @handle and reads nothing else) and `/r/{code}` (a recipe shared by link: the restricted recipe preview gives its name, photo and who shared it, and the page's one job is getting the app) are the three pages with content of their own; every app-only path (`web: false`) draws its kind's fallback page. An `/i/` invite of kind `session` (a place in a group session, emailed) is always generic: the backend's preview never names it. The share links for an expert, a centre or a service (`/experts/{id}`, `/centres/{id}`, `/services/{id}`) draw get-the-app pages that name nothing (`links/kinds/ExpertsShare.astro`): the backend has no public preview for them yet, so no name is read from the address or the backend. The pages reuse this site's tokens and
components (`links/`), and the store buttons on all three come from `src/data/app-stores.ts`. Nothing on a
links page may log or forward its address: an `/i/` URL carries an invitation's token.

**Deferred links** (cmh-golang `Docs/deferred-links-plan.md`): on every link-path page the Worker marks
`<html data-deferred-link>`, and `links/scripts/deferred-link.ts` (run at load, reading `location`, so the
link is never written into the served page) gives the Play button `&referrer=link%3D<link>` and makes the
App Store button copy the link to the clipboard on the tap before going to the store. The apps take it
from there (Play Install Referrer on Android, a `UIPasteControl` on iOS). No fingerprinting, no SDK.
**An `/i/` link never goes to Google**: its token is a secret, so for an invite page the Worker makes a
single-use **handoff code** (`workers/links/src/handoff.ts`: `POST {API_BASE}/api/v2/links/handoffs` with
the preview secret) and marks `<html data-deferred-link="handoff" data-handoff="<code>">`; the Play
referrer is then `handoff=<code>`, which the Android app redeems with the backend at first launch. No code
(backend down or refusing, an iPhone, a HEAD) means NO referrer, never `link=`; the script also refuses
`link=` for any `/i/` address. The App Store copy is still the whole link (the clipboard stays on the
phone).

## Shop Account Connect (/account/connect)

The app links somebody's app account to their store account by opening
`https://seemyhealth.ai/account/connect?t=<token>` (a single-use, 7-day token minted by cmh-golang's
`POST /api/v2/client/shop/account/connect`). The page (`ShopConnect.tsx`) signs the visitor in to the
store and back (`/api/auth/login?return_to=<same-origin path>`; the BFF keeps only a same-origin
path, never `/api/…`, so it is not an open redirect), asks them to confirm the store account they are
signed in as, then POSTs `{ t }` to the BFF's `/api/shop/connect`. The BFF (`workers/bff/src/shop-connect.ts`)
reads the customer's id and email from the SESSION (Customer Account API), never from the browser, and
calls the backend's `POST /webhooks/shop/connect` with `Authorization: Bearer <SHOP_CONNECT_WEBHOOK_TOKEN>`.

- `BACKEND_API_BASE` (var, `workers/bff/wrangler.jsonc`): the backend's base URL.
- `SHOP_CONNECT_WEBHOOK_TOKEN` (secret): `cd workers/bff && npx wrangler secret put SHOP_CONNECT_WEBHOOK_TOKEN`
  (`--env dev` for the dev line), the same value as that line's backend. Unset, the route answers 503
  and the page offers Try again. Prod's stays unset until `api.seemyhealth.ai` is live (below).

The token is a bearer secret: nothing logs it, it leaves the address bar once the answer is final, and
the page tells analytics its address without the query (`Layout`'s `secretQuery`).

## Prod and dev

Two full lines, each its own site, BFF, Shopify store and backend:

| | prod | dev |
|---|---|---|
| Site | `www.seemyhealth.ai` / `seemyhealth.ai`, Pages project `seemyhealth-site` | `dev.seemyhealth.ai`, Pages project `seemyhealth-site-dev` (production branch `dev`) |
| BFF | Worker `seemyhealth-bff` (top level of `workers/bff/wrangler.jsonc`) | Worker `seemyhealth-bff-dev` (`env.dev`), route `dev.seemyhealth.ai/api/*`, no workers.dev URL |
| Store | `hxcim0-mb.myshopify.com` (`shop.seemyhealth.ai`, accounts on `account.seemyhealth.ai`) | `seemyhealth-dev.myshopify.com` |
| Backend | `api.seemyhealth.ai` (not live yet: `BACKEND_API_BASE` is still the dev API) | `api.dev.seemyhealth.ai` |
| Build | `npm run build` | `npm run build:dev` (`PUBLIC_SITE_ENV=dev`) |
| Deploys on | push to `main` | push to `dev` (or Actions > Deploy > Run workflow on `dev`) |

**What differs in a dev build** (`astro.config.mjs`, `src/lib/site.ts`): `site` is `https://dev.seemyhealth.ai`
(canonicals, Open Graph, JSON-LD); every page carries `noindex, nofollow`; `robots.txt` disallows
everything and `_headers` adds `X-Robots-Tag: noindex, nofollow` to every response; no sitemap; no GA4
tag; and each real-store ProductVariant id in `src/data/variants.ts` is swapped for the dev store's from
`src/data/dev-store-variant-ids.json` (a variant id belongs to one store). Fill that file with
`DEV_SHOPIFY_STORE_DOMAIN=seemyhealth-dev.myshopify.com DEV_SHOPIFY_STOREFRONT_TOKEN=… npm run dev-store:variant-ids`
(matches by handle and options; re-run when a variant is added). A prod build reads none of this and
is byte-for-byte what it was. The BFF takes its site from `SITE_ORIGIN` and the store's Customer
Account API from `CUSTOMER_ACCOUNT_AUTH_URL` / `CUSTOMER_ACCOUNT_API_URL`, per env.

**Why a second Pages project rather than a `dev` branch deployment of `seemyhealth-site`:** the
custom domain attaches to a project's production deployment the normal way (Cloudflare writes the
CNAME and certificate; a branch alias needs the CNAME hand-edited to `dev.seemyhealth-site.pages.dev`),
the dev job never names the prod project, so no flag typo can publish a dev build to
`www.seemyhealth.ai`, and each line's deployment history and rollback are its own.

### Setting up dev (owner, once)

1. **Pages project:** `npx wrangler pages project create seemyhealth-site-dev --production-branch=dev`,
   then dashboard > Workers & Pages > seemyhealth-site-dev > Custom domains > add `dev.seemyhealth.ai`.
2. **Cloudflare Access** (Zero Trust > Access > Applications > Self-hosted): one application for
   `dev.seemyhealth.ai` (whole host, so `/api/*` is covered too) plus `seemyhealth-site-dev.pages.dev`
   and `*.seemyhealth-site-dev.pages.dev`, with an Allow policy for the team's and testers' emails.
   - The Shopify sign-in callback (`/api/auth/callback`) needs **no** exclusion: it is a top-level
     browser redirect from Shopify for somebody already through Access, so their `CF_Authorization`
     cookie goes with it. Leave the application's cookie SameSite at its default (Lax or None), never
     Strict, or that cross-site redirect arrives without it. The token exchange is Worker to Shopify
     and never meets Access.
   - **`/api/webhooks/shopify` does need one:** Shopify's servers cannot pass Access. Add a second
     self-hosted application for `dev.seemyhealth.ai/api/webhooks/shopify` with a **Bypass** policy
     (Everyone); the route verifies Shopify's HMAC itself.
   - For the CI smoke test: Access > Service Auth > create a service token, add a Service Auth policy
     for it to the dev application, and store it as repository secrets `DEV_ACCESS_CLIENT_ID` and
     `DEV_ACCESS_CLIENT_SECRET`. Without them the dev smoke test is skipped with a notice.
3. **Dev store, Customer Account API** (Shopify admin of seemyhealth-dev > Settings > Customer accounts >
   the Headless / Customer Account API client, public client like prod's): Callback URI
   `https://dev.seemyhealth.ai/api/auth/callback`, JavaScript origin `https://dev.seemyhealth.ai`,
   Logout URI `https://dev.seemyhealth.ai`. Its client id is the `SHOPIFY_CUSTOMER_CLIENT_ID` secret.
4. **Fill the placeholders** in `env.dev.vars` (`workers/bff/wrangler.jsonc`, marked FILL-IN): the
   dev shop id, and `CUSTOMER_ACCOUNT_AUTH_URL` / `CUSTOMER_ACCOUNT_API_URL` read from
   `https://seemyhealth-dev.myshopify.com/.well-known/openid-configuration` and `/.well-known/customer-account-api`.
5. **Dev store webhook:** subscribe `customers/email_marketing_consent_update` to
   `https://dev.seemyhealth.ai/api/webhooks/shopify`; its signing secret is `WEBHOOK_SECRET`.
6. **Secrets**, from `workers/bff`, each with the DEV store's / dev services' value:
   ```bash
   npx wrangler secret put SHOPIFY_STOREFRONT_TOKEN   --env dev   # dev store Storefront API token
   npx wrangler secret put SHOPIFY_ADMIN_TOKEN        --env dev   # dev store Admin API token (consent webhook)
   npx wrangler secret put SHOPIFY_CUSTOMER_CLIENT_ID --env dev   # dev Customer Account API client id
   npx wrangler secret put WEBHOOK_SECRET             --env dev   # dev store webhook HMAC secret
   npx wrangler secret put SENDGRID_API_KEY           --env dev
   npx wrangler secret put SALES_EMAIL                --env dev   # a team inbox: dev enquiries are real emails
   npx wrangler secret put SENDGRID_SALES_TEMPLATE_ID --env dev
   npx wrangler secret put SENDGRID_ACK_TEMPLATE_ID   --env dev
   npx wrangler secret put JUDGEME_PUBLIC_TOKEN       --env dev   # Judge.me on the DEV store, never prod's:
   npx wrangler secret put JUDGEME_PRIVATE_TOKEN      --env dev   #   POST /api/reviews would publish to it
   npx wrangler secret put SHOP_CONNECT_WEBHOOK_TOKEN --env dev   # the dev backend's value
   npx wrangler secret list --env dev                             # check
   ```
   `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_MYSHOPIFY_DOMAIN`, `SHOPIFY_SHOP_ID` and `JUDGEME_SHOP_DOMAIN` are
   secrets in prod but plain vars in dev (nothing secret about them); never `secret put` a name the
   env declares as a var. Prod also holds `SHOPIFY_APP_CLIENT_ID` / `SHOPIFY_APP_CLIENT_SECRET`, which
   no code reads (`admin-token.ts` is not imported); dev does not need them.
7. **Variant ids:** fill `src/data/dev-store-variant-ids.json` (above); until then the dev build warns
   and Add to Cart fails on dev for every unmapped variant.
8. **Backend:** the dev backend must mint shop-connect links on `https://dev.seemyhealth.ai/account/connect`.
9. **Branch and first deploy:** `git push origin main:dev`, then Actions > Deploy > Run workflow on
   `dev` (a new branch's first push has nothing to diff against, so the path filters may deploy
   nothing; the manual run deploys both halves, and is refused on any other branch).

Deploy the BFF after the Pages custom domain exists: the Worker route needs the proxied
`dev.seemyhealth.ai` record the custom domain creates.

### When api.seemyhealth.ai goes live (prod)

In one change: `BACKEND_API_BASE` (prod vars) becomes `https://api.seemyhealth.ai` and only then
`npx wrangler secret put SHOP_CONNECT_WEBHOOK_TOKEN` (no `--env`) with the PROD backend's value; the
links Worker's `API_BASE` becomes `https://api.seemyhealth.ai` and its `LINKS_PREVIEW_SECRET` is re-put
with prod's value. Setting prod's webhook token before then would join real shop accounts to dev app
accounts.

(`wrangler deploy` for prod now prints "multiple environments are defined, no target specified";
that is the top level, as intended. `--env=""` silences it.)

## Key Patterns

- All pages use `export const prerender = true` (static generation)
- Images served via Cloudflare Images: `${CF_IMG}/[slug]/public`
- Videos served via Cloudflare Stream direct MP4 downloads (not iframe)
- Animation targeting uses `data-*` attributes (e.g., `data-scroll-reveal`, `data-flip-face`)
- Navbar has 3 variants: `transparent` (homepage), `product` (product pages), `default` (other)
- Product data is centralized in `src/data/products.ts`

## Client Bundle Security

**NEVER enable source maps in production builds.** Do not set `vite.build.sourcemap: true` (or `--sourcemap`) in `astro.config.mjs` or any production build command. Shipping `.map` files exposes the original `.astro`/`.tsx` source in browser DevTools. If maps are needed for local debugging, keep the change local and never commit or deploy it.

Related rules:
- Never put secrets in client-side code. Only `PUBLIC_*` env vars may reach the browser; everything else lives in Cloudflare Secrets and is accessed by the BFF Worker.
- The frontend must never call Shopify directly — always go through `/api/*` on the BFF Worker.
- Astro fingerprints in the HTML (`astro-island`, `data-astro-cid-*`, `/_astro/` paths) are expected and load-bearing for hydration. Do not attempt to strip or obfuscate them.

## Cloudflare Account

- Account ID: `54224eb92112a4d5ebb72d97a7123203`
- Images/Stream are active
- API token name: `lucky-pond`

## Architecture Audit Status

### Done
- [x] Astro frontend with SSR on Cloudflare Workers
- [x] Tailwind CSS theming with brand colors
- [x] GSAP + Lenis animation system
- [x] Homepage storytelling flow (Hero > EcosystemVision > Products > Stats > AppShowcase > HowItWorks > Testimonials > CTA)
- [x] Product pages with hero, features, specs, gallery, video, cross-sell
- [x] Navbar with transparent/product/default variants
- [x] Cloudflare Images migration (all product/lifestyle images)
- [x] Cloudflare Stream migration (all product videos)
- [x] Responsive design
- [x] Klaviyo email templates (6 Shopify flows)
- [x] SendGrid email templates (13 app flows)
- [x] EcosystemVision orbit animation with satellite collapse

### In Progress — Infrastructure
- [x] Shopify Storefront API integration — BFF Worker with cart create/add/update/remove/get
- [x] Cloudflare Worker BFF layer (`workers/bff/`) — routes, CORS, webhook HMAC validation
- [x] Cart architecture (variant selection > BFF Worker > Shopify Cart API > checkout URL)
- [x] Frontend cart client (`src/lib/shopify/cart-client.ts`) — localStorage cart ID, event dispatch
- [x] Product seed script (`scripts/seed-products.ts`) — creates all 6 products via Admin API
- [x] Cloudflare Secrets setup — 9 secrets configured (encrypted at rest, write-only)
- [x] Deploy BFF Worker to production — live at `www.seemyhealth.ai/api/*`
- [x] Customer Account API — OAuth 2.0 PKCE flow (login, callback, refresh, logout, me)
- [x] Google OAuth social login for Shopify customers
- [x] Admin API token auto-refresh via client credentials grant (`admin-token.ts`)
- [x] Shopify Markets — 9 markets with PPP pricing (US primary)
- [x] Inventory set across 4 locations (Nairobi, Qatar, US, Shenzhen)
- [x] Products published to Storefront API + Online Store channels
- [x] Add-to-cart UI components
- [x] Variant selector components
- [x] Cart drawer component

### Blocked — Checkout (needs payment provider + Shopify config)
- [ ] Enable Shopify Payments (or Paystack/Flutterwave) once bank account is set up
- [ ] Remove storefront password on shop.seemyhealth.ai (Shopify Admin > Online Store > Preferences)
- [ ] Verify Headless sales channel is configured for checkout URLs
- [ ] Test end-to-end checkout flow (add to cart > checkout > payment > order confirmation)

### Not Started — Analytics
- [ ] Google Analytics 4 setup
- [ ] PostHog integration (scroll depth, CTA clicks, heatmaps, session replay)
- [ ] Meta Pixel (page views, product views, add to cart, purchase events)
- [ ] TikTok Pixel
- [ ] Server-side tracking via Cloudflare Worker dispatch

### Done — SEO
- [x] Open Graph meta tags (og:title, og:description, og:image, og:url, og:type, og:site_name)
- [x] Twitter Card meta tags (summary_large_image)
- [x] Canonical URLs on all pages
- [x] JSON-LD: Organization + WebSite (homepage)
- [x] JSON-LD: Product + BreadcrumbList (product pages)
- [x] JSON-LD: FAQPage (support page — all 30+ questions)
- [x] JSON-LD: SoftwareApplication (app page)
- [x] JSON-LD: AboutPage (about page)
- [x] Sitemap (@astrojs/sitemap — auto-generated sitemap-index.xml)
- [x] robots.txt (allows all, blocks /api/, points to sitemap)
- [x] noindex on privacy/terms/attributions pages
- [x] Keyword-rich descriptions targeting: smart ring, smart scale, smart water bottle, blood pressure monitor, mood tracking, journalling, community challenges

### Not Started — 3D / Immersive
- [ ] React Three Fiber setup
- [ ] Ring One 3D product viewer
- [ ] Exploded product views
- [ ] GLB models (Draco compressed, KTX2 textures)
- [ ] `client:visible` hydration for 3D scenes
- [ ] `client:media` for desktop-only scenes

### Not Started — Accessibility
- [ ] `prefers-reduced-motion` support in animations.ts
- [ ] Keyboard navigation for all interactive elements
- [ ] ARIA labels on custom components
- [ ] Focus management for mobile menu

### Not Started — Commerce Features
- [ ] Product variant selector on product pages
- [ ] Reviews section
- [ ] Comparison section
- [ ] FAQ per product

### Shopify Markets (13 markets)
- US (primary, 0%), Canada (-5%), UK (0%), EU (0%), Qatar (+10%), Middle East (+5%)
- South Africa (-25%), East Africa (-35%), West Africa (-30%)
- China (-20%), Japan & Korea (0%), Southeast Asia (-25%), India (-20%)

### Warehouse Locations
- Nairobi (77833240689), Qatar (77599998065), US (77833273457), Shenzhen (77858472049)

### Not Started — Social Commerce
- [ ] Instagram Shop (via Shopify)
- [ ] Facebook Shop (via Shopify)
- [ ] TikTok Shop (via Shopify)
- [ ] Google Shopping feed (via Shopify)

### Not Started — Support & Returns
- [ ] Gorgias integration
- [ ] Loop Returns integration

### Not Started — Folder Restructure
- [ ] `src/lib/shopify/` — Storefront API client, cart helpers
- [ ] `src/lib/analytics/` — event tracking, pixel helpers
- [ ] `src/lib/animations/` — extracted from monolithic animations.ts
- [ ] `src/components/commerce/` — cart, variant selector, add-to-cart
- [ ] `src/components/analytics/` — tracking scripts, pixel components
- [ ] `src/components/three/` — R3F scenes
- [ ] `src/components/gsap/` — animation-heavy components
- [ ] `src/components/ui/` — buttons, inputs, modals
- [ ] `src/content/` — blog, content collections

### Needs Fixing
- [ ] EcosystemVision satellite collapse animation (currently too fast/invisible on scrub)
- [ ] Satellite image quality during orbit rotation
- [ ] Mobile video playback consistency
- [ ] Homepage section spacing/polish

### Site Audit (2026-05-13) — Fix one by one

1. [x] **Remaining em/en dashes** — Replaced " — " with " | " in all 19 page titles. Fixed alt text and table dash in app.astro. En dashes in number ranges (3–5, 5–10, etc.) kept as acceptable.
2. [x] **Homepage meta description** — Added tailored description to index.astro Layout component.
3. [x] **Lazy loading on images** — Added `loading="lazy"` to 25 img tags across 16 files. Skipped above-the-fold (Hero, Navbar, Footer logo).
4. [x] **Favicon cleanup** — Removed stale Astro default favicon.ico and favicon.svg from /public/. Added proper sizes to favicon and apple-touch-icon links.
5. [ ] **Footer social links** — All 5 social icons (Instagram, X, TikTok, YouTube, Facebook) in Footer.astro point to href="#". Replace with real profile URLs once accounts are created.
6. [ ] **Business page download buttons** — business/index.astro, business/providers.astro, business/insurance.astro all have "Download" buttons pointing to href="#". Need real PDF assets or remove buttons.
7. [x] **Support page CTA** — Already commented out, not rendered. No fix needed.
8. [x] **Shop page placeholder link** — Is a "Back to top" scroll button with JS handler. Working as intended.
9. [x] **Hema One "Coming Soon" status** — Intentional. Product is not yet available for purchase.
10. [x] **Decorative image accessibility** — Added `aria-hidden="true"` to decorative images in ProductSpecs.astro and ProductConfigurator.tsx.
11. [x] **FAQPage schema** — Already exists on support/index.astro (line 241). No fix needed.
12. [x] **Web app manifest** — Not needed. Site is not meant to be installed as a PWA. Removed manifest. Kept theme-color meta only.
