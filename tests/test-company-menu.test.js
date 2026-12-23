const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { runInNewContext } = require("node:vm");

const file = path.join(__dirname, "../mods/company-menu/main.js");
const source = fs.readFileSync(file, "utf8")
  .replace(/^import .*$/gm, "")
  .replace("export default class", "class");

for (const [platform, expected] of [
  ["windows", "Win N"],
  ["linux", "Super N"],
  ["macos", "⌘N"],
]) {
  test(`${platform} shows win-n in the context menu as ${expected}`, () => {
    const shortcut = runInNewContext(`${source}\nshortcut`, {
      View: class {},
      window: () => ({ platform }),
      keys: () => [{ section: "global", action: "tab.new", keys: "win-n" }],
    });
    assert.equal(shortcut("tab.new"), expected);
  });
}
