// WonderDraw order automation (rebuild, Nov 2026).
// Static pages come from ./public (env.ASSETS). This Worker adds:
//   Stripe checkout -> /thanks upload -> Replicate makes the art -> Gus approves by email
//   -> customer gets a private proof -> customer approves -> final files.
//   Club: Stripe webhook sends a welcome email, a monthly upload link (credit), and billing notices.
//   Gift the Club: prepaid months for someone else; a daily cron sends each month's upload link.
// Orders live in KV (ORDERS), images in R2 (FILES), email goes out through Resend.

// Only checkouts from WonderDraw's own Stripe Payment Links can upload a drawing.
// (The Stripe account also sells Lucky Bear Tap, Fluid Pour, etc.)
export const PACKAGES = {
  plink_1UQjJNK5pTjjyr2KnCmamdKW: { key: "spark", name: "Spark Sketch", revisions: 0, drawings: 1 },
  plink_1UQjJdK5pTjjyr2KFGhdcSj5: { key: "reveal", name: "Magic Reveal", revisions: 1, drawings: 1 },
  plink_1UQjJyK5pTjjyr2K3FfN76N4: { key: "bundle", name: "Big Imagination Bundle", revisions: 2, drawings: 1 },
  // Old $12 Club link (1 drawing a month). Kept so any checkout made on it still works.
  plink_1UQjKHK5pTjjyr2K9yrToT17: { key: "club", name: "WonderDraw Club", revisions: 1, drawings: 1 },
  // $19 Club link: up to 4 drawings a month.
  plink_1Ue8WuK5pTjjyr2Kai9YsjIC: { key: "club", name: "WonderDraw Club", revisions: 1, drawings: 4 },
};
const CLUB_PKG = PACKAGES.plink_1Ue8WuK5pTjjyr2Kai9YsjIC;
// Drawings in each Club month (and each gifted month).
export const CLUB_DRAWINGS = 4;

// Public checkout links, used by /go/<package>.
export const BUY_LINKS = {
  spark: "https://buy.stripe.com/00w6oI8QI2Nb3uXgxK1sQ0q",
  reveal: "https://buy.stripe.com/fZu9AU6IA87v0iL81e1sQ0r",
  bundle: "https://buy.stripe.com/5kQ28sgjadrP3uX0yM1sQ0s",
  club: "https://buy.stripe.com/14AdRa9UM0F3aXp95i1sQ15",
};
// Club price and product ids: new $19 first, old $12 kept so its members still count.
const CLUB_PRICES = ["price_1Ue8WnK5pTjjyr2KxkdIhQQw", "price_1UQjJ1K5pTjjyr2Kwi9Qxa2c"];
const CLUB_PRODUCTS = ["prod_VfTTam6CGhudsU", "prod_VRcYVTshtFXFZV"];
const NEW_CLUB_PRICE = CLUB_PRICES[0], NEW_CLUB_PRODUCT = CLUB_PRODUCTS[0];
const MEMBER_COUPON = "WD-MEMBER20";
const STRIPE_VERSION = "2025-09-30.clover";
// CLUB6 is pre-applied on the Club link until the code itself expires (Dec 31, 11:59 PM Central).
const CLUB6_ENDS = Date.parse("2027-01-01T05:59:00Z");
// Codes /go/club may pre-apply when a page asks for them (?code=FAIR6).
const PREFILL_CODES = ["FAIR6", "CLUB6"];

// Gift the Club: one-time Payment Links for prepaid Club months (no subscription, nothing to cancel).
export const GIFT_PLANS = {
  3: { months: 3, price: 57, link: "plink_1Ue8XEK5pTjjyr2K5Eos8HwR", url: "https://buy.stripe.com/9B68wQ3wo73rc1t6Xa1sQ16" },
  6: { months: 6, price: 114, link: "plink_1Ue8XFK5pTjjyr2KDHB3vsty", url: "https://buy.stripe.com/7sY7sM7ME73re9B1CQ1sQ17" },
  12: { months: 12, price: 190, link: "plink_1Ue8XGK5pTjjyr2KfgtrYbpK", url: "https://buy.stripe.com/28EfZi6IA0F34z1epC1sQ18" },
};
const GIFT_BY_LINK = Object.fromEntries(Object.values(GIFT_PLANS).map((g) => [g.link, g]));
// "Christmas morning" start: 8 AM Central on Dec 25. The option disappears after that.
export const GIFT_XMAS = Date.parse("2026-12-25T14:00:00Z");

export const PORTAL_URL = "https://billing.stripe.com/p/login/6oU6oI7MEfzX2qT4P21sQ01";
const MAIN_HOST = "wonderdraw.shopluckybears.com";
const ALIAS_HOSTS = ["wonderdraw.net", "www.wonderdraw.net", "www.wonderdraw.shopluckybears.com"];

export const STYLES = {
  storybook: "a vibrant, high-quality children's storybook illustration with soft lighting, rich textures and gentle depth",
  watercolor: "a soft, luminous watercolor painting with delicate washes and paper texture",
  cartoon3d: "a polished 3D animated-film style render with soft shadows and friendly, rounded shapes",
  papercut: "a layered paper-cutout collage with crisp edges, soft drop shadows and bright craft-paper colors",
};

const MAX_UPLOAD = 15 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

// Baseline security headers, added to every response the site sends.
const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

export default {
  // Daily cron (see wrangler.jsonc): sends Club gift months that have come due.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runGiftCron(env, Date.now()));
  },
  async fetch(request, env, ctx) {
    const res = await handle(request, env, ctx);
    // Redirects and asset responses can have read-only headers, so copy first.
    const out = new Response(res.body, res);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value);
    return out;
  },
};

async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  // Old and alternate domains (wonderdraw.net once its DNS points here) go to the main site.
  if (ALIAS_HOSTS.includes(url.hostname)) {
    return Response.redirect(`https://${MAIN_HOST}${url.pathname}${url.search}`, 301);
  }
  // Force HTTPS. The Worker runs first for every route, so this covers static pages too.
  if (url.protocol === "http:" && !local) {
    url.protocol = "https:";
    return Response.redirect(url.toString(), 308);
  }
  const path = url.pathname;
  try {
    if (path.startsWith("/go/")) return goToCheckout(url);
    if (path === "/contact" && url.searchParams.get("topic") === "new-order" && BUY_LINKS[url.searchParams.get("package")]) {
      return goToCheckout(new URL(`/go/${url.searchParams.get("package")}`, url)); // old package links
    }
    if (path === "/api/order" && request.method === "POST") return await createOrder(request, env, ctx);
    if (path === "/api/session" && request.method === "GET") return await sessionInfo(url, env);
    if (path === "/api/gift" && request.method === "POST") return await sendGift(request, env);
    if (path === "/api/club-gift" && request.method === "POST") return await startClubGiftCheckout(request, env);
    if (path === "/api/contact" && request.method === "POST") return await contact(request, env);
    if (path === "/api/stripe-webhook" && request.method === "POST") return await stripeWebhook(request, env, ctx);
    if (path === "/api/replicate" && request.method === "POST") return await replicateDone(request, url, env);
    if (path.startsWith("/media/")) return await media(url, env);
    if (path === "/admin/approve") return await adminApprove(url, env);
    if (path === "/admin/redo") return await adminRedo(request, url, env);
    if (path === "/admin/notify") return await adminNotify(url, env);
    if (path === "/admin/review") return await adminReview(url, env);
    if (path === "/admin/orders") return await adminOrders(url, env);
    if (path === "/admin/email-status") return await emailStatus(url, env);
    if (path.startsWith("/proof/")) return await proof(request, url, env);
    if (path.startsWith("/final/")) return await finalPage(url, env);
  } catch (err) {
    console.error(err);
    if (path.startsWith("/api/")) return json({ ok: false, error: "Something went wrong on our side. Please try again." }, 500);
    return page("Something went wrong", `<p>Sorry, something went wrong on our side. Please try again, or <a href="/contact?topic=existing-order">contact us</a>.</p>`, 500);
  }
  const res = await env.ASSETS.fetch(request);
  // Old guide links that no longer exist land on the guides index instead of a 404.
  if (res.status === 404 && path.startsWith("/guides/")) return redirect("/guides", 301);
  return res;
}

