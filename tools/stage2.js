// Етап 2 — меню, рецептури, ціни, довідники, імпорт.
const path = require("path");
module.exports = async (b, { open, h }) => {
  const x = h(await open(b, "admin"));
  const { p } = x;
  const go = async (name) => {
    await p.getByRole("menuitem", { name: "Меню" }).click(); await x.wait(400);
    await p.locator(".ant-menu-item:visible").filter({ hasText: new RegExp(`^${name}$`) }).last().click(); await x.wait(1200);
  };
  const row = (text) => p.locator("tbody tr.ant-table-row:visible").filter({ hasText: text }).first();
  const tab = async (name) => { await p.locator(".ant-modal:visible").getByRole("tab", { name, exact: true }).click(); await x.wait(1000); };
  const tool = async (name) => { await p.getByRole("button", { name, exact: true }).last().click(); await x.wait(800); };
  const close = async () => { await p.locator(".ant-modal-close:visible").last().click(); await x.wait(600); };

  // Сировина
  await go("Сировина");
  await row("Картопля").click();
  await x.shot("raw-list");
  await row("Картопля").dblclick(); await x.wait(1000);
  await x.shot("raw-card", x.card());
  const tabs = await p.locator(".ant-modal:visible [role=tab]:visible").allInnerTexts();
  console.log("   вкладки сировини:", tabs.join(", "));
  await tab(tabs.find((t) => /втрат/i.test(t)));
  await x.shot("raw-losses", x.card());
  await close();

  // Напівфабрикат
  await go("Напівфабрикати");
  await row("Начинка з картоплею").dblclick(); await x.wait(900);
  await tab("Техкарта");
  await x.shot("semi-recipe", x.card());
  await tab("Де використовується");
  await x.shot("semi-used", x.card());
  await close();

  // Виріб
  await go("Продукція");
  await row("Пиріжок з картоплею").click();
  await x.shot("products");
  await row("Пиріжок з картоплею").dblclick(); await x.wait(1000);
  console.log("   вкладки виробу:", (await p.locator(".ant-modal:visible [role=tab]:visible").allInnerTexts()).join(", "));
  await x.shot("product-card", x.card());
  await tab("Техкарта");
  await x.shot("recipe", x.card());
  await p.locator(".ant-modal:visible").getByRole("button", { name: "Нова версія з дати…" }).click(); await x.wait(1500);
  await x.shot("recipe-edit", x.card());
  await p.locator(".ant-modal:visible").last().getByRole("spinbutton").nth(1).fill("95"); await x.wait(300);
  await x.btn("Зберегти").click(); await x.wait(1200); await x.say();
  console.log("   версії:", (await p.locator(".ant-modal:visible tbody tr.ant-table-row:visible").allInnerTexts()).slice(0, 2).join(" / ").replace(/\s+/g, " "));
  await tab("Собівартість");
  await x.shot("costing", x.card());
  await tab("Склад і алергени");
  await x.shot("composition", x.card());
  await close();

  // Ціна: виправлення помилкового запису
  await row("Вертута з сиром").dblclick(); await x.wait(900);
  await tab("Ціни");
  await p.locator(".ant-modal:visible tbody tr.ant-table-row:visible").first().click(); await x.wait(300);
  await x.shot("prices", x.card());
  await p.locator(".ant-modal:visible").getByRole("button", { name: "Змінити" }).click(); await x.wait(700);
  await p.locator(".ant-modal:visible").last().getByRole("spinbutton").fill("44.5");
  await x.shot("price-edit", x.card());
  await x.btn("Зберегти").click(); await x.wait(900); await x.say();
  await close();

  // Проведене переміщення зі старою ціною: скасувати й провести знову
  await x.menu("Документи");
  await p.locator(".ant-select").filter({ hasText: "Усі види" }).click(); await x.wait(300);
  await p.locator(".ant-select-item-option:visible").filter({ hasText: "Переміщення" }).click();
  await p.keyboard.press("Escape"); await x.wait(1200);
  const price = async () => (await p.locator(".ant-modal:visible tbody tr.ant-table-row:visible").filter({ hasText: "Вертута з сиром" }).allInnerTexts()).join("").replace(/\s+/g, " ");
  const n = await p.locator("tbody tr.ant-table-row:visible").count();
  for (let i = 0; i < n; i++) {
    await p.locator("tbody tr.ant-table-row:visible").nth(i).dblclick(); await x.wait(900);
    const before = await price();
    if (!before) { await close(); continue; }
    console.log("   до:", before);
    await x.btn("Скасувати проведення").click(); await x.wait(400);
    await p.locator(".ant-popover:visible").getByRole("button", { name: "Так" }).click(); await x.wait(1000);
    await x.btn("Зберегти й провести").click(); await x.wait(1200); await x.say();
    console.log("   після:", await price());
    await close();
    break;
  }

  // Масова зміна цін
  await go("Продукція");
  await tool("Змінити ціни переміщення");
  await p.locator(".ant-modal:visible .ant-select").first().click(); await x.wait(400);
  await p.locator(".ant-select-tree-title:visible").filter({ hasText: "Пиріжки" }).click(); await x.wait(300);
  await p.locator(".ant-modal:visible").getByRole("spinbutton").fill("5");
  await x.btn("Перевірити").click(); await x.wait(1000);
  await x.shot("mass-prices", x.card());
  await x.btn("Скасувати").click(); await x.wait(500);

  // Копія виробу
  await row("Вертута з сиром").click();
  await tool("Копіювати з техкартою");
  await x.shot("copy-product", x.card());
  await x.btn("Скасувати").click(); await x.wait(500);

  // Імпорт цін
  await p.getByRole("button", { name: "Імпорт з Excel" }).click(); await x.wait(500);
  await p.locator(".ant-modal:visible .ant-segmented-item").filter({ hasText: "Ціни переміщення" }).click(); await x.wait(400);
  await p.locator(".ant-modal:visible input[type=file]").setInputFiles(path.join(__dirname, "..", ".demo", process.env.DEMO_N || "", "prices.xlsx")); await x.wait(1500);
  await x.shot("import-prices", x.card());
  await x.btn("Застосувати").click(); await x.wait(1200); await x.say();
  console.log("   у списку:", (await row("Мініпіца").innerText()).replace(/\s+/g, " "));
  await p.getByRole("button", { name: /Експорт/ }).first().click(); await x.wait(500);
  await x.shot("export-menu");
  await p.keyboard.press("Escape");

  // Заміна сировини в техкартах
  await go("Сировина");
  await row("Сир сулугуні").click();
  await tool("Замінити в техкартах");
  await p.locator(".ant-modal:visible .ant-select").first().click();
  await p.keyboard.type("моцарела", { delay: 20 }); await x.wait(1000);
  await p.locator(".ant-select-item-option:visible").first().click(); await x.wait(300);
  await x.btn("Перевірити").click(); await x.wait(1000);
  await x.shot("mass-replace", x.card());
  await x.btn("Скасувати").click(); await x.wait(500);

  // Видалення використаної сировини
  await row("Картопля").click();
  await p.getByRole("button", { name: "Видалити", exact: true }).click(); await x.wait(400);
  await p.locator(".ant-popover:visible").getByRole("button", { name: /Так|Видалити/ }).last().click(); await x.wait(800); await x.say();

  // Довідники
  await x.wait(4000); // повідомлення має зникнути зі знімка
  await go("Довідники");
  await x.shot("dictionaries");
  await p.getByRole("tab", { name: "Способи обробки" }).click(); await x.wait(900);
  console.log("   способи:", (await p.locator(".ant-tabs-tabpane-active tbody tr.ant-table-row, .ant-tabs-content-active tbody tr.ant-table-row, tbody tr.ant-table-row:visible").allInnerTexts()).slice(0, 12).join("; ").replace(/\s+/g, " "));

  // Контрагенти
  await x.menu("Постачальники");
  await row("Млин").dblclick(); await x.wait(900);
  await x.shot("supplier-card", x.card());
  await close();
  await x.menu("Торгові точки");
  await row("Ринок").dblclick(); await x.wait(900);
  await x.shot("shop-card", x.card());
};
