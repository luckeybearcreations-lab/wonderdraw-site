// Offline test of the WonderDraw Worker with fake KV, R2, Stripe, Resend and Replicate.
// Run: node test/run.mjs   (no network, no real money, no real email)
import worker, { goToCheckout, handleStripeEvent, sign, PORTAL_URL, runGiftCron, addMonths, GIFT_XMAS } from "../src/index.js";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";

const sent = [], stripeCalls = [], replicateCalls = [];
const kv = new Map(), r2 = new Map();
const env = {
  SITE_URL: "https://wonderdraw.shopluckybears.com", FROM_EMAIL: "orders@example.com", REPLY_TO: "hello@example.com",
  ADMIN_EMAIL: "admin@example.com", REPLICATE_MODEL: "x/y", LINK_SECRET: "test-secret",
  STRIPE_SECRET_KEY: "sk_test_fake", RESEND_API_KEY: "re_fake", REPLICATE_API_TOKEN: "r8_fake",
  ORDERS: {
    async get(k, t) { const v = kv.get(k); return v == null ? null : t === "json" ? JSON.parse(v) : v; },
    async put(k, v) { kv.set(k, v); },
    async list({ prefix }) { return { keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })) }; },
  },
  FILES: {
    async put(k, body, opts) { r2.set(k, { body: await new Response(body).arrayBuffer(), opts }); },
    async get(k) { const o = r2.get(k); return o && { body: o.body, writeHttpMetadata: (h) => h.set("content-type", o.opts?.httpMetadata?.contentType || "") }; },
  },
  ASSETS: {
    async fetch(req) {
      const p = new URL(req.url).pathname;
      const file = p === "/" ? "index.html" : p.slice(1) + (p.includes(".") ? "" : ".html");
      try { return new Response(await readFile(new URL(`../public/${file}`, import.meta.url))); }
      catch { return new Response("nf", { status: 404 }); }
    },
  },
};

const SESSIONS = {
  cs_paid_reveal: { id: "cs_paid_reveal", payment_status: "paid", status: "complete", mode: "payment", payment_link: "plink_1UQjJdK5pTjjyr2KFGhdcSj5", customer_details: { email: "mom@example.com", name: "Ann Lee" } },
  cs_free_bundle: { id: "cs_free_bundle", payment_status: "no_payment_required", status: "complete", mode: "payment", payment_link: "plink_1UQjJyK5pTjjyr2K3FfN76N4", customer_details: { email: "dad@example.com", name: "Bo" } },
  cs_unpaid: { id: "cs_unpaid", payment_status: "unpaid", status: "open", mode: "payment", payment_link: "plink_1UQjJdK5pTjjyr2KFGhdcSj5" },
  cs_other_site: { id: "cs_other_site", payment_status: "paid", status: "complete", mode: "payment", payment_link: "plink_SOMETHING_ELSE" },
};
globalThis.fetch = async (input, init = {}) => {
  const url = String(input.url || input);
  if (url.startsWith("https://api.stripe.com/v1/")) {
    const path = url.slice(26);
    stripeCalls.push({ path, method: init.method || "GET", body: init.body });
    if (path.startsWith("checkout/sessions/")) { const s = SESSIONS[path.split("/")[2]]; return Response.json(s || { error: {} }, { status: s ? 200 : 404 }); }
    if (path === "promotion_codes") return Response.json({ id: "promo_x" });
    if (path.startsWith("events/evt_")) return Response.json({ id: path.split("/")[1], type: "invoice.payment_failed", data: { object: { customer_email: "member@example.com", lines: { data: [{ price: { id: "price_1UQjJ1K5pTjjyr2Kwi9Qxa2c" } }] } } } });
    if (path.startsWith("customers/")) return Response.json({ email: "member@example.com" });
    return Response.json({}, { status: 404 });
  }
  if (url === "https://api.resend.com/emails") { sent.push(JSON.parse(init.body)); return Response.json({ id: "em_1" }); }
  if (url.startsWith("https://api.replicate.com/")) { replicateCalls.push(JSON.parse(init.body)); return Response.json({ id: "p1" }); }
  if (url === "https://replicate.delivery/out.png") return new Response("PNGDATA", { headers: { "content-type": "image/png" } });
  throw new Error("unexpected fetch " + url);
};