// ---------- Checkout links ----------

export function goToCheckout(url, now = Date.now()) {
  const key = url.pathname.split("/")[2];
  const base = BUY_LINKS[key];
  if (!base) return redirect("/#packages", 302);
  const out = new URL(base);
  if (key === "club") {
    const asked = String(url.searchParams.get("code") || "").toUpperCase();
    if (PREFILL_CODES.includes(asked) && !(asked === "CLUB6" && now > CLUB6_ENDS)) out.searchParams.set("prefilled_promo_code", asked);
    else if (now <= CLUB6_ENDS) out.searchParams.set("prefilled_promo_code", "CLUB6");
  }
  return new Response(null, { status: 302, headers: { Location: out.toString(), "Cache-Control": "no-store" } });
}

// ---------- Stripe ----------

async function stripe(env, path, { method = "GET", form } = {}) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      // Pinned so request and response shapes don't change with the account's default version.
      "Stripe-Version": STRIPE_VERSION,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) console.error("stripe", method, path, res.status, body?.error?.message);
  return { ok: res.ok, status: res.status, body };
}

async function stripeSession(env, sessionId) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId || "")) return null;
  const { ok, body: s } = await stripe(env, `checkout/sessions/${sessionId}`);
  if (!ok) return null;
  // "no_payment_required" covers 100%-off codes such as FIRST10.
  const paid = s.payment_status === "paid" ||
    (s.status === "complete" && (s.mode === "subscription" || s.payment_status === "no_payment_required"));
  const pkg = PACKAGES[s.payment_link];
  if (!paid || !pkg) return null;
  return {
    id: s.id,
    email: s.customer_details?.email || s.customer_email || "",
    name: s.customer_details?.name || "",
    customer: s.customer || "",
    pkg,
  };
}

// Where an upload is coming from: a paid checkout, or a Club monthly credit.
async function orderSource(env, { session_id, credit }) {
  if (credit) {
    if (!/^[a-f0-9]{24}$/.test(credit)) return null;
    const c = await env.ORDERS.get(`credit:${credit}`, "json");
    if (!c) return null;
    return { marker: `creditused:${credit}`, ref: credit, email: c.email, name: c.name || "", pkg: CLUB_PKG, drawings: c.drawings || 1, month: c.month || "", giftable: true };
  }
  const s = await stripeSession(env, String(session_id || ""));
  if (!s) return null;
  // Same marker key as before the rebuild, so existing orders stay linked.
  return { marker: `session:${s.id}`, ref: s.id, email: s.email, name: s.name, pkg: s.pkg, drawings: s.pkg.drawings || 1, month: "", giftable: true };
}

// An order or credit can hold several drawings (the Club gets 4 a month).
// Slot 1 uses the original marker key, so older orders stay linked; slot 2+ add ":2", ":3"...
export async function drawingSlots(env, src) {
  const keys = Array.from({ length: src.drawings || 1 }, (_, i) => (i === 0 ? src.marker : `${src.marker}:${i + 1}`));
  const used = await Promise.all(keys.map((k) => env.ORDERS.get(k)));
  const free = keys.filter((_, i) => !used[i]);
  return { total: keys.length, left: free.length, free };
}

async function sessionInfo(url, env) {
  const src = await orderSource(env, { session_id: url.searchParams.get("session_id"), credit: url.searchParams.get("credit") });
  if (!src) return json({ ok: false }, 404);
  const slots = await drawingSlots(env, src);
  return json({ ok: true, package: src.pkg.name, key: src.pkg.key, month: src.month, uploaded: slots.left === 0, total: slots.total, left: slots.left, giftable: src.giftable, styles: Object.keys(STYLES) });
}

// ---------- Upload ----------

async function createOrder(request, env, ctx) {
  const form = await request.formData();
  const src = await orderSource(env, { session_id: form.get("session_id"), credit: form.get("credit") });
  if (!src) return json({ ok: false, error: "We couldn't find a paid order for this link." }, 400);
  const slots = await drawingSlots(env, src);
  if (!slots.left) return json({ ok: false, error: slots.total > 1 ? `We already have all ${slots.total} drawings for this one.` : "We already have the drawing for this order." }, 409);

  const photo = form.get("photo");
  if (!photo || typeof photo === "string") return json({ ok: false, error: "Please add a photo of the drawing." }, 400);
  if (photo.size > MAX_UPLOAD) return json({ ok: false, error: "That photo is too large (15 MB max)." }, 400);
  if (photo.type && !IMAGE_TYPES.includes(photo.type)) return json({ ok: false, error: "Please upload a JPG, PNG, WEBP or HEIC photo." }, 400);
  if (form.get("consent") !== "yes") return json({ ok: false, error: "Please confirm you're the child's parent or guardian." }, 400);

  // If the buyer sent this as a gift, the person who uploads gets the proof.
  const gift = await env.ORDERS.get(`gift:${src.marker}`, "json");
  const style = STYLES[form.get("style")] ? String(form.get("style")) : "storybook";
  const order = {
    id: randomId(),
    session: src.ref,
    email: gift?.to || src.email,
    buyer: src.email,
    giftFrom: gift?.from || "",
    name: gift ? "" : src.name,
    pkg: src.pkg,
    month: src.month,
    style,
    story: clean(form.get("story"), 600),
    scene: src.pkg.key === "bundle" ? clean(form.get("scene"), 300) : "",
    status: "generating",
    round: 0,
    revisionsUsed: 0,
    notes: [],
    created: new Date().toISOString(),
  };
  await env.FILES.put(`orders/${order.id}/drawing`, photo.stream(), { httpMetadata: { contentType: photo.type || "image/jpeg" } });
  await env.ORDERS.put(slots.free[0], order.id);
  await saveOrder(env, order);
  ctx.waitUntil(startArt(env, order));
  if (gift && src.email) {
    ctx.waitUntil(sendEmail(env, src.email, "Your WonderDraw gift has its drawing",
      `Good news: the drawing for your WonderDraw gift was just uploaded. We'll send the proof to ${gift.to} within 5 business days.\n\nGus at WonderDraw`));
  }
  return json({ ok: true, order: order.id, left: slots.left - 1, total: slots.total });
}

