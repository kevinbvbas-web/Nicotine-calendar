# Генерация PNG-иконок приложения из описания icon.svg
# (градиент + белый календарь), т.к. iOS не поддерживает SVG-иконки.
from PIL import Image, ImageDraw

BLUE = (43, 132, 240)
GREEN = (42, 168, 118)
WHITE = (255, 255, 255)


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size - 2)
            px[x, y] = tuple(round(a + (b - a) * t) for a, b in zip(BLUE, GREEN))
    return img


def rounded_mask(size, radius):
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size - 1, size - 1], radius=radius, fill=255)
    return m


def make_icon(size, radius_ratio):
    s = size
    img = gradient(s).convert("RGBA")
    img.putalpha(rounded_mask(s, round(s * radius_ratio)))

    d = ImageDraw.Draw(img)
    lw = round(s * 28 / 512)  # толщина линий как в SVG (28/512)
    # корпус календаря
    x0, y0, x1, y1 = round(s * 116 / 512), round(s * 132 / 512), round(s * 396 / 512), round(s * 380 / 512)
    r = round(s * 36 / 512)
    d.rounded_rectangle([x0, y0, x1, y1], radius=r, outline=WHITE, width=lw)
    # линия под шапкой
    d.line([x0, round(s * 204 / 512), x1, round(s * 204 / 512)], fill=WHITE, width=lw)
    # "крючки" крепления
    for cx in (184, 328):
        x = round(s * cx / 512)
        d.line([x, round(s * 96 / 512), x, round(s * 168 / 512)], fill=WHITE, width=lw)
    # точки-дни: 2 белых + 1 полупрозрачная
    for cx, alpha in ((196, 255), (256, 255), (316, 140)):
        rr = round(s * 18 / 512)
        cxp, cyp = round(s * cx / 512), round(s * 292 / 512)
        dot = Image.new("RGBA", (rr * 2, rr * 2), (0, 0, 0, 0))
        ImageDraw.Draw(dot).ellipse([0, 0, rr * 2 - 1, rr * 2 - 1], fill=WHITE + (alpha,))
        img.alpha_composite(dot, (cxp - rr, cyp - rr))
    return img


base = make_icon(512, 112 / 512)
base.save("icon-512.png")
make_icon(192, 112 / 512).save("icon-192.png")
# apple-touch-icon: iOS сам скругляет углы, поэтому квадрат без скругления
make_icon(180, 0).save("apple-touch-icon.png")
print("OK")
