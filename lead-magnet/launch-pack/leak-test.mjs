#!/usr/bin/env node
// Does your app hand out more work than its users paid for?
//
// Give a test user enough credits for a few requests, then run:
//
//   node leak-test.mjs --url https://YOUR-APP/your-endpoint --paid 5 \
//     --header "Authorization: Bearer THE-TEST-USERS-TOKEN" \
//     --body '{"prompt":"Say hi"}'
//
// It sends 20 requests at the same moment. If more than 5 succeed, credits leak.
// Needs Node 20 or newer and nothing else. Use it on your own app only.
import { parseArgs } from "node:util";

const HELP = `
  --url       The address that spends credits. Required.
  --paid      How many requests the test user's credits pay for. Required.
  --requests  How many to send at once. Default: 20.
  --method    Default: POST.
  --header    "Name: value". Repeat it for more than one.
  --body      The request body, usually JSON.

  Write {{n}} in the address, a header or the body to get a different number in
  every request. You need that if your endpoint takes an idempotency key.
`;

function fail(message) {
  console.error(`${message}\n${HELP}`);
  process.exit(2);
}

let options;
try {
  options = parseArgs({
    options: {
      url: { type: "string" },
      paid: { type: "string" },
      requests: { type: "string", default: "20" },
      method: { type: "string", default: "POST" },
      header: { type: "string", multiple: true, default: [] },
      body: { type: "string" },
      help: { type: "boolean", default: false },
    },
  }).values;
} catch (error) {
  fail(error.message);
}
if (options.help) {
  console.log(HELP);
  process.exit(0);
}

const paid = Number(options.paid);
const requests = Number(options.requests);
if (!URL.canParse(options.url ?? "")) fail("--url is missing or is not a full address.");
if (!Number.isInteger(paid) || paid < 0) fail("--paid has to be a whole number, such as 5.");
if (!Number.isInteger(requests) || requests < 2 || requests > 200) fail("--requests has to be between 2 and 200.");
if (requests <= paid) fail("--requests has to be higher than --paid, or there is nothing to find.");

const headers = options.body === undefined ? [] : [["Content-Type", "application/json"]];
for (const line of options.header) {
  const colon = line.indexOf(":");
  if (colon < 1) fail(`--header "${line}" has no colon.`);
  headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
}

async function send(n) {
  const numbered = (text) => text.replaceAll("{{n}}", String(n));
  try {
    const response = await fetch(numbered(options.url), {
      method: options.method,
      headers: Object.fromEntries(headers.map(([name, value]) => [name, numbered(value)])),
      body: options.body === undefined ? undefined : numbered(options.body),
    });
    const text = await response.text(); // Streamed answers have to finish.
    return { ok: response.ok, label: String(response.status), text };
  } catch (error) {
    return { ok: false, label: error.cause?.code ?? error.message, text: "" };
  }
}

console.log(`Sending ${requests} requests at once. The credits pay for ${paid}.\n`);
const started = Date.now();
const answers = await Promise.all(Array.from({ length: requests }, (_, index) => send(index + 1)));
const passed = answers.filter((answer) => answer.ok).length;

const byLabel = Map.groupBy(answers, (answer) => answer.label);
for (const [label, group] of [...byLabel].sort()) {
  const sample = group[0].text.replace(/\s+/g, " ").slice(0, 80);
  console.log(`  ${String(group.length).padStart(3)} × ${label}  ${sample}`);
}
console.log(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)} seconds.`);

if (passed > paid) {
  console.log(`LEAK: ${passed} requests succeeded, and only ${paid} were paid for. You gave away ${passed - paid}.`);
  process.exitCode = 1;
} else if (passed === 0) {
  console.log("No request succeeded, so this proves nothing yet. Check the token, the body and the test user's credits.");
  process.exitCode = 2;
} else if (passed < paid) {
  console.log(`No leak, but only ${passed} of ${paid} paid requests succeeded. Look at the other answers above.`);
} else {
  console.log(`No leak: exactly the ${paid} paid requests succeeded.`);
}
