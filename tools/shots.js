// Скріншоти інструкції: проходить сценарії в демо-екземплярі (demo.sh, порт 8012).
// Запуск: node tools/shots.js [етап]   — потрібен playwright-core і Chromium.
const path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT || "playwright-core");
const URL = `http://localhost:${process.env.DEMO_PORT || 8012}`;
const OUT = path.join(__dirname, "..", "screenshots");

const PHONE = { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 760 } };

async function open(b, login, opt = DESK) {
  const ctx = await b.newContext({ ...opt, locale: "uk-UA", timezoneId: "Europe/Kyiv" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => console.log("PAGEERROR", e.message));
  await p.goto(URL);
  if (login) {
    await p.locator("input").nth(0).fill(login);
    await p.locator("input[type=password]").fill("demo-docs");
    await p.keyboard.press("Enter");
    await p.waitForSelector("input[type=password]", { state: "detached" });
    await p.waitForTimeout(1500);
  }
  return p;
}
const h = (p) => ({
  p,
  wait: (ms = 700) => p.waitForTimeout(ms),
  shot: async (name, target) => {
    await p.waitForTimeout(600);
    // Знімок картки — без спливного повідомлення поверх заголовка.
    if (target) await p.addStyleTag({ content: ".ant-message{opacity:0}" }).then(() => p.waitForTimeout(100));
    await (target ?? p).screenshot({ path: path.join(OUT, `${name}.png`) });
    if (target) await p.evaluate(() => [...document.querySelectorAll("style")].filter((e) => e.textContent === ".ant-message{opacity:0}").forEach((e) => e.remove()));
    console.log("✓", name);
  },
  menu: async (name) => { await p.getByRole("menuitem", { name }).click(); await p.waitForTimeout(900); },
  card: () => p.locator(".ant-modal-container:visible, .ant-modal-content:visible").last(),
  btn: (name) => p.locator(".ant-modal:visible").last().getByRole("button", { name, exact: true }),
  say: async () => {
    const t = await p.locator(".ant-message-notice:visible, .ant-message-notice-content:visible").allInnerTexts();
    console.log("   повідомлення:", [...new Set(t)].join(" | "));
  },
  create: async (kind) => {
    await p.getByRole("button", { name: "Створити" }).first().click();
    await p.waitForTimeout(400);
    await p.getByRole("menuitem", { name: kind, exact: true }).last().click();
    await p.waitForTimeout(800);
  },
  pick: async (label, text) => {
    const box = p.locator(".ant-modal:visible .ant-form-item").filter({ hasText: label }).locator(".ant-select").first();
    await box.click();
    await p.keyboard.type(text, { delay: 15 });
    await p.waitForTimeout(900);
    await p.locator(".ant-select-item-option:visible").filter({ hasText: text }).first().click();
    await p.waitForTimeout(400);
  },
  line: async (name, qty, price) => {
    const add = p.locator(".ant-modal:visible .ant-select").filter({ hasText: /Додати (виріб|позицію)/ }).last();
    await add.click();
    await p.keyboard.type(name, { delay: 15 });
    await p.waitForTimeout(900);
    await p.locator(".ant-select-item-option:visible").filter({ hasText: name }).first().click();
    await p.waitForTimeout(400);
    await p.keyboard.type(String(qty));
    if (price) await p.getByLabel(`Ціна ${name}`).fill(String(price));
    await p.waitForTimeout(150);
  },
});
module.exports = { open, h, PHONE, DESK, URL };

if (require.main === module)
  (async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM });
    const only = process.argv[2];
    const stages = { 1: require("./stage1.js"), 2: require("./stage2.js"), 3: require("./stage3.js"), 4: require("./stage4.js"), 5: require("./stage5.js"), 6: require("./stage6.js") };
    for (const [k, run] of Object.entries(stages)) if (!only || only === k) await run(b, { open, h, PHONE, DESK });
    await b.close();
  })().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(1); });
