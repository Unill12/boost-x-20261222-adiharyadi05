// Boost X 20261222 entrypoint: validates POSTS.json and copies it to the output dir.
// Validation rules (each post must be a quote/reply link to a real X post):
//  - https scheme, host exactly x.com
//  - path is /<handle>/status/<digits> and nothing else
//  - no query string and no fragment
//  - handle must not be makefunai (our own posts, not the pool's)
//  - no two posts may share the same status id
//  - between 1 and 4 posts
// Any violation prints the rule and the offending address, then exits 1.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function fail(rule, address) {
  console.error(`POSTS.json refused: ${rule}: ${address}`);
  process.exit(1);
}

function checkPost(raw, seen) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail("not a valid URL", raw);
  }
  if (url.protocol !== "https:") fail("scheme must be https", raw);
  if (url.hostname !== "x.com") fail("host must be x.com", raw);
  if (url.search !== "" || url.hash !== "") {
    fail("no query string or fragment allowed", raw);
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length !== 3 || parts[1] !== "status" || !/^\d+$/.test(parts[2])) {
    fail("path must be /<handle>/status/<digits>", raw);
  }
  if (parts[0] === "makefunai") fail("handle must not be makefunai", raw);
  if (seen.has(parts[2])) fail("duplicate status id", raw);
  seen.add(parts[2]);
}

const source = join(BOT_DIR, "POSTS.json");
let text;
try {
  text = readFileSync(source, "utf8");
} catch (err) {
  console.error(`POSTS.json refused: cannot read ${source}: ${err.message}`);
  process.exit(1);
}
let data;
try {
  data = JSON.parse(text);
} catch {
  fail("POSTS.json is not valid JSON", source);
}
if (!data || !Array.isArray(data.posts)) {
  fail('POSTS.json must be an object with a "posts" array', source);
}
if (data.posts.length < 1 || data.posts.length > 4) {
  fail("post count must be between 1 and 4", `${data.posts.length} post(s)`);
}
const seen = new Set();
for (const post of data.posts) {
  if (typeof post !== "string") fail("every post must be a string", String(post));
  checkPost(post, seen);
}

try {
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, "POSTS.json"), text);
} catch (err) {
  console.error(`POSTS.json refused: cannot write to ${OUT_DIR}: ${err.message}`);
  process.exit(1);
}
console.log(`POSTS.json validated: ${data.posts.length} post(s), copied to ${OUT_DIR}/POSTS.json`);
