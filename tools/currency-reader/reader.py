"""명조·젠레스·엔드필드 화면 맨 윗줄의 재화를 읽어 사이트(자동 기록 버튼)에 넘긴다.

화면만 본다. 게임 메모리를 읽거나 게임에 입력을 보내지 않는다.
사이트의 버튼이 game-currency: 주소로 이 프로그램을 켜고, POST /stop 으로 끈다(등록은 install.ps1).
"""
import base64, ctypes, io, json, logging, os, re, subprocess, sys, threading, time
from ctypes import wintypes as w
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageGrab

HERE = Path(__file__).resolve().parent
ICONS = HERE.parent.parent / "assets" / "icons"
PORT = 38417
SITES = {"https://selenil989.github.io", "http://localhost:8080", "http://127.0.0.1:8080"}
# 게임: (창 제목, {app.js CURRENCY_CONFIG의 재화 id: 아이콘 파일})
GAMES = {
    "wuwa": (r"명조|Wuthering", {"moonlight": "ww1", "astrite": "ww2", "limitedTide": "ww3", "tideRipple": "ww4"}),
    "zzz": (r"젠레스|Zenless", {"monochrome": "zz1", "polychrome": "zz2", "limitedTicket": "zz3"}),
    "endfield": (r"엔드필드|Endfield", {"derivedOriginium": "ef0", "crystal": "ef1", "limitedPermit": "ef2", "armoryToken": "ef3"}),
}
STRIP = 0.14                 # 재화는 화면 맨 윗줄에 나온다
SIZES = tuple(range(16, 42, 2))  # 아이콘 높이 후보(세로 720으로 줄인 화면 기준)
ROUGH, MATCH = 0.6, 0.78     # 줄인 화면에서 후보를 고르는 점수, 원래 크기로 확인하는 점수


def front_game(u=ctypes.windll.user32):
    """맨 앞 창이 게임이면 (게임, 화면 위치). 창 종류도 봐서 게임 이름이 든 브라우저 탭은 거른다."""
    h = w.HWND(u.GetForegroundWindow())
    title, cls = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200)
    u.GetWindowTextW(h, title, 200)
    u.GetClassNameW(h, cls, 200)
    if cls.value not in ("UnrealWindow", "UnityWndClass"):
        return None
    game = next((g for g, (pat, _) in GAMES.items() if re.search(pat, title.value, re.I)), None)
    p, r = w.POINT(0, 0), w.RECT()
    u.GetClientRect(h, ctypes.byref(r))
    u.ClientToScreen(h, ctypes.byref(p))
    return (game, (p.x, p.y, p.x + r.right, p.y + r.bottom)) if game and r.bottom > 400 else None


def load_icons(game):
    out = {}
    for cur, name in GAMES[game][1].items():
        im = Image.open(ICONS / game / f"{name}.webp").convert("RGBA")
        out[cur] = im.crop(im.getchannel("A").point(lambda a: 255 * (a > 40)).getbbox())
    return out


class Ocr:
    """윈도우 기본 글자 인식(ocr.ps1)을 켜 두고 그림을 하나씩 보낸다."""

    def __init__(self):
        self.p = subprocess.Popen(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(HERE / "ocr.ps1")],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8",
            creationflags=subprocess.CREATE_NO_WINDOW)

    def text(self, im):
        b = io.BytesIO()
        im.save(b, "PNG")
        self.p.stdin.write(base64.b64encode(b.getvalue()).decode() + "\n")
        self.p.stdin.flush()
        line = self.p.stdout.readline()
        if not line:
            raise RuntimeError("글자 인식(ocr.ps1)이 꺼짐")
        return line.strip()


def match(area, ic, h):
    """아이콘을 높이 h로 줄여 area에서 가장 닮은 곳 (점수, x, y, 폭). 투명한 바깥은 안 본다."""
    t = np.asarray(ic.resize((max(4, round(ic.width * h / ic.height)), h), Image.LANCZOS))
    if t.shape[0] > area.shape[0] or t.shape[1] > area.shape[1]:
        return -1, 0, 0, 0
    mask = cv2.merge([(t[..., 3] > 128).astype(np.uint8) * 255] * 3)
    res = cv2.matchTemplate(area, t[..., 2::-1].copy(), cv2.TM_CCOEFF_NORMED, mask=mask)
    res[~np.isfinite(res)] = -1  # 단색 배경에서는 나눗셈이 0이 된다
    _, v, _, (x, y) = cv2.minMaxLoc(res)
    return v, x, y, t.shape[1]


