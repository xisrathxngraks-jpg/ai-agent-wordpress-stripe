// Tests for the delivery. They use the local Supabase stack and a fake Stripe, so
// they need no keys and touch no real account.
//
//   supabase start
//   supabase functions serve --env-file tests/offline.env   (second terminal)
//   node --test tests/shop.test.mjs                         (third terminal)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import http from "node:http";
import { after, before, beforeEach, test } from "node:test";

const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
const API = local.API_URL;
assert.match(new URL(API).hostname, /^(127\.0\.0\.1|localhost)$/, "These tests only run against a local stack.");

const SHOP = `${API}/functions/v1/shop`;
const SITE = "http://localhost:8080";
const HELP = `${SITE}/contact/#download`;
const FILE = "credits-kit-1.0.0.zip";
const TEST_FILE = "credits-kit-test-order.zip";
const files = { [FILE]: randomBytes(80_073), [TEST_FILE]: randomBytes(511) };
const newId = (prefix) => `${prefix}_${randomBytes(12).toString("hex")}`;

// ---- Fake Stripe: only the calls the shop makes -------------------------------

const stripe = { sessions: new Map(), charges: new Map(), calls: [], down: false, lacks: [] };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://fake");
  const reply = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  stripe.calls.push(`${req.method} ${url.pathname}`);
  if (stripe.down) return reply(500, { error: { message: "Stripe is down", type: "api_error" } });
  const lacks = stripe.lacks.find(([path]) => url.pathname.startsWith(path));
  if (lacks) {
    const message = `The provided key 'rk_test_*****line' does not have the required permissions for this endpoint on account 'acct_offline'. Having the '${lacks[1]}' permission would allow this request to continue.`;
    return reply(403, { error: { message, type: "invalid_request_error" } });
  }
  const missing = () => reply(404, { error: { code: "resource_missing", message: "No such object", type: "invalid_request_error" } });
  const [, , , last] = url.pathname.match(/^\/v1\/(checkout\/)?(sessions|charges)(?:\/(\w+))?$/) ?? [];
  if (url.pathname.startsWith("/v1/charges/")) {
    const charge = stripe.charges.get(last);
    return charge ? reply(200, charge) : missing();
  }
  if (last) {
    const session = stripe.sessions.get(last);
    if (!session) return missing();
    const charge = stripe.charges.get(session.charge);
    const expanded = url.searchParams.get("expand[0]") === "payment_intent.latest_charge" && session.payment_intent;
    return reply(200, expanded ? { ...session, payment_intent: { id: session.payment_intent, latest_charge: charge } } : session);
  }
  const intent = url.searchParams.get("payment_intent");
  const data = [...stripe.sessions.values()].filter((session) => !intent || session.payment_intent === intent);
  reply(200, { object: "list", data: data.slice(0, 1), has_more: false });
});

/** A finished or unfinished checkout, as Stripe would store it. */
function checkout({ paid = true, live = true, metadata = { product_key: "credits-kit" } } = {}) {
  const session = {
    id: `cs_${live ? "live" : "test"}_${randomBytes(20).toString("hex")}`, object: "checkout.session", metadata, livemode: live,
    amount_total: 2900, currency: "usd", created: Math.floor(Date.now() / 1000),
    payment_status: paid ? "paid" : "unpaid", payment_intent: paid ? newId("pi") : null, charge: paid ? newId("ch") : null,
  };
  if (paid) {
    stripe.charges.set(session.charge, {
      id: session.charge, object: "charge", payment_intent: session.payment_intent,
      created: session.created, refunded: false, disputed: false,
    });
  }
  stripe.sessions.set(session.id, session);
  return session;
}

/** Sends an event to the webhook, in either of Stripe's two payload styles. */
function sendEvent(type, object, { thin = false, secret = "whsec_offline_tests", id = newId("evt") } = {}) {
  const body = JSON.stringify(thin
    ? { id, object: "v2.core.event", type: `v1.${type}`, livemode: false, related_object: { id: object.id, type: object.object } }
    : { id, object: "event", type, livemode: false, data: { object } });
  const time = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", secret).update(`${time}.${body}`).digest("hex");
  return fetch(`${SHOP}/webhook`, { method: "POST", body, headers: { "stripe-signature": `t=${time},v1=${signature}` } });
}

// ---- Helpers ------------------------------------------------------------------

