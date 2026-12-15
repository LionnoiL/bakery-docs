"""Поштова заглушка для скріншотів: приймає листи й складає їх у теку, нікуди не відправляє.

Запуск: python smtp_sink.py ПОРТ ТЕКА
"""

import pathlib
import socketserver
import sys
import time


class Handler(socketserver.StreamRequestHandler):
    def say(self, text: str) -> None:
        self.wfile.write(text.encode() + b"\r\n")

    def handle(self) -> None:
        self.say("220 demo")
        while line := self.rfile.readline():
            cmd = line[:4].upper().strip()
            if cmd == b"DATA":
                self.say("354 go")
                body = []
                while (row := self.rfile.readline()) not in (b".\r\n", b""):
                    body.append(row[1:] if row.startswith(b"..") else row)
                name = f"{time.time():.3f}.eml"
                (OUT / name).write_bytes(b"".join(body))
                self.say("250 ok")
            elif cmd == b"QUIT":
                self.say("221 bye")
                return
            else:
                self.say("250 demo")


OUT = pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
socketserver.ThreadingTCPServer.allow_reuse_address = True
socketserver.ThreadingTCPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
