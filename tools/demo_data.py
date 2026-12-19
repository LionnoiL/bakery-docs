"""Вигадані дані для скріншотів інструкції: асортимент, працівники, рух за місяць.

Запускається з каталогу backend програми (див. demo.sh). Працює лише з базою
bakery_docs — робочу базу не чіпає. Усі назви, ціни, рецептури й люди вигадані.
"""

import os
import random
import sys
from datetime import time, timedelta
from decimal import Decimal

from openpyxl import Workbook
from sqlalchemy import select

from app.core.config import settings as env

assert env.database_url.rsplit("/", 1)[1].startswith("bakery_docs"), "Лише для бази bakery_docs"

from app import demo_seed as d  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models.catalog import WriteoffReason  # noqa: E402
from app.models.document import Document  # noqa: E402
from app.models.employee import Employee, Role  # noqa: E402
from app.models.partner import Shop, Supplier  # noqa: E402
from app.models.product import Product  # noqa: E402
from app.models.recipe import RecipeVersion  # noqa: E402
from app.schemas.document import DocumentIn  # noqa: E402
from app.services import documents as docs  # noqa: E402
from app.services import settings as settings_svc  # noqa: E402
from app.services import workshop  # noqa: E402
from app.services.clock import business_today  # noqa: E402

RENAME = {
    "Пиріжок печений з яблуком/вишнею/абрикосом": "Пиріжок з фруктами",
    "Мініпіца в асортименті": "Мініпіца",
}
PRICES = {
    "Пиріжок з горохом": "18",
    "Пиріжок з капустою": "18",
    "Пиріжок з картоплею": "18",
    "Пиріжок з м'ясом": "27",
    "Пиріжок з сиром": "24",
    "Пиріжок з яйцем і зеленню": "22",
    "Пиріжок з фруктами": "23",
    "Вертута з капустою": "38",
    "Вертута з сиром": "46",
    "Вертута з яйцем і зеленню": "42",
    "Мініпіца": "34",
    "Сосиска в тісті": "29",
    "Хачапурі": "48",
}
WATER, FLAKY, MILK = "Тісто на воді н/ф", "Тісто для вертут н/ф", "Тісто дріжджове на молоці н/ф"
BAG = ("Пакет паперовий", "1", ())
OIL = ("Олія соняшникова", "0.015", ())
RECIPES = {
    "Пиріжок з горохом": ((WATER, "0.09", ()), ("Начинка з гороху н/ф", "0.06", ()), OIL, BAG),
    "Пиріжок з капустою": ((WATER, "0.09", ()), ("Начинка з капусти н/ф", "0.06", ()), OIL, BAG),
    "Пиріжок з картоплею": ((WATER, "0.09", ()), ("Начинка з картоплею н/ф", "0.06", ()), OIL, BAG),
    "Пиріжок з м'ясом": ((WATER, "0.09", ()), ("Начинка м'ясна н/ф", "0.06", ()), OIL, BAG),
    "Пиріжок з яйцем і зеленню": (
        (WATER, "0.09", ()), ("Начинка з яйця і зелені н/ф", "0.06", ()), OIL, BAG),
    "Пиріжок з сиром": ((MILK, "0.08", ()), ("Начинка сирна н/ф", "0.05", ()), BAG),
    "Пиріжок з фруктами": (
        (MILK, "0.08", ()), ("Яблука", "0.04", ("Очищення",)), ("Цукор білий", "0.01", ()), BAG),
    "Вертута з капустою": ((FLAKY, "0.12", ()), ("Начинка з капусти н/ф", "0.12", ()), OIL, BAG),
    "Вертута з сиром": ((FLAKY, "0.12", ()), ("Начинка сирна н/ф", "0.12", ()), BAG),
    "Вертута з яйцем і зеленню": (
        (FLAKY, "0.12", ()), ("Начинка з яйця і зелені н/ф", "0.12", ()), BAG),
    "Мініпіца": (
        (WATER, "0.12", ()), ("Ковбаса варена", "0.04", ()), ("Сир моцарела", "0.03", ()),
        ("Кетчуп", "0.02", ()), BAG),
    "Сосиска в тісті": ((MILK, "0.06", ()), ("Сосиска молочна", "1", ()), BAG),
    "Хачапурі": ((MILK, "0.12", ()), ("Сир сулугуні", "0.06", ()), ("Яйце куряче С1", "1", ()), BAG),
}
LOSSES = {
    "Горох колотий": {"Варіння": "+150"},
    "Капуста білокачанна": {"Очищення": "20", "Тушкування": "15"},
    "Картопля": {"Очищення": "20", "Варіння": "5"},
    "Цибуля ріпчаста": {"Очищення": "12", "Смаження": "30"},
    "Морква": {"Очищення": "12", "Смаження": "25", "Тушкування": "15"},
    "Фарш свино-яловичий": {"Смаження": "20"},
}
FILLINGS = {
    "Зажарка н/ф": ("1", (("Олія соняшникова", "0.1", ()), ("Цибуля ріпчаста", "0.55", ("Смаження",)),
                           ("Морква", "0.35", ("Смаження",)))),
    "Начинка з картоплею н/ф": ("1", (("Картопля", "0.88", ("Варіння",)), ("Зажарка н/ф", "0.1", ()),
                                       ("Сіль кухонна", "0.01", ()))),
    "Начинка з гороху н/ф": ("1", (("Горох колотий", "0.89", ("Варіння",)), ("Зажарка н/ф", "0.1", ()),
                                    ("Сіль кухонна", "0.01", ()))),
    "Начинка з капусти н/ф": ("1", (("Капуста білокачанна", "0.89", ("Тушкування",)),
                                     ("Зажарка н/ф", "0.1", ()), ("Сіль кухонна", "0.01", ()))),
}


