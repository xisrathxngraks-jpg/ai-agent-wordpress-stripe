// Fills the {{...}} in the pages and writes them to site/build/, ready for WordPress.
//   node site/build.mjs [settings.json]
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const here = new URL("./", import.meta.url);
const settings = JSON.parse(readFileSync(process.argv[2] ?? new URL("settings.json", here), "utf8"));
const read = (path) => readFileSync(new URL(path, here), "utf8");
const values = { FORM: read("form.html").trim(), ...settings };

mkdirSync(new URL("build/", here), { recursive: true });
const pages = readdirSync(here).filter((name) => name.endsWith(".html") && name !== "form.html");
for (const path of [...pages, ...readdirSync(new URL("templates/", here)).map((name) => `templates/${name}`)]) {
  const filled = read(path).replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (values[name] === undefined || values[name] === "") throw new Error(`${path}: no value for ${name}`);
    return values[name];
  });
  writeFileSync(new URL(`build/${path.replace("/", "-")}`, here), filled.trim() + "\n");
}
console.log("ok");
