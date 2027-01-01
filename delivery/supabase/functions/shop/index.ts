// Gives the file to people who paid, and to nobody else. A payment with one of
// Stripe's public test cards gets a stand-in file, never the product.
//
//   GET  /shop/thanks?session_id=...  Stripe sends the customer here after paying.
//   GET  /shop/download               The button on the thank-you page.
//   POST /shop/webhook                Stripe reports payments and refunds.
//   GET  /shop/health                 Is everything set up? For the daily check.
//
// Every download asks Stripe again whether the order is paid, so a customer gets
// the file even if a webhook is late, and a refund closes the download.
//
// Deploy with verify_jwt = false. Secrets: STRIPE_WEBHOOK_SECRET and
// STRIPE_SECRET_KEY, a restricted key that can only read Checkout Sessions,
// Payment Intents, and Charges and Refunds.
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import Stripe from "npm:stripe@23.4.0";

const PRODUCT = "credits-kit"; // metadata.product_key of our Payment Link
const BUCKET = "products";
const FILE = "credits-kit-1.0.0.zip";
const TEST_FILE = "credits-kit-test-order.zip"; // from delivery/test-order
const COOKIE = "shop_order";
const COOKIE_DAYS = 30;
const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "charge.refunded"];

const site = Deno.env.get("SHOP_SITE_URL") ?? "https://creditskit.wordpress.com";
const THANK_YOU = `${site}/thank-you/`;
const HELP = `${site}/contact/#download`;

type State = "paid" | "refunded" | "disputed" | "unpaid" | "unknown";
interface Order {
  state: State;
  session?: Stripe.Checkout.Session;
}