const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
const call = async (path, init) => { const r = await worker.fetch(new Request("https://wonderdraw.shopluckybears.com" + path, init), env, ctx); await Promise.all(waits.splice(0)); return r; };
let n = 0; const ok = (name) => console.log(`  ok ${++n} ${name}`);

// --- checkout links ---
const before = Date.parse("2026-12-20T12:00:00Z"), after = Date.parse("2027-01-02T12:00:00Z");
const loc = (u, t) => goToCheckout(new URL(u), t).headers.get("Location");
assert.equal(loc("https://x/go/club", before), "https://buy.stripe.com/14AdRa9UM0F3aXp95i1sQ15?prefilled_promo_code=CLUB6");
assert.equal(loc("https://x/go/club", after), "https://buy.stripe.com/14AdRa9UM0F3aXp95i1sQ15");
assert.equal(loc("https://x/go/club?code=fair6", after), "https://buy.stripe.com/14AdRa9UM0F3aXp95i1sQ15?prefilled_promo_code=FAIR6");
assert.equal(loc("https://x/go/club?code=HACK", after), "https://buy.stripe.com/14AdRa9UM0F3aXp95i1sQ15");
assert.equal(loc("https://x/go/spark", before), "https://buy.stripe.com/00w6oI8QI2Nb3uXgxK1sQ0q");
assert.equal(loc("https://x/go/nope", before), "/#packages");
ok("/go links and CLUB6/FAIR6 prefill (CLUB6 through Dec 31)");
let r = await call("/contact?topic=new-order&package=bundle");
assert.equal(r.headers.get("Location"), "https://buy.stripe.com/5kQ28sgjadrP3uX0yM1sQ0s");
ok("old package buttons go to checkout");

// --- static pages, headers, redirects ---
for (const p of ["/", "/club", "/gift", "/keepsakes", "/contact", "/guides", "/guides/photo-tips", "/terms", "/privacy-consent", "/thanks", "/fair"]) {
  r = await call(p); assert.equal(r.status, 200, p); assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
}
ok("all 11 public pages serve with security headers");
r = await call("/guides/old-guide-slug"); assert.equal(r.status, 301); assert.equal(r.headers.get("Location"), "/guides");
ok("unknown /guides/* redirects to /guides");
r = await worker.fetch(new Request("https://wonderdraw.net/club?x=1"), env, ctx);
assert.equal(r.status, 301); assert.equal(r.headers.get("Location"), "https://wonderdraw.shopluckybears.com/club?x=1");
ok("wonderdraw.net redirects to the main site");
r = await worker.fetch(new Request("http://wonderdraw.shopluckybears.com/club"), env, ctx); assert.equal(r.status, 308);
ok("http forced to https");

// --- session lookup ---
assert.equal((await call("/api/session?session_id=cs_unpaid")).status, 404);
assert.equal((await call("/api/session?session_id=cs_other_site")).status, 404);
assert.equal((await call("/api/session?session_id=../x")).status, 404);
let info = await (await call("/api/session?session_id=cs_paid_reveal")).json();
assert.deepEqual([info.ok, info.key, info.uploaded], [true, "reveal", false]);
info = await (await call("/api/session?session_id=cs_free_bundle")).json();
assert.equal(info.key, "bundle");
ok("session check: unpaid/other-site rejected, paid and $0 coupon accepted");

