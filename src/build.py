# -*- coding: utf-8 -*-
import os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(p, enc='utf-8'):
    return open(os.path.join(root, p), encoding=enc).read()

css = rd('src/style.css')
body = rd('src/body.html')
js = rd('src/app.js')
pal = rd('data/palettes-full.js')
demo = rd('data/demo-image.txt').strip()

assert js.count('/*__PALETTES_DATA__*/') == 1, '占位符数量异常'
assert js.count('__DEMO_IMAGE__') == 1, '示例图占位符异常'

js = js.replace('/*__PALETTES_DATA__*/', pal)
js = js.replace('__DEMO_IMAGE__', demo)

html = '''<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#FBF5E9">
<meta name="description" content="Marino拼豆 - 上传图片自动生成拼豆图纸，我的拼豆我做主">
<title>Marino拼豆 · 我的拼豆我做主</title>
<style>
%s
</style>
</head>
<body>
%s
<script>
%s
</script>
</body>
</html>
''' % (css, body, js)

out = os.path.join(root, 'Marino拼豆.html')
open(out, 'w', encoding='utf-8').write(html)
print('生成:', out)
print('大小:', len(html.encode('utf-8')), 'bytes')

# 发布用：单文件站点，入口是 index.html
site_dir = os.path.join(root, 'site')
os.makedirs(site_dir, exist_ok=True)
site_out = os.path.join(site_dir, 'index.html')
open(site_out, 'w', encoding='utf-8').write(html)
print('生成:', site_out)