def new(name: str) -> str:
    return RENAME.get(name, name)


def ean(n: int) -> str:
    """Внутрішній штрихкод (префікс 20) з контрольною цифрою."""
    body = f"20{n:010d}"
    total = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(body))
    return body + str(-total % 10)


# Підміна вмісту типового демо-набору вигаданими значеннями.
d.PRICES = PRICES
d.RECIPES = RECIPES
d.FINISHED = tuple((new(r[0]), r[1], 10 * round(r[2] / 11), *r[3:]) for r in d.FINISHED)
d.RAW = tuple((*r[:4], LOSSES.get(r[0], r[4]), *r[5:]) for r in d.RAW)
d.SEMIS = tuple(
    (r[0], r[1], FILLINGS[r[0]][0], r[3], FILLINGS[r[0]][1]) if r[0] in FILLINGS else r
    for r in d.SEMIS
)

STAFF = (
    ("sklad", "Петренко Олег", "storekeeper"),
    ("tsekh", "Савчук Марія", "workshop"),
    ("tehnolog", "Кравець Наталія", "technologist"),
    ("buh", "Лисенко Ірина", "accountant"),
)
RECEIPTS = (
    ("ТОВ «Млин-Демо»", (("Борошно пшеничне в/г", 100, "18.50"), ("Цукор білий", 20, "32"),
                          ("Сіль кухонна", 5, "12"), ("Горох колотий", 10, "38"),
                          ("Олія соняшникова", 10, "68"), ("Дріжджі пресовані", 2, "95"),
                          ("Пакет паперовий", 600, "1.10"))),
    ("ТОВ «Молочарня-Демо»", (("Молоко 2,5%", 40, "36"), ("Масло вершкове 72,5%", 8, "320"),
                               ("Сир кисломолочний 9%", 25, "150"), ("Сир сулугуні", 8, "330"),
                               ("Яйце куряче С1", 360, "5.20"), ("Сир моцарела", 3, "310"))),
    ("ФОП Овочі-Демо", (("Капуста білокачанна", 30, "14"), ("Картопля", 30, "16"),
                         ("Цибуля ріпчаста", 15, "15"), ("Морква", 10, "17"), ("Яблука", 15, "28"),
                         ("Зелень (кріп, петрушка)", 2, "160"), ("Цибуля зелена", 2, "140"))),
    ("ТОВ «М'ясна лавка-Демо»", (("Фарш свино-яловичий", 12, "210"), ("Сосиска молочна", 200, "9.50"),
                                  ("Ковбаса варена", 5, "240"))),
)