def find_icons(strip, height, icons, sizes):
    """{재화: (점수, x, y, 폭, 높이, 크기 후보)} — 원래 화면 좌표. 한 자리는 가장 닮은 아이콘 하나만 갖는다."""
    k = height / 720
    full = cv2.cvtColor(np.asarray(strip), cv2.COLOR_RGB2BGR)
    small = cv2.resize(full, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    hits = []
    for cur, ic in icons.items():
        v, x, y, _, s = max(match(small, ic, s) + (s,) for s in sizes.get(cur, SIZES))
        if v < ROUGH:
            continue
        # 줄인 화면은 크기가 두 칸 단위라 거칠다 — 그 둘레만 원래 크기로 한 화소씩 맞춘다
        x0, y0 = max(0, int((x - 4) * k)), max(0, int((y - 4) * k))
        near = full[y0:int((y + s + 6) * k), x0:int((x + 2 * s + 6) * k)]
        v, x, y, iw, h = max(match(near, ic, h) + (h,) for h in range(round((s - 2) * k), round((s + 2) * k) + 1))
        if v >= MATCH:
            hits.append(((v, x0 + x, y0 + y, iw, h, s), cur))
    out = {}
    for best, cur in sorted(hits, reverse=True):
        if all(abs(best[1] - o[1]) > o[4] / 2 for o in out.values()):
            out[cur] = best
    return out


def digits_after(strip, x, y, h):
    """아이콘 오른쪽에 이어지는 숫자 덩어리만 잘라 어두운 바탕·밝은 글자로 돌려준다."""
    x, y, h = round(x), round(y), round(h)
    g = np.asarray(strip.crop((x, max(0, y), min(strip.width, x + 7 * h), y + h)).convert("L")).astype(int)
    if g.size == 0:
        return None
    mid = int(np.median(g))
    ink = g > max(150, mid + 60) if mid < 140 else g < mid - 80
    n, _, st, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
    boxes = sorted((l, t, cw, ch) for l, t, cw, ch, area in st[1:n] if l > 0)
    tall = [c for c in boxes if 0.25 * h < c[3] < 0.85 * h and c[2] < c[3] * 1.2]
    if not tall:
        return None
    run, end = [tall[0]], tall[0][0] + tall[0][2]
    for c in tall[1:]:
        _, t0, _, h0 = run[-1]
        if abs(c[3] - h0) > 0.2 * h0 or abs(c[1] - t0) > 0.2 * h0:
            break  # 글자 높이나 줄이 다르면 + 단추나 다음 아이콘이다
        # 쉼표는 줄 아래쪽의 작은 점 — 있으면 그 자리부터 간격을 잰다
        end = max([end] + [b[0] + b[2] for b in boxes if end <= b[0] < c[0] and b[3] < 0.45 * h0 and b[1] > t0 + 0.6 * h0])
        gap = c[0] - end
        if gap > 1.2 * h0:
            break
        if gap > 0.55 * h0:
            return None  # 이어진 수인지 애매하다. 잘린 수를 적느니 안 읽는다
        run.append(c)
        end = c[0] + c[2]
    l, r, (_, t0, _, h0) = run[0][0], run[-1][0] + run[-1][2], run[-1]
    # 마지막 글자 바로 뒤에 쉼표나 배경과 엉긴 글자가 남아 있으면 잘린 수다
    if any(r <= b[0] < r + 0.55 * h0 and b[3] > 0.12 * h0 and b[1] < t0 + 1.2 * h0 and b[1] + b[3] > t0 for b in boxes):
        return None
    t, b = min(c[1] for c in run), max(c[1] + c[3] for c in run)
    cut = g[max(0, t - 3):b + 5, max(0, l - 3):r + 3]
    cut = cut if mid < 140 else 255 - cut
    lo, hi = np.percentile(cut, 5), cut.max()
    return Image.fromarray(np.clip((cut - lo) * 255 / max(1, hi - lo), 0, 255).astype(np.uint8))


def number(cut, ocr):
    """같은 숫자를 서너 번 나란히 붙여 읽혀 모두 같을 때만 믿는다(한 자리 숫자는 하나만 주면 못 읽는다)."""
    for n, h, gap in ((3, 64, 38), (3, 48, 30), (4, 64, 38)):  # 간격과 크기에 따라 한 자리를 놓칠 때가 있다
        c = cut.resize((max(1, round(cut.width * h / cut.height)), h), Image.LANCZOS)
        row = Image.new("L", (n * (c.width + gap) + 60, h * 2), 0)
        for i in range(n):
            row.paste(c, (30 + i * (c.width + gap), h // 2))
        s = re.sub(r"[\s,.]", "", ocr.text(row))
        one = s[: len(s) // n]
        if re.fullmatch(r"\d{1,8}", one, re.A) and s == one * n:
            return int(one)
    return None


def read(strip, height, icons, ocr, sizes={}):
    """화면 윗줄 그림에서 ({재화: 수}, {재화: 찾은 아이콘 크기})."""
    strip = strip.convert("RGB")
    out, used = {}, {}
    for cur, (_, x, y, iw, ih, s) in find_icons(strip, height, icons, sizes).items():
        cut = digits_after(strip, x + iw, y, ih)
        n = number(cut, ocr) if cut else None
        if n is not None:
            out[cur], used[cur] = n, s
    return out, used


class Watcher:
    def __init__(self):
        self.changes = []  # [{ts, game, currency, n}] — 사이트가 자기 마지막 수정 시각보다 나중 것만 가져간다
        self.last, self.before, self.sizes = {}, {}, {}

    def see(self, game, now):
        """연달아 두 번 같게 읽힌 값만 적는다 — 숫자가 올라가는 움직임 도중의 값을 막는다."""
        for cur, n in now.items():
            if self.before.get((game, cur)) == n and self.last.get((game, cur)) != n:
                self.last[game, cur] = n
                ts = max(int(time.time() * 1000), self.changes[-1]["ts"] + 1 if self.changes else 0)
                self.changes.append({"ts": ts, "game": game, "currency": cur, "n": n})
                logging.info("%s %s %s", game, cur, n)
        self.before = {(game, cur): n for cur, n in now.items()}

    def run(self):
        ocr, icons, tick, prev = Ocr(), {g: load_icons(g) for g in GAMES}, 0, None
        while True:
            time.sleep(1.5)
            tick += 1
            f = front_game()
            if not f:
                self.before = {}
                continue
            game, (x0, y0, x1, y1) = f
            try:
                # 재화는 오른쪽 위에 모여 있다
                strip = ImageGrab.grab((x0 + (x1 - x0) * 2 // 5, y0, x1, y0 + int((y1 - y0) * STRIP)), all_screens=True)
            except OSError:  # 화면 잠금, 해상도 바뀌는 중
                continue
            # 모든 크기를 찾는 일은 무거워서, 화면이 멈춰 있을 때(메뉴)만 하고 평소엔 전에 찾은 크기만 찾는다
            thumb = np.asarray(strip.convert("L").resize((190, 20))).astype(int)
            still = prev is not None and np.abs(thumb - prev).mean() < 2.5
            prev = thumb
            known = self.sizes.setdefault((game, y1 - y0), {})
            if not known and not still:
                continue
            full = still and (not known or tick % 4 == 0)
            now, used = read(strip, y1 - y0, {c: icons[game][c] for c in icons[game] if full or c in known}, ocr, {} if full else known)
            for cur, s in used.items():
                known.setdefault(cur, set()).add(s)
            self.see(game, now)


def make_server(watcher, port=PORT):
    class Handler(BaseHTTPRequestHandler):
        def reply(self, code, body=b""):
            self.send_response(code)
            if self.headers.get("Origin") in SITES:
                self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
                self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def allowed(self):
            # 다른 사이트가 재화를 엿보거나 끄지 못하게 내 사이트에서 온 요청만 받는다
            return self.headers.get("Origin") in SITES and self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

        def do_OPTIONS(self):
            self.reply(204 if self.allowed() else 403)

        def do_GET(self):
            if not self.allowed():
                return self.reply(403)
            self.reply(200, json.dumps({"changes": watcher.changes}).encode())

        def do_POST(self):
            if not self.allowed() or self.path != "/stop":
                return self.reply(403)
            self.reply(200, b"{}")
            threading.Thread(target=self.server.shutdown).start()

        def log_message(self, *a):
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    log = Path(os.environ["LOCALAPPDATA"]) / "PickupManager" / "currency-reader.log"
    log.parent.mkdir(exist_ok=True)
    logging.basicConfig(filename=log, level=logging.INFO, encoding="utf-8", format="%(asctime)s %(message)s")
    ctypes.windll.kernel32.CreateMutexW(None, False, "game-currency-reader")
    if ctypes.windll.kernel32.GetLastError() == 183:
        return  # 이미 켜져 있다
    ctypes.windll.user32.SetProcessDPIAware()
    ctypes.windll.kernel32.SetPriorityClass(w.HANDLE(-1), 0x4000)  # 게임보다 낮은 우선순위
    cv2.setNumThreads(1)
    watcher = Watcher()
    server = make_server(watcher)

    def watch():
        try:
            watcher.run()
        except Exception:
            logging.exception("읽기가 멈춤")
            server.shutdown()  # 켜진 척하지 않게 함께 끈다 — 사이트에 '꺼짐'으로 보인다

    threading.Thread(target=watch, daemon=True).start()
    logging.info("켜짐")
    server.serve_forever()
    logging.info("꺼짐")


if __name__ == "__main__":
    main()