// Email the upload link to someone else (the gift recipient). Max 3 sends per order.
async function sendGift(request, env) {
  const body = await request.json().catch(() => ({}));
  const src = await orderSource(env, { session_id: body.session_id, credit: body.credit });
  if (!src) return json({ ok: false, error: "We couldn't find a paid order for this link." }, 400);
  if (!(await drawingSlots(env, src)).left) return json({ ok: false, error: "The drawings for this order are already in." }, 409);
  const to = clean(body.to, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ ok: false, error: "Please check the email address." }, 400);
  const from = clean(body.from, 60) || "Someone who loves you";
  const note = clean(body.note, 300);
  const prev = await env.ORDERS.get(`gift:${src.marker}`, "json");
  const sends = (prev?.sends || 0) + 1;
  if (sends > 3) return json({ ok: false, error: "This gift link has been sent a few times already. Contact us and we'll help." }, 429);
  await env.ORDERS.put(`gift:${src.marker}`, JSON.stringify({ to, from, sends }));
  const link = `${env.SITE_URL}/thanks?${src.marker.startsWith("credit") ? "credit" : "session_id"}=${src.ref}`;
  const r = await sendEmail(env, to, `${from} sent you a WonderDraw gift`,
    `${from} got you a WonderDraw ${src.pkg.name}: we turn a child's drawing into finished art.\n\n${note ? `Their note: "${note}"\n\n` : ""}Pick a favorite drawing, snap a photo and send it here:\n${link}\n\nYou'll get a private proof within 5 business days.\n\nGus at WonderDraw`,
    emailHtml([`${esc(from)} got you a WonderDraw <b>${esc(src.pkg.name)}</b>: we turn a child's drawing into finished art.`,
      note ? `Their note: <i>"${esc(note)}"</i>` : "",
      "Pick a favorite drawing, snap a photo and send it with the button below. You'll get a private proof within 5 business days."],
      { label: "Send the drawing", url: link }));
  if (!r.ok) return json({ ok: false, error: "That email didn't send. Please check the address and try again." }, 502);
  return json({ ok: true });
}

// ---------- Gift the Club (prepaid months for someone else) ----------

// Step 1: the /gift form. Save the gift details, then send the buyer to Stripe with a reference.
async function startClubGiftCheckout(request, env) {
  const b = await request.json().catch(() => ({}));
  const plan = GIFT_PLANS[Number(b.plan)];
  if (!plan) return json({ ok: false, error: "Please pick how many months." }, 400);
  const to = clean(b.to, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return json({ ok: false, error: "Please check their email address." }, 400);
  const toName = clean(b.toName, 60);
  const from = clean(b.from, 60);
  if (!toName || !from) return json({ ok: false, error: "Please add their name and yours." }, 400);
  const start = b.start === "xmas" && Date.now() < GIFT_XMAS ? "xmas" : "now";
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rlKey = `rl:clubgift:${ip}`;
  const count = Number(await env.ORDERS.get(rlKey)) || 0;
  if (count >= 10) return json({ ok: false, error: "Too many tries. Please wait an hour or contact us." }, 429);
  await env.ORDERS.put(rlKey, String(count + 1), { expirationTtl: 3600 });
  const token = randomId(12);
  await env.ORDERS.put(`giftdraft:${token}`, JSON.stringify({ months: plan.months, to, toName, from, note: clean(b.note, 300), start }), { expirationTtl: 60 * 60 * 24 * 7 });
  const url = new URL(plan.url);
  url.searchParams.set("client_reference_id", token);
  return json({ ok: true, url: url.toString() });
}

// Step 2: Stripe says it's paid. Save the gift, send month 1 now (or on Christmas), confirm to the buyer.
async function startClubGift(env, s, plan, now = Date.now()) {
  const key = `clubgift:${s.id}`;
  if (await env.ORDERS.get(key)) return "gift-duplicate";
  const buyer = s.customer_details?.email || s.customer_email || "";
  const ref = String(s.client_reference_id || "");
  const draft = /^[a-f0-9]{24}$/.test(ref) ? await env.ORDERS.get(`giftdraft:${ref}`, "json") : null;
  if (!draft) {
    await sendEmail(env, env.ADMIN_EMAIL, "Club gift paid, but the gift details are missing",
      `A ${plan.months}-month Club gift was paid (Stripe checkout ${s.id}) by ${buyer || "unknown email"}, but the recipient details weren't found. Please reply to the buyer to get them.`);
    return "gift-missing-details";
  }
  const startAt = draft.start === "xmas" && now < GIFT_XMAS ? GIFT_XMAS : now;
  const gift = {
    id: s.id, months: plan.months, sent: 0, to: draft.to, toName: draft.toName, from: draft.from, note: draft.note || "",
    buyer, startAt: new Date(startAt).toISOString(), nextAt: new Date(startAt).toISOString(), memberCode: "", done: false,
    created: new Date(now).toISOString(),
  };
  await env.ORDERS.put(key, JSON.stringify(gift));
  if (startAt <= now) await deliverGiftMonth(env, gift, now);
  const when = startAt <= now ? "today" : "on Christmas morning (8 AM Central)";
  const first = firstName(s.customer_details?.name);
  await sendEmail(env, buyer, `Your WonderDraw Club gift for ${gift.toName}`,
    `Hi${first ? " " + first : ""},\n\nThank you! ${gift.toName} gets ${gift.months} months of WonderDraw Club from you. We email their first upload link ${when} to ${gift.to}, then a new one each month. There's nothing to renew or cancel.\n\nIf the email address is wrong, just reply and we'll fix it.\n\nGus at WonderDraw`,
    emailHtml([`Hi${first ? " " + esc(first) : ""},`, `Thank you! <b>${esc(gift.toName)}</b> gets <b>${gift.months} months</b> of WonderDraw Club from you.`,
      `We email their first upload link <b>${when}</b> to ${esc(gift.to)}, then a new one each month. There's nothing to renew or cancel.`,
      "If the email address is wrong, just reply and we'll fix it."]));
  await sendEmail(env, env.ADMIN_EMAIL, `New Club gift: ${gift.months} months for ${gift.toName}`,
    `${gift.from} (${buyer}) bought ${gift.months} Club months for ${gift.toName} <${gift.to}>. First link: ${when}. Stripe checkout: ${s.id}`);
  return "club-gift";
}

// Send one month of a gift: a fresh upload credit, emailed to the recipient.
// If the email fails, nothing advances and tomorrow's cron tries again.
export async function deliverGiftMonth(env, gift, now = Date.now()) {
  const n = gift.sent + 1;
  const isFirst = gift.sent === 0, isLast = n === gift.months;
  const month = new Date(now).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "America/Chicago" });
  const token = randomId(12);
  const link = `${env.SITE_URL}/thanks?credit=${token}`;
  if (isFirst && !gift.memberCode) gift.memberCode = await createMemberCode(env, "", `club gift ${gift.id}`);
  const hi = `Hi ${gift.toName},`;
  const lastLine = isLast ? `This is the last month of the gift. Want to keep going? Join anytime at ${env.SITE_URL}/club` : "";
  const subject = isFirst ? `${gift.from} gave you WonderDraw Club` : `Your ${month} WonderDraw drawings (${n} of ${gift.months})`;
  const text = isFirst
    ? `${hi}\n\n${gift.from} gave you ${gift.months} months of WonderDraw Club! Each month, send up to ${CLUB_DRAWINGS} of your kid's drawings and we turn them into finished art, with a private proof first.\n\n${gift.note ? `Their note: "${gift.note}"\n\n` : ""}Send your first drawings here:\n${link}\n\nA new link comes by email each month. No card needed, nothing to cancel.${gift.memberCode ? `\n\nYour 20% code for canvases, mugs and other packages: ${gift.memberCode}` : ""}\n\nGus at WonderDraw`
    : `${hi}\n\nIt's a new month of your WonderDraw Club gift from ${gift.from} (${n} of ${gift.months}). Send up to ${CLUB_DRAWINGS} of this month's drawings here:\n${link}\n\nNo drawings ready yet? The link keeps, so use it whenever.${lastLine ? "\n\n" + lastLine : ""}\n\nGus at WonderDraw`;
  const html = isFirst
    ? emailHtml([esc(hi), `<b>${esc(gift.from)}</b> gave you <b>${gift.months} months of WonderDraw Club</b>! Each month, send up to ${CLUB_DRAWINGS} of your kid's drawings and we turn them into finished art, with a private proof first.`,
      gift.note ? `Their note: <i>"${esc(gift.note)}"</i>` : "",
      "Send your first drawings with the button below. A new link comes by email each month. No card needed, nothing to cancel.",
      gift.memberCode ? `Your 20% code for canvases, mugs and other packages: <b style="font-size:18px;letter-spacing:1px">${esc(gift.memberCode)}</b>` : ""],
      { label: "Send the first drawings", url: link })
    : emailHtml([esc(hi), `It's a new month of your WonderDraw Club gift from <b>${esc(gift.from)}</b> (${n} of ${gift.months}). Send up to ${CLUB_DRAWINGS} of this month's drawings with the button below.`,
      "No drawings ready yet? This link keeps, so use it whenever.", lastLine ? esc(lastLine) : ""],
      { label: `Send the ${month} drawings`, url: link });
  const r = await sendEmail(env, gift.to, subject, text, html);
  if (!r.ok) {
    gift.lastError = new Date(now).toISOString();
    gift.failures = (gift.failures || 0) + 1;
    await env.ORDERS.put(`clubgift:${gift.id}`, JSON.stringify(gift));
    if (gift.failures === 3) {
      await sendEmail(env, env.ADMIN_EMAIL, `Club gift email keeps failing for ${gift.toName}`,
        `The month ${n} email for the Club gift to ${gift.toName} <${gift.to}> has failed 3 days in a row. The address may be wrong. Buyer: ${gift.buyer}. Stripe checkout: ${gift.id}`);
    }
    return false;
  }
  await env.ORDERS.put(`credit:${token}`, JSON.stringify({ email: gift.to, name: gift.toName, month, gift: gift.id, drawings: CLUB_DRAWINGS, created: new Date(now).toISOString() }));
  gift.sent = n;
  gift.done = n >= gift.months;
  gift.nextAt = addMonths(gift.startAt, n);
  delete gift.lastError;
  delete gift.failures;
  await env.ORDERS.put(`clubgift:${gift.id}`, JSON.stringify(gift));
  return true;
}

