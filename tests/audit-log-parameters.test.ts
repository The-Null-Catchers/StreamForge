import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// audit_logs.workspace_id is uuid and target_id is text. Reusing one bind
// parameter for both makes PostgreSQL reject the statement ("inconsistent
// types deduced for parameter"), which rolled back every workspace deletion.
test("audit log inserts never reuse a bind parameter across columns", async () => {
  const files = [
    "apps/api/src/context.ts",
    "apps/api/src/workspace-admin.ts",
    "apps/worker/src/workspace-retention.ts",
  ];
  let inserts = 0;
  for (const file of files) {
    const source = await readFile(file, "utf8");
    for (const [, values] of source.matchAll(/INSERT INTO audit_logs\([^)]*\) VALUES\(([^)]*)\)/g)) {
      inserts++;
      const params = values.match(/\$\d+/g) ?? [];
      assert.equal(new Set(params).size, params.length, `${file}: VALUES(${values})`);
    }
  }
  assert.ok(inserts >= 4, `expected the known audit inserts, found ${inserts}`);
});
