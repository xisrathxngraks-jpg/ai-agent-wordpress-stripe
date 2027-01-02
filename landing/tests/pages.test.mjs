// Checks the built pages in public/. Run "npm run build" first.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { inflateRawSync } from "node:zlib";

const root = join(import.meta.dirname, "..");
const settings = JSON.parse(readFileSync(join(root, "settings.json"), "utf8"));
const pages = readdirSync(join(root, "public"), { recursive: true }).filter((name) => name.endsWith(".html"))
  .map((name) => [name, readFileSync(join(root, "public", name), "utf8")]);
const find = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[1]);

test("there are five pages and nothing was left to fill in", () => {
  assert.equal(pages.length, 5);
  for (const [name, html] of pages) assert.doesNotMatch(html, /\{\{|undefined|<!--ab/, name);
});

test("titles and descriptions fit into a search result", () => {
  for (const [name, html] of pages) {
    const [title] = find(html, /<title>([^<]*)/g);
    const [description] = find(html, /name="description" content="([^"]*)/g);
    assert.ok(title.length <= 60, `${name}: title has ${title.length} characters`);
    assert.ok(description.length <= 160, `${name}: description has ${description.length} characters`);
  }
});

test("every link inside the site leads somewhere", () => {
  for (const [name, html] of pages) {
    for (const link of find(html, /(?:href|src)="(\/[^"]*)"/g)) {
      const [path, id] = link.split("#");
      const file = join(root, "public", path, path.endsWith("/") ? "index.html" : "");
      assert.ok(existsSync(file), `${name}: ${link}`);
      if (id) assert.match(readFileSync(file, "utf8"), new RegExp(`id="${id}"`), `${name}: ${link}`);
    }
    for (const id of find(html, /href="#([^"]+)"/g)) assert.match(html, new RegExp(`id="${id}"`), `${name}: #${id}`);
  }
});

test("every image has a size and a description", () => {
  for (const [name, html] of pages) {
    for (const image of find(html, /(<img[^>]*>)/g)) {
      const [width, height] = [/width="(\d+)"/, /height="(\d+)"/].map((pattern) => Number(image.match(pattern)?.[1]));
      const png = readFileSync(join(root, "public", image.match(/src="([^"]+)/)[1]));
      assert.deepEqual([width, height], [png.readUInt32BE(16), png.readUInt32BE(20)], `${name}: ${image}`);
      assert.match(image, /alt="[^"]{20,}"/);
    }
  }
});

test("browsers only run the scripts that were built into the page", () => {
  for (const [name, html] of pages) {
    const [policy] = find(html, /Content-Security-Policy" content="([^"]*)/g);
    for (const code of find(html, /<script>([\s\S]*?)<\/script>/g)) {
      assert.ok(policy.includes(`'sha256-${createHash("sha256").update(code).digest("base64")}'`), name);
    }
    assert.doesNotMatch(html, / on[a-z]+="/, name);
  }
});

test("search engines stay away as long as a payment link is a test link", () => {
  const links = pages.flatMap(([, html]) => find(html, /data-buy="[^"]*" href="([^"]*)/g));
  assert.ok(links.length >= 5);
  const testMode = links.some((link) => link.includes("/test_"));
  for (const [name, html] of pages) {
    const hidden = testMode || ["404.html", "thank-you/index.html", "launch-pack/index.html"].includes(name);
    assert.equal(html.includes('content="noindex"'), hidden, name);
  }
});

test("the launch pack holds the checklist, the license and the leak test", () => {
  const zip = readFileSync(join(root, "public/files/credits-launch-pack.zip"));
  const files = {};
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
    const [packed, nameLength] = [zip.readUInt32LE(at + 18), zip.readUInt16LE(at + 26)];
    const start = at + 30 + nameLength;
    files[zip.toString("utf8", at + 30, start)] = inflateRawSync(zip.subarray(start, start + packed)).toString();
    at = start + packed;
  }
  assert.deepEqual(Object.keys(files), ["CHECKLIST.md", "LICENSE.txt", "leak-test.mjs"].map((name) => `credits-launch-pack/${name}`));
  assert.match(files["credits-launch-pack/CHECKLIST.md"], new RegExp(`${settings.SITE_URL}/\\?src=checklist`));
});