export async function runGiftCron(env, now = Date.now()) {
  let cursor, sentCount = 0;
  do {
    const page = await env.ORDERS.list({ prefix: "clubgift:", cursor });
    for (const { name } of page.keys) {
      const gift = await env.ORDERS.get(name, "json");
      if (!gift || gift.done || Date.parse(gift.nextAt) > now) continue;
      if (await deliverGiftMonth(env, gift, now)) sentCount++;
    }
    cursor = page.list_complete === false ? page.cursor : undefined;
  } while (cursor);
  return sentCount;
}

// Same day next month (Jan 31 -> Feb 28), keeping the time of day.
export function addMonths(iso, n) {
  const d = new Date(iso);
  const day = d.getUTCDate();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1, d.getUTCHours(), d.getUTCMinutes()));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(day, last));
  return t.toISOString();
}

// ---------- Contact form ----------

async function contact(request, env) {
  const isJson = (request.headers.get("content-type") || "").includes("json");
  const f = isJson ? await request.json().catch(() => ({})) : Object.fromEntries(await request.formData());
  const done = (ok, msg, status = 200) => isJson ? json({ ok, error: ok ? undefined : msg }, status)
    : page(ok ? "Thanks, we got your note" : "That didn't send", `<p>${esc(msg)}</p><p><a class="btn" href="/">Back to WonderDraw</a></p>`, status);
  if (f.website) return done(true, "We'll reply by email."); // honeypot: quietly ignore bots
  const name = clean(f.name, 80), email = clean(f.email, 120), topic = clean(f.topic, 30), order = clean(f.order, 40), message = clean(f.message, 2000);
  const item = topic === "keepsake" && ["canvas", "mug", "both", "unsure"].includes(f.item) ? f.item : "";
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) return done(false, "Please fill in your name, email and message, then try again.", 400);
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rlKey = `rl:contact:${ip}`;
  const count = Number(await env.ORDERS.get(rlKey)) || 0;
  if (count >= 5) return done(false, `You've sent a few notes already. Please email ${env.REPLY_TO || "us"} directly.`, 429);
  await env.ORDERS.put(rlKey, String(count + 1), { expirationTtl: 3600 });
  const r = await sendEmail(env, env.ADMIN_EMAIL, `WonderDraw contact: ${topic || "message"} from ${name}`,
    `From: ${name} <${email}>\nTopic: ${topic}${item ? `\nKeepsake: ${item}` : ""}\nOrder: ${order || "-"}\n\n${message}`, null, email);
  if (!r.ok) return done(false, `Sorry, that didn't send. Please email ${env.REPLY_TO || "us"} directly.`, 502);
  return done(true, "A real person will reply by email soon. If it's about an order, check your spam folder for our reply too.");
}

// ---------- Stripe webhook (Club welcome, monthly credits, billing notices) ----------

async function stripeWebhook(request, env, ctx) {
  const raw = await request.text();
  let evt;
  if (env.STRIPE_WEBHOOK_SECRET) {
    if (!(await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, raw, request.headers.get("stripe-signature")))) {
      return new Response("bad signature", { status: 400 });
    }
    evt = JSON.parse(raw);
  } else {
    // No signing secret set: trust nothing in the body except the event id,
    // and fetch the real event from Stripe with our own key.
    let id = "";
    try { id = JSON.parse(raw).id; } catch { /* ignore */ }
    if (!/^evt_[A-Za-z0-9]+$/.test(id || "")) return new Response("bad event", { status: 400 });
    const r = await stripe(env, `events/${id}`);
    if (!r.ok) return new Response("unknown event", { status: 400 });
    evt = r.body;
  }
  const seen = `evt:${evt.id}`;
  if (await env.ORDERS.get(seen)) return new Response("ok (duplicate)");
  await handleStripeEvent(env, evt);
  await env.ORDERS.put(seen, "1", { expirationTtl: 60 * 60 * 24 * 30 });
  return new Response("ok");
}

