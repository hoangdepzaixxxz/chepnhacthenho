const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createSearchOutputFolder } = require("../lib/youtube-search");

test("createSearchOutputFolder makes a safe keyword folder inside the root", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "root-"));
  assert.equal(createSearchOutputFolder(root, "Sơn Tùng: hay nhất?"), path.join(root, "Sơn_Tùng_hay_nhất"));
  assert.ok(fs.statSync(path.join(root, "Sơn_Tùng_hay_nhất")).isDirectory());
  assert.equal(createSearchOutputFolder(root, "../.."), path.join(root, "ket_qua_tim_kiem"));
  assert.equal(createSearchOutputFolder(root, "con"), path.join(root, "_con"));
});
