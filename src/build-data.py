# -*- coding: utf-8 -*-
"""生成内嵌色表数据（含中文名）与内置示例图 base64"""
import json, colorsys, base64, io, os
from PIL import Image

def hex2rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def rgb2lab(rgb):
    def f(t):
        return t / 12.92 if t <= 0.04045 else ((t + 0.055) / 1.055) ** 2.4
    r, g, b = [f(x / 255) for x in rgb]
    X = (r * .4124 + g * .3576 + b * .1805) / .95047
    Y = (r * .2126 + g * .7152 + b * .0722) / 1.0
    Z = (r * .0193 + g * .1192 + b * .9505) / 1.08883
    def g2(t):
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116
    fx, fy, fz = g2(X), g2(Y), g2(Z)
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))

def dist(a, b):
    return (a[0]-b[0])**2 + (a[1]-b[1])**2 + (a[2]-b[2])**2

def cname(hx):
    r, g, b = hex2rgb(hx)
    h, l, s = colorsys.rgb_to_hls(r/255, g/255, b/255)
    h *= 360
    mx, mn = max(r, g, b), min(r, g, b)
    c = mx - mn
    # 极暗 / 近白（用彩度判断，避免把米白叫成淡橙）
    if l < 0.14: return '近黑'
    if l > 0.95 and c < 18: return '纯白'
    if l > 0.88 and c < 46 and (44 <= h < 80 or c < 20): return '米白'
    # 灰阶
    if c < 24:
        if l < 0.24: return '深灰'
        if l < 0.42: return '中灰'
        if l < 0.60: return '灰'
        if l < 0.78: return '浅灰'
        return '银白'
    # 特判
    if 12 <= h < 45 and l < 0.47 and c > 30: return '棕' if l > 0.30 else '深棕'
    if 16 <= h < 36 and 0.62 < l < 0.94 and 26 < c < 105: return '浅肤' if l > 0.78 else '肤色'
    if 44 <= h < 78 and l > 0.80 and c < 98: return '米黄'
    if 28 <= h < 54 and l > 0.80 and c >= 60: return '浅杏'
    if (h >= 340 or h < 12) and c < 62 and l > 0.80: return '藕粉'
    # 色相
    if h < 10 or h >= 352: base = '红'
    elif h < 18: base = '橙红'
    elif h < 42: base = '橙'
    elif h < 56: base = '橘黄'
    elif h < 68: base = '黄'
    elif h < 92: base = '黄绿'
    elif h < 150: base = '绿'
    elif h < 175: base = '青绿'
    elif h < 192: base = '青'
    elif h < 215: base = '天蓝' if l > 0.56 else '蓝'
    elif h < 250: base = '蓝'
    elif h < 270: base = '蓝紫'
    elif h < 295: base = '紫'
    elif h < 332: base = '品红'
    else: base = '玫红'
    if l < 0.20: pre = '深'
    elif l < 0.34: pre = '暗'
    elif l > 0.90: pre = '淡'
    elif l > 0.76: pre = '浅'
    else: pre = ''
    if c < 45 and pre == '': pre = '灰'
    return pre + base

base = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(base)

def load(key, path):
    d = json.load(open(path, encoding='utf-8'))
    return [[c['code'], c['hex'].upper(), cname(c['hex'])] for c in d['colors']]

mard = load('mard', os.path.join(root, 'data', 'mard-221.json'))
artkal = load('artkal', os.path.join(root, 'data', 'artkal-m221.json'))

# 常用 24 色：给定覆盖均匀的目标色，从 MARD 中找最近且不重复的色号
targets = [
    '#FFFFFF', '#F6EFDF', '#CFCFCF', '#6E6E6E', '#1B1B1B',
    '#F8DCC2', '#E5B086', '#8A5A3B',
    '#FBDDE6', '#F08FA8', '#D94F70', '#C8322E',
    '#EE8A3C', '#F2C637', '#F7E8A8',
    '#A9CF8F', '#5F9E4A', '#2F6B3A',
    '#AACDEB', '#5AA6D8', '#2F5C8F', '#1F3A5F',
    '#7E5AA8', '#A34E7A'
]
mard_lab = [(c[0], c[1], c[2], rgb2lab(hex2rgb(c[1]))) for c in mard]
common, used = [], set()
for t in targets:
    tl = rgb2lab(hex2rgb(t))
    best = None
    for code, hx, nm, lab in mard_lab:
        if code in used:
            continue
        d = dist(tl, lab)
        if best is None or d < best[0]:
            best = (d, code, hx, nm)
    used.add(best[1])
    common.append([best[1], best[2], best[3]])
    print('目标', t, '->', best[1], best[2], best[3], '距离', round(best[0] ** 0.5, 1))

print('mard', len(mard), 'artkal', len(artkal), 'common', len(common))

data = {'mard': mard, 'artkal': artkal, 'common': common}
s = 'const PALETTES=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';'
open(os.path.join(root, 'data', 'palettes-full.js'), 'w', encoding='utf-8').write(s)
print('palettes-full.js', len(s.encode('utf-8')), 'bytes')

# 示例图
src_img = r'D:\wuyu\相册\蓝色大肥鱼.png'
im = Image.open(src_img).convert('RGBA')
im.thumbnail((340, 340), Image.LANCZOS)
canvas = Image.new('RGB', (im.size[0], im.size[1]), (255, 255, 255))
canvas.paste(im, mask=im.split()[3])
buf = io.BytesIO()
canvas.save(buf, 'PNG', optimize=True)
png = buf.getvalue()
print('示例图 PNG', canvas.size, len(png), 'bytes')
if len(png) > 160000:
    buf = io.BytesIO()
    canvas.save(buf, 'JPEG', quality=88, optimize=True)
    png = buf.getvalue()
    mime = 'image/jpeg'
    print('改用 JPEG', len(png))
else:
    mime = 'image/png'
uri = 'data:%s;base64,%s' % (mime, base64.b64encode(png).decode())
open(os.path.join(root, 'data', 'demo-image.txt'), 'w', encoding='utf-8').write(uri)
print('demo-image.txt', len(uri), 'chars')