export async function handleStripeEvent(env, evt) {
  const o = evt.data?.object || {};
  switch (evt.type) {
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.completed": {
      if (GIFT_BY_LINK[o.payment_link]) {
        if (o.payment_status !== "paid") return "gift-awaiting-payment"; // bank payments finish later
        return await startClubGift(env, o, GIFT_BY_LINK[o.payment_link]);
      }
      if (evt.type !== "checkout.session.completed") return "ignored";
      const pkg = PACKAGES[o.payment_link];
      if (!pkg) return "ignored";
      const email = o.customer_details?.email || o.customer_email;
      const first = firstName(o.customer_details?.name);
      const link = `${env.SITE_URL}/thanks?session_id=${o.id}`;
      if (pkg.key === "club") {
        const code = await createMemberCode(env, o.customer);
        if (code) await env.ORDERS.put(`member:${o.customer || email}`, JSON.stringify({ code, email, since: new Date().toISOString() }));
        await sendEmail(env, email, "Welcome to WonderDraw Club",
          `Hi${first ? " " + first : ""},\n\nWelcome to the Club! Here's how it works:\n\n1. ${(pkg.drawings || 1) > 1 ? `Send up to ${pkg.drawings} drawings this month here, one at a time` : "Send this month's drawing here"} (skip it if you already did): ${link}\n2. Each month on your billing day you'll get a new upload link by email.\n3. ${code ? `Your member code for 20% off keepsakes and packages: ${code}` : "Your 20% member code is on its way in a separate email."}\n4. Cancel or update your card anytime: ${PORTAL_URL}\n\nGus at WonderDraw`,
          emailHtml([`Hi${first ? " " + esc(first) : ""},`, "Welcome to the Club! Here's how it works:",
            `<b>1.</b> ${(pkg.drawings || 1) > 1 ? `Send up to ${pkg.drawings} drawings this month with the button below, one at a time` : "Send this month's drawing with the button below"} (skip it if you already did).<br><b>2.</b> Each month on your billing day you'll get a new upload link by email.<br><b>3.</b> ${code ? `Your member code for 20% off keepsakes and packages: <b style="font-size:18px;letter-spacing:1px">${esc(code)}</b>` : "Your 20% member code is on its way in a separate email."}<br><b>4.</b> Cancel or update your card anytime at <a href="${PORTAL_URL}">Manage membership</a>.`],
            { label: "Send this month's drawings", url: link }));
        return "club-welcome";
      }
      // One-time packages: a backup copy of the upload link, in case the page didn't load.
      await sendEmail(env, email, `Your WonderDraw ${pkg.name}: send us the drawing`,
        `Hi${first ? " " + first : ""},\n\nThanks for your order! If you already uploaded the drawing, you're all set and the proof is on its way.\n\nIf not, send it here: ${link}\n\nGus at WonderDraw`,
        emailHtml([`Hi${first ? " " + esc(first) : ""},`, `Thanks for ordering a <b>${esc(pkg.name)}</b>! If you already uploaded the drawing, you're all set and your proof is on its way.`, "If not, use the button below. It only takes a couple of minutes."],
          { label: "Send the drawing", url: link }));
      return "order-confirmation";
    }
    case "invoice.paid": {
      if (o.billing_reason !== "subscription_cycle" || !isClubInvoice(o)) return "ignored";
      const token = randomId(12);
      const drawings = isNewClubInvoice(o) ? CLUB_DRAWINGS : 1;
      const start = o.lines?.data?.[0]?.period?.start || o.period_end || Math.floor(Date.now() / 1000);
      const month = new Date(start * 1000).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "America/Chicago" });
      await env.ORDERS.put(`credit:${token}`, JSON.stringify({ email: o.customer_email, name: o.customer_name || "", month, invoice: o.id, customer: o.customer, drawings, created: new Date().toISOString() }));
      const link = `${env.SITE_URL}/thanks?credit=${token}`;
      const first = firstName(o.customer_name);
      const what = drawings > 1 ? `up to ${drawings} drawings` : "this month's drawing";
      await sendEmail(env, o.customer_email, `Your ${month} WonderDraw ${drawings > 1 ? "drawings" : "drawing"}`,
        `Hi${first ? " " + first : ""},\n\nIt's a new Club month! Send ${what} here:\n${link}\n\nNo drawings ready yet? The link keeps, so use it whenever.\n\nManage membership: ${PORTAL_URL}\n\nGus at WonderDraw`,
        emailHtml([`Hi${first ? " " + esc(first) : ""},`, `It's a new Club month! Send ${drawings > 1 ? `up to <b>${drawings}</b> drawings` : "your drawing"} for <b>${esc(month)}</b> with the button below.`, "No drawings ready yet? This link keeps, so use it whenever.", `<span style="color:#5d5a68;font-size:13px"><a href="${PORTAL_URL}">Manage membership</a></span>`],
          { label: `Send the ${month} ${drawings > 1 ? "drawings" : "drawing"}`, url: link }));
      return "club-credit";
    }
    case "invoice.payment_failed": {
      if (!isClubInvoice(o)) return "ignored";
      await sendEmail(env, o.customer_email, "Your WonderDraw Club payment didn't go through",
        `Hi,\n\nYour card was declined for this month's WonderDraw Club payment. You can update it here:\n${PORTAL_URL}\n\nStripe will try again automatically. If you'd rather cancel, you can do that from the same page.\n\nGus at WonderDraw`,
        emailHtml(["Hi,", "Your card was declined for this month's WonderDraw Club payment. Stripe will try again automatically, or you can update your card now.", "If you'd rather cancel, you can do that from the same page."],
          { label: "Update my card", url: PORTAL_URL }));
      return "club-payment-failed";
    }
    case "customer.subscription.deleted": {
      const club = (o.items?.data || []).some((i) => CLUB_PRICES.includes(i.price?.id) || CLUB_PRODUCTS.includes(i.price?.product));
      if (!club) return "ignored";
      const cust = o.customer ? (await stripe(env, `customers/${o.customer}`)).body : {};
      if (!cust?.email) return "no-email";
      await sendEmail(env, cust.email, "Your WonderDraw Club membership has ended",
        `Hi,\n\nYour WonderDraw Club membership has ended, and you won't be charged again. Any upload links you haven't used yet still work.\n\nThanks for letting us turn your kid's drawings into art. You're welcome back anytime: ${env.SITE_URL}/club\n\nGus at WonderDraw`,
        emailHtml(["Hi,", "Your WonderDraw Club membership has ended, and you won't be charged again. Any upload links you haven't used yet still work.", "Thanks for letting us turn your kid's drawings into art. You're welcome back anytime."],
          { label: "Visit WonderDraw", url: `${env.SITE_URL}/club` }));
      return "club-goodbye";
    }
    default:
      return "ignored";
  }
}

function invoiceHas(inv, prices, products) {
  return (inv.lines?.data || []).some((l) =>
    prices.includes(l.price?.id) || products.includes(l.price?.product) ||
    prices.includes(l.pricing?.price_details?.price) || products.includes(l.pricing?.price_details?.product));
}
export function isClubInvoice(inv) { return invoiceHas(inv, CLUB_PRICES, CLUB_PRODUCTS); }
// $19 plan (4 drawings a month) vs the old $12 plan (1).
export function isNewClubInvoice(inv) { return invoiceHas(inv, [NEW_CLUB_PRICE], [NEW_CLUB_PRODUCT]); }

