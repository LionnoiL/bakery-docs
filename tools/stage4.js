// Етап 4 — звіти й гроші.
const API = `http://localhost:${process.env.DEMO_PORT || 8012}/api`;
module.exports = async (b, { open, h, PHONE }) => {
  const login = async (user) => {
    const t = await (await fetch(API + "/auth/login", { method: "POST", body: new URLSearchParams({ username: user, password: "demo-docs" }) })).json();
    return async (method, url, body) => {
      const a = await fetch(API + url, { method, body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" } });
      if (!a.ok) console.log("   API", method, url, a.status, (await a.text()).slice(0, 200));
      return a.status === 204 ? null : a.json().catch(() => null);
    };
  };
  const api = await login("admin");
  const now = new Date();
  const day = (d) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const last = now.getDate() - 1; // вчора; сценарій розрахований на середину місяця
  const find = async (q) => (await api("GET", `/products?kind=raw&kind=finished&search=${encodeURIComponent(q)}&limit=5`)).items[0];
  const post = async (body) => {
    const d = await api("POST", "/documents", body);
    if (d?.id) await api("POST", `/documents/${d.id}/post`);
    return d;
  };
  const flour = await find("Борошно пшеничне"), potato = await find("Картопля"), butter = await find("Масло вершкове");
  const pie = await find("Пиріжок з капустою");
  const suppliers = (await api("GET", "/suppliers?limit=20")).items;
  const reasons = (await api("GET", "/writeoff-reasons")).items;
  const sup = (t) => suppliers.find((s) => s.name.includes(t)).id, why = (t) => reasons.find((r) => r.name.includes(t)).id;
  // Різні ціни закупівлі, різні причини списання, інвентаризація з нестачею й надлишком
  await post({ kind: "receipt", doc_date: day(last - 2), supplier_id: sup("Млин"), supplier_invoice: "1340", lines: [{ product_id: flour.id, qty: "50", price: "19.80" }] });
  await post({ kind: "receipt", doc_date: day(last), supplier_id: sup("Овочі"), supplier_invoice: "88", lines: [{ product_id: flour.id, qty: "25", price: "20.40" }] });
  await post({ kind: "writeoff", doc_date: day(last), reason_id: why("Брак"), lines: [{ product_id: pie.id, qty: "6" }] });
  await post({ kind: "writeoff", doc_date: day(last), reason_id: why("дегустація"), lines: [{ product_id: pie.id, qty: "4" }] });
  const bal = (await api("GET", "/reports/stock-balance?kind=raw")).rows ?? [];
  const left = (p) => Number(bal.find((r) => r.product_id === p.id)?.qty ?? 0);
  console.log("   залишки:", left(potato), left(butter));
  await post({ kind: "inventory", doc_date: day(now.getDate()), lines: [
    { product_id: potato.id, qty: String(Math.round((left(potato) - 1.5) * 1000) / 1000) },
    { product_id: butter.id, qty: String(Math.round((left(butter) + 0.4) * 1000) / 1000) }] });
  await api("PUT", "/settings", { min_markup_percent: "200" });

  const x = h(await open(b, "admin"));
  const { p } = x;
  const tab = async (name) => { await p.getByRole("tab", { name, exact: true }).click(); await x.wait(1300); };
  const row = (text) => p.locator("tbody tr.ant-table-row:visible").filter({ hasText: text }).first();
  const rows = async (n = 4) => console.log("     ", (await p.locator("tbody tr.ant-table-row:visible").allInnerTexts()).slice(0, n).join(" / ").replace(/\s+/g, " "));
  const total = async () => console.log("      разом:", (await p.locator("tfoot:visible, .ant-table-summary:visible").allInnerTexts()).join(" ").replace(/\s+/g, " "));
  const group = async (name) => {
    await p.locator(".ant-select:visible").filter({ hasText: /^(За|Нижче|Торгова)/ }).first().click(); await x.wait(400);
    await p.locator(".ant-select-item-option:visible").filter({ hasText: name }).click(); await x.wait(1200);
  };
  await x.menu("Звіти"); await x.wait(800);
  console.log("   вкладки:", (await p.locator("[role=tab]:visible").allInnerTexts()).join(", "));
  await x.shot("report-balance"); await rows(); await total();
  await p.locator(".ant-segmented:visible").getByText("Напівфабрикати", { exact: true }).click(); await x.wait(1300);
  await x.shot("report-balance-semi"); await rows(6);
  await p.locator(".ant-segmented:visible").getByText("Сировина", { exact: true }).click(); await x.wait(1000);
  await tab("Рух"); await x.shot("report-movement");
  await row("Картопля").dblclick(); await x.wait(1200);
  await x.shot("report-movement-details", x.card());
  await p.locator(".ant-modal-close:visible").last().click(); await x.wait(500);
  await tab("Виробництво"); await x.shot("report-production"); await total();
  await tab("Переміщення"); await x.shot("report-transfers"); await rows(); await total();
  await row("").dblclick(); await x.wait(1200); console.log("   розшифровка:", (await p.locator(".ant-modal:visible .ant-modal-title").allInnerTexts()).join());
  if (await p.locator(".ant-modal-close:visible").count()) { await p.locator(".ant-modal-close:visible").last().click(); await x.wait(500); }
  await tab("Витрата сировини"); await rows(2);
  await tab("Закупівлі"); await x.shot("report-purchases");
  await row("Борошно").dblclick(); await x.wait(1200); await x.shot("report-price-history", x.card());
  await p.locator(".ant-modal-close:visible").last().click(); await x.wait(500);
  await tab("Списання"); await x.shot("report-writeoffs"); await rows(5); await total();
  await tab("Низька націнка"); await rows(6); await x.shot("report-low-margin");
  await tab("Звіт власника"); await x.shot("report-owner"); await rows(); await total();

  // Експорт
  const [file] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Експорт в Excel" }).click()]);
  console.log("   файл:", file.suggestedFilename());

  // Головна керівника
  await x.menu("Головна"); await x.wait(1500); await x.shot("home-owner");
  const ph = h(await open(b, "admin", PHONE)); await ph.wait(1500);
  console.log("   телефон:", (await ph.p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 400));
  await ph.shot("phone-home"); await ph.p.context().close();

  // Гроші
  await x.menu("Налаштування"); await p.getByRole("tab", { name: "Гроші" }).click(); await x.wait(800);
  await p.locator(".ant-switch:visible").first().click(); await x.wait(1200); await x.say();
  await x.wait(3500); await x.shot("money-settings");
  await x.menu("Гроші"); await x.wait(800);
  await p.getByRole("tab", { name: "Статті" }).click(); await x.wait(700);
  await p.getByRole("button", { name: "Створити" }).first().click(); await x.wait(400);
  await p.getByRole("menuitem", { name: "Стаття приходу" }).last().click(); await x.wait(600);
  await p.locator(".ant-modal:visible input").first().fill("Оплата від точок");
  await x.btn("Зберегти").click(); await x.wait(4000);
  await x.shot("money-articles");
  const arts = await api("GET", "/money/articles");
  const art = (dir, t) => (arts.items ?? arts).find((a) => a.direction === dir && a.name.includes(t)).id;
  for (const [kind, d, account, amount, article, comment, to] of [
    ["in", 1, "cash", "3500", ["in", "Початковий"]], ["in", 1, "bank", "12400", ["in", "Початковий"]],
    ["in", 5, "bank", "18250", ["in", "точок"], "Точка «Центральний»"], ["out", 6, "bank", "9860", ["out", "постачальнику"], "ТОВ «Молочарня-Демо»"],
    ["transfer", 7, "bank", "8000", null, null, "cash"], ["in", 12, "bank", "16900", ["in", "точок"], "Точка «Ринок»"],
    ["out", 12, "bank", "7200", ["out", "постачальнику"], "ТОВ «М'ясна лавка-Демо»"], ["out", 13, "cash", "640", ["out", "Господарські"], "Миючі засоби"]]) {
    const m = await api("POST", "/money/docs", { kind, doc_date: day(d), account, to_account: to ?? null, amount, article_id: article ? art(...article) : null, comment: comment ?? null });
    if (m?.id) await api("POST", `/money/docs/${m.id}/post`);
  }
  await p.reload(); await x.wait(2000);
  await p.getByRole("tab", { name: "Документи" }).click(); await x.wait(900);
  const create = async (kind) => {
    await p.getByRole("button", { name: "Створити" }).first().click(); await x.wait(400);
    await p.getByRole("menuitem", { name: kind }).last().click(); await x.wait(700);
  };
  const article = async (t) => {
    await p.locator(".ant-modal:visible .ant-form-item").filter({ hasText: "Стаття" }).locator(".ant-select").click(); await x.wait(400);
    await p.locator(".ant-select-item-option:visible").filter({ hasText: t }).click(); await x.wait(300);
  };
  await create("Видаток грошей");
  await p.getByLabel("Сума").fill("20000"); await article("Зарплата");
  await x.btn("Зберегти й провести").click(); await x.wait(900); await x.say();
  await p.getByLabel("Сума").fill("6000");
  await p.locator(".ant-modal:visible .ant-modal-title").click(); await x.wait(3500);
  await x.shot("money-doc", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(900); await x.say(); await x.wait(3500);
  await row("Зарплата").click(); await x.shot("money");
  await x.menu("Звіти"); await tab("Рух грошей"); await x.shot("report-money"); await rows(20);

  // Хто що бачить
  for (const u of ["sklad", "tehnolog", "buh"]) {
    const q = await open(b, u);
    await q.getByRole("menuitem", { name: "Звіти" }).click(); await q.waitForTimeout(1200);
    console.log("  ", u, ":", (await q.locator("[role=tab]:visible").allInnerTexts()).join(", "), "| сума:", await q.locator("th:visible").filter({ hasText: /Сума|Собівартість/ }).count());
    await q.context().close();
  }
};
