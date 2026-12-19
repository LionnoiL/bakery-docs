// Етап 1 — щоденна робота.
module.exports = async (b, { open, h, PHONE }) => {
  let x = h(await open(b));
  await x.shot("login", x.p.locator(".ant-card"));

  x = h(await open(b, "sklad"));
  await x.shot("home");
  await x.menu("Документи");
  await x.p.locator("tbody tr.ant-table-row").nth(2).click();
  await x.shot("documents");
  await x.p.getByRole("button", { name: "Створити" }).first().click();
  await x.shot("documents-create");
  await x.p.keyboard.press("Escape");

  // Прихід
  await x.p.reload(); await x.wait(1500);
  await x.create("Прихід");
  await x.pick("Постачальник", "Млин");
  await x.p.getByLabel("Номер накладної постачальника").fill("1318");
  await x.line("Борошно пшеничне", 50, 18.9);
  await x.line("Цукор білий", 7);
  await x.p.getByLabel("Сума Цукор білий").fill("230"); // ціна рахується сама: 32,86
  await x.line("Дріжджі", 1, 96);
  await x.shot("receipt", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(900); await x.say();

  // Виробництво
  await x.create("Виробництво");
  await x.line("Пиріжок з картоплею", 24);
  await x.line("Вертута з капустою", 12);
  await x.btn("Зберегти").click(); await x.wait(900); await x.say();
  await x.shot("production", x.card());
  await x.p.getByRole("tab", { name: /Буде списано/ }).click();
  await x.shot("production-uses", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(900); await x.say();

  // Нестача
  await x.create("Виробництво");
  await x.line("Хачапурі", 900);
  await x.btn("Зберегти й провести").click(); await x.wait(500); await x.say();
  await x.shot("shortage");
  await x.btn("Видалити").click(); await x.wait(400);
  await x.p.locator(".ant-popconfirm:visible, .ant-popover:visible").getByRole("button", { name: "Так" }).click();
  await x.wait(900); await x.say();

  // Цех з телефона
  const t = h(await open(b, "tsekh", PHONE));
  await t.shot("workshop");
  await t.p.getByRole("button", { name: /Пиріжок з фруктами/ }).click(); await t.wait(500);
  await t.p.locator(".ant-modal input").fill("18");
  await t.shot("workshop-qty");
  await t.p.getByRole("button", { name: "Додати" }).click(); await t.wait(500); await t.say();
  await t.p.getByText(/Мої записи/).click(); await t.wait(3200);
  await t.shot("workshop-mine");
  // Начинка — на склад, пиріжки — одразу на торгову точку.
  await t.p.getByText(/^Вироби$/).click(); await t.wait(500);
  await t.p.getByRole("button", { name: /Начинка з капусти/ }).click(); await t.wait(500);
  await t.p.locator(".ant-modal input").fill("5");
  await t.p.getByRole("button", { name: "Додати" }).click(); await t.wait(600); await t.say();
  await t.p.locator(".workshop-places").getByText("Центральний").click(); await t.wait(500);
  await t.p.getByRole("button", { name: /Пиріжок з капустою/ }).click(); await t.wait(500);
  await t.p.locator(".ant-modal input").fill("30"); await t.wait(3500);
  await t.shot("workshop-shop");
  await t.p.getByRole("button", { name: "Додати" }).click(); await t.wait(600); await t.say();

  // Чернетка цеху в «Документах»
  await x.p.reload(); await x.wait(1500);
  await x.p.locator(".ant-select").filter({ hasText: "Усі статуси" }).click();
  await x.p.locator(".ant-select-item-option:visible").filter({ hasText: "Чернетки" }).click();
  await x.wait(900);
  const draft = x.p.locator("tbody tr.ant-table-row").filter({ hasText: "Внесено з цеху" }).filter({ hasText: "Виробництво" }).first();
  await draft.click();
  await x.shot("workshop-draft");
  await draft.dblclick(); await x.wait(1000);
  await x.btn("Зберегти й провести").click(); await x.wait(1000); await x.say();
  // Переміщення з цеху: під час проведення виникає й випуск.
  const move = x.p.locator("tbody tr.ant-table-row").filter({ hasText: "Внесено з цеху" }).filter({ hasText: "Переміщення" }).first();
  await move.dblclick(); await x.wait(1000);
  await x.shot("workshop-transfer", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(1200); await x.say();
  await t.p.reload(); await t.wait(1500);
  await t.p.getByText(/Мої записи/).click(); await t.wait(500);
  console.log("   у цеху після проведення:", (await t.p.locator(".workshop-entry").first().innerText()).replace(/\n/g, " "));

  // Переміщення
  await x.p.reload(); await x.wait(1500);
  await x.create("Переміщення");
  await x.pick("Торгова точка", "Центральний");
  await x.line("Пиріжок з капустою", 20);
  await x.line("Пиріжок з м'ясом", 15);
  await x.line("Вертута з сиром", 12);
  await x.line("Сосиска в тісті", 15);
  await x.shot("transfer", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(1000); await x.say();
  await x.shot("transfer-posted", x.card());
  await x.btn("Відправити").click(); await x.wait(500);
  await x.shot("transfer-send");
  await x.p.locator(".ant-popover:visible").getByRole("button", { name: "Відправити" }).click();
  await x.wait(1500); await x.say();
  await x.p.getByRole("tab", { name: /Відправки/ }).click();
  await x.shot("transfer-sent", x.card());
  await x.btn("Скасувати проведення").click(); await x.wait(500);
  console.log("   скасування:", (await x.p.locator(".ant-popover:visible").innerText()).replace(/\n/g, " "));
  await x.p.locator(".ant-popover:visible").getByRole("button", { name: "Ні" }).click(); await x.wait(300);
  await x.btn("Копіювати").click(); await x.wait(1200); await x.say();
  console.log("   копія:", await x.p.locator(".ant-modal-title:visible").last().innerText());
  await x.p.locator(".ant-modal-close:visible").last().click(); await x.wait(500);

  // Списання
  await x.create("Списання");
  await x.p.locator(".ant-modal:visible .ant-form-item").filter({ hasText: "Причина" }).locator(".ant-select").click();
  await x.wait(400);
  console.log("   причини:", (await x.p.locator(".ant-select-item-option:visible").allInnerTexts()).join(", "));
  await x.p.locator(".ant-select-item-option:visible").filter({ hasText: "Брак виробництва" }).click();
  await x.line("Пиріжок з картоплею", 3);
  await x.p.getByLabel("Коментар").last().fill("Підгоріли на другому листі");
  await x.shot("writeoff", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(900); await x.say();

  // Інвентаризація
  await x.create("Інвентаризація");
  await x.btn("Заповнити всіма позиціями").click(); await x.wait(1200); await x.say();
  await x.p.getByLabel(/^Кількість Борошно/).fill("560");
  await x.p.getByLabel(/^Кількість Горох/).fill("60");
  await x.btn("Зберегти").click(); await x.wait(1500); await x.say();
  await x.shot("inventory", x.card());
  await x.btn("Зберегти й провести").click(); await x.wait(1500); await x.say();
  // Заднім числом після інвентаризації — відмова.
  await x.create("Прихід");
  await x.pick("Постачальник", "Овочі");
  await x.line("Картопля", 5, 16);
  await x.btn("Зберегти й провести").click(); await x.wait(700); await x.say();
};