const visit = (path, cookie) => fetch(`${SHOP}/${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
const cookieOf = (response) => response.headers.get("set-cookie")?.split(";")[0];
const asOwner = async (path, options = {}) => {
  const response = await fetch(`${API}/rest/v1/${path}`, { ...options, headers: { apikey: local.SECRET_KEY, prefer: "count=exact" } });
  return response.json();
};
const ordersOf = (session) => asOwner(`shop_orders?session_id=eq.${session.id}`);
const downloadsOf = (session) => asOwner(`shop_downloads?session_id=eq.${session.id}`);

/** Follows the customer from Stripe to the button on the thank-you page. */
async function buyAndDownload(session) {
  const cookie = cookieOf(await visit(`thanks?session_id=${session.id}`));
  return { cookie, response: await visit("download", cookie) };
}
function assertSentToHelp(response) {
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), HELP);
}

before(async () => {
  await new Promise((ready) => server.listen(12112, "0.0.0.0", ready));
  for (const [name, body] of Object.entries(files)) {
    const upload = await fetch(`${API}/storage/v1/object/products/${name}`, {
      method: "POST", body,
      headers: { apikey: local.SECRET_KEY, authorization: `Bearer ${local.SECRET_KEY}`, "content-type": "application/zip", "x-upsert": "true" },
    });
    assert.equal(upload.status, 200, await upload.text());
  }
});
beforeEach(() => { stripe.down = false; stripe.calls.length = 0; stripe.lacks = []; });
after(() => { server.closeAllConnections(); server.close(); });

// ---- Tests --------------------------------------------------------------------

test("someone who paid gets the exact file", async () => {
  const session = checkout();
  const thanks = await visit(`thanks?session_id=${session.id}`);
  assert.equal(thanks.status, 303);
  assert.equal(thanks.headers.get("location"), `${SITE}/thank-you/`);
  for (const rule of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/functions/v1/shop"]) {
    assert.ok(thanks.headers.get("set-cookie").includes(rule), `cookie has ${rule}`);
  }

  const download = await visit("download", cookieOf(thanks));
  assert.equal(download.status, 200);
  assert.equal(download.headers.get("content-type"), "application/zip");
  assert.equal(download.headers.get("content-disposition"), `attachment; filename="${FILE}"`);
  assert.equal(download.headers.get("cache-control"), "no-store");
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(files[FILE]));

  const [order, ...more] = await ordersOf(session);
  assert.equal(more.length, 0);
  assert.deepEqual([order.status, order.amount, order.currency, order.livemode], ["paid", 2900, "usd", true]);
  assert.equal((await downloadsOf(session)).length, 1);
});

test("a payment with a test card gets the stand-in file, never the product", async () => {
  const session = checkout({ live: false });
  const { response } = await buyAndDownload(session);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-disposition"), `attachment; filename="${TEST_FILE}"`);
  assert.ok(Buffer.from(await response.arrayBuffer()).equals(files[TEST_FILE]));
  const [order] = await ordersOf(session);
  assert.deepEqual([order.status, order.livemode], ["paid", false]);
});

test("an unfinished or failed payment gets nothing", async () => {
  const session = checkout({ paid: false });
  const thanks = await visit(`thanks?session_id=${session.id}`);
  assertSentToHelp(thanks);
  assert.equal(thanks.headers.get("set-cookie"), null);
  assertSentToHelp(await visit("download", `shop_order=${session.id}`));
  assert.deepEqual(await ordersOf(session), []);
});

test("people who did not pay get nothing", async () => {
  assertSentToHelp(await visit("download"));
  assertSentToHelp(await visit("thanks"));
  assertSentToHelp(await visit("download", "other=1; shop_orders=cs_test_1234567890"));
  assert.deepEqual(stripe.calls, [], "nothing to ask Stripe");
  assertSentToHelp(await visit(`thanks?session_id=cs_test_${"a".repeat(40)}`));
  assertSentToHelp(await visit("download", `shop_order=cs_test_${"a".repeat(40)}`));
});

test("a malformed order number never reaches Stripe", async () => {
  for (const id of ["../../v1/charges", "cs_test_1/line_items", "cs_test_ab?x=1", "sub_12345678901", "cs_test_" + "a".repeat(500)]) {
    assertSentToHelp(await visit(`thanks?session_id=${encodeURIComponent(id)}`));
    assertSentToHelp(await visit("download", `shop_order=${encodeURIComponent(id)}`));
  }
  assert.deepEqual(stripe.calls, []);
});

test("a purchase in the game does not open this download", async () => {
  const session = checkout({ metadata: { pack_id: "gold_100", user_id: "42" } });
  assertSentToHelp(await visit(`thanks?session_id=${session.id}`));
  assert.deepEqual(await ordersOf(session), []);
});

for (const thin of [false, true]) {
  const style = thin ? "thin" : "snapshot";

  test(`the webhook stores an order once, however often Stripe repeats it (${style})`, async () => {
    const session = checkout();
    const id = newId("evt");
    const replies = await Promise.all(Array.from({ length: 12 }, () => sendEvent("checkout.session.completed", session, { thin, id })));
    assert.deepEqual([...new Set(replies.map((reply) => reply.status))], [200]);
    await sendEvent("checkout.session.async_payment_succeeded", session, { thin });
    await visit(`thanks?session_id=${session.id}`);
    assert.equal((await ordersOf(session)).length, 1);
  });

  test(`a refund closes the download and is stored (${style})`, async () => {
    const session = checkout();
    const { cookie, response } = await buyAndDownload(session);
    assert.equal(response.status, 200);
    const charge = stripe.charges.get(session.charge);
    charge.refunded = true;
    assertSentToHelp(await visit("download", cookie));
    assert.deepEqual(await (await sendEvent("charge.refunded", charge, { thin })).json(), { outcome: "refunded" });
    assert.equal((await ordersOf(session))[0].status, "refunded");
  });

  test(`events of the game are ignored (${style})`, async () => {
    const session = checkout({ metadata: { pack_id: "gold_100", user_id: "42" } });
    const reply = await sendEvent("checkout.session.completed", session, { thin });
    assert.deepEqual([reply.status, await reply.json()], [200, { outcome: "ignored" }]);
    const refund = await sendEvent("charge.refunded", stripe.charges.get(session.charge), { thin });
    assert.deepEqual([refund.status, await refund.json()], [200, { outcome: "ignored" }]);
    assert.deepEqual(await ordersOf(session), []);
  });
}

test("a disputed payment closes the download", async () => {
  const session = checkout();
  const { cookie } = await buyAndDownload(session);
  stripe.charges.get(session.charge).disputed = true;
  assertSentToHelp(await visit("download", cookie));
});

test("an unpaid checkout is not stored as an order", async () => {
  const session = checkout({ paid: false });
  const reply = await sendEvent("checkout.session.completed", session);
  assert.deepEqual([reply.status, await reply.json()], [200, { outcome: "ignored" }]);
  assert.deepEqual(await ordersOf(session), []);
});

test("the webhook refuses anything Stripe did not sign", async () => {
  const session = checkout();
  assert.equal((await sendEvent("checkout.session.completed", session, { secret: "whsec_wrong" })).status, 400);
  assert.equal((await fetch(`${SHOP}/webhook`, { method: "POST", body: "{}" })).status, 400);
  assert.deepEqual(await ordersOf(session), []);
});

test("while Stripe is down, customers are told to retry and events are sent again", async () => {
  const session = checkout();
  stripe.down = true;
  const thanks = await visit(`thanks?session_id=${session.id}`);
  assert.equal(thanks.status, 503);
  assert.match(await thanks.text(), /Your payment is safe/);
  assert.equal((await sendEvent("checkout.session.completed", session)).status, 500);
  stripe.down = false;
  assert.equal((await sendEvent("checkout.session.completed", session)).status, 200);
  assert.equal((await buyAndDownload(session)).response.status, 200);
});

test("the file and the orders cannot be read around the shop", async () => {
  const headers = { apikey: local.PUBLISHABLE_KEY };
  for (const path of Object.keys(files).flatMap((name) => ["object/public", "object", "object/authenticated"].map((way) => `${way}/products/${name}`))) {
    const response = await fetch(`${API}/storage/v1/${path}`, { headers });
    assert.notEqual(response.status, 200, path);
  }
  for (const table of ["shop_orders", "shop_downloads"]) {
    const response = await fetch(`${API}/rest/v1/${table}?select=*`, { headers });
    assert.ok([401, 403, 404].includes(response.status), `${table} answered ${response.status}`);
  }
});

test("the health check names what is wrong and shows no secret", async () => {
  const good = await visit("health");
  assert.equal(good.status, 200);
  const report = await good.json();
  assert.deepEqual(report, { ok: true, stripe: "test", webhook_secret: "set", file: "80073 bytes", test_file: "511 bytes", database: report.database });
  assert.match(report.database, /^\d+ orders$/);
  stripe.down = true;
  const bad = await visit("health");
  const text = await bad.text();
  assert.equal(bad.status, 500);
  assert.match(JSON.parse(text).stripe, /^error/);
  assert.doesNotMatch(text, /offline/);
});

test("the health check names every permission the key lacks", async () => {
  stripe.lacks = [["/v1/payment_intents", "rak_payment_intent_read"], ["/v1/charges", "rak_charge_read"]];
  const response = await visit("health");
  const text = await response.text();
  assert.equal(response.status, 500);
  assert.equal(JSON.parse(text).stripe, "error: key needs rak_payment_intent_read, key needs rak_charge_read");
  assert.doesNotMatch(text, /rk_test|acct_/);
});

test("other addresses and methods answer 404", async () => {
  assert.equal((await visit("")).status, 404);
  assert.equal((await visit("webhook")).status, 404);
  assert.equal((await fetch(`${SHOP}/download`, { method: "POST" })).status, 404);
});