async function createMemberCode(env, customer, note = "") {
  for (let i = 0; i < 3; i++) {
    const code = `MEMBER-${randomId(3).toUpperCase()}`;
    const r = await stripe(env, "promotion_codes", {
      method: "POST",
      form: {
        code,
        "promotion[type]": "coupon",
        "promotion[coupon]": MEMBER_COUPON,
        max_redemptions: "12",
        "metadata[site]": "wonderdraw",
        "metadata[member]": customer || "",
        ...(note ? { "metadata[note]": note } : {}),
      },
    });
    if (r.ok) return code;
    if (r.status !== 400) break; // only retry on a code collision
  }
  return "";
}

async function verifyStripeSignature(secret, payload, header) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).filter((p) => p.length === 2));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  return sigs.some((s) => safeEqual(s, expected));
}

// ---------- Replicate ----------

export function buildPrompt(order, note) {
  let p = `Transform this child's drawing into ${STYLES[order.style] || STYLES.storybook}. ` +
    "Keep the same composition, characters, shapes, poses and color choices as the original drawing so the child instantly recognizes their own picture. " +
    "Make it look finished and magical, but stay true to the drawing. Family-friendly. No text, letters or watermarks.";
  if (order.story) p += ` What the drawing shows, in the family's words: ${order.story}`;
  if (order.scene) p += ` Place it in this background scene: ${order.scene}`;
  if (note) p += ` Changes requested: ${note}`;
  return p;
}

async function startArt(env, order, note = "") {
  const drawingUrl = `${env.SITE_URL}/media/${order.id}/drawing?t=${await sign(env, "media", order.id)}`;
  const hook = `${env.SITE_URL}/api/replicate?order=${order.id}&t=${await sign(env, "hook", order.id)}`;
  const res = await fetch(`https://api.replicate.com/v1/models/${env.REPLICATE_MODEL}/predictions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.REPLICATE_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      input: { prompt: buildPrompt(order, note), input_image: drawingUrl, aspect_ratio: "match_input_image", output_format: "png" },
      webhook: hook,
      webhook_events_filter: ["completed"],
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    order.status = "error";
    await saveOrder(env, order);
    await sendEmail(env, env.ADMIN_EMAIL, `WonderDraw: art failed to start (${order.id})`,
      `Replicate refused the job for order ${order.id} (${order.email}).\n\n${detail.slice(0, 500)}\n\nReply to the customer by hand or try Redo: ${await adminLink(env, "redo", order.id)}`);
  }
}

async function replicateDone(request, url, env) {
  const id = url.searchParams.get("order");
  if (!(await verify(env, "hook", id, url.searchParams.get("t")))) return new Response("forbidden", { status: 403 });
  const order = await loadOrder(env, id);
  if (!order) return new Response("gone", { status: 410 });
  const pred = await request.json();
  const out = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (pred.status !== "succeeded" || !out) {
    order.status = "error";
    await saveOrder(env, order);
    await sendEmail(env, env.ADMIN_EMAIL, `WonderDraw: art failed (${order.id})`,
      `The AI couldn't make art for order ${order.id} (${order.email}): ${pred.error || pred.status}.\n\nTry again: ${await adminLink(env, "redo", order.id)}`);
    return new Response("ok");
  }
  const img = await fetch(out);
  order.round += 1;
  await env.FILES.put(`orders/${order.id}/art-${order.round}`, img.body, { httpMetadata: { contentType: img.headers.get("content-type") || "image/png" } });
  order.status = "review";
  await saveOrder(env, order);
  await sendReviewEmail(env, order);
  return new Response("ok");
}

// ---------- Gus (admin) ----------

async function sendReviewEmail(env, order) {
  // Kept plain on purpose: Gmail silently dropped an earlier version with inline images
  // and a big "Approve" button. One link to a review page is enough.
  const review = await adminLink(env, "review", order.id);
  const last = order.notes[order.notes.length - 1];
  const all = `${env.SITE_URL}/admin/orders?t=${await sign(env, "admin-list", "all")}`;
  return sendEmail(env, env.ADMIN_EMAIL, `New WonderDraw order from ${order.name || order.email}`,
    `A new ${order.pkg.name} order is ready for you to check.

Customer: ${order.name} (${order.email})${order.giftFrom ? `\nGift from: ${order.giftFrom} (${order.buyer})` : ""}${order.month ? `\nClub month: ${order.month}` : ""}
Style: ${order.style}
Story: ${order.story || "-"}
${last ? `Change request: ${last}
` : ""}
See the drawing and the art here: ${review}

All orders: ${all}`,
    `<p>A new ${esc(order.pkg.name)} order is ready for you to check.</p><p>Customer: ${esc(order.name)} (${esc(order.email)})${order.giftFrom ? `<br>Gift from: ${esc(order.giftFrom)}` : ""}${order.month ? `<br>Club month: ${esc(order.month)}` : ""}<br>Style: ${esc(order.style)}<br>Story: ${esc(order.story || "-")}${last ? `<br>Change request: ${esc(last)}` : ""}</p><p><a href="${review}">See the drawing and the art</a></p><p><a href="${all}">All orders</a></p>`);
}

// Gus's review page: drawing, art, and the Approve / Redo buttons.
async function adminReview(url, env) {
  const id = url.searchParams.get("order");
  if (!(await verify(env, "admin-review", id, url.searchParams.get("t")))) return page("Link expired", "<p>This link isn't valid.</p>", 403);
  const order = await loadOrder(env, id);
  if (!order) return page("Not found", "<p>That order doesn't exist.</p>", 404);
  const mt = await sign(env, "media", id);
  const status = order.status === "review" ? "" : `<p class="note">This order is already <b>${esc(order.status)}</b>.</p>`;
  return page(`Review: ${order.name || order.email}`, `${status}
    <p>${esc(order.pkg.name)} · ${esc(order.style)}${order.month ? ` · ${esc(order.month)}` : ""}<br>Story: ${esc(order.story || "-")}${order.scene ? `<br>Scene: ${esc(order.scene)}` : ""}</p>
    <div class="cards two"><div class="card"><b>Drawing</b><img src="/media/${id}/drawing?t=${mt}" alt="Original drawing"></div>
    <div class="card"><b>Art</b>${order.round ? `<img src="/media/${id}/art-${order.round}?t=${mt}" alt="New art">` : "<p>Not made yet.</p>"}</div></div>
    <p class="cta-row"><a class="btn btn-primary" href="${await adminLink(env, "approve", id)}">Approve &amp; send proof</a>
    <a class="btn btn-ghost" href="${await adminLink(env, "redo", id)}">Redo it</a></p>`);
}

