"""지금 떠 있는 명조·젠레스·엔드필드 화면 맨 윗줄의 재화를 한 번 읽어 사이트(재화 읽기 버튼)에 넘기고 꺼진다.

화면만 본다. 게임 메모리를 읽거나 게임에 입력을 보내지 않는다.
사이트의 버튼이 game-currency: 주소로 이 프로그램을 켠다(등록은 install.ps1).
"""
import base64, ctypes, io, json, logging, os, re, subprocess, sys, threading, time
from ctypes import wintypes as w
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ICONS = HERE.parent.parent / "assets" / "icons"
# 엔드필드는 윗줄에 사이트 아이콘과 다른 납작한 문장을 쓴다. ef0은 오로베릴로 바꾼 수가 나오는 칸(오리지늄 ⇄ 오로베릴 문장)이다
BAR_ICONS = HERE / "icons"
DATA = Path(os.environ["LOCALAPPDATA"]) / "PickupManager"
PORT = 38417
SITES = {"https://selenil989.github.io", "http://localhost:8080", "http://127.0.0.1:8080"}
# 게임: (창 제목, 재화 아이콘 파일). 재화는 아이콘 파일 이름으로 부른다 — 사이트의 재화 id는 지웠다 다시 추가하면 바뀐다
GAMES = {
    "wuwa": (r"명조|Wuthering", ("ww1", "ww2", "ww3", "ww4")),
    "zzz": (r"젠레스|Zenless", ("zz1", "zz2", "zz3")),
    "endfield": (r"엔드필드|Endfield", ("ef0", "ef1", "ef2", "ef3")),
}
LEFT = {"zzz"}               # 숫자가 아이콘 왼쪽에 있는 게임(나머지는 오른쪽)
# 젠레스 필름 아이콘은 안쪽 무늬가 움직인다 — 이 네모(아이콘 크기 비율)는 빼고 틀(둘이 같아 zz2 그림)로 찾아, 무늬가 흑백인지 컬러인지로 가른다
FILM = {"zz1": False, "zz2": True}
WINDOW = ((0.15, 0.18), (0.79, 0.18), (0.72, 0.70), (0.03, 0.70))
STRIP = 0.14                 # 재화는 화면 맨 윗줄에 나온다
SIZES = tuple(range(16, 42, 2))  # 아이콘 높이 후보(세로 720으로 줄인 화면 기준)
ROUGH, MATCH = 0.6, 0.78     # 줄인 화면에서 후보를 고르는 점수, 원래 크기로 확인하는 점수


def game_of(h, u=ctypes.windll.user32):
    """창이 게임이면 게임 이름. 창 종류도 봐서 게임 이름이 든 브라우저 탭은 거른다."""
    title, cls = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200)
    u.GetWindowTextW(h, title, 200)
    u.GetClassNameW(h, cls, 200)
    if cls.value not in ("UnrealWindow", "UnityWndClass"):
        return None
    return next((g for g, (pat, _) in GAMES.items() if re.search(pat, title.value, re.I)), None)


def game_windows():
    """켜져 있는 게임 창 [(게임, 창)]."""
    found = []

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def each(h, _):
        game = game_of(w.HWND(h))
        if game:
            found.append((game, h))
        return True

    ctypes.windll.user32.EnumWindows(each, 0)
    return found


