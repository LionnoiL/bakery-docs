"""Складає index.html з розміток етапів (content/*.txt): зміст, заголовки, скріншоти."""

import html
import pathlib
import re
import struct

ROOT = pathlib.Path(__file__).resolve().parent.parent


def slug(text: str) -> str:
    return re.sub(r"[^\w-]+", "-", text.lower()).strip("-")


nav, body, opened = [], [], False
for part in sorted((ROOT / "content").glob("*.txt")):
    for row in part.read_text().splitlines():
        if row.startswith("@@"):
            nav.append(("</ul>\n" if opened else "") + f"<p><strong>{row[2:]}</strong></p>\n<ul>")
            opened = True
        elif row.startswith("###"):
            body.append(f"<h3>{row[3:]}</h3>")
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
