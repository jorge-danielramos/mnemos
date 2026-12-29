// Build both deliverables from one tested source tree. No credentials required.
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
process.chdir(root);
function run(...args) {
  execFileSync(process.execPath, args, { stdio: "inherit" });
}
const target = process.argv[2] && resolve(process.argv[2]);
if (target) {
  const config = JSON.parse(
    readFileSync(join(target, ".openai/hosting.json"), "utf8"),
  );
  assert.ok(
    process.env.MNEMOS_SITE_ID &&
      config.project_id === process.env.MNEMOS_SITE_ID,
    "Unexpected private site",
  );
  assert.equal(config.r2, "BUCKET");
  assert.ok(!config.static && existsSync(join(target, "worker/index.js")));
}
run("--test");
run("node_modules/vite/bin/vite.js", "build", "--base=./");
run("publish.js");
const tmp = mkdtempSync(join(tmpdir(), "mnemos-release-"));
try {
  const worker = join(tmp, "worker.mjs");
  run("build-private.mjs", worker);
  const code = readFileSync(worker, "utf8");
  assert.ok(
    code.includes("data-private-map>") &&
      code.includes("oai-authenticated-user-id") &&
      code.includes("recovery/"),
  );
  assert.ok(!code.includes("PRIVATE KEY-----"));
  assert.equal(typeof (await import(worker)).default.fetch, "function");
  if (target) {
    const output = join(target, "worker/index.js");
    run("build-private.mjs", output);
    assert.equal(readFileSync(output, "utf8") === code, true);
  }
  console.log("Verified standalone and private builds");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