function secret(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing Edge Function secret: ${name}`);
  return value;
}

function supabaseKey(): string {
  const named = Deno.env.get("SUPABASE_SECRET_KEYS");
  return (named && JSON.parse(named).default) || secret("SUPABASE_SERVICE_ROLE_KEY");
}

const database = createClient(secret("SUPABASE_URL"), supabaseKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

let cachedStripe: Stripe | undefined;
function stripe(): Stripe {
  // STRIPE_API_BASE exists for the offline tests only.
  const testServer = Deno.env.get("STRIPE_API_BASE");
  const address = testServer ? new URL(testServer) : undefined;
  cachedStripe ??= new Stripe(secret("STRIPE_SECRET_KEY"), {
    httpClient: Stripe.createFetchHttpClient(),
    ...(address && { protocol: address.protocol.replace(":", "") as "http" | "https", host: address.hostname, port: address.port }),
  });
  return cachedStripe;
}

/** Asks Stripe what is true right now. The game in the same Stripe account counts as "unknown". */
async function lookUp(sessionId: string | null | undefined): Promise<Order> {
  if (!sessionId || !/^cs_(test|live)_[A-Za-z0-9]{8,200}$/.test(sessionId)) return { state: "unknown" };

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["payment_intent.latest_charge"] });
  } catch (error) {
    if ((error as { code?: string }).code === "resource_missing") return { state: "unknown" };
    throw error;
  }
  if (session.metadata?.product_key !== PRODUCT) return { state: "unknown" };
  if (session.payment_status === "unpaid") return { state: "unpaid" };

  const charge = chargeOf(session);
  return { state: charge?.refunded ? "refunded" : charge?.disputed ? "disputed" : "paid", session };
}

function chargeOf(session: Stripe.Checkout.Session): Stripe.Charge | null {
  const intent = session.payment_intent as Stripe.PaymentIntent | null;
  return (intent?.latest_charge as Stripe.Charge | null | undefined) ?? null;
}

/** One row per checkout. Writing the same order again only refreshes its status. */
async function record({ state, session }: Order): Promise<void> {
  if (!session) return;
  const { error } = await database.from("shop_orders").upsert({
    session_id: session.id,
    product: PRODUCT,
    status: state,
    amount: session.amount_total,
    currency: session.currency,
    livemode: session.livemode,
    payment_intent: (session.payment_intent as Stripe.PaymentIntent | null)?.id ?? null,
    paid_at: new Date((chargeOf(session)?.created ?? session.created) * 1000).toISOString(),
  });
  if (error) throw new Error(`Could not store order ${session.id}: ${error.message}`);
}

/** Bookkeeping must never stand between a customer and the file they paid for. */
async function quietly(work: Promise<void>): Promise<void> {
  try {
    await work;
  } catch (error) {
    console.error(error);
  }
}

function redirect(to: string, headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store", ...headers } });
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function thanks(url: URL): Promise<Response> {
  const order = await lookUp(url.searchParams.get("session_id"));
  if (order.state !== "paid") return redirect(HELP);
  await quietly(record(order));
  const cookie = [
    `${COOKIE}=${order.session!.id}`,
    `Max-Age=${COOKIE_DAYS * 86400}`,
    "Path=/functions/v1/shop",
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ];
  return redirect(THANK_YOU, { "Set-Cookie": cookie.join("; ") });
}

async function download(req: Request): Promise<Response> {
  const cookie = req.headers.get("Cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  const order = await lookUp(cookie?.[1]);
  if (order.state !== "paid") return redirect(HELP);

  const name = order.session!.livemode ? FILE : TEST_FILE;
  const { data: file, error } = await database.storage.from(BUCKET).download(name);
  if (error) throw new Error(`Could not read ${name}: ${error.message}`);
  await quietly(record(order).then(async () => {
    const { error } = await database.from("shop_downloads").insert({ session_id: order.session!.id });
    if (error) throw new Error(`Could not store the download: ${error.message}`);
  }));
  return new Response(file.stream(), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(file.size),
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** Finds the checkout behind an event. Works with Stripe's "Snapshot" and "Thin" payloads. */
async function sessionIdOf(event: { object: string; type: string; [key: string]: any }): Promise<string | undefined> {
  const thin = event.object === "v2.core.event";
  const objectId: string | undefined = thin ? event.related_object?.id : event.data?.object?.id;
  if (!objectId || !event.type.endsWith("charge.refunded")) return objectId;

  const charge = await stripe().charges.retrieve(objectId);
  if (!charge.payment_intent) return undefined;
  const sessions = await stripe().checkout.sessions.list({ payment_intent: String(charge.payment_intent), limit: 1 });
  return sessions.data[0]?.id;
}

async function webhook(req: Request): Promise<Response> {
  const body = await req.text();
  const signature = req.headers.get("stripe-signature");
  if (!signature) return json({ error: "missing_signature" }, 400);
  try {
    await stripe().webhooks.signature!.verifyHeaderAsync(
      body, signature, secret("STRIPE_WEBHOOK_SECRET"), 300, Stripe.createSubtleCryptoProvider(),
    );
  } catch (error) {
    if (error instanceof Stripe.errors.StripeSignatureVerificationError) return json({ error: "invalid_signature" }, 400);
    throw error;
  }

  const event = JSON.parse(body);
  if (!EVENTS.includes(String(event.type).replace(/^v1\./, ""))) return json({ outcome: "ignored" });
  const order = await lookUp(await sessionIdOf(event));
  await record(order);
  return json({ outcome: order.session ? order.state : "ignored" });
}

/** Logs the details and returns a short reason that is safe to show to anybody. */
function reason(error: unknown): string {
  console.error(error);
  const { code, type, message = "unknown" } = error as { code?: string; type?: string; message?: string };
  const permission = message.match(/rak_\w+/)?.[0]; // Stripe names what a restricted key lacks.
  return permission ? `key needs ${permission}` : code ?? type ?? message;
}

async function health(): Promise<Response> {
  const check = async (work: () => Promise<string>) => {
    try {
      return await work();
    } catch (error) {
      return `error: ${reason(error)}`;
    }
  };
  const size = (name: string) => check(async () => {
    const { data, error } = await database.storage.from(BUCKET).info(name);
    if (error) throw error;
    return `${data.size} bytes`;
  });
  const [stripeKey, file, testFile, orders] = await Promise.all([
    check(async () => {
      // One call for each permission the shop uses, so a missing one shows before a customer pays.
      const calls = await Promise.allSettled([
        stripe().checkout.sessions.list({ limit: 1 }),
        stripe().paymentIntents.list({ limit: 1 }),
        stripe().charges.list({ limit: 1 }),
      ]);
      const problems = calls.flatMap((call) => call.status === "rejected" ? [reason(call.reason)] : []);
      if (problems.length) return `error: ${[...new Set(problems)].join(", ")}`;
      return secret("STRIPE_SECRET_KEY").includes("_live_") ? "live" : "test";
    }),
    size(FILE),
    size(TEST_FILE),
    check(async () => {
      const { count, error } = await database.from("shop_orders").select("*", { count: "exact", head: true });
      if (error) throw new Error(error.message);
      return `${count} orders`;
    }),
  ]);
  const report = {
    stripe: stripeKey,
    webhook_secret: Deno.env.get("STRIPE_WEBHOOK_SECRET") ? "set" : "error: missing",
    file,
    test_file: testFile,
    database: orders,
  };
  const ok = !Object.values(report).some((value) => value.startsWith("error"));
  return json({ ok, ...report }, ok ? 200 : 500);
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname.split("/").pop()}`;
  try {
    if (route === "GET thanks") return await thanks(url);
    if (route === "GET download") return await download(req);
    if (route === "POST webhook") return await webhook(req);
    if (route === "GET health") return await health();
    return json({ error: "not_found" }, 404);
  } catch (error) {
    // Stripe sends the event again after a 500. Customers can simply try again.
    console.error(route, error);
    if (req.method === "POST") return json({ error: "try_again" }, 500);
    return new Response(
      "We could not check your order just now. Your payment is safe.\nPlease reload this page in a minute.",
      { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" } },
    );
  }
});
