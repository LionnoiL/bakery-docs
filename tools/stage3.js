// Етап 3 — адміністратор: співробітники, ролі, журнал, налаштування, пошта, бекап, ліцензія.
const fs = require("fs");
const path = require("path");
const API = `http://localhost:${process.env.DEMO_PORT || 8012}/api`;
module.exports = async (b, { open, h }) => {
  const x = h(await open(b, "admin"));
  const { p } = x;
  // У демо ліцензування немає — показуємо вигляд звичайної активованої програми.
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString();
  await p.route("**/api/license/status", (r) => r.fulfill({ json: {
    configured: true, enforce: true, valid: true, status: "ACTIVE", reason: null, product_code: "bakery",
    license_key: "••••-••••-DEMO", license_type: "SUBSCRIPTION", plan: null, customer: "Пекарня (приклад)",
    expires_at: day(300), token_exp: day(14), last_heartbeat_at: day(0), last_check_at: day(0), last_error: null } }));
  const go = async (name) => {
    await p.getByRole("menuitem", { name: "Персонал" }).click(); await x.wait(400);
    await p.locator(".ant-menu-item:visible").filter({ hasText: new RegExp(`^${name}$`) }).last().click(); await x.wait(1200);
  };
  const tab = async (name) => { await p.getByRole("tab", { name, exact: true }).click(); await x.wait(1000); };
  const row = (text) => p.locator("tbody tr.ant-table-row:visible").filter({ hasText: text }).first();

  await go("Співробітники");
  await p.getByRole("button", { name: "Створити" }).first().click(); await x.wait(800);
  const f = (label) => p.locator(".ant-modal:visible .ant-form-item").filter({ hasText: label }).locator("input").first();
  await f("ПІБ").fill("Бондар Світлана");
  await f("Логін").fill("sklad2");
  await f("Пароль").fill("start-2026");
  await p.locator(".ant-modal:visible .ant-select").first().click(); await x.wait(400);
  await p.locator(".ant-select-item-option:visible").filter({ hasText: "Комірник" }).click();
  await p.locator(".ant-modal-title:visible").last().click(); await x.wait(400);
  await x.shot("employee-card", x.card());
  await x.btn("Зберегти").click(); await x.wait(1000); await x.say();
  await x.wait(3500);
  await x.shot("employees");

  // Перший вхід нового співробітника
  const q = await open(b, null);
  await q.locator("input").nth(0).fill("sklad2");
  await q.locator("input[type=password]").fill("start-2026");
  await q.keyboard.press("Enter"); await q.waitForTimeout(2000);
  console.log("   перший вхід:", (await q.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300));
  await h(q).shot("first-login", q.locator(".ant-card").first());
  // Власний пароль: примусова зміна, потім ще раз — кнопкою в меню
  const pass = async (root, btn, ...v) => {
    for (let i = 0; i < 3; i++) await root.locator("input[type=password]").nth(i).fill(v[i]);
    await root.getByRole("button", { name: btn, exact: true }).click(); await q.waitForTimeout(1500);
  };
  await pass(q.locator("body"), "Змінити пароль", "start-2026", "vlasnyi-2026", "vlasnyi-2026");
  await q.getByRole("button", { name: "Змінити пароль" }).click(); await q.waitForTimeout(700);
  await h(q).shot("change-password", h(q).card());
  await pass(q.locator(".ant-modal:visible"), "Зберегти", "vlasnyi-2026", "inshyi-2026", "inshyi-2026"); await h(q).say();
  await q.getByRole("button", { name: "Вийти" }).click(); await q.waitForTimeout(1000);
  await q.locator("input").nth(0).fill("sklad2"); await q.locator("input[type=password]").fill("inshyi-2026");
  await q.keyboard.press("Enter"); await q.waitForTimeout(1800);
  console.log("   вхід з новим паролем:", (await q.locator("input[type=password]").count()) === 0);
  await q.context().close();

  await go("Ролі та права|Ролі");
  await x.shot("roles");
  await row("Комірник").dblclick(); await x.wait(900);
  await x.shot("role-card", x.card());
  await p.locator(".ant-modal-close:visible").last().click(); await x.wait(500);

  // Наповнюємо журнал діями різних людей
  const login = async (user) => {
    const t = await (await fetch(API + "/auth/login", { method: "POST", body: new URLSearchParams({ username: user, password: "demo-docs" }) })).json();
    return async (method, url, body) => {
      const a = await fetch(API + url, { method, body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" } });
      if (!a.ok) console.log("   API", method, url, a.status, (await a.text()).slice(0, 150));
      return a.status === 204 ? null : a.json().catch(() => null);
    };
  };
  const [sklad, buh, boss] = [await login("sklad"), await login("buh"), await login("admin")];
  const doc = (await sklad("GET", "/documents?kind=transfer&limit=1")).items[0];
  await sklad("POST", `/documents/${doc.id}/cancel`);
  await sklad("POST", `/documents/${doc.id}/post`);
  await sklad("POST", `/documents/${doc.id}/send`);
  const pie = (await buh("GET", "/products?kind=finished&limit=1")).items[0];
  const day1 = (n) => day(n).slice(0, 10);
  await buh("POST", `/products/${pie.id}/prices`, { valid_from: day1(7), price: "40" });
  await go("Журнал дій");
  await x.shot("audit");

  await x.menu("Налаштування");
  await x.shot("settings-company");
  await tab("Склад");
  await x.shot("settings-stock");
  await tab("Цех");
  await x.shot("settings-workshop");

  await tab("Пошта");
  const m = (label) => p.locator(".ant-form-item:visible").filter({ hasText: label }).locator("input").first();
  await m("SMTP-сервер").fill("smtp.gmail.com");
  await m("Порт").fill("587");
  await p.locator(".ant-form-item:visible").filter({ hasText: "Захист" }).locator(".ant-select").click(); await x.wait(300);
  await p.locator(".ant-select-item-option:visible").filter({ hasText: "STARTTLS" }).click();
  await m("Логін").fill("name@gmail.com");
  await m("Пароль").fill("abcdabcdabcdabcd");
  await m("Адреса відправника").fill("name@gmail.com");
  // Пробний лист — на тестову скриньку демо (значення Gmail не зберігались).
  await p.getByPlaceholder("Куди надіслати пробний лист").fill("test@example.com");
  await x.shot("settings-mail");
  await p.getByRole("button", { name: "Перевірити" }).click(); await x.wait(1500); await x.say();

  // Сповіщення: справжнього Telegram у демо немає — відповіді підставні. Подвійне
  // підкреслення в імені Telegram забороняє, тож QR зі знімка нікуди не веде.
  await x.wait(3500);
  const all = ["daily", "drafts", "negative", "low_stock", "backup_error", "send_error"];
  const rec = (id, name, o) => ({ id, employee_id: id, employee_name: name, linked: true, chat_name: null, events: all,
    available: all, link_url: null, can_manage: true, last_sent_at: null, last_error: null, ...o });
  const owner = rec(1, "Мельник Ганна", { chat_name: "Ганна", last_sent_at: `${day(-1).slice(0, 10)}T18:00:05Z` });
  const tg = { bot: "pekarnya__bot", daily_time: "20:00", last_error: null, candidates: [{ id: 2, name: "Бондар Світлана" }], recipients: [owner] };
  await p.route("**/api/settings/telegram**", (r) => {
    if (r.request().method() === "POST") {
      tg.recipients = [owner, rec(2, "Бондар Світлана", { linked: false, events: ["low_stock"], available: ["drafts", "negative", "low_stock", "send_error"],
        link_url: "https://t.me/pekarnya__bot?start=pryklad" })];
      tg.candidates = [];
    }
    return r.fulfill({ json: tg });
  });
  await tab("Сповіщення");
  await p.setViewportSize({ width: 1280, height: 860 });
  await x.shot("notify");
  await p.getByLabel("Співробітник").click(); await x.wait(300);
  await p.locator(".ant-select-item-option:visible").first().click();
  await p.getByRole("button", { name: "Додати", exact: true }).click(); await x.wait(900);
  await x.shot("notify-link", x.card());
  await p.locator(".ant-modal:visible").getByRole("button", { name: "Закрити" }).last().click(); await x.wait(500);
  await p.setViewportSize({ width: 1280, height: 760 });
  await p.unroute("**/api/settings/telegram**");
  await tab("Бекап");
  await p.locator(".ant-switch:visible").first().click(); // у демо вимкнено, показуємо звичайний стан
  await p.mouse.move(700, 700);
  await x.shot("backup-schedule");
  await p.getByRole("tab", { name: "Копії" }).click(); await x.wait(700);
  await p.getByRole("button", { name: "Створити бекап зараз" }).click(); await x.wait(3500); await x.say();
  await row("bakery-").click(); await x.wait(3000);
  await x.shot("backup-copies");
  // Копія поза сервером: справжня тека демо, на знімку — звичний шлях Windows.
  const away = path.join(__dirname, "..", ".demo", process.env.DEMO_N || "", "offsite");
  fs.rmSync(away, { recursive: true, force: true }); fs.mkdirSync(away, { recursive: true });
  await p.route("**/api/settings/offsite**", async (r) => {
    const res = await r.fetch(); const j = await res.json();
    if (j.dir) j.dir = "E:\\Bakery-копії";
    await r.fulfill({ response: res, json: j });
  });
  await p.getByRole("tab", { name: "Поза сервером" }).click(); await x.wait(1000);
  await p.getByLabel("Тека для копій").fill(away);
  await p.getByRole("button", { name: "Зберегти" }).last().click(); await x.wait(1000); await x.say();
  await p.getByRole("button", { name: "Вивантажити останню копію зараз" }).click(); await x.wait(3000); await x.say();
  console.log("   поза сервером:", fs.readdirSync(away).join(" "));
  await x.wait(3500);
  await p.setViewportSize({ width: 1280, height: 1000 });
  await x.shot("backup-offsite");
  await p.setViewportSize({ width: 1280, height: 760 });
  await p.unroute("**/api/settings/offsite**");
  await p.getByRole("tab", { name: "Копії" }).click(); await x.wait(700);
  await row("bakery-").click(); await x.wait(500);
  // Відновлення: змінюємо адресу ФОП, відновлюємо копію й дивимось, що повернулось.
  const fop = async () => (await boss("GET", "/settings")).fop_address;
  const was = await fop();
  await boss("PUT", "/settings", { fop_address: "ЗМІНЕНО" });
  console.log("   до відновлення:", await fop());
  await p.getByRole("button", { name: "Відновити базу з копії" }).click(); await x.wait(700);
  await x.shot("backup-restore");
  await p.locator(".ant-popover:visible, .ant-modal:visible").last().getByRole("button").last().click(); await x.wait(7000); await x.say();
  console.log("   після:", await fop(), "| було:", was);
  console.log("   копії:", (await p.locator("tbody tr.ant-table-row:visible").allInnerTexts()).join(" / ").replace(/\s+/g, " "));

  await p.reload(); await x.wait(2500);
  if (await p.locator("input[type=password]").count()) console.log("   потрібен повторний вхід");
  await tab("Ліцензія");
  await x.shot("license", p.locator(".ant-descriptions:visible").first());
  await tab("Сканер");
  await x.shot("scanner");
  await tab("Про програму");
  await x.shot("about");
};
