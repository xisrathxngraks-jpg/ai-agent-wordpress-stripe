// Builds every page in src/pages into one self-contained HTML file in public/.
//
//   npm install     once
//   npm run build   after every change in src/ or settings.json
//
// A page starts with its settings in a comment: path, title, description.
// {{NAME}} is replaced with a value from settings.json or from below, {{part:x}}
// with src/parts/x.html and {{script:x}} with src/x.js.
//
// As long as a payment link is a test link, every page says so and asks search
// engines to stay away.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";

const here = import.meta.dirname;
const read = (...path) => readFileSync(join(here, ...path), "utf8");
const settings = JSON.parse(read("settings.json"));
const build = join(here, ".build");
mkdirSync(build, { recursive: true });
const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const testMode = ["BUY_KIT", "BUY_COMPLETE", "BUY_PLANS"].some((name) => settings[name].includes("/test_"));
const part = (name) => read("src/parts", `${name}.html`);

// The names of all tests of the kit, as they appear in its test report.
const groups = read("src/tests.txt").trim().split("\n\n").map((group) => group.split("\n"));
const tests = groups.map(([name, ...names]) => `<details class="border-t border-rule"><summary><span>${escape(name.slice(2))}</span><span class="ml-auto font-normal text-muted">${names.length}</span></summary><ul class="list-disc space-y-1 pb-6 pl-5 text-base">${
  names.map((text) => `<li>${escape(text)}</li>`).join("")}</ul></details>`).join("\n");

// Only real customers who agreed to be quoted. Without any, the section does not exist.
const reviews = settings.REVIEWS.map(({ text, name, link }) =>
  `<figure><blockquote class="text-lg">“${escape(text)}”</blockquote><figcaption class="mt-3 text-muted"><a class="link" href="${escape(link)}">${escape(name)}</a></figcaption></figure>`);

const values = {
  ...settings,
  ORIGIN: new URL(settings.SITE_URL).origin,
  TEST_MODE: testMode ? part("test-mode") : "",
  TESTS: tests,
  REVIEWS: reviews.length ? `<section class="band border-t border-rule py-16 lg:py-24"><div><h2 class="text-3xl lg:text-5xl">What customers say</h2><div class="mt-10 grid gap-10 md:grid-cols-3">${reviews.join("")}</div></div></section>` : "",
  PRICES: part(settings.BUY_COMPLETE ? "prices" : "prices-one"),
  PRICES_ONE: part("prices-one"),
  UPSELL: settings.BUY_PLANS ? part("upsell") : "",
  LEAD: part(settings.LEAD_FORM_URL ? "lead-email" : "lead-download"),
};

/** While a test runs, both versions are in the page. Otherwise only version A is. */
function experiments(html) {
  return html.replace(/<!--ab:(\w+)-->([\s\S]*?)<!--or-->([\s\S]*?)<!--\/ab-->/g, (_, name, a, b) =>
    name === settings.EXPERIMENT ? `<span data-ab="a">${a.trim()}</span><span data-ab="b">${b.trim()}</span>` : a.trim());
}

function fill(text) {
  const filled = text
    .replace(/\{\{part:([\w-]+)\}\}/g, (_, name) => part(name))
    .replace(/\{\{script:([\w-]+)\}\}/g, (_, name) => read("src", `${name}.js`).replace(/^export /gm, "").trim())
    .replace(/\{\{([A-Z_]+)\}\}/g, (found, name) => {
      if (!(name in values)) throw new Error(`settings.json has no ${name}`);
      return String(values[name]);
    });
  return filled === text ? text : fill(filled);
}

function stylesFor(page) {
  const file = join(build, "page.html");
  const input = join(build, "styles.css");
  writeFileSync(file, page);
  writeFileSync(input, `${read("src/styles.css").replace("{{FONT}}", readFileSync(join(here, "src/font.woff2")).toString("base64"))}\n@source "./page.html";\n`);
  const cli = join(here, "node_modules/.bin/tailwindcss");
  return execFileSync(cli, ["--input", input, "--minify"], { cwd: here, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
}

/** A zip file that only changes if a file in it changes. */
function zip(files) {
  const fields = (...list) => Buffer.concat(list.map(([value, bytes]) => {
    const field = Buffer.alloc(bytes);
    field.writeUIntLE(value, 0, bytes);
    return field;
  }));
  const YEAR_2027 = (2027 - 1980) * 512 + 33;
  const body = [];
  const index = [];
  let offset = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text);
    const packed = deflateRawSync(data);
    const facts = fields([20, 2], [0x0800, 2], [8, 2], [0, 2], [YEAR_2027, 2], [crc32(data), 4], [packed.length, 4], [data.length, 4], [Buffer.byteLength(name), 2], [0, 2]);
    const entry = [fields([0x04034b50, 4]), facts, Buffer.from(name), packed];
    index.push(fields([0x02014b50, 4], [20, 2]), facts, fields([0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), Buffer.from(name));
    body.push(...entry);
    offset += Buffer.concat(entry).length;
  }
  const size = Buffer.concat(index).length;
  const end = fields([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]);
  return Buffer.concat([...body, ...index, end]);
}

const launchPack = join(here, "../lead-magnet/launch-pack");
mkdirSync(join(here, "public/files"), { recursive: true });
writeFileSync(join(here, "public/files/credits-launch-pack.zip"), zip(readdirSync(launchPack).sort().map((name) =>
  [`credits-launch-pack/${name}`, readFileSync(join(launchPack, name), "utf8").replaceAll("{{SITE_URL}}", values.ORIGIN)])));

const sitemap = [];
for (const name of readdirSync(join(here, "src/pages"))) {
  const source = read("src/pages", name);
  const [comment, json] = source.match(/^<!--(\{[\s\S]*?\})-->/);
  const { path, title, description, index = true } = JSON.parse(json);
  const visible = index && !testMode;
  if (visible) sitemap.push(path);
  const markup = experiments(fill(source.slice(comment.length))).trim();
  const variant = markup.includes("data-ab=") ? `<script>${fill("{{script:variant}}")}</script>\n` : "";
  const site = `<script>${fill("{{script:site}}")}</script>`;

  const inline = [...`${variant}${markup}${site}`.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const hashes = inline.map((code) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`);
  const policy = [
    "default-src 'none'",
    `script-src ${[...new Set(hashes)].join(" ")}`,
    "style-src 'unsafe-inline'",
    "font-src data:",
    "img-src 'self' data:",
    `connect-src ${new URL(settings.SHOP_URL).origin}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

  const url = `${values.ORIGIN}${path}`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
${visible ? `<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${values.ORIGIN}/images/share.png">
<meta name="twitter:card" content="summary_large_image">` : `<meta name="robots" content="noindex">`}
<link rel="icon" href="/images/icon.png">
<style>${stylesFor(markup)}</style>
${variant}</head>
<body>
${markup}
${site}
</body>
</html>
`;
  const target = join(here, "public", path.endsWith("/") ? `${path}index.html` : path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, html);
  console.log(`${path.padEnd(22)} ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);
}

writeFileSync(join(here, "public/sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map((path) => `  <url><loc>${values.ORIGIN}${path}</loc></url>`).join("\n")}
</urlset>
`);
writeFileSync(join(here, "public/robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${values.ORIGIN}/sitemap.xml\n`);