def main() -> None:
    rnd = random.Random(7)
    with SessionLocal() as db:
        d.run_demo(db)
        boss = db.scalar(select(Employee).where(Employee.username == "admin"))
        boss.full_name, boss.must_change_password = "Мельник Ганна", False
        boss.password_hash = hash_password("demo-docs")
        people = {}
        for login, name, role in STAFF:
            e = Employee(username=login, full_name=name, password_hash=hash_password("demo-docs"),
                         must_change_password=False)
            e.roles = [db.scalar(select(Role).where(Role.code == role))]
            db.add(e)
            people[role] = e
        cfg = settings_svc.get_settings(db)
        cfg.allow_negative_stock = False
        cfg.backup_enabled = False
        cfg.money_since = business_today().replace(day=1)
        cfg.smtp_host, cfg.smtp_port, cfg.smtp_security = "localhost", int(os.environ.get("DEMO_SMTP_PORT", 2525)), "none"
        cfg.smtp_from = "pekarnya@example.com"
        db.flush()

        pid = {p.name: p.id for p in db.scalars(select(Product).where(Product.deleted_at.is_(None)))}
        for i, name in enumerate(PRICES, 1):
            db.get(Product, pid[name]).barcode = ean(i)
        for x in db.scalars(select(Document)):
            x.comment, x.doc_time = "Початкові залишки", time(7, 30)
        for v in db.scalars(select(RecipeVersion)):
            v.comment = None
        shops = list(db.scalars(select(Shop).order_by(Shop.id)))
        for s in shops:  # у демо-сіді вони «Магазин «…»», а в програмі — торгові точки
            s.name = s.name.replace("Магазин", "Точка", 1)
        semis = [(p.id, p.name) for p in db.scalars(
            select(Product).where(Product.kind == "semi", Product.deleted_at.is_(None)))]
        suppliers = {s.name: s.id for s in db.scalars(select(Supplier))}
        today, keeper = business_today(), people["storekeeper"]

        def doc(kind, on, at, lines, *, post=True, who=keeper, **head):
            x, _ = docs.create(db, kind, DocumentIn(doc_date=on, doc_time=at, lines=lines, **head),
                               who, can_override_price=True)
            if post:
                docs.post(db, x, who)
            return x

        names, spoiled = list(PRICES), db.scalar(
            select(WriteoffReason.id).where(WriteoffReason.name == "Псування сировини"))
        for back in range(today.day - 1, 0, -1):
            on = today - timedelta(days=back)
            n = today.day - back
            if n % 3 == 1:
                for k, (sup, items) in enumerate(RECEIPTS):
                    doc("receipt", on, time(8, 10 + 12 * k), supplier_id=suppliers[sup],
                        supplier_invoice=f"{1200 + n * 7 + k}",
                        lines=[{"product_id": pid[a], "qty": q, "price": Decimal(p)}
                               for a, q, p in items])
            # Зранку готують н/ф із запасом: до вечора щось лишається на складі.
            doc("production", on, time(6, 30), [
                {"product_id": i, "qty": 9 if "Тісто" in n else 3} for i, n in semis])
            made = {x: rnd.randrange(12, 40, 4) for x in rnd.sample(names, 6)}
            doc("production", on, time(12, 40),
                [{"product_id": pid[x], "qty": q} for x, q in made.items()])
            for k, shop in enumerate(shops):
                doc("transfer", on, time(14, 5 + 10 * k), shop_id=shop.id,
                    lines=[{"product_id": pid[x], "qty": q // (3, 4, 6)[k % 3]} for x, q in made.items()])
            if n % 6 == 0:
                doc("writeoff", on, time(17, 30), reason_id=spoiled, comment="Прокисло",
                    lines=[{"product_id": pid["Молоко 2,5%"], "qty": 2}])
        # Сьогодні: ранковий випуск проведено, цех вносить далі.
        doc("production", today, time(9, 20), [{"product_id": pid[x], "qty": q} for x, q in (
            ("Пиріжок з капустою", 40), ("Пиріжок з картоплею", 40), ("Пиріжок з м'ясом", 30),
            ("Вертута з сиром", 24), ("Сосиска в тісті", 30))])
        for x, q in (("Пиріжок з сиром", 24), ("Хачапурі", 16), ("Пиріжок з сиром", 12)):
            workshop.add(db, people["workshop"], pid[x], Decimal(q))
        db.commit()
    # Файл для розділу про імпорт: три правильні рядки й один з помилкою в назві.
    wb = Workbook()
    wb.active.append(["Код", "Назва*", "Ціна*", "Діє з"])
    for name, price in (("Хачапурі", 47.5), ("Мініпіца", 33), ("Сосиска в тісті", 28.5),
                        ("Сосиска в тесті", 28.5)):
        wb.active.append([None, name, price, None])
    wb.save(sys.argv[1])
    print("Демо-дані для інструкції готові")


main()