// --- gift then upload (gift recipient gets the proof) ---
r = await call("/api/gift", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session_id: "cs_paid_reveal", to: "grandma@example.com", from: "Ann", note: "For Mia's art" }) });
const gj = await r.json(); assert.equal(gj.ok, true, JSON.stringify(gj));
assert.equal(sent.at(-1).to[0], "grandma@example.com"); assert.match(sent.at(-1).text, /thanks\?session_id=cs_paid_reveal/);
ok("gift email goes to recipient with the upload link");
const upload = (fields) => { const fd = new FormData(); for (const [k, v] of Object.entries(fields)) fd.set(k, v); return call("/api/order", { method: "POST", body: fd }); };
const photo = new File([new Uint8Array([1, 2, 3])], "d.jpg", { type: "image/jpeg" });
r = await upload({ session_id: "cs_paid_reveal", photo, style: "watercolor", story: "A dog named Biscuit" });
assert.equal(r.status, 400); ok("upload without consent is refused");
r = await upload({ session_id: "cs_paid_reveal", photo, style: "watercolor", story: "A dog named Biscuit", consent: "yes" });
const { order: orderId } = await r.json(); assert.match(orderId, /^[a-f0-9]{16}$/);
let order = JSON.parse(kv.get(`order:${orderId}`));
assert.equal(order.email, "grandma@example.com"); assert.equal(order.buyer, "mom@example.com"); assert.equal(order.style, "watercolor");
assert.ok(r2.has(`orders/${orderId}/drawing`)); assert.equal(replicateCalls.length, 1);
assert.match(replicateCalls[0].input.prompt, /watercolor/); assert.match(replicateCalls[0].input.prompt, /Biscuit/);
assert.ok(sent.some((e) => e.to[0] === "mom@example.com" && /gift has its drawing/.test(e.subject)));
ok("upload stores drawing, starts art, routes proof to gift recipient, tells buyer");
assert.equal((await upload({ session_id: "cs_paid_reveal", photo, consent: "yes" })).status, 409);
ok("second upload for the same order refused");

