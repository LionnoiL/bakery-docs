"""Складає index.html з розміток етапів (content/*.txt): зміст, заголовки, скріншоти."""

import html
import pathlib
import re
import struct
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent


def slug(text: str) -> str:
    return re.sub(r"[^\w-]+", "-", text.lower()).strip("-")


nav, body, opened = [], [], False
parts = [p.read_text().splitlines() for p in sorted((ROOT / "content").glob("*.txt"))]
# Посилання має і підзаголовок, якщо його назва на сторінці одна.
titles = Counter(slug(r.lstrip("#")) for p in parts for r in p if r.startswith("##"))
for part in parts:
    for row in part:
        if row.startswith("@@"):
            nav.append(("</ul>\n" if opened else "") + f"<p><strong>{row[2:]}</strong></p>\n<ul>")
            opened = True
        elif row.startswith("###"):
            anchor = slug(row[3:])
            attr = f' id="{anchor}"' if titles[anchor] == 1 else ""
            body.append(f"<h3{attr}>{row[3:]}</h3>")
        elif row.startswith("##"):
            nav.append(f'<li><a href="#{slug(row[2:])}">{row[2:]}</a></li>')
            body.append(f'<h2 id="{slug(row[2:])}">{row[2:]}</h2>')
        elif m := re.fullmatch(r"\[\[(.+?)\|(.+)\]\]", row):
            name, alt = m.groups()
            png = ROOT / f"screenshots/{name}.png"
            assert png.is_file(), name
            # Розміри наперед: без них сторінка стрибає, поки довантажуються знімки.
            w, h = struct.unpack(">II", png.read_bytes()[16:24])
            body.append(
                f'<img src="screenshots/{name}.png" alt="{html.escape(alt)}" '
                f'width="{w}" height="{h}" loading="lazy">'
            )
        else:
            body.append(row)
nav.append("</ul>")
page = (ROOT / "content/template.html").read_text()
page = page.replace("{{nav}}", "\n".join(nav)).replace("{{body}}", "\n".join(body))
(ROOT / "index.html").write_text(page)
ids = re.findall(r'id="([^"]+)"', page)
assert len(ids) == len(set(ids)), "однакові заголовки"
broken = {a for a in re.findall(r'href="#([^"]+)"', page)} - set(ids)
assert not broken, broken
print("index.html готовий, розділів:", page.count("<h2"))
