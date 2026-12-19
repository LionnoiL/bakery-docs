// Етап 6 — довідка: справжні тексти повідомлень (друкуються для звірки з content/6-reference.txt) і приклад на екрані.
const API = `http://localhost:${process.env.DEMO_PORT || 8012}/api`;
module.exports = async (b, { open, h }) => {
  const enter = async (username, password = "demo-docs") =>
    fetch(API + "/auth/login", { method: "POST", body: new URLSearchParams({ username, password }) });
  const t = await (await enter("admin")).json();
  const api = async (method, url, body, label) => {
    const a = await fetch(API + url, { method, body: body && JSON.stringify(body), headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json" } });
    const text = await a.text(); let j = null; try { j = JSON.parse(text); } catch { /* порожньо */ }
    if (label || !a.ok) console.log("  ", label ?? "ПОМИЛКА " + url, "→", a.status, typeof j?.detail === "string" ? j.detail : a.ok ? "" : text.slice(0, 200));
    return j;
  };
  const today = (await api("GET", "/reports/dashboard?period=week")).today;
  const plus = (d, n) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const find = async (kind, q) => (await api("GET", `/products?kind=${kind}&search=${encodeURIComponent(q)}&limit=5`)).items[0];
  const pie = await find("finished", "Пиріжок з капустою"), roll = await find("finished", "Вертута з сиром"), flour = await find("raw", "Борошно пшеничне"), potato = await find("raw", "Картопля");
  const shop = (await api("GET", "/shops?limit=5")).items[0], sup = (await api("GET", "/suppliers?limit=5")).items[0];
  const doc = async (label, body, post = true) => {
    const d = await api("POST", "/documents", { doc_date: today, ...body }, label + " (зберегти)");
    if (d?.id && post) await api("POST", `/documents/${d.id}/post`, null, label + " (провести)");
    return d;
  };
  await doc("майбутня дата", { kind: "production", doc_date: plus(today, 2), lines: [{ product_id: pie.id, qty: "1" }] });
  await doc("без рядків", { kind: "production", lines: [] });
  await doc("дробові штуки", { kind: "production", lines: [{ product_id: pie.id, qty: "1.5" }] });
  await doc("бракує", { kind: "transfer", shop_id: shop.id, lines: [{ product_id: pie.id, qty: "9000" }] });
  await doc("прихід без ціни", { kind: "receipt", supplier_id: sup.id, lines: [{ product_id: flour.id, qty: "1" }] });
  const fresh = await api("POST", "/products", { kind: "finished", name: "Рогалик з маком" }, "новий виріб");
  await doc("без ціни переміщення", { kind: "transfer", shop_id: shop.id, lines: [{ product_id: fresh.id, qty: "1" }] });
  await doc("без техкарти", { kind: "production", lines: [{ product_id: fresh.id, qty: "1" }] });
  await api("POST", "/products", { kind: "finished", name: "Рогалик з маком" }, "дубль назви");
  await api("POST", "/products", { kind: "finished", name: "Рогалик", barcode: pie.barcode }, "дубль штрихкоду");
  await api("DELETE", `/products/${flour.id}`, null, "видалити сировину");
  await api("DELETE", `/suppliers/${sup.id}`, null, "видалити постачальника");
  await api("POST", `/products/${pie.id}/prices`, { valid_from: plus(today, 5), price: "30" }, "ціна");
  await api("POST", `/products/${pie.id}/prices`, { valid_from: plus(today, 5), price: "31" }, "ціна на ту саму дату");

  // Файл обміну: позиція зі штрихкодом і без нього
  await api("PUT", "/settings", { smtp_host: "localhost", smtp_port: Number(process.env.DEMO_SMTP_PORT || 2525) });
  const d = await doc("переміщення", { kind: "transfer", shop_id: shop.id, lines: [{ product_id: pie.id, qty: "3" }, { product_id: roll.id, qty: "2" }] });
  if (!shop.emails?.length) console.log("   у точки немає пошти");
  await api("POST", `/documents/${d.id}/send`, null, "відправити");

  await doc("інвентаризація", { kind: "inventory", lines: [{ product_id: potato.id, qty: "100" }] });
  await doc("після інвентаризації", { kind: "receipt", doc_date: plus(today, -1), supplier_id: sup.id, lines: [{ product_id: flour.id, qty: "1", price: "18" }] });

  // Приклад на екрані: переміщення виробу без ціни
  const x = h(await open(b, "sklad")); const { p } = x;
  await x.menu("Документи");
  await x.create("Переміщення"); await x.pick("Торгова точка", "Ринок"); await x.line("Рогалик", 5);
  await x.btn("Зберегти й провести").click(); await x.wait(700); await x.say(); await x.shot("message-example");

  // Вхід
  for (let i = 0; i < 6; i++) { const a = await enter("tsekh", "ne-toi"); console.log("   вхід", i + 1, a.status, (await a.json()).detail); }
};
