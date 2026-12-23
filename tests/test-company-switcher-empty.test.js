const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

function element() {
  const view = new Proxy({ items: [], attrs: {} }, {
    get(target, name) {
      if (name in target) return target[name];
      return (value, build) => {
        if (name === "child") target.items.push(value);
        else if (name === "children") target.items.push(...value);
        else if (name === "when") { if (value) build(view); }
        else target.attrs[name] = value;
        return view;
      };
    },
  });
  return view;
}

const texts = root => root.items.flatMap(child => typeof child === "string" ? [child] : texts(child));
const messages = tree => texts(tree).filter(text => text.startsWith("No floor matches"));

const host = {};
let CompanySwitcher;

test.before(async () => {
  const file = path.join(__dirname, "../mods/company-switcher/main.js");
  const source = fs.readFileSync(file, "utf8").replace(
    /^import (\{.*?\}) from "(?:gpui-kit|gpui-base|herdr)";$/gm,
    "const $1 = globalThis.companySwitcherEmptyTestStubs;",
  );
  globalThis.companySwitcherEmptyTestStubs = {
    View: class {}, div: element, svg: element, h_flex: element, v_flex: element,
    Input: { new: element },
    InputState: {
      new: () => ({
        on: (event, handler) => { host.handlers[event] = handler; },
        focus() {},
        value: () => host.typed,
      }),
    },
    spaces: () => host.spaces, agents: () => [], theme: () => ({}),
    window: () => ({ platform: "linux" }), props: () => ({ overlay: "switcher" }),
    run: (action, args) => host.calls.push([action, args]),
    closeOverlay: overlay => host.calls.push(["close", overlay]),
    nextCommand: () => new Promise(() => {}),
  };
  try {
    const mod = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
    CompanySwitcher = mod.default;
  } finally {
    delete globalThis.companySwitcherEmptyTestStubs;
  }
});

test.beforeEach(() => Object.assign(host, {
  typed: "", handlers: {}, calls: [],
  spaces: [
    { id: "s1", name: "api", folder: "/work/api", active: true },
    { id: "s2", name: "web", folder: "/work/web", active: false },
  ],
}));

function open() {
  const view = new CompanySwitcher();
  const cx = {
    focus_handle: () => ({ focus() {} }), timer: { after() {} },
    spawn() {}, notify() {}, stop_propagation() {},
  };
  view.init({}, cx);
  return {
    search(text) {
      host.typed = text;
      host.handlers.change({}, cx);
      return view.render(cx);
    },
    enter() {
      view.render(cx).attrs.on_key_down({ key: "enter" }, cx);
      host.handlers.submit({}, cx);
    },
  };
}

test("a search with no matches shows the message", () => {
  assert.deepEqual(messages(open().search("xyz")), ['No floor matches "xyz"']);
});

test("the message is gone when the search matches again or is cleared", () => {
  const switcher = open();
  for (const text of ["web", ""]) {
    assert.equal(messages(switcher.search("xyz")).length, 1);
    const tree = switcher.search(text);
    assert.deepEqual(messages(tree), []);
    assert.ok(texts(tree).includes("web"));
  }
});

test("Enter with no matches does nothing", () => {
  const switcher = open();
  switcher.search("xyz");
  switcher.enter();
  assert.deepEqual(host.calls, []);

  switcher.search("web");
  switcher.enter();
  assert.deepEqual(host.calls[0], ["space.select", { id: "s2" }]);
});