// --- Replicate done -> Gus review -> approve -> customer proof -> approve -> final ---
const hookT = await sign(env, "hook", orderId);
assert.equal((await call(`/api/replicate?order=${orderId}&t=bad`, { method: "POST", body: "{}" })).status, 403);
r = await call(`/api/replicate?order=${orderId}&t=${hookT}`, { method: "POST", body: JSON.stringify({ status: "succeeded", output: ["https://replicate.delivery/out.png"] }) });
order = JSON.parse(kv.get(`order:${orderId}`)); assert.equal(order.status, "review"); assert.ok(r2.has(`orders/${orderId}/art-1`));
assert.equal(sent.at(-1).to[0], "admin@example.com"); assert.match(sent.at(-1).text, /All orders:/);
ok("finished art saved and Gus gets the review email");
r = await call(`/admin/review?order=${orderId}&t=${await sign(env, "admin-review", orderId)}`); assert.equal(r.status, 200);
r = await call(`/admin/orders?t=${await sign(env, "admin-list", "all")}`); assert.match(await r.text(), /Magic Reveal/);
assert.equal((await call(`/admin/orders?t=nope`)).status, 403);
ok("review page and signed order list work; unsigned list refused");
r = await call(`/admin/approve?order=${orderId}&t=${await sign(env, "admin-approve", orderId)}`); assert.equal(r.status, 200);
const proofMail = sent.at(-1); assert.equal(proofMail.to[0], "grandma@example.com"); assert.match(proofMail.html, /#e4572e/);
const proofUrl = proofMail.text.match(/https:\/\/\S+\/proof\/\S+/)[0].replace(env.SITE_URL, "");
r = await call(proofUrl); const proofHtml = await r.text(); assert.match(proofHtml, /reveal/); assert.match(proofHtml, /Ask for changes/);
ok("approve sends the customer a branded proof email and the proof page loads");
const fd = new FormData(); fd.set("action", "approve");
r = await call(proofUrl, { method: "POST", body: fd }); assert.equal(r.status, 303);
r = await call(r.headers.get("Location")); assert.match(await r.text(), /Download full-size art/);
r = await call(`/media/${orderId}/art-1?t=${await sign(env, "media", orderId)}&download=1`);
assert.equal(await r.text(), "PNGDATA"); assert.match(r.headers.get("Content-Disposition"), /attachment/);
assert.equal((await call(`/media/${orderId}/art-1?t=bad`)).status, 403);
ok("customer approves, final page and download work, bad media token refused");

// --- Club webhook flow ---
const clubEvt = { id: "evt_a", type: "checkout.session.completed", data: { object: { id: "cs_club1", payment_link: "plink_1UQjKHK5pTjjyr2K9yrToT17", customer: "cus_1", customer_details: { email: "member@example.com", name: "Cy Dee" } } } };
assert.equal(await handleStripeEvent(env, clubEvt), "club-welcome");
let mail = sent.at(-1); assert.equal(mail.subject, "Welcome to WonderDraw Club"); assert.match(mail.text, /MEMBER-[A-F0-9]{6}/); assert.ok(mail.text.includes(PORTAL_URL));
const promo = stripeCalls.find((c) => c.path === "promotion_codes"); assert.match(promo.body, /WD-MEMBER20/);
ok("Club welcome: upload link, 20% member code, manage-membership link");
assert.equal(await handleStripeEvent(env, { id: "evt_b", type: "checkout.session.completed", data: { object: { id: "cs_x", payment_link: "plink_1UQjJNK5pTjjyr2KnCmamdKW", customer_details: { email: "a@example.com" } } } }), "order-confirmation");
assert.equal(await handleStripeEvent(env, { id: "evt_c", type: "checkout.session.completed", data: { object: { payment_link: "plink_FLUIDPOUR" } } }), "ignored");
ok("one-time order backup email; other businesses' checkouts ignored");
const inv = { id: "in_1", billing_reason: "subscription_cycle", customer: "cus_1", customer_email: "member@example.com", customer_name: "Cy Dee", lines: { data: [{ period: { start: 1768500000 }, pricing: { price_details: { price: "price_1UQjJ1K5pTjjyr2Kwi9Qxa2c" } } }] } };
assert.equal(await handleStripeEvent(env, { id: "evt_d", type: "invoice.paid", data: { object: inv } }), "club-credit");
mail = sent.at(-1); assert.match(mail.subject, /January 2026/);
const credit = mail.text.match(/credit=([a-f0-9]{24})/)[1];
info = await (await call(`/api/session?credit=${credit}`)).json();
assert.deepEqual([info.ok, info.key, info.month], [true, "club", "January 2026"]);
r = await upload({ credit, photo, consent: "yes" }); assert.equal((await r.json()).ok, true);
assert.equal((await upload({ credit, photo, consent: "yes" })).status, 409);
assert.equal(await handleStripeEvent(env, { id: "evt_e", type: "invoice.paid", data: { object: { ...inv, billing_reason: "subscription_create" } } }), "ignored");
ok("old $12 Club credit: email, upload once, first invoice not double-credited");
const inv19 = { ...inv, id: "in_19", lines: { data: [{ period: { start: 1768500000 }, pricing: { price_details: { price: "price_1Ue8WnK5pTjjyr2KxkdIhQQw" } } }] } };
assert.equal(await handleStripeEvent(env, { id: "evt_d19", type: "invoice.paid", data: { object: inv19 } }), "club-credit");
mail = sent.at(-1); assert.match(mail.text, /up to 4 drawings/);
const credit19 = mail.text.match(/credit=([a-f0-9]{24})/)[1];
info = await (await call(`/api/session?credit=${credit19}`)).json();
assert.deepEqual([info.uploaded, info.total, info.left], [false, 4, 4]);
for (let i = 3; i >= 0; i--) { r = await upload({ credit: credit19, photo, consent: "yes" }); const d = await r.json(); assert.deepEqual([d.ok, d.left], [true, i]); }
assert.equal((await upload({ credit: credit19, photo, consent: "yes" })).status, 409);
info = await (await call(`/api/session?credit=${credit19}`)).json();
assert.deepEqual([info.uploaded, info.left], [true, 0]);
ok("$19 Club credit: 4 drawings a month, fifth refused");
const welcome19 = { id: "evt_a19", type: "checkout.session.completed", data: { object: { id: "cs_club19", payment_link: "plink_1Ue8WuK5pTjjyr2Kai9YsjIC", customer: "cus_19", customer_details: { email: "new@example.com", name: "Bo" } } } };
assert.equal(await handleStripeEvent(env, welcome19), "club-welcome"); assert.match(sent.at(-1).text, /up to 4 drawings/);
assert.equal(await handleStripeEvent(env, { id: "evt_f19", type: "customer.subscription.deleted", data: { object: { customer: "cus_1", items: { data: [{ price: { id: "price_1Ue8WnK5pTjjyr2KxkdIhQQw", product: "prod_VfTTam6CGhudsU" } }] } } } }), "club-goodbye");
ok("$19 Club welcome and cancel recognised");
assert.equal(await handleStripeEvent(env, { id: "evt_f", type: "customer.subscription.deleted", data: { object: { customer: "cus_1", items: { data: [{ price: { id: "price_1UQjJ1K5pTjjyr2Kwi9Qxa2c" } }] } } } }), "club-goodbye");
ok("cancel sends goodbye email");

// --- webhook endpoint: verify by re-fetching, idempotent ---
const before2 = sent.length;
r = await call("/api/stripe-webhook", { method: "POST", body: JSON.stringify({ id: "evt_live1", type: "invoice.payment_failed", data: { object: { customer_email: "attacker-controlled@example.com" } } }) });
assert.equal(r.status, 200); assert.equal(sent.at(-1).to[0], "member@example.com"); assert.ok(sent.at(-1).text.includes(PORTAL_URL));
r = await call("/api/stripe-webhook", { method: "POST", body: JSON.stringify({ id: "evt_live1" }) });
assert.match(await r.text(), /duplicate/); assert.equal(sent.length, before2 + 1);
assert.equal((await call("/api/stripe-webhook", { method: "POST", body: "{\"id\":\"nope\"}" })).status, 400);
ok("webhook trusts Stripe's copy of the event, ignores repeats, rejects junk");

// --- Gift the Club ---
const giftForm = (o) => call("/api/club-gift", { method: "POST", body: JSON.stringify(o), headers: { "content-type": "application/json", "cf-connecting-ip": "9.9.9.9" } });
assert.equal((await giftForm({ plan: 5, to: "kid@example.com", toName: "Mia", from: "Grandma" })).status, 400);
assert.equal((await giftForm({ plan: 3, to: "not-an-email", toName: "Mia", from: "Grandma" })).status, 400);
let g = await (await giftForm({ plan: 3, to: "Fam@Example.com", toName: "Mia", from: "Grandma Jo", note: "Love you!", start: "now" })).json();
assert.equal(g.ok, true); assert.match(g.url, /^https:\/\/buy\.stripe\.com\/9B68wQ3wo73rc1t6Xa1sQ16\?client_reference_id=[a-f0-9]{24}$/);
const ref1 = g.url.split("=")[1];
ok("gift form validates and hands off to the 3-month Stripe link");
const giftSession = (id, ref, link = "plink_1Ue8XEK5pTjjyr2K5Eos8HwR", status = "paid") => ({ id: `evt_${id}`, type: "checkout.session.completed", data: { object: { id, payment_link: link, payment_status: status, client_reference_id: ref, customer_details: { email: "grandma@example.com", name: "Jo Smith" } } } });
let mark = sent.length;
assert.equal(await handleStripeEvent(env, giftSession("cs_gift1", ref1)), "club-gift");
let mails = sent.slice(mark);
assert.equal(mails.length, 3);
assert.equal(mails[0].to[0], "fam@example.com"); assert.match(mails[0].subject, /Grandma Jo gave you WonderDraw Club/);
assert.ok(mails[0].text.includes("Love you!")); assert.match(mails[0].text, /MEMBER-/);
assert.equal(mails[1].to[0], "grandma@example.com"); assert.match(mails[1].text, /today/);
assert.equal(mails[2].to[0], "admin@example.com");
const giftCredit = mails[0].text.match(/credit=([a-f0-9]{24})/)[1];
info = await (await call(`/api/session?credit=${giftCredit}`)).json();
assert.deepEqual([info.ok, info.key, info.total], [true, "club", 4]);
assert.match(mails[0].text, /up to 4 of your kid's drawings/);
assert.equal(await handleStripeEvent(env, giftSession("cs_gift1", ref1)), "gift-duplicate");
ok("paid gift: recipient gets month 1 + member code, buyer and Gus get confirmations, no repeats");
const g1 = JSON.parse(kv.get("clubgift:cs_gift1"));
mark = sent.length;
assert.equal(await runGiftCron(env, Date.parse(g1.startAt) + 3600e3), 0);
assert.equal(await runGiftCron(env, Date.parse(addMonths(g1.startAt, 1)) + 60e3), 1);
assert.match(sent.at(-1).subject, /\(2 of 3\)/);
assert.equal(await runGiftCron(env, Date.parse(addMonths(g1.startAt, 2)) + 60e3), 1);
assert.match(sent.at(-1).text, /last month of the gift/);
assert.equal(await runGiftCron(env, Date.parse(addMonths(g1.startAt, 5)) + 60e3), 0);
assert.equal(JSON.parse(kv.get("clubgift:cs_gift1")).done, true);
ok("daily cron sends months 2 and 3 on time, then stops");
g = await (await giftForm({ plan: 12, to: "kids@example.com", toName: "Leo", from: "Uncle Sam", start: "xmas" })).json();
mark = sent.length;
assert.equal(await handleStripeEvent(env, giftSession("cs_gift2", g.url.split("=")[1], "plink_1Ue8XGK5pTjjyr2KfgtrYbpK")), "club-gift");
assert.ok(!sent.slice(mark).some((m) => m.to[0] === "kids@example.com")); assert.match(sent.slice(mark)[0].text, /Christmas morning/);
assert.equal(await runGiftCron(env, GIFT_XMAS - 60e3), 0);
assert.equal(await runGiftCron(env, GIFT_XMAS + 60e3), 1);
assert.equal(sent.at(-1).to[0], "kids@example.com");
assert.equal(JSON.parse(kv.get("clubgift:cs_gift2")).nextAt, "2027-01-25T14:00:00.000Z");
ok("Christmas-morning gift waits until Dec 25, 12 months from there");
assert.equal(await handleStripeEvent(env, giftSession("cs_gift3", "ffffffffffffffffffffffff")), "gift-missing-details");
assert.equal(sent.at(-1).to[0], "admin@example.com");
assert.equal(await handleStripeEvent(env, giftSession("cs_gift4", ref1, "plink_1Ue8XFK5pTjjyr2KDHB3vsty", "unpaid")), "gift-awaiting-payment");
assert.equal(addMonths("2027-01-31T14:00:00.000Z", 1), "2027-02-28T14:00:00.000Z");
ok("gift edge cases: missing details alert Gus, unpaid waits, month-end dates");

// --- contact form ---
const cf = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return call("/api/contact", { method: "POST", body: f, headers: { "cf-connecting-ip": "1.2.3.4" } }); };
const nBefore = sent.length;
r = await cf({ name: "Jo", email: "jo@example.com", topic: "question", message: "Hi", website: "spam" }); assert.equal(sent.length, nBefore);
r = await cf({ name: "Jo", email: "jo@example.com", topic: "question", message: "Hi there" });
assert.match(await r.text(), /Thanks, we got your note/); assert.equal(sent.at(-1).to[0], "admin@example.com"); assert.equal(sent.at(-1).reply_to, "jo@example.com");
for (let i = 0; i < 4; i++) await cf({ name: "Jo", email: "jo@example.com", message: "x" });
assert.equal((await cf({ name: "Jo", email: "jo@example.com", message: "x" })).status, 429);
ok("contact form: honeypot, emails Gus with reply-to, rate limit");

// --- tap-answer cards (Nov 23): no dropdowns, keepsake choice reaches Gus ---
const page = (f) => readFile(new URL(`../public/${f}`, import.meta.url), "utf8");
const contactHtml = await page("contact.html");
assert.ok(!/<select/.test(contactHtml), "contact page has no dropdown");
assert.equal((contactHtml.match(/name="topic"/g) || []).length, 7);
assert.match(await page("keepsakes.html"), /id="keep-pick"[\s\S]*value="mug"/);
assert.match(await page("index.html"), /id="pkg-picker"[\s\S]*data-step="want"/);
r = await worker.fetch(new Request("https://wonderdraw.shopluckybears.com/api/contact", { method: "POST", body: (() => { const f = new FormData(); for (const [k, v] of Object.entries({ name: "Al", email: "al@example.com", topic: "keepsake", item: "mug", message: "Mug please" })) f.set(k, v); return f; })(), headers: { "cf-connecting-ip": "9.9.9.9" } }), env, { waitUntil() {} });
assert.match(sent.at(-1).text, /Keepsake: mug/);
r = await worker.fetch(new Request("https://wonderdraw.shopluckybears.com/api/contact", { method: "POST", body: (() => { const f = new FormData(); for (const [k, v] of Object.entries({ name: "Al", email: "al@example.com", topic: "club", item: "<b>x", message: "Hi" })) f.set(k, v); return f; })(), headers: { "cf-connecting-ip": "9.9.9.8" } }), env, { waitUntil() {} });
assert.ok(!/Keepsake:/.test(sent.at(-1).text));
ok("tap cards: contact topics and keepsakes are tap choices, keepsake pick is in Gus's email, junk ignored");

console.log(`\nAll ${n} checks passed.`);