// Gus's order list: the 50 most recent orders with their status.
async function adminOrders(url, env) {
  if (!(await verify(env, "admin-list", "all", url.searchParams.get("t")))) return page("Link expired", "<p>This link isn't valid.</p>", 403);
  const list = await env.ORDERS.list({ prefix: "order:", limit: 200 });
  const orders = (await Promise.all(list.keys.map((k) => env.ORDERS.get(k.name, "json")))).filter(Boolean)
    .sort((a, b) => (b.created || "").localeCompare(a.created || "")).slice(0, 50);
  const rows = await Promise.all(orders.map(async (o) =>
    `<tr><td>${esc((o.created || "").slice(0, 10))}</td><td>${esc(o.name || o.email)}</td><td>${esc(o.pkg?.name || "")}</td><td><b>${esc(o.status)}</b></td><td><a href="${await adminLink(env, "review", o.id)}">Open</a></td></tr>`));
  return page("WonderDraw orders", orders.length
    ? `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse" cellpadding="8"><thead><tr style="text-align:left;border-bottom:2px solid #2b2a33"><th>Date</th><th>Customer</th><th>Package</th><th>Status</th><th></th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`
    : "<p>No orders yet.</p>");
}

// Re-sends the review email (used if the first one went missing) and shows what Resend said.
async function adminNotify(url, env) {
  const id = url.searchParams.get("order");
  if (!(await verify(env, "admin-notify", id, url.searchParams.get("t")))) return json({ ok: false }, 403);
  const order = await loadOrder(env, id);
  if (!order || order.status !== "review") return json({ ok: false, status: order?.status || "missing" }, 404);
  return json(await sendReviewEmail(env, order));
}

async function adminLink(env, action, id) {
  return `${env.SITE_URL}/admin/${action}?order=${id}&t=${await sign(env, `admin-${action}`, id)}`;
}

async function adminApprove(url, env) {
  const id = url.searchParams.get("order");
  if (!(await verify(env, "admin-approve", id, url.searchParams.get("t")))) return page("Link expired", "<p>This link isn't valid.</p>", 403);
  const order = await loadOrder(env, id);
  if (!order) return page("Not found", "<p>That order doesn't exist.</p>", 404);
  if (order.status !== "review") return page("Already handled", `<p>This order is already <b>${esc(order.status)}</b>.</p>`);
  order.status = "proof";
  await saveOrder(env, order);
  const link = `${env.SITE_URL}/proof/${order.id}?t=${await sign(env, "customer", order.id)}`;
  const first = firstName(order.name);
  const changes = order.pkg.revisions - order.revisionsUsed > 0;
  await sendEmail(env, order.email, "Your WonderDraw proof is ready",
    `Hi${first ? " " + first : ""},\n\nYour WonderDraw proof is ready. Watch the drawing turn into art here:\n${link}\n\nIf you love it, click Approve on that page and we'll send your final files.${changes ? " You can also ask for changes there." : ""}\n\nGus at WonderDraw`,
    emailHtml([`Hi${first ? " " + esc(first) : ""},`, "Your WonderDraw proof is ready! Grab your kid and slide the bar together.",
      `If you love it, click Approve on that page and we'll send your final files.${changes ? " You can also ask for changes there." : ""}`],
      { label: "See the reveal", url: link }));
  return page("Proof sent", `<p>Sent the proof to <b>${esc(order.email)}</b>.</p>`);
}

async function adminRedo(request, url, env) {
  const id = url.searchParams.get("order");
  const t = url.searchParams.get("t");
  if (!(await verify(env, "admin-redo", id, t))) return page("Link expired", "<p>This link isn't valid.</p>", 403);
  const order = await loadOrder(env, id);
  if (!order) return page("Not found", "<p>That order doesn't exist.</p>", 404);
  if (request.method === "POST") {
    const form = await request.formData();
    const note = clean(form.get("note"), 400);
    if (STYLES[form.get("style")]) order.style = String(form.get("style"));
    order.status = "generating";
    await saveOrder(env, order);
    await startArt(env, order, note || order.notes[order.notes.length - 1] || "");
    return page("Making a new version", "<p>A new version is on its way. You'll get another email when it's ready.</p>");
  }
  const options = Object.keys(STYLES).map((k) => `<option value="${k}"${k === order.style ? " selected" : ""}>${k}</option>`).join("");
  return page("Redo the art", `<form method="post" class="stack">
    <label>What should change? (optional)<textarea name="note" rows="4" maxlength="400"></textarea></label>
    <label>Style<select name="style">${options}</select></label>
    <button class="btn btn-primary" type="submit">Make a new version</button></form>`);
}

// Shows Resend's delivery status for one email id (for troubleshooting).
async function emailStatus(url, env) {
  const id = url.searchParams.get("id") || "";
  if (!(await verify(env, "admin-status", id, url.searchParams.get("t")))) return json({ ok: false }, 403);
  const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
  return new Response(await res.text(), { status: res.status, headers: { "Content-Type": "application/json" } });
}

// ---------- Customer proof + final ----------

async function proof(request, url, env) {
  const id = url.pathname.split("/")[2];
  const t = url.searchParams.get("t");
  if (!(await verify(env, "customer", id, t))) return page("Link expired", "<p>This link isn't valid. Please use the link in your email.</p>", 403);
  const order = await loadOrder(env, id);
  if (!order) return page("Not found", "<p>We couldn't find that order.</p>", 404);
  const left = order.pkg.revisions - order.revisionsUsed;

  if (request.method === "POST") {
    const form = await request.formData();
    if (order.status !== "proof") return redirect(`/proof/${id}?t=${t}`);
    if (form.get("action") === "approve") {
      order.status = "delivered";
      await saveOrder(env, order);
      const link = `${env.SITE_URL}/final/${order.id}?t=${await sign(env, "final", order.id)}`;
      await sendEmail(env, order.email, "Your WonderDraw art is ready to download",
        `Thank you! Your final WonderDraw files are here:\n${link}\n\nDownload the full-size art and the reveal video. Want it on a canvas or mug? Reply to this email.\n\nOrder reference: ${order.id}\n\nGus at WonderDraw`,
        emailHtml(["Thank you! Your final WonderDraw files are ready.", "Download the full-size art and the reveal video from the page below. Want it on a canvas ($39) or a mug ($24)? Just reply to this email.", `<span style="color:#5d5a68;font-size:13px">Order reference: ${esc(order.id)}</span>`],
          { label: "Download your art", url: link }));
      await sendEmail(env, env.ADMIN_EMAIL, `WonderDraw: ${order.email} approved their art`, `Order ${order.id} (${order.pkg.name}) is delivered.`);
      return redirect(link.replace(env.SITE_URL, ""));
    }
    if (form.get("action") === "change" && left > 0) {
      const note = clean(form.get("note"), 400);
      order.revisionsUsed += 1;
      order.notes.push(note || "Customer asked for another version.");
      order.status = "generating";
      await saveOrder(env, order);
      await startArt(env, order, note);
      return page("Thanks, we're on it", "<p>We're making a new version with your changes. You'll get an email when the new proof is ready.</p>");
    }
    return redirect(`/proof/${id}?t=${t}`);
  }

  if (order.status === "delivered") return redirect(`/final/${id}?t=${await sign(env, "final", id)}`);
  if (order.status !== "proof") return page("Your art is being made", "<p>We're still working on your proof. You'll get an email as soon as it's ready.</p>");
  const mt = await sign(env, "media", id);
  const changeForm = left > 0
    ? `<details class="card soft"><summary><b>Ask for changes</b> (${left} left)</summary>
         <form method="post" class="stack" style="margin-top:14px"><input type="hidden" name="action" value="change">
         <label>What would you like changed?<textarea name="note" rows="4" maxlength="400" required placeholder="Make the dog's ears floppier, like in the drawing."></textarea></label>
         <button class="btn" type="submit">Send my changes</button></form></details>`
    : "";
  return page("Your WonderDraw proof", `
    <p class="lead">Drag the slider to watch the drawing become art. This is a private, watermarked proof.</p>
    ${reveal(`/media/${id}/drawing?t=${mt}`, `/media/${id}/art-${order.round}?t=${mt}`, true)}
    <form method="post" class="cta-row"><input type="hidden" name="action" value="approve"><button class="btn btn-primary" type="submit">Approve, send my final files</button></form>
    ${changeForm}`);
}

