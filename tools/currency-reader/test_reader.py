"""python test_reader.py — 사이트 아이콘과 만든 숫자로 찾기·읽기·거르기·연결을 확인한다."""
import json, random, sys, threading, urllib.error, urllib.request

from PIL import Image, ImageDraw, ImageFont

import reader

rnd = random.Random(7)
ocr = reader.Ocr()
icons = {g: reader.load_icons(g) for g in reader.GAMES}
bgs = [Image.open(p).convert("RGB") for p in sys.argv[1:]]  # 진짜 게임 화면을 배경으로 줄 수도 있다


def film_screen(want, font, height, bg=None):
    """젠레스: 숫자가 왼쪽에 회색 0을 채운 여덟 자리로 있고, 필름 무늬가 움직이고, + 단추가 아이콘을 조금 덮는다."""
    im = bg.crop((bg.width - 2064, 0, bg.width, 201)) if bg else Image.new("RGB", (2064, 201))
    d, size = ImageDraw.Draw(im), rnd.choice([62, 70, 78])
    f, x = ImageFont.truetype(font, round(size * 0.5)), 900
    for cur, n in want.items():
        d.rounded_rectangle((x - 20, 30, x + round(size * 4.2), 36 + size), size // 2, fill=(16, 16, 16), outline=(60, 60, 60), width=3)
        for i, ch in enumerate(f"{n:08d}"):
            d.text((x + (i + 0.5) * size * 0.32, 33 + size / 2), ch, font=f, fill="white" if i >= 8 - len(str(n)) else (100, 100, 100), anchor="mm")
        _, top, _, low = d.textbbox((x, 33 + size / 2), "0", font=f, anchor="mm")
        d.rectangle((x - 14, top, x - 10, low), fill=(90, 90, 90))  # 때때로 밝아지는 칸 왼쪽 끝 테두리
        t = icons["zzz"][cur]
        t = t.resize((round(t.width * size / t.height), size), Image.LANCZOS)
        at = x + round(size * 2.7)
        im.paste(t, (at, 33), t)
        if cur in reader.FILM:
            colors = [(0, 220, 255), (255, 60, 170), (255, 230, 40), (40, 70, 255)] if reader.FILM[cur] else ["white", (25, 25, 30)]
            wave = Image.new("RGB", t.size)
            for i, c in enumerate(rnd.sample(colors, len(colors)) * 2):
                ImageDraw.Draw(wave).polygon([(i * size // 5 + rnd.randrange(-6, 6), 0), (size * 2, 0), (size * 2, size), (i * size // 5, size)], fill=c)
            hole = Image.new("L", t.size)
            ImageDraw.Draw(hole).polygon([(px * t.width, py * size) for px, py in reader.WINDOW], fill=255)
            im.paste(wave, (at, 33), hole)
        cx, cy, r = at + t.width, 33 + size * 0.77, size * 0.14
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(235, 200, 20))
        x += round(size * 4.4)
    k = height / 1440
    return im.resize((round(2064 * k), round(201 * k)), Image.LANCZOS)


def screen(game, want, fmt, font, dark, height, bg=None):
    if game in reader.LEFT:
        return film_screen(want, font, height, bg)
    im = (bg.crop((bg.width - 2064, 0, bg.width, 201)) if bg else Image.new("RGB", (2064, 201), (30, 33, 40) if dark else (226, 229, 232)))
    d, x = ImageDraw.Draw(im), 500
    size = rnd.choice([44, 50, 58, 66])
    for cur, n in want.items():
        t = icons[game][cur]
        t = t.resize((round(t.width * size / t.height), size), Image.LANCZOS)
        if bg:  # 게임도 숫자 뒤에 반투명한 어두운 칸을 깐다
            box = (x - 10, 52, x + 420, 68 + size)
            im.paste(Image.blend(im.crop(box), Image.new("RGB", (430, 16 + size)), 0.6), box)
        im.paste(t, (x, 60), t)
        f = ImageFont.truetype(font, round(size * 0.62))
        s = fmt.format(n)
        d.text((x + t.width + 14, 60 + size / 2), s, font=f, fill="white" if dark else (25, 25, 28), anchor="lm")
        end = x + t.width + 14 + d.textlength(s, font=f)
        d.text((end + 26, 60 + size / 2), "+", font=f, fill="white" if dark else (25, 25, 28), anchor="lm")
        x = int(end + 100)
    k = height / 1440
    return im.resize((round(2064 * k), round(201 * k)), Image.LANCZOS)


total = 0
missed, wrong = [], []
for height in (1440, 1080):
    for font in ("malgunbd.ttf", "arialbd.ttf", "bahnschrift.ttf"):
        for game in reader.GAMES:
            for fmt in ("{}", "{:,}"):
                for bg in bgs or [None]:
                    curs = rnd.sample(list(icons[game]), 2)
                    want = {c: rnd.choice([0, 7, rnd.randrange(10, 100), rnd.randrange(1000, 99999), rnd.randrange(100000, 999999)]) for c in curs}
                    dark = bool(bg) or rnd.random() < 0.6
                    got = reader.read(screen(game, want, fmt, font, dark, height, bg), height, icons[game], ocr, game in reader.LEFT)
                    total += len(want)
                    missed += [(font, height, dark, fmt.format(n)) for c, n in want.items() if c not in got]
                    wrong += [(game, font, height, dark, want, got) for c, n in got.items() if want.get(c) != n]
print(f"{total}개 중 못 읽음 {len(missed)}, 틀림 {len(wrong)}", missed, wrong)
assert not wrong and len(missed) <= total * 0.1

# 연달아 두 번 같게 읽힌 수만 믿고, 끝까지 못 읽으면 까닭을 알린다
def looks(*seen):
    it = iter(seen)
    return reader.look(lambda: next(it), 10)


a, b = ("wuwa", "astrite"), ("wuwa", "moonlight")
assert looks(({a: 100}, ""), ({a: 130}, ""), ({a: 160}, ""), ({a: 160}, "")) == ({"wuwa": {"astrite": 160}}, "")
assert looks(({}, "empty"), ({a: 5}, ""), ({a: 5, b: 7}, ""), ({a: 5, b: 7}, "")) == ({"wuwa": {"astrite": 5, "moonlight": 7}}, "")
assert reader.look(lambda: ({}, "covered"), 0) == ({}, "covered")

# 내 사이트에서 온 요청만 받고, 다 읽은 결과를 한 번 건네면 꺼진다
result = {"done": False}
srv = reader.make_server(result, 0)
th = threading.Thread(target=srv.serve_forever)
th.start()


def ask(origin=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{srv.server_port}/", headers={"Origin": origin} if origin else {}), timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, None


site = "https://selenil989.github.io"
assert ask(site) == (200, {"done": False})
result.update(done=True, found={"wuwa": {"astrite": 5}}, why="")
assert ask()[0] == ask("https://evil.example")[0] == 403
assert ask(site) == (200, result)
th.join(5)
assert not th.is_alive()
print("통과")
