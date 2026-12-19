// Етап 5 — каса (обладнання — заглушки, див. demo.sh).
const API = `http://localhost:${process.env.DEMO_PORT || 8012}/api`;
module.exports = async (b, { open, h }) => {
  const t = await (await fetch(API + "/auth/login", { method: "POST", body: new URLSearchParams({ username: "admin", password: "demo-docs" }) })).json();
  const api = async (method, url, body) => {
    const a = await fetch(API + url, { method, body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" } });
    if (!a.ok) console.log("   API", method, url, a.status, (await a.text()).slice(0, 200));
    return a.status === 204 ? null : a.json().catch(() => null);
  };
  const today = (await api("GET", "/reports/dashboard?period=week")).today;

  const x = h(await open(b, "admin"));
  const { p } = x;
  const root = p.context();
  // Номери заглушки ПРРО — на правдоподібні вигадані
  await root.route(/\/api\/(pos|prro-shift)/, async (r) => {
    const a = await r.fetch().catch(() => null);
    if (!a) return r.abort().catch(() => {});
    const text = (await a.text()).replace(/NULL-[A-Z]*-?[^"]*?(\d{1,7})?"/g, (_, n) => `40012${(n ?? "73155").padStart(5, "0").slice(-5)}"`);
    await r.fulfill({ response: a, body: text }).catch(() => {});
  });
  const tab = async (name) => { await p.getByRole("tab", { name, exact: true }).click(); await x.wait(1100); };
  const row = (text) => p.locator("tbody tr.ant-table-row:visible").filter({ hasText: text }).first();
  const field = (label) => p.locator(".ant-form-item:visible").filter({ hasText: label }).first();
  const go = async (group, name) => {
    await p.locator(".ant-menu-item:visible, .ant-menu-submenu-title:visible").filter({ hasText: new RegExp(`^${group}$`) }).first().click(); await x.wait(400);
    await p.locator(".ant-menu-item:visible").filter({ hasText: new RegExp(`^${name}$`) }).last().click(); await x.wait(1200);
  };
  const close = async () => { await p.locator(".ant-modal-close:visible").last().click(); await x.wait(500); };

  // Увімкнути модуль, налаштувати касу
  await x.menu("Налаштування"); await tab("Продажі");
  await p.locator(".ant-switch:visible").first().click(); await x.wait(1500); await x.say();
  console.log("   меню:", (await p.locator(".ant-menu-item:visible, .ant-menu-submenu-title:visible").allInnerTexts()).join(", "));
  await p.getByRole("button", { name: "Прив'язати цей комп'ютер" }).click(); await x.wait(1200); await x.say();
  await field("Ім'я ПРРО в Device Manager").locator("input").fill("ПРРО_пекарня");
  await field("Розмінна монета").locator("input").fill("500");
  await field("Автоблокування").locator("input").fill("5");
  await field("Підключено").locator(".ant-switch").click();
  await field("Ім'я термінала").locator("input").fill("Термінал");
  await p.getByRole("button", { name: "Зберегти", exact: true }).click(); await x.wait(900); await x.say();
  const reg = await api("GET", "/cash-register"); console.log("   каса:", reg.prro_model, reg.terminal_device, reg.auto_print, reg.device_name);
  await p.setViewportSize({ width: 1280, height: 1250 }); await x.wait(4000);
  await x.shot("cash-settings"); await p.setViewportSize({ width: 1280, height: 760 });
  await p.getByRole("button", { name: "Перевірити зв'язок" }).click(); await x.wait(900);
  console.log("   зв'язок:", (await p.locator(".ant-alert:visible").allInnerTexts()).join(" | "));

  // Товари й ціни продажу
  const units = await api("GET", "/units?limit=50"); const unit = (n) => (units.items ?? units).find((u) => u.name.startsWith(n) || u.short_name === n || u.code === n)?.id;
  const cat = await api("POST", "/categories", { kind: "goods", name: "Напої" });
  const sweets = await api("POST", "/categories", { kind: "goods", name: "Солодощі" });
  const goods = [["Вода мінеральна 0,5 л", 18, "шт"], ["Сік яблучний 0,2 л", 24, "шт"], ["Чай чорний, стакан", 20, "шт"], ["Печиво вівсяне вагове", 160, "кг"]];
  const ids = [];
  for (const [i, [name, price, u]] of goods.entries()) {
    const g = await api("POST", "/products", { kind: "goods", name, unit_id: unit(u), category_id: (i < 3 ? cat : sweets)?.id, barcode: i ? null : "2000000009902" });
    if (!g) continue;
    ids.push(g.id); await api("POST", `/products/${g.id}/retail-prices`, { valid_from: today, price: String(price) });
  }
  const sup = (await api("GET", "/suppliers?limit=20")).items[0];
  const rc = await api("POST", "/documents", { kind: "receipt", doc_date: today, supplier_id: sup.id, lines: ids.map((id, i) => ({ product_id: id, qty: i === 3 ? "8" : "48", price: ["11", "15", "6", "98"][i] })) });
  if (rc) await api("POST", `/documents/${rc.id}/post`);
  const fin = (await api("GET", "/products?kind=finished&limit=50")).items;
  for (const f of fin) if (f.price) await api("POST", `/products/${f.id}/retail-prices`, { valid_from: today, price: String(Math.ceil((Number(f.price) * 1.25) / 1) ) });
  await go("Меню", "Товари"); await x.shot("goods");
  await row("Сік").dblclick(); await x.wait(900); console.log("   вкладки товару:", (await p.locator(".ant-modal:visible [role=tab]").allInnerTexts()).join(", "));
  await p.locator(".ant-modal:visible").getByRole("tab", { name: /продажу|Роздр/ }).click(); await x.wait(900);
  await x.shot("goods-price", x.card()); await close();

  // Касири
  const roles = await api("GET", "/roles"); const cashier = (roles.items ?? roles).find((r) => r.code === "cashier");
  for (const [u, n] of [["kasa1", "Гнатюк Оксана"], ["kasa2", "Романюк Ігор"]]) {
    const e = await api("POST", "/employees", { username: u, full_name: n, password: "demo-docs", role_ids: [cashier.id] });
    // Перший вхід паролем зі зміною — без нього PIN не діє
    const ft = await (await fetch(API + "/auth/login", { method: "POST", body: new URLSearchParams({ username: u, password: "demo-docs" }) })).json();
    const cp = await fetch(API + "/auth/change-password", { method: "POST", body: JSON.stringify({ current_password: "demo-docs", new_password: "demo-docs-2" }), headers: { Authorization: `Bearer ${ft.access_token}`, "Content-Type": "application/json" } });
    if (!cp.ok) console.log("   зміна пароля:", cp.status, (await cp.text()).slice(0, 200));
    if (u === "kasa2") await api("PUT", `/employees/${e.id}`, { pin: "2580" });
  }
  await go("Персонал", "Співробітники"); await row("Гнатюк").dblclick(); await x.wait(900);
  await field("PIN для входу").locator("input").fill("1470"); await x.shot("cashier-pin", x.card());
  await x.btn("Зберегти").click(); await x.wait(900); await x.say();

  // Вхід на касі за PIN
  await p.getByRole("button", { name: "Змінити касира" }).click(); await x.wait(1200);
  await x.shot("lock-screen", p.locator(".ant-card").first());
  const pin = async (name, code) => {
    await p.getByRole("button", { name }).click(); await x.wait(500);
    for (const d of code) await p.getByRole("button", { name: d, exact: true }).click();
    await x.wait(2000);
  };
  await pin("Гнатюк Оксана", "1111"); console.log("   невірний PIN:", (await p.locator(".ant-alert:visible").allInnerTexts()).join());
  for (const d of "1470") await p.getByRole("button", { name: d, exact: true }).click(); await x.wait(2500);
  console.log("   меню касира:", (await p.locator(".ant-menu-item:visible").allInnerTexts()).join(", "));
  await x.menu("Каса"); await x.wait(1200);
  console.log("   кнопки каси:", (await p.locator(".pos-cart button:visible").allInnerTexts()).join(", "));
  const tile = async (name, n = 1) => { for (let i = 0; i < n; i++) await p.locator(".pos-tile").filter({ hasText: name }).first().click(); await x.wait(300); };
  const keys = async (s) => { for (const d of s) await p.locator(".ant-modal:visible").last().getByRole("button", { name: d, exact: true }).click(); await x.wait(300); };
  const payBtn = (name) => p.locator(".ant-modal:visible .pos-pay-buttons").getByRole("button", { name, exact: true });
  const pay = async () => { await p.getByRole("button", { name: "Оплата", exact: true }).click(); await x.wait(700); };
  const ok = async () => { await p.getByRole("button", { name: "Оплату проведено" }).click(); await x.wait(1800); };
  const next = async () => { await x.btn("Новий чек").click(); await x.wait(700); };
  await tile("Пиріжок з капустою", 3); await tile("Чай чорний", 2);
  await tile("Печиво"); await x.wait(600);
  await keys(["0", ",", "3", "5", "0"]).catch(async () => { console.log("   клавіші:", (await p.locator(".ant-modal:visible button").allInnerTexts()).join(" ")); });
  await x.shot("pos-weight", x.card()); await x.btn("Готово").click(); await x.wait(500);
  await x.shot("pos");
  await pay(); await keys(["5", "0", "0"]); await x.shot("pos-payment", x.card());
  await payBtn("Провести фіскально").click(); await x.wait(2000);
  await x.shot("pos-done", x.card()); console.log("   чек:", (await x.card().innerText()).replace(/\s+/g, " ")); await next();

  await tile("Хачапурі", 1); await tile("Сік", 1); await pay();
  await p.locator(".ant-modal:visible .ant-segmented-item").filter({ hasText: "Картка" }).click(); await x.wait(300);
  await payBtn("Провести фіскально").click(); await x.wait(1200); await x.shot("pos-card", x.card()); await ok(); console.log("   картка:", (await x.card().innerText()).replace(/\s+/g, " ")); await next();
  await tile("Мініпіца", 2); await pay();
  await p.locator(".ant-modal:visible .ant-segmented-item").filter({ hasText: "Змішана" }).click(); await x.wait(300);
  await keys(["5", "0"]); await x.shot("pos-mixed", x.card());
  await payBtn("Провести").click(); await x.wait(1200); await ok(); console.log("   змішана:", (await x.card().innerText()).replace(/\s+/g, " ")); await next();

  // ПРРО не відповів: справжній чек без ПРРО, а у відповіді — стан «не фіскалізовано»
  await tile("Вертута з сиром", 1);
  const fail = async (r) => {
    const a = await r.fetch({ postData: JSON.stringify({ ...r.request().postDataJSON(), fiscal: false }) });
    const j = await a.json();
    await r.fulfill({ response: a, json: { ...j, fiscal_status: "pending", fiscal_error: "ПРРО не відповів. Повторіть пізніше — удруге чек не проб'ється." } });
  };
  await root.route(/\/api\/pos\/sales/, fail);
  await pay(); await payBtn("Провести фіскально").click(); await x.wait(1800);
  await x.shot("pos-pending", x.card()); await next(); await root.unroute(/\/api\/pos\/sales/, fail);

  await tile("Пиріжок з м'ясом", 2); await p.getByRole("button", { name: "Прибрати" }).first().click(); await x.wait(600);
  // ПРРО очима касира
  await x.menu("ПРРО"); await x.wait(1000); await x.shot("prro");
  await p.getByRole("button", { name: "X-звіт" }).click(); await x.wait(1200); await x.say();
  if (await p.locator(".ant-modal-close:visible").count()) await close();

  // Повернення — право додає адміністратор
  await api("PUT", `/roles/${cashier.id}`, { name: cashier.name, permissions: [...cashier.permissions, "op.returns"] });
  await p.reload(); await x.wait(2500);
  console.log("   після зміни прав:", (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 120));
  await p.getByRole("button", { name: "Увійти за PIN" }).click(); await x.wait(1000);
  await pin("Гнатюк Оксана", "1470");
  await x.menu("Каса"); await x.wait(1200);
  await p.getByRole("button", { name: "Повернення" }).click(); await x.wait(1200); await x.shot("return-list", x.card());
  await p.locator(".ant-modal:visible tbody tr.ant-table-row").last().click(); await x.wait(1200);
  await p.locator(".ant-modal:visible .ant-input-number input").first().fill("1"); await x.wait(300);
  await x.shot("return", x.card());
  await p.locator(".ant-modal:visible .ant-modal-footer .ant-btn-dangerous").click(); await x.wait(1800); console.log("   повернення:", (await x.card().innerText()).replace(/\s+/g, " "));
  await x.btn("Готово").click(); await x.wait(500);

  // Кінець дня: Z-звіт
  await x.menu("ПРРО"); await x.wait(900);
  await p.getByRole("button", { name: "Закрити зміну ПРРО" }).click(); await x.wait(500);
  await p.locator(".ant-popconfirm:visible .ant-btn-primary, .ant-popconfirm:visible .ant-btn-dangerous").last().click(); await x.wait(1500); await x.say();
  if (await p.locator(".ant-modal-close:visible").count()) await close();

  // Журнал і звіти — керівник, на своєму комп'ютері
  const y = h(await open(b, "admin")); const q = y.p;
  await q.context().route(/\/api\/(pos|prro-shift)/, async (r) => {
    const a = await r.fetch().catch(() => null); if (!a) return r.abort().catch(() => {});
    await r.fulfill({ response: a, body: (await a.text()).replace(/NULL-[A-Z]*-?[^"]*?(\d{1,7})?"/g, (_, n) => `40012${(n ?? "73155").padStart(5, "0").slice(-5)}"`) }).catch(() => {});
  });
  await y.menu("Журнал продажів"); await y.wait(1200); await y.shot("sales-journal");
  await q.locator("tbody tr.ant-table-row:visible").last().click(); await y.wait(1200);
  await y.shot("receipt-card", { screenshot: (o) => q.screenshot({ ...o, clip: { x: 720, y: 0, width: 560, height: 570 } }) });
  await q.locator(".ant-drawer-close:visible").click(); await y.wait(600);
  await q.locator("tbody tr.ant-table-row:visible").filter({ hasText: "Без ПРРО" }).first().click(); await y.wait(1200);
  await q.getByRole("button", { name: "Фіскалізувати" }).first().click(); await y.wait(700); await y.shot("fiscalize", y.card());
  await q.locator(".ant-modal:visible .ant-btn").first().click(); await y.wait(600);
  await q.locator(".ant-drawer-close:visible").click(); await y.wait(600);
  await q.getByRole("tab", { name: "Видалення з кошика" }).click(); await y.wait(1000); await y.shot("cart-voids");
  for (const [key, name] of [["sales", "report-sales"], ["shifts", "report-shifts"], ["retail-margin", null]]) {
    await q.goto(`http://localhost:${process.env.DEMO_PORT || 8012}/#/reports?tab=${key}`); await y.wait(1800);
    if (name) await y.shot(name); else console.log("   нижче собівартості:", await q.locator("tbody tr.ant-table-row:visible").count());
  }
  await y.menu("Документи"); await y.wait(900);
  console.log("   документ продажу:", (await q.locator("tbody tr.ant-table-row:visible").filter({ hasText: "Роздрібний" }).allInnerTexts()).join(" / ").replace(/\s+/g, " "));
  await y.menu("Головна"); await y.wait(1200); console.log("   плитка:", (await q.locator(".ant-card:visible").filter({ hasText: "Роздріб сьогодні" }).first().innerText()).replace(/\s+/g, " "));
};