async function finalPage(url, env) {
  const id = url.pathname.split("/")[2];
  if (!(await verify(env, "final", id, url.searchParams.get("t")))) return page("Link expired", "<p>This link isn't valid. Please use the link in your email.</p>", 403);
  const order = await loadOrder(env, id);
  if (!order || order.status !== "delivered") return page("Not ready yet", "<p>Your files aren't ready yet.</p>", 404);
  const mt = await sign(env, "media", id);
  const drawing = `/media/${id}/drawing?t=${mt}`;
  const art = `/media/${id}/art-${order.round}?t=${mt}`;
  return page("Your WonderDraw art", `
    <p class="lead">Here's your finished art. Thank you for letting us bring it to life.</p>
    ${reveal(drawing, art, false)}
    <p class="cta-row"><a class="btn btn-primary" href="${art}&download=1">Download full-size art</a>
    <button class="btn" type="button" data-record>Download reveal video</button></p>
    <div class="note">Want it on the wall? <a href="/contact?topic=keepsake&order=${esc(order.id)}">Order a canvas or mug</a>. Your order reference is <b>${esc(order.id)}</b>.</div>`);
}

function reveal(before, after, watermark) {
  return `<div class="reveal${watermark ? " watermarked" : ""}" data-reveal>
      <img src="${after}" alt="Finished WonderDraw art" crossorigin="anonymous">
      <div class="reveal-before"><img src="${before}" alt="Original drawing" crossorigin="anonymous"></div>
      <input type="range" min="0" max="100" value="50" aria-label="Reveal slider">
    </div>
    <script src="/reveal.js" defer></script>`;
}

// ---------- Files ----------

async function media(url, env) {
  const [, , id, file] = url.pathname.split("/");
  if (!/^(drawing|art-\d+)$/.test(file || "")) return new Response("not found", { status: 404 });
  if (!(await verify(env, "media", id, url.searchParams.get("t")))) return new Response("forbidden", { status: 403 });
  const obj = await env.FILES.get(`orders/${id}/${file}`);
  if (!obj) return new Response("not found", { status: 404 });
  const headers = new Headers({ "Cache-Control": "private, max-age=3600" });
  obj.writeHttpMetadata(headers);
  if (url.searchParams.get("download")) headers.set("Content-Disposition", `attachment; filename="wonderdraw-${id}.png"`);
  return new Response(obj.body, { headers });
}

// ---------- Helpers ----------

async function loadOrder(env, id) {
  if (!/^[a-f0-9]{16}$/.test(id || "")) return null;
  return env.ORDERS.get(`order:${id}`, "json");
}

async function saveOrder(env, order) {
  order.updated = new Date().toISOString();
  await env.ORDERS.put(`order:${order.id}`, JSON.stringify(order));
}

// Email goes out through Resend. shopluckybears.com is the verified sending domain.
async function sendEmail(env, to, subject, text, html, replyTo) {
  if (!to) return { ok: false, error: "no recipient" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `WonderDraw <${env.FROM_EMAIL}>`,
        reply_to: replyTo || env.REPLY_TO,
        to: [to],
        subject,
        text,
        html: html || `<pre style="font-family:inherit;white-space:pre-wrap">${esc(text)}</pre>`,
      }),
    });
    const body = await res.text();
    if (!res.ok) console.error("email failed", res.status, body);
    else console.log("email sent", subject, body);
    return { ok: res.ok, status: res.status, body };
  } catch (err) {
    console.error("email failed", err.message);
    return { ok: false, error: err.message };
  }
}

// Simple, warm email layout. Table-free and image-light so Gmail delivers it.
export function emailHtml(paragraphs, button) {
  const ps = paragraphs.filter(Boolean).map((p) => `<p style="margin:0 0 16px">${p}</p>`).join("");
  const btn = button ? `<p style="margin:24px 0"><a href="${button.url}" style="background:#e4572e;color:#ffffff;padding:13px 24px;border-radius:10px;text-decoration:none;font-weight:bold;display:inline-block;border:2px solid #2b2a33">${esc(button.label)}</a></p><p style="font-size:13px;color:#5d5a68;margin:0 0 16px">Or paste this link: ${button.url}</p>` : "";
  return `<div style="background:#fbf7ef;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fffdf8;border:2px solid #2b2a33;border-radius:14px;padding:28px;font-family:Helvetica,Arial,sans-serif;font-size:16px;line-height:1.55;color:#2b2a33">
<p style="margin:0 0 20px;font-family:Georgia,serif;font-size:22px;font-weight:bold">WonderDraw</p>${ps}${btn}<p style="margin:0">Gus at WonderDraw</p></div>
<p style="max-width:560px;margin:14px auto 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#5d5a68;text-align:center">Luckey Bear Creations LLC · Minot, ND · shopluckybears.com · luckybeartap.com</p></div>`;
}

export async function sign(env, scope, id) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.LINK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${scope}:${id}`));
  return [...new Uint8Array(mac)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function verify(env, scope, id, token) {
  if (!id || !token) return false;
  return safeEqual(await sign(env, scope, id), token);
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomId(bytes = 8) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function firstName(name) {
  return String(name || "").trim().split(/\s+/)[0] || "";
}

function clean(value, max) {
  return String(value || "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, max);
}

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

function redirect(location, status = 303) {
  return new Response(null, { status, headers: { Location: location } });
}

// Pages the Worker draws itself (proof, final, admin, errors). Same look as the static site.
function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | WonderDraw</title><meta name="robots" content="noindex, nofollow"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Figtree:wght@400;600;700&family=Fraunces:opsz,wght,SOFT@9..144,600..700,50..100&display=swap">
<link rel="stylesheet" href="/styles.css"></head>
<body><header class="site-header"><div class="wrap"><a class="brand" href="/"><img src="/images/logo-256.webp" alt="" width="44" height="44"><span>WonderDraw<small>by Luckey Bear Creations</small></span></a></div></header>
<main id="main"><section class="section"><div class="narrow"><h1>${esc(title)}</h1>${body}</div></section></main>
<footer class="site-footer"><div class="wrap"><div class="foot-bottom" style="border:0;margin:0;padding:0"><p class="fine">&copy; Luckey Bear Creations LLC · <a href="/contact">Contact</a> · <a href="https://shopluckybears.com">shopluckybears.com</a> · <a href="https://luckybeartap.com">luckybeartap.com</a></p></div></div></footer>
<a class="gus-home-badge" href="https://www.shopluckybears.com/gus" title="Back to Gus' card"><img src="/home-badge.webp" alt="" width="36" height="36"><span>Gus' card</span></a></body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
