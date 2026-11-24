import { readdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
async function files(dir) {
  const entries = await readdir(dir, {withFileTypes: true});
  return (await Promise.all(entries.map(e => e.isDirectory() ? files(`${dir}/${e.name}`) : `${dir}/${e.name}`))).flat();
}
let count = 0;
for (const dir of ["src", "dist/assets"]) {
  for (const file of await files(dir)) {
    if (!/\.(js|vue|css)$/.test(file)) continue;
    const text = await readFile(file, "utf8");
    assert.doesNotMatch(text, /EARLY_ACCESS_(CLIENT_SECRET|TENANT_ID|CLIENT_ID|MAILBOX_ID|TEST_RECIPIENTS)|login\.microsoftonline\.com|graph\.microsoft\.com/);
    count++;
  }
}
const entry = await readFile("functions/src/index.js", "utf8");
const logs = entry.match(/logger\.(?:error|warn|info)\([\s\S]*?\);/g) || [];
for (const log of logs) assert.doesNotMatch(log, /\berror\b\s*[,}]|\.message|\.stack|\.body|\.email|\.nombre|\.token|\.secret/i);
console.log(`Email boundaries passed: ${count} frontend/build files, ${logs.length} sanitized logger calls`);