def top_strip(h, u=ctypes.windll.user32):
    """게임 화면 윗줄의 오른쪽(재화가 모인 곳)과 화면 높이. 최소화했거나 다른 창이 가렸으면 None."""
    u.WindowFromPoint.argtypes, u.WindowFromPoint.restype = [w.POINT], w.HWND
    u.GetAncestor.argtypes, u.GetAncestor.restype = [w.HWND, w.UINT], w.HWND
    p, r = w.POINT(0, 0), w.RECT()
    u.GetClientRect(w.HWND(h), ctypes.byref(r))
    u.ClientToScreen(w.HWND(h), ctypes.byref(p))
    if r.bottom <= 400:
        return None
    x0, y0, x1, y1 = p.x + r.right * 2 // 5, p.y, p.x + r.right, p.y + int(r.bottom * STRIP)
    # 사이트가 게임을 덮고 있으면 사이트에 그려진 아이콘과 옛 수를 읽어 버린다
    for i in range(1, 20):
        for j in (1, 2, 3):
            if u.GetAncestor(u.WindowFromPoint(w.POINT(x0 + (x1 - x0) * i // 20, y0 + (y1 - y0) * j // 4)), 2) != h:
                return None
    return grab(x0, y0, x1, y1), r.bottom


def grab(x0, y0, x1, y1):
    """화면의 이 칸만 찍는다."""
    u, g, p, i = ctypes.windll.user32, ctypes.windll.gdi32, ctypes.c_void_p, ctypes.c_int
    u.GetDC.restype = g.CreateCompatibleDC.restype = g.CreateCompatibleBitmap.restype = g.SelectObject.restype = p
    g.BitBlt.argtypes = [p, i, i, i, i, p, i, i, w.DWORD]
    g.GetDIBits.argtypes = [p, p, w.UINT, w.UINT, p, p, w.UINT]
    wd, ht = x1 - x0, y1 - y0
    screen = p(u.GetDC(None))
    dc = p(g.CreateCompatibleDC(screen))
    bmp = p(g.CreateCompatibleBitmap(screen, wd, ht))
    old = p(g.SelectObject(dc, bmp))
    try:
        ok = g.BitBlt(dc, 0, 0, wd, ht, screen, x0, y0, 0x00CC0020)  # SRCCOPY
        g.SelectObject(dc, old)
        head = (w.DWORD * 10)(40, wd, -ht & 0xFFFFFFFF, 1 | 32 << 16)  # BITMAPINFOHEADER, 위에서 아래로 32비트
        buf = ctypes.create_string_buffer(wd * ht * 4)
        if not ok or not g.GetDIBits(dc, bmp, 0, ht, buf, head, 0):
            raise OSError("화면을 못 찍음")
    finally:
        g.DeleteObject(bmp)
        g.DeleteDC(dc)
        u.ReleaseDC(None, screen)
    return Image.frombuffer("RGB", (wd, ht), buf, "raw", "BGRX", 0, 1)


def load_icons(game):
    out = {}
    for name in GAMES[game][1]:
        bar = BAR_ICONS / game / f"{name}.png"
        im = Image.open(bar if bar.exists() else ICONS / game / f"{'zz2' if name in FILM else name}.webp").convert("RGBA")
        out[name] = im.crop(im.getchannel("A").point(lambda a: 255 * (a > 40)).getbbox())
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


def template(ic, h, color=None):
    """아이콘을 높이 h로 줄인 그림과, 비교할 자리(투명한 바깥을 뺀 곳). color는 FILM의 값."""
    t = np.asarray(ic.resize((max(4, round(ic.width * h / ic.height)), h), Image.LANCZOS))
    mask = (t[..., 3] > 128).astype(np.uint8) * 255
    if color is not None:
        cv2.fillPoly(mask, [np.round(np.array(WINDOW) * (t.shape[1], h)).astype(np.int32)], 0)
        cv2.circle(mask, (t.shape[1], round(h * 0.77)), round(h * 0.2), 0, -1)  # 노란 + 단추가 덮는 자리
    return t[..., 2::-1].copy(), mask


def match(area, ic, h, color=None):
    """area에서 높이 h의 아이콘과 가장 닮은 곳 (점수, x, y, 폭)."""
    t, mask = template(ic, h, color)
    if t.shape[0] > area.shape[0] or t.shape[1] > area.shape[1]:
        return -1, 0, 0, 0
    res = cv2.matchTemplate(area, t, cv2.TM_CCOEFF_NORMED, mask=cv2.merge([mask] * 3))
    res[~np.isfinite(res)] = -1  # 단색 배경에서는 나눗셈이 0이 된다
    if color is not None:
        vivid = cv2.blur(area.max(2) - area.min(2), (max(1, t.shape[1] // 2), max(1, h // 3)))
        cx, cy = np.round(np.mean(WINDOW, 0) * (t.shape[1], h)).astype(int)
        res[(vivid[cy:cy + res.shape[0], cx:cx + res.shape[1]] > 60) != color] = -1
    _, v, _, (x, y) = cv2.minMaxLoc(res)
    return v, x, y, t.shape[1]


def same_color(area, ic, x, y, h, color=None):
    """닮은꼴 찾기는 전체 색을 무시한다 — 모양이 같고 색만 다른 재화를 여기서 거른다."""
    t, mask = template(ic, h, color)
    here = area[y:y + h, x:x + t.shape[1]]
    return np.abs(np.subtract(cv2.mean(here, mask)[:3], cv2.mean(t, mask)[:3])).max() < 35


def find_icons(strip, height, icons):
    """{재화: (점수, x, y, 폭, 높이)} — 원래 화면 좌표. 한 자리는 가장 닮은 아이콘 하나만 갖는다."""
    k = height / 720
    full = cv2.cvtColor(np.asarray(strip), cv2.COLOR_RGB2BGR)
    small = cv2.resize(full, None, fx=1 / k, fy=1 / k, interpolation=cv2.INTER_AREA)
    hits = []
    for cur, ic in icons.items():
        v, x, y, sw, s = max(match(small, ic, s, FILM.get(cur)) + (s,) for s in SIZES)
        if v < ROUGH:
            continue
        # 줄인 화면은 크기가 두 칸 단위라 거칠다 — 그 둘레만 원래 크기로 한 화소씩 맞춘다
        x0, y0 = max(0, int((x - 4) * k)), max(0, int((y - 4) * k))
        near = full[y0:int((y + s + 6) * k), x0:int((x + sw + s + 6) * k)]
        v, x, y, iw, h = max(match(near, ic, h, FILM.get(cur)) + (h,) for h in range(round((s - 2) * k), round((s + 2) * k) + 1))
        if v >= MATCH and same_color(near, ic, x, y, h, FILM.get(cur)):
            hits.append(((v, x0 + x, y0 + y, iw, h), cur))
    out = {}
    # 넓은 것부터 — 엔드필드 ef0 안에는 ef1과 같은 문장이 작게 들어 있다
    for best, cur in sorted(hits, key=lambda b: (b[0][3] > 2 * b[0][4], b), reverse=True):
        if all(abs(best[1] + best[3] / 2 - o[1] - o[3] / 2) > o[3] / 2 for o in out.values()):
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


def digits_before(strip, x, y, h):
    """아이콘 왼쪽의 여덟 자리(앞은 회색 0, 뒤는 흰 숫자)를 모두 흰 글자로 바꾼 그림과 흰 숫자의 개수."""
    x, y, h = round(x), round(y), round(h)
    g = np.asarray(strip.crop((max(0, x - 4 * h), max(0, y), x, y + h)).convert("L")).astype(int)
    if g.size == 0:
        return None
    n, _, st, _ = cv2.connectedComponentsWithStats((g > 65).astype(np.uint8), connectivity=8)
    tall = sorted((l, t, cw, ch) for l, t, cw, ch, area in st[1:n] if 0.25 * h < ch < 0.55 * h and cw < ch * 1.2)
    # 마지막 숫자와 높이·줄이 같은 것만 — 옆 재화의 + 단추를 거른다
    tall = [c for c in tall if abs(c[3] - tall[-1][3]) <= 0.05 * h and abs(c[1] - tall[-1][1]) <= 0.05 * h]
    tall = tall[-8:]  # 칸 왼쪽 끝 테두리가 밝아지면 숫자 하나로 세어진다
    if len(tall) != 8:
        return None  # 여덟 자리가 다 안 보이면 잘렸거나 다른 글자다
    t, b = min(c[1] for c in tall), max(c[1] + c[3] for c in tall)
    out = np.zeros((b - t + 6, tall[-1][0] + tall[-1][2] - tall[0][0] + 6))
    white = []
    for l, _, cw, _ in tall:
        one = g[t:b, l:l + cw]
        white.append(np.percentile(one, 95) > 180)
        out[3:3 + b - t, l - tall[0][0] + 3:l - tall[0][0] + 3 + cw] = np.clip((one - 30) * 255 / max(1, one.max() - 30), 0, 255)
    if not white[-1] or white != sorted(white):
        return None
    return Image.fromarray(out.astype(np.uint8)), sum(white)


def number(cut, ocr):
    """숫자 그림을 읽은 글자 그대로. 같은 숫자를 서너 번 나란히 붙여 읽혀 모두 같을 때만 믿는다(한 자리 숫자는 하나만 주면 못 읽는다)."""
    for n, h, gap in ((3, 64, 38), (3, 48, 30), (4, 64, 38)):  # 간격과 크기에 따라 한 자리를 놓칠 때가 있다
        c = cut.resize((max(1, round(cut.width * h / cut.height)), h), Image.LANCZOS)
        row = Image.new("L", (n * (c.width + gap) + 60, h * 2), 0)
        for i in range(n):
            row.paste(c, (30 + i * (c.width + gap), h // 2))
        s = re.sub(r"[OoＯｏㅇ○]", "0", re.sub(r"[\s,.]", "", ocr.text(row)))  # 엔드필드의 둥근 0은 글자 O로 읽힐 수 있다
        one = s[: len(s) // n]
        if re.fullmatch(r"\d{1,8}", one, re.A) and s == one * n:
            return one
    return None


def read(strip, height, icons, ocr, left=False):
    """화면 윗줄 그림에서 {재화: 수}."""
    strip = strip.convert("RGB")
    out = {}
    for cur, (_, x, y, iw, ih) in find_icons(strip, height, icons).items():
        if left:
            cut, white = digits_before(strip, x, y, ih) or (None, 0)
            n = number(cut, ocr) if cut else None
            if n and (len(n) != 8 or len(str(int(n))) != white):
                n = None  # 읽은 수의 자릿수가 흰 숫자의 개수와 다르면 잘못 읽은 것이다
        else:
            cut = digits_after(strip, x + iw, y, ih)
            n = number(cut, ocr) if cut else None
        if n:
            out[cur] = int(n)
    return out


def look(see, seconds=10):
    """({게임: {재화: 수}}, 못 읽은 까닭). 연달아 두 번 같게 읽힌 수만 믿는다 — 숫자가 올라가는 도중의 값을 막는다."""
    end, before, found = time.time() + seconds, {}, {}
    while True:
        now, why = see()
        for (game, cur), n in now.items():
            if before.get((game, cur)) == n:
                found.setdefault(game, {})[cur] = n
        if (now and now == before) or time.time() > end:
            return found, "" if found else why
        before = now
        time.sleep(0.3)


def see_games(ocr, icons):
    windows = game_windows()
    shots = [(game, shot) for game, h in windows for shot in [top_strip(h)] if shot]
    now = {(game, cur): n for game, (strip, height) in shots for cur, n in read(strip, height, icons[game], ocr, game in LEFT).items()}
    return now, "empty" if shots else "covered" if windows else "nogame"


def make_server(result, port=PORT):
    """result를 사이트에 건넨다. 다 읽은 결과({"done": True, ...})를 한 번 건네면 스스로 멈춘다."""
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
            # 다른 사이트가 재화를 엿보지 못하게 내 사이트에서 온 요청만 받는다
            return self.headers.get("Origin") in SITES and self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}"

        def do_OPTIONS(self):
            self.reply(204 if self.allowed() else 403)

        def do_GET(self):
            if not self.allowed():
                return self.reply(403)
            now = dict(result)
            self.reply(200, json.dumps(now).encode())
            if now["done"]:
                threading.Thread(target=self.server.shutdown).start()

        def log_message(self, *a):
            pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def main():
    DATA.mkdir(exist_ok=True)
    logging.basicConfig(filename=DATA / "currency-reader.log", level=logging.INFO, encoding="utf-8", format="%(asctime)s %(message)s")
    ctypes.windll.kernel32.CreateMutexW(None, False, "game-currency-reader")
    if ctypes.windll.kernel32.GetLastError() == 183:
        return  # 이미 읽는 중이다
    ctypes.windll.user32.SetProcessDPIAware()
    ctypes.windll.kernel32.SetPriorityClass(w.HANDLE(-1), 0x4000)  # 게임보다 낮은 우선순위
    result = {"done": False}
    server = make_server(result)
    serving = threading.Thread(target=server.serve_forever, daemon=True)
    serving.start()
    try:
        ocr, icons = Ocr(), {g: load_icons(g) for g in GAMES}
        found, why = look(lambda: see_games(ocr, icons))
    except Exception:
        logging.exception("읽지 못함")
        found, why = {}, "error"
    logging.info("%s %s", found, why)
    result.update(found=found, why=why)
    result["done"] = True
    serving.join(30)  # 사이트가 받아 가면 바로, 안 받아 가도 30초 뒤에는 꺼진다


if __name__ == "__main__":
    main()
