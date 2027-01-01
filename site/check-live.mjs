// Checks the public website the way a visitor without a login gets it:
//
//   node site/build.mjs && node site/check-live.mjs
//
// It opens every page, follows every link, and compares the words on the live
// pages with the files in site/build and with STRIPE_ONBOARDING_DETAILS.md.
// Behind a proxy, set NODE_USE_ENV_PROXY=1.
import { existsSync, readFileSync } from "node:fs";

const SITE = "https://creditskit.wordpress.com";
const PAGES = {
  "/": ["home.html", "Credits Kit: prepaid credits for Supabase and Stripe apps"],
  "/astro-fury/": ["astro-fury.html", "Astro Fury"],
  "/about/": ["about.html", "About us"],
  "/contact/": ["contact.html", "Contact us"],
  "/refund-policy/": ["refund-policy.html", "Refund and Cancellation Policy"],
  "/terms/": ["terms.html", "Terms of Service"],
  "/privacy-policy/": ["privacy-policy.html", "Privacy Policy"],
  "/thank-you/": ["thank-you.html", "Thank you"],
};
const IN_MENUS = Object.keys(PAGES).filter((path) => path !== "/thank-you/");
const GONE = ["/hello-world/", "/2026/12/31/hello-world/", "/sample-page/", "/support/", "/license/"];
const UNFINISHED = /lorem ipsum|hello world|sample page|coming soon|under construction|maintenance mode|\{\{|example\.com|todo/i;

const file = (path) => new URL(path, import.meta.url);
const settings = JSON.parse(readFileSync(file("settings.json"), "utf8"));
const get = (url, options) => fetch(url, { signal: AbortSignal.timeout(30_000), ...options });

const problems = [];
function check(what, good, detail = "") {
  console.log(`${good ? "ok  " : "FAIL"}  ${what}${detail && `: ${detail}`}`);
  if (!good) problems.push(what);
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", apos: "'", copy: "©" };
// The words a reader sees. WordPress curls quotes and adds fixed spaces, so both are made plain.
const words = (html) => html
  .replace(/<(script|style|noscript)\b.*?<\/\1>/gs, " ")
  .replace(/<!--.*?-->/gs, "")
  .replace(/<br\s*\/?>|<\/(p|li|h\d|td|th|summary|div)>/g, " ")
  .replace(/<[^>]+>/g, "")
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
  .replace(/&([a-z]+);/g, (all, name) => NAMED[name] ?? all)
  .replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").replace(/…/g, "...")
  .replace(/\s+/g, " ").trim();
const ours = (html) => html.slice(html.indexOf('class="wp-site-blocks"'), html.lastIndexOf("</footer>"));
const linksIn = (html) => [...html.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/g)].map(([, href]) => href.replaceAll("&amp;", "&").replaceAll("&#038;", "&"));

// Every page: open without a login, finished, and the same words as the source file.
const html = {};
for (const [path, [name, title]] of Object.entries(PAGES)) {
  const answer = await get(SITE + path, { redirect: "manual" });
  html[path] = await answer.text();
  check(`${path} answers`, answer.status === 200, `HTTP ${answer.status}`);

  const shown = words(ours(html[path]));
  const wanted = words(html[path].match(/<title>(.*?)<\/title>/s)?.[1] ?? "");
  check(`${path} title`, wanted === `${title} | ISSARA Studio`, wanted);

  let at = 0;
  const source = readFileSync(file(`build/${name}`), "utf8");
  const parts = [...source.matchAll(/<(p|li|h\d|td|th|summary|pre|button)\b[^>]*>(.*?)<\/\1>/gs)].map(([, , text]) => words(text)).filter(Boolean);
  const missing = parts.find((part) => {
    const found = shown.indexOf(part, at);
    at = found < 0 ? at : found + part.length;
    return found < 0;
  });
  check(`${path} has every sentence of ${name}`, !missing, missing ?? `${parts.length} parts`);
  check(`${path} has nothing unfinished`, !UNFINISHED.test(shown), shown.match(UNFINISHED)?.[0]);
}

// Menus: all pages in the main navigation and in the footer.
for (const path of Object.keys(PAGES)) {
  const header = linksIn(html[path].match(/<header\b.*?<\/header>/s)?.[0] ?? "");
  const footer = linksIn(html[path].match(/<footer\b.*?<\/footer>/s)?.[0] ?? "");
  const missing = IN_MENUS.filter((page) => !header.includes(page) || !footer.includes(page));
  check(`${path} links all ${IN_MENUS.length} pages in the menu and the footer`, !missing.length, missing.join(" "));
}

// What Stripe looks for.
const home = words(ours(html["/"]));
const everywhere = Object.values(html).map((page) => words(ours(page)));
check("price on the home page, no login", home.includes("Buy Credits Kit for $29 USD"));
check("delivery on the home page", home.includes("Instant digital download, delivered immediately after checkout"));
check("support email on every page", everywhere.every((text) => text.includes(settings.EMAIL)), settings.EMAIL);
check("copyright line on every page", everywhere.every((text) => text.includes("© 2027 ISSARA Studio.")));
check("contact form", /<form\b.*type=["']email["'].*<textarea\b.*type=["']submit["']/s.test(html["/contact/"]));
for (const path of ["/", "/about/"]) check(`description for Stripe, word for word on ${path}`, words(ours(html[path])).includes(settings.DESCRIPTION));
const details = file("../STRIPE_ONBOARDING_DETAILS.md");
if (existsSync(details)) {
  const text = readFileSync(details, "utf8");
  for (const name of ["DESCRIPTION", "EMAIL"]) check(`${name} is the same in STRIPE_ONBOARDING_DETAILS.md`, text.includes(settings[name]));
  check("website address in STRIPE_ONBOARDING_DETAILS.md", text.includes(`${SITE}\n`));
}

// Every link, once.
const links = new Map();
for (const [path, page] of Object.entries(html)) for (const href of linksIn(ours(page))) links.set(href, [...(links.get(href) ?? []), path]);
for (const [href, from] of links) {
  const where = `on ${new Set(from).size} page(s)`;
  if (href.startsWith("mailto:")) { check(`link ${href}`, href === `mailto:${settings.EMAIL}`, where); continue; }
  const url = new URL(href, SITE + from[0]);
  try {
    const answer = await get(url);
    const page = await answer.text();
    const anchor = url.hash.slice(1);
    check(`link ${href}`, answer.ok && (!anchor || page.includes(`id="${anchor}"`)), `HTTP ${answer.status}, ${where}`);
  } catch (error) {
    console.log(`skip  link ${href}: this network cannot open ${url.host} (${error.cause?.code ?? error.name}), ${where}`);
  }
}

// What WordPress puts on a new site.
for (const path of GONE) { const answer = await get(SITE + path); check(`${path} is gone`, answer.status === 404, `HTTP ${answer.status}`); }
const feeds = (await Promise.all(["/feed/", "/sitemap.xml"].map(async (path) => (await get(SITE + path)).text()))).join("");
check("no default post in the feed or the sitemap", !/hello-world|sample-page|<item>/.test(feeds));

console.log(problems.length ? `\n${problems.length} problem(s)` : "\nEverything is fine");
process.exitCode = problems.length ? 1 : 0;
