/*__PALETTES_DATA__*/
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var FONT = '-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif';
  var DEMO_IMAGE = '__DEMO_IMAGE__';
  var KEY_WORKS = 'marino.works.v1';
  var KEY_PROFILE = 'marino.profile.v1';
  /* 设备判断：手机/平板走“预览层 + 长按保存”，电脑走“另存为” */
  var UA = navigator.userAgent || '';
  var IS_WX = /MicroMessenger/i.test(UA);
  var COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var IS_IPAD = /Macintosh/i.test(UA) && (navigator.maxTouchPoints || 0) > 1;   // iPadOS 伪装成 Mac
  var IS_MOBILE = IS_IPAD || COARSE || /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(UA);
  var SAVE_WORD = IS_MOBILE ? '存图' : '下载';
  // 触屏设备打个标记：只在这些设备上显示“双指捏合缩放”这句提示
  var TOUCH_UI = COARSE || (navigator.maxTouchPoints || 0) > 1 || /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(UA);
  if (TOUCH_UI) document.documentElement.classList.add('has-touch');

  /* ---------------- 色板 ---------------- */
  function srgb2lab(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    function f(t) { return t <= 0.04045 ? t / 12.92 : Math.pow((t + 0.055) / 1.055, 2.4); }
    r = f(r); g = f(g); b = f(b);
    var X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    var Y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
    var Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    function g2(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
    X = g2(X); Y = g2(Y); Z = g2(Z);
    return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)];
  }
  function hex2rgb(h) {
    h = h.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function buildPal(arr) {
    return arr.map(function (c) {
      var rgb = hex2rgb(c[1]);
      return {
        code: c[0], hex: c[1], name: c[2] || '',
        rgb: rgb, lab: srgb2lab(rgb[0], rgb[1], rgb[2]),
        lum: 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
      };
    });
  }
  var PAL = {
    common: buildPal(PALETTES.common || PALETTES.mard.slice(0, 24)),
    mard: buildPal(PALETTES.mard),
    artkal: buildPal(PALETTES.artkal || [])
  };
  var PAL_NAME = { common: '常用24色', mard: 'MARD 221色', artkal: 'Artkal 221色' };

  /* ---------------- 状态 ---------------- */
  var S = {
    tipCode: false,
    page: 'home',
    img: null, imgName: '',
    size: 32, pal: 'common',
    grid: null, W: 0, H: 0, counts: null, total: 0,
    rawGrid: null, bgIdx: -1, keepBg: true,
    view: 'code', filter: -1, busy: false, hasWork: false, saved: false
  };

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  /* ---------------- 页面切换 ---------------- */
  function go(page) {
    S.page = page;
    $$('.page').forEach(function (p) { p.classList.toggle('active', p.id === 'page-' + page); });
    $$('.nav-btn,.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.page === page); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (page === 'gallery') renderGallery();
    if (page === 'me') renderProfile();
  }
  $$('[data-page]').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.page); }); });

  /* ---------------- 色板 UI ---------------- */
  function renderPalDots() {
    function dots(arr, n) {
      var out = '';
      for (var i = 0; i < Math.min(n, arr.length); i++) out += '<i style="background:' + arr[i].hex + '"></i>';
      return out;
    }
    $('#palDotsCommon').innerHTML = dots(PAL.common, 10);
    $('#palDotsMard').innerHTML = dots(PAL.mard, 10);
  }
  function renderSwatches() {
    var list = PAL[S.pal], html = '';
    for (var i = 0; i < list.length; i++) {
      html += '<div class="sw" data-idx="' + i + '" style="background:' + list[i].hex + '" title="' + list[i].code + ' ' + list[i].name + ' ' + list[i].hex + '"></div>';
    }
    $('#swatches').innerHTML = html;
    var sc = $('#swatchCount');
    if (sc) sc.textContent = list.length + ' 色';
    $('#swatchSearch').value = '';
  }
  $('#palGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.pal-opt');
    if (!b) return;
    S.pal = b.dataset.pal;
    $$('.pal-opt').forEach(function (x) { x.classList.toggle('active', x === b); });
    renderSwatches();
    updateParam();
    if (S.img) generate(true);
  });
  $('#swatchToggle').addEventListener('click', function () {
    var w = $('#swatchWrap');
    w.hidden = !w.hidden;
    this.innerHTML = (w.hidden ? '展开色卡' : '收起色卡') +
      '<span id="swatchCount">' + PAL[S.pal].length + ' 色</span>';
  });
  $('#swatchSearch').addEventListener('input', function () {
    var q = this.value.trim().toLowerCase();
    var list = PAL[S.pal];
    $$('#swatches .sw').forEach(function (el) {
      var p = list[+el.dataset.idx];
      var hit = !q || p.code.toLowerCase().indexOf(q) > -1 || p.name.toLowerCase().indexOf(q) > -1;
      el.classList.toggle('dim', !hit);
      el.classList.toggle('hit', !!q && hit);
    });
  });
  $('#swatches').addEventListener('click', function (e) {
    var el = e.target.closest('.sw');
    if (!el || !S.hasWork) return;
    var idx = +el.dataset.idx;
    setFilter(S.filter === idx ? -1 : idx);
  });

  /* ---------------- 参数摘要 ---------------- */
  function updateParam() {
    var bar = $('#paramBar');
    if (!bar) return;
    bar.textContent = S.size + '*' + S.size + ' 格 · ' + PAL_NAME[S.pal] +
      ' · 每格一颗' + (S.img ? '' : ' · 待上传图片');
  }

  /* ---------------- 尺寸 ---------------- */
  $('#sizeGrid').addEventListener('click', function (e) {
    var b = e.target.closest('.opt');
    if (!b) return;
    S.size = +b.dataset.size;
    $$('#sizeGrid .opt').forEach(function (x) { x.classList.toggle('active', x === b); });
    updateParam();
    if (S.img) generate(true);
  });

  /* ---------------- 上传 ---------------- */
  function readFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('请选择图片文件（JPG / PNG）'); return; }
    if (file.size > 18 * 1024 * 1024) { toast('图片太大了，换一张小于 18MB 的'); return; }
    var url = URL.createObjectURL(file);
    var im = new Image();
    im.onload = function () {
      URL.revokeObjectURL(url);
      setImage(im, file.name.replace(/\.[^.]+$/, ''));
    };
    im.onerror = function () { toast('这张图片打不开，换一张试试'); };
    im.src = url;
  }
  function thumbOf(im) {
    var k = Math.min(1, 180 / Math.max(im.naturalWidth, im.naturalHeight));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    try { return c.toDataURL('image/jpeg', .86); } catch (e) { return ''; }
  }
  function setImage(im, name) {
    S.img = im;
    S.imgName = name || '未命名图片';
    $('#upThumb').src = thumbOf(im) || im.src;
    $('#upName').textContent = S.imgName;
    $('#upSize').textContent = im.naturalWidth + ' × ' + im.naturalHeight;
    $('#upEmpty').hidden = true;
    $('#upFilled').hidden = false;
    updateParam();
    toast('图片已就绪，点下方按钮生成');
  }
  $('#uploadZone').addEventListener('click', function (e) {
    if (e.target.closest('#upChange') || e.target.closest('#upRemove')) return;
    $('#fileInput').click();
  });
  $('#fileInput').addEventListener('change', function () { readFile(this.files[0]); this.value = ''; });
  $('#upChange').addEventListener('click', function (e) { e.stopPropagation(); $('#fileInput').click(); });
  $('#upRemove').addEventListener('click', function (e) {
    e.stopPropagation();
    S.img = null; S.imgName = '';
    $('#upEmpty').hidden = false; $('#upFilled').hidden = true;
    updateParam();
    toast('已移除图片');
  });
  $('#demoBtn').addEventListener('click', function () {
    var im = new Image();
    im.onload = function () { setImage(im, '示例图 · 摸鱼'); };
    im.src = DEMO_IMAGE;
  });

  var zone = $('#uploadZone');
  ['dragenter', 'dragover'].forEach(function (ev) {
    zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add('drag'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.remove('drag'); });
  });
  zone.addEventListener('drop', function (e) {
    if (e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
  });
  document.addEventListener('paste', function (e) {
    var items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (var i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') === 0) {
        readFile(items[i].getAsFile());
        toast('已粘贴图片');
        break;
      }
    }
  });

  /* ---------------- 量化 ---------------- */
  /* 去孤点：只清理「四周 8 格完全没有同色」的稀有颜色单点，
     去掉缩小过程产生的杂色噪点，成对的细节（眼睛、高光）不会被动到 */
  function despeckle(grid, W, H, counts, total) {
    var out = grid, changed = false;
    var limit = Math.max(4, Math.round(total * 0.004));
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        var i = y * W + x, idx = grid[i];
        if (counts[idx] > limit) continue;
        var tally = {}, same = 0, best = -1, bn = 0, k, dy, dx;
        for (dy = -1; dy <= 1; dy++) {
          for (dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            var v = grid[(y + dy) * W + (x + dx)];
            if (v === idx) same++;
            tally[v] = (tally[v] || 0) + 1;
          }
        }
        if (same > 0) continue;
        for (k in tally) { if (tally[k] > bn) { bn = tally[k]; best = +k; } }
        if (bn >= 6) {
          if (out === grid) out = grid.slice();
          out[i] = best; changed = true;
        }
      }
    }
    return changed ? out : grid;
  }

  function quantize(img, W, H, pal) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(W / iw, H / ih);
    var dw = iw * s, dh = ih * s;

    // 逐级减半：一张 3000px 的照片直接缩到 104px 会丢细节、冒假色和锯齿
    var cur = document.createElement('canvas');
    cur.width = iw; cur.height = ih;
    cur.getContext('2d').drawImage(img, 0, 0);
    while (cur.width >= dw * 2 && cur.height >= dh * 2) {
      var nc = document.createElement('canvas');
      nc.width = Math.max(1, Math.round(cur.width / 2));
      nc.height = Math.max(1, Math.round(cur.height / 2));
      var nx = nc.getContext('2d');
      nx.imageSmoothingEnabled = true;
      nx.imageSmoothingQuality = 'high';
      nx.drawImage(cur, 0, 0, nc.width, nc.height);
      cur = nc;
    }

    // 先放大到 3 倍格数，再按格内 3x3 求平均取色：比单点采样稳，杂点少很多
    var K = 3, BW = W * K, BH = H * K, N = K * K;
    var sc = document.createElement('canvas');
    sc.width = BW; sc.height = BH;
    var sctx = sc.getContext('2d');
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(cur, (BW - dw * K) / 2, (BH - dh * K) / 2, dw * K, dh * K);
    var px = sctx.getImageData(0, 0, BW, BH).data;

    var grid = new Uint8Array(W * H);
    var counts = {};
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var r = 0, g = 0, b = 0, o, xx, yy, row;
        for (yy = 0; yy < K; yy++) {
          row = (y * K + yy) * BW;
          for (xx = 0; xx < K; xx++) {
            o = (row + x * K + xx) * 4;
            r += px[o]; g += px[o + 1]; b += px[o + 2];
          }
        }
        r /= N; g /= N; b /= N;
        // 缩小过程会轻微发灰，补一点饱和度回来
        var gray = r * 0.299 + g * 0.587 + b * 0.114;
        r = gray + (r - gray) * 1.12;
        g = gray + (g - gray) * 1.12;
        b = gray + (b - gray) * 1.12;

        var lab = srgb2lab(r, g, b);
        var best = 0, bd = 1e12;
        for (var j = 0; j < pal.length; j++) {
          var l = pal[j].lab;
          var d = (lab[0] - l[0]) * (lab[0] - l[0]) + (lab[1] - l[1]) * (lab[1] - l[1]) + (lab[2] - l[2]) * (lab[2] - l[2]);
          if (d < bd) { bd = d; best = j; }
        }
        grid[y * W + x] = best;
        counts[best] = (counts[best] || 0) + 1;
      }
    }
    var cleaned = despeckle(grid, W, H, counts, W * H);
    if (cleaned !== grid) {
      grid = cleaned;
      counts = {};
      for (var m = 0; m < grid.length; m++) {
        var mc = grid[m];
        counts[mc] = (counts[mc] || 0) + 1;
      }
    }
    return { grid: grid, counts: counts };
  }

  /* ---------------- 渲染 ---------------- */
  function darken(rgb) {
    var k = 0.24, base = 24;
    return 'rgb(' + Math.round(rgb[0] * k + base) + ',' + Math.round(rgb[1] * k + base) + ',' + Math.round(rgb[2] * k + base) + ')';
  }
  var TEAL = '#12A08F';
  var EMPTY = 255;  // 留白格（白底不铺豆）：调色板索引最大 221，255 空着不用

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* 图纸绘制：色块 → 单格细线 → 每5格虚线 → 每10格粗线 → 色号 → 选格 → 四边坐标 */
  /* 图里出现的最长色号（如 H19 / G16），用来估算一格能不能放下文字 */
  function longestCode(grid, pal) {
    var best = '', seen = {};
    for (var i = 0; i < grid.length; i++) {
      var v = grid[i];
      if (v === EMPTY || seen[v]) continue;
      seen[v] = 1;
      var c = (pal[v] && pal[v].code) || '';
      if (c.length > best.length) best = c;
    }
    return best || 'H1';
  }
  var _mctx = null;
  /* 按格子边长和最长色号算字号：先取格宽的 52%，文字超出格宽 90% 就等比缩小 */
  function codeFontSize(cell, code, scale) {
    var fs = Math.max(6, Math.floor(cell * (scale || 0.5)));
    if (!_mctx) {
      var c = document.createElement('canvas');
      _mctx = c.getContext('2d');
    }
    _mctx.font = '600 ' + fs + 'px ' + FONT;
    var w = _mctx.measureText(code).width || 1;
    var allow = cell * 0.9;
    if (w > allow) fs = Math.max(3, Math.floor(fs * allow / w));
    return fs;
  }

  function drawGrid(cv, grid, W, H, pal, o) {
    var cell = o.cell;
    var showCoord = !!o.coord;
    var fs = showCoord ? Math.max(9, Math.min(13, Math.round(cell * 0.55))) : 0;
    var pad = showCoord ? Math.max(16, Math.round(fs * 2.6)) : 0;
    cv.width = W * cell + pad * 2;
    cv.height = H * cell + pad * 2;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.save();
    ctx.translate(pad, pad);
    var hasF = o.filter >= 0, x, y, i, nx, ny;

    // 1. 色块
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        var idx = grid[i];
        if (idx === EMPTY) {
          ctx.fillStyle = hasF ? '#F4F1EA' : '#FFFFFF';
        } else {
          var p = pal[idx];
          ctx.fillStyle = (hasF && idx !== o.filter) ? darken(p.rgb) : p.hex;
        }
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    // 2. 单格细线（格子太小时不画，否则整张发灰）
    if (o.fine !== false && cell >= 7) {
      ctx.strokeStyle = 'rgba(96,84,74,.17)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (x = 0; x <= W; x++) { ctx.moveTo(x * cell + .5, 0); ctx.lineTo(x * cell + .5, H * cell); }
      for (y = 0; y <= H; y++) { ctx.moveTo(0, y * cell + .5); ctx.lineTo(W * cell, y * cell + .5); }
      ctx.stroke();
    }

    // 3. 每 5 格虚线 + 每 10 格粗实线（数豆时按这个数，不用一格一格点）
    if (o.grid !== false) {
      ctx.save();
      ctx.strokeStyle = 'rgba(18,160,143,.5)';
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.setLineDash([Math.max(2, cell * 0.26), Math.max(2, cell * 0.2)]);
      ctx.beginPath();
      for (x = 5; x < W; x += 5) {
        if (x % 10 === 0) continue;
        ctx.moveTo(x * cell + .5, 0); ctx.lineTo(x * cell + .5, H * cell);
      }
      for (y = 5; y < H; y += 5) {
        if (y % 10 === 0) continue;
        ctx.moveTo(0, y * cell + .5); ctx.lineTo(W * cell, y * cell + .5);
      }
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = Math.max(1.2, cell * 0.1);
      ctx.beginPath();
      for (x = 10; x < W; x += 10) { ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, H * cell); }
      for (y = 10; y < H; y += 10) { ctx.moveTo(0, y * cell); ctx.lineTo(W * cell, y * cell); }
      ctx.stroke();
      ctx.strokeRect(0, 0, W * cell, H * cell);
      ctx.restore();
    }

    // 4. 分板虚线（只在大图、且明确要的时候画）
    var board = o.board || 0;
    if (board > 0 && (W > board || H > board)) {
      ctx.save();
      ctx.strokeStyle = o.boardAlpha || 'rgba(56,110,150,.55)';
      ctx.lineWidth = Math.max(1.2, cell * 0.11);
      ctx.setLineDash([Math.max(3, cell * 0.5), Math.max(2.5, cell * 0.38)]);
      ctx.beginPath();
      for (x = board; x < W; x += board) { ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, H * cell); }
      for (y = board; y < H; y += board) { ctx.moveTo(0, y * cell); ctx.lineTo(W * cell, y * cell); }
      ctx.stroke();
      ctx.restore();
    }

    // 5. 色号：字号按“最长的那个色号”的真实宽度收，保证不出格、不互相压住
    if (o.code && cell >= 8) {
      var cfs = codeFontSize(cell, longestCode(grid, pal), o.fontScale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 ' + cfs + 'px ' + FONT;
      for (y = 0; y < H; y++) {
        for (x = 0; x < W; x++) {
          i = y * W + x;
          var id2 = grid[i];
          if (id2 === EMPTY) continue;
          if (hasF && id2 !== o.filter) continue;
          var p2 = pal[id2];
          ctx.fillStyle = p2.lum > 150 ? '#2C241E' : '#FFFFFF';
          ctx.fillText(p2.code, x * cell + cell / 2, y * cell + cell / 2 + cfs * 0.04);
        }
      }
    }

    // 6. 点选的格子：十字准线 + 方框
    if (o.sel) {
      var scx = o.sel.x * cell, scy = o.sel.y * cell;
      ctx.save();
      ctx.strokeStyle = 'rgba(226,103,143,.5)';
      ctx.lineWidth = Math.max(1, cell * 0.09);
      ctx.beginPath();
      ctx.moveTo(scx + cell / 2, 0); ctx.lineTo(scx + cell / 2, H * cell);
      ctx.moveTo(0, scy + cell / 2); ctx.lineTo(W * cell, scy + cell / 2);
      ctx.stroke();
      var lw = Math.max(2, cell * 0.17);
      ctx.strokeStyle = 'rgba(255,255,255,.96)';
      ctx.lineWidth = lw + 2;
      ctx.strokeRect(scx, scy, cell, cell);
      ctx.strokeStyle = '#E2678F';
      ctx.lineWidth = lw;
      ctx.strokeRect(scx, scy, cell, cell);
      ctx.restore();
    }

    // 7. 四周坐标：上下列号、左右行号，格子越大标得越密
    if (showCoord) {
      var step = o.step || (cell >= 15 ? 1 : (cell >= 9 ? 5 : 10));
      ctx.font = '600 ' + fs + 'px ' + FONT;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9A8C7E';
      var hitX = o.sel ? o.sel.x : -1, hitY = o.sel ? o.sel.y : -1;
      for (x = 0; x < W; x++) {
        nx = x + 1;
        if (x === hitX) continue;
        if (!(nx === 1 || nx % step === 0)) continue;
        ctx.fillText(nx, x * cell + cell / 2, -pad / 2 + fs * 0.3);
        ctx.fillText(nx, x * cell + cell / 2, H * cell + pad / 2);
      }
      for (y = 0; y < H; y++) {
        ny = y + 1;
        if (y === hitY) continue;
        if (!(ny === 1 || ny % step === 0)) continue;
        ctx.fillText(ny, -pad / 2, y * cell + cell / 2);
        ctx.fillText(ny, W * cell + pad / 2, y * cell + cell / 2);
      }
      if (o.sel) {
        ctx.font = '700 ' + fs + 'px ' + FONT;
        function cap(txt, cx, cy) {
          var tw = ctx.measureText(txt).width + 8;
          var hh = fs * 1.55;
          ctx.fillStyle = '#D9557F';
          roundRect(ctx, cx - tw / 2, cy - hh / 2, tw, hh, hh / 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(txt, cx, cy + .5);
        }
        cap(String(hitX + 1), hitX * cell + cell / 2, -pad / 2 + fs * 0.3);
        cap(String(hitX + 1), hitX * cell + cell / 2, H * cell + pad / 2);
        cap(String(hitY + 1), -pad / 2, hitY * cell + cell / 2);
        cap(String(hitY + 1), W * cell + pad / 2, hitY * cell + cell / 2);
      }
    }

    ctx.restore();
  }

  /* 色号排序：先按字母，再按数字（A3 < A13 < B6 < H11） */
  function sortCodeIdx(list, pal) {
    return list.sort(function (a, b) {
      var ca = pal[a].code, cb = pal[b].code;
      var ma = /^([A-Za-z]+)(\d+)$/.exec(ca), mb = /^([A-Za-z]+)(\d+)$/.exec(cb);
      if (ma && mb) {
        if (ma[1] !== mb[1]) return ma[1] < mb[1] ? -1 : 1;
        return (+ma[2]) - (+mb[2]);
      }
      return ca < cb ? -1 : (ca > cb ? 1 : 0);
    });
  }

  function countGrid(grid) {
    var c = {};
    for (var i = 0; i < grid.length; i++) {
      var v = grid[i];
      if (v === EMPTY) continue;
      c[v] = (c[v] || 0) + 1;
    }
    return c;
  }
  function sumCounts(counts) {
    var s = 0;
    for (var k in counts) s += counts[k];
    return s;
  }
  /* 白底识别：四边绝大多数是同一个很浅的颜色，就认为它是背景，留空不铺豆 */
  function detectBg(grid, W, H, pal) {
    var edge = {}, n = 0, x, y, v;
    for (x = 0; x < W; x++) {
      v = grid[x]; edge[v] = (edge[v] || 0) + 1; n++;
      v = grid[(H - 1) * W + x]; edge[v] = (edge[v] || 0) + 1; n++;
    }
    for (y = 1; y < H - 1; y++) {
      v = grid[y * W]; edge[v] = (edge[v] || 0) + 1; n++;
      v = grid[y * W + W - 1]; edge[v] = (edge[v] || 0) + 1; n++;
    }
    var best = -1, bn = 0;
    for (var k in edge) { if (edge[k] > bn) { bn = edge[k]; best = +k; } }
    if (best < 0 || bn / n < 0.62) return -1;
    return pal[best] && pal[best].lum >= 230 ? best : -1;
  }

  /* 背景掩码：从四边出发只吃「和背景同色」的连通区。
     这样图片内部的白色（白脸、白毛、白衣服）会被保留成白豆，不会被当成背景挖空 */
  function buildBgMask(img, W, H) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var S = 300, N = S * S;
    var cvs = document.createElement('canvas');
    cvs.width = S; cvs.height = S;
    var ctx = cvs.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, S, S);
    var k = Math.max(S / iw, S / ih);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (S - iw * k) / 2, (S - ih * k) / 2, iw * k, ih * k);
    var px = ctx.getImageData(0, 0, S, S).data;

    var sr = 0, sg = 0, sb = 0, cn = 0, i, o;
    [[0, 0], [S - 5, 0], [0, S - 5], [S - 5, S - 5]].forEach(function (p) {
      for (var yy = 0; yy < 5; yy++) {
        for (var xx = 0; xx < 5; xx++) {
          o = ((p[1] + yy) * S + p[0] + xx) * 4;
          sr += px[o]; sg += px[o + 1]; sb += px[o + 2]; cn++;
        }
      }
    });
    sr /= cn; sg /= cn; sb /= cn;
    if (sr < 200 || sg < 200 || sb < 200) return null;   // 四角不是浅色底，不做留空

    var TOL = 12, ok = new Uint8Array(N);
    for (i = 0; i < N; i++) {
      o = i * 4;
      if (px[o + 3] < 128) { ok[i] = 1; continue; }      // 透明区域直接算背景
      if (Math.abs(px[o] - sr) <= TOL && Math.abs(px[o + 1] - sg) <= TOL && Math.abs(px[o + 2] - sb) <= TOL) ok[i] = 1;
    }
    var mask = new Uint8Array(N), stack = [], x, y;
    for (x = 0; x < S; x++) { stack.push(x); stack.push((S - 1) * S + x); }
    for (y = 1; y < S - 1; y++) { stack.push(y * S); stack.push(y * S + S - 1); }
    while (stack.length) {
      i = stack.pop();
      if (i < 0 || i >= N || mask[i] || !ok[i]) continue;
      mask[i] = 1;
      x = i % S;
      if (x > 0) stack.push(i - 1);
      if (x < S - 1) stack.push(i + 1);
      if (i >= S) stack.push(i - S);
      if (i + S < N) stack.push(i + S);
    }
    var hit = 0;
    for (i = 0; i < N; i++) { if (mask[i]) hit++; }
    var ratio = hit / N;
    if (ratio < 0.02 || ratio > 0.92) return null;        // 没背景，或整张都被当背景：不搞留空
    return { S: S, m: mask };
  }

  /* 导出用的整页图纸：标题 + 带四边坐标的网格 + 底部色号表 */
  function buildSheet(opt) {
    var W = opt.W, H = opt.H, pal = opt.pal, grid = opt.grid;
    var counts = opt.counts || countGrid(grid);
    var targetW = opt.targetW || 2100;
    var cell = Math.floor((targetW - 130) / W);
    cell = Math.max(12, Math.min(46, cell));

    var gcv = document.createElement('canvas');
    drawGrid(gcv, grid, W, H, pal, {
      cell: cell, code: true, filter: -1, coord: true,
      board: opt.board || 0, boardAlpha: 'rgba(56,110,150,.4)'
    });

    var ids = sortCodeIdx(Object.keys(counts).map(Number), pal);
    var n = ids.length;
    var fsL = Math.max(11, Math.min(18, Math.round(cell * 0.55)));
    var mc = document.createElement('canvas').getContext('2d');
    mc.font = '600 ' + fsL + 'px ' + FONT;
    var maxCode = 0;
    ids.forEach(function (id) { maxCode = Math.max(maxCode, mc.measureText(pal[id].code).width); });
    var boxW = Math.ceil(maxCode) + Math.round(fsL * 1.15);
    var boxH = Math.round(fsL * 1.7);
    var gapIn = Math.round(fsL * 0.55);      // 色块和颗数之间
    var gapItem = Math.round(fsL * 1.5);     // 相邻两组之间
    var rowH = boxH + Math.round(fsL * 0.6);

    var padX = Math.max(30, Math.round(cell * 1.15));
    // 标题跟着画面宽度走：大图纸格子小，但标题不能跟着变小，否则打印出来看不见
    var titleFs = Math.max(22, Math.min(44, Math.round(gcv.width / 40)));
    var metaFs = Math.max(13, Math.round(titleFs * 0.55));

    var name = opt.name || '未命名图纸';
    mc.font = '700 ' + titleFs + 'px ' + FONT;
    var nameW = mc.measureText(name).width;
    var metaTxt = '[' + W + '×' + H + ' / ' + n + '色 / 共' + sumCounts(counts) + '颗]';
    mc.font = '600 ' + metaFs + 'px ' + FONT;
    var metaW = mc.measureText(metaTxt).width;
    var titleW = nameW + metaFs * 0.8 + metaW;

    var sheetW = Math.ceil(Math.max(gcv.width, titleW, 720) + padX * 2);
    var avail = sheetW - padX * 2;

    // 色号表按内容宽度逐行排，再整行居中——比等分列更紧凑，也不会稀稀拉拉
    mc.font = '700 ' + fsL + 'px ' + FONT;
    var items = ids.map(function (id) {
      return { id: id, w: boxW + gapIn + mc.measureText(String(counts[id])).width };
    });
    var lines = [], line = [], lw = 0;
    items.forEach(function (it) {
      var add = (line.length ? gapItem : 0) + it.w;
      if (line.length && lw + add > avail) { lines.push(line); line = [it]; lw = it.w; }
      else { line.push(it); lw += add; }
    });
    if (line.length) lines.push(line);

    var padT = Math.round(padX * 0.85);
    var titleY = padT + titleFs;
    var gridY = titleY + Math.round(titleFs * 0.8) + 8;
    var legendY = gridY + gcv.height + Math.round(padX * 0.95);
    var sheetH = Math.ceil(legendY + lines.length * rowH + padT);

    var cv = document.createElement('canvas');
    cv.width = sheetW; cv.height = sheetH;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sheetW, sheetH);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#221B16';
    ctx.font = '700 ' + titleFs + 'px ' + FONT;
    ctx.fillText(name, padX, titleY);
    ctx.fillStyle = '#8C8175';
    ctx.font = '600 ' + metaFs + 'px ' + FONT;
    ctx.fillText(metaTxt, padX + nameW + metaFs * 0.8, titleY);

    ctx.drawImage(gcv, Math.round((sheetW - gcv.width) / 2), gridY);

    lines.forEach(function (row, ri) {
      var rowW = 0;
      row.forEach(function (it) { rowW += it.w; });
      rowW += gapItem * (row.length - 1);
      var bx = Math.round((sheetW - rowW) / 2);
      var by = legendY + ri * rowH;
      row.forEach(function (it) {
        var p = pal[it.id];
        ctx.fillStyle = p.hex;
        roundRect(ctx, bx, by, boxW, boxH, Math.min(6, fsL * 0.28));
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.lum > 150 ? '#2C241E' : '#FFFFFF';
        ctx.font = '600 ' + fsL + 'px ' + FONT;
        ctx.fillText(p.code, bx + boxW / 2, by + boxH / 2 + .5);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#2C241E';
        ctx.font = '700 ' + fsL + 'px ' + FONT;
        ctx.fillText(String(counts[it.id]), bx + boxW + gapIn, by + boxH / 2 + .5);
        bx += it.w + gapItem;
      });
    });

    return cv;
  }

  function legendHTML(pal, counts) {
    var ids = sortCodeIdx(Object.keys(counts).map(Number), pal);
    return ids.map(function (id) {
      var p = pal[id];
      var fg = p.lum > 150 ? '#2C241E' : '#FFFFFF';
      return '<span class="lg"><i style="background:' + p.hex + ';color:' + fg + '">' + p.code +
        '</i><em>' + counts[id] + '</em></span>';
    }).join('');
  }

  function palOf(name) { return PAL[name] || PAL.common; }

  function renderChart() {
    if (!S.grid) return;
    var cv = $('#chart');
    var maxD = Math.max(S.W, S.H);
    // 屏幕上每格实际占多少像素：按屏幕尺寸定分辨率，格子太小时色号一定糊，就只画色块
    var stage = $('#chartStage');
    var dispW = Math.min(stage.clientWidth || 520, 600) - 22;
    var dispCell = dispW / maxD;
    var cell = Math.min(46, Math.max(10, Math.round(dispCell * 1.9)));
    var _pal0 = palOf(S.pal);
    var _fsScreen = codeFontSize(cell, longestCode(S.grid, _pal0)) * (dispCell / cell);
    var showCode = S.view === 'code' && _fsScreen >= 5.6;
    drawGrid(cv, S.grid, S.W, S.H, palOf(S.pal), {
      cell: cell, code: showCode, filter: S.filter, coord: true, fine: dispCell >= 8,
      step: dispCell >= 17 ? 1 : (dispCell >= 9 ? 5 : 10)
    });
    if (S.view === 'code' && !showCode && !S.tipCode) {
      S.tipCode = true;
      toast('这个尺寸在屏幕上放不下色号，点图纸放大看，导出图纸里也有完整色号');
    }
    cv.hidden = false;
    $('#chartEmpty').hidden = true;
    $('#chartLoading').hidden = true;
    $('#zoomHint').hidden = false;
    $('#zoomHint').textContent = showCode ? '点击放大' : '点击放大 · 放大后显示色号';
    $('#chartTools').hidden = false;
    $('#filterWrap').hidden = false;
    var colors = Object.keys(S.counts).length;
    $('#chartMeta').textContent = S.W + '*' + S.H + ' · ' + colors + ' 色 · ' + S.total + ' 颗';
    $('#chartCap').hidden = false;
    $('#capName').textContent = S.imgName || '未命名图纸';
    $('#capMeta').textContent = '[' + S.W + '×' + S.H + ' / ' + colors + '色 / 共' + S.total + '颗]';
  }

  function renderChips() {
    var pal = palOf(S.pal);
    var arr = Object.keys(S.counts).map(Number).sort(function (a, b) { return S.counts[b] - S.counts[a]; });
    var html = '';
    arr.forEach(function (idx) {
      var p = pal[idx];
      html += '<button class="chip' + (S.filter === idx ? ' active' : '') + '" data-idx="' + idx + '">' +
        '<i style="background:' + p.hex + '"></i><b>' + p.code + '</b><em>' + p.name + ' ×' + S.counts[idx] + '</em></button>';
    });
    $('#chips').innerHTML = html;
  }
  $('#chips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c) return;
    var idx = +c.dataset.idx;
    setFilter(S.filter === idx ? -1 : idx);
  });
  function setFilter(idx) {
    S.filter = idx;
    renderChart();
    renderChips();
    if (idx >= 0) toast('已只看 ' + palOf(S.pal)[idx].code + '，再点一次恢复');
  }

  /* ---------------- 生成 ---------------- */
  function applyEmpty() {
    var g = S.rawGrid;
    if (!g) return;
    if (S.keepBg && S.bgIdx >= 0) {
      // 只挖「从四边连通过来的背景」：图片内部的白色（比如白兔子的脸）照常配白豆
      var W = S.W, H = S.H, bg = S.bgIdx, i, x, y, xx, yy;
      var copy = g.slice();
      var mm = S.bgMask;
      if (mm) {
        var MS = mm.S, mmask = mm.m;
        var sx = MS / W, sy = MS / H;
        for (y = 0; y < H; y++) {
          var y0 = Math.floor(y * sy), y1 = Math.min(MS, Math.ceil((y + 1) * sy));
          for (x = 0; x < W; x++) {
            i = y * W + x;
            if (g[i] !== bg && g[i] !== EMPTY) continue;
            var x0 = Math.floor(x * sx), x1 = Math.min(MS, Math.ceil((x + 1) * sx));
            var cnt = 0, tot = 0;
            for (yy = y0; yy < y1; yy++) {
              var row = yy * MS;
              for (xx = x0; xx < x1; xx++) { tot++; if (mmask[row + xx]) cnt++; }
            }
            if (tot && cnt / tot > 0.6) copy[i] = EMPTY;
          }
        }
      }
      // 没检测到成片纯色背景：一格都不挖，白豆全部保留
      S.grid = copy;
    } else {
      S.grid = g;
    }
    S.counts = countGrid(S.grid);
    S.total = sumCounts(S.counts);
  }

  $('#bgToggle').addEventListener('change', function () {
    S.keepBg = this.checked;
    if (this.checked && !S.bgMask) { toast('这张图没有成片的纯色背景，留空不起作用'); }
    if (!S.rawGrid) return;
    S.filter = -1;
    applyEmpty();
    S.saved = false;
    updateSaveBtn();
    renderChart();
    renderChips();
    toast(S.keepBg ? '背景已留空，只算要拼的豆' : '背景也按白豆计算');
  });

  function generate(auto) {
    if (S.busy) return;
    if (!S.img) { toast('先上传一张图片，或用示例图试试'); return; }
    var pal = palOf(S.pal);
    S.busy = true;
    $('#genBtn').disabled = true;
    $('#genBtn').textContent = '正在配色…';
    $('#chartLoading').hidden = false;
    $('#chartEmpty').hidden = true;
    $('#chart').hidden = true;
    setTimeout(function () {
      try {
        var r = quantize(S.img, S.size, S.size, pal);
        S.W = S.size; S.H = S.size;
        S.rawGrid = r.grid;
        S.bgIdx = detectBg(r.grid, S.W, S.H, pal);
        S.bgMask = buildBgMask(S.img, S.W, S.H);
        if (S.bgIdx < 0 || !S.bgMask) S.keepBg = false;
        S.filter = -1;
        applyEmpty();
        S.hasWork = true;
        $('#bgWrap').hidden = !S.bgMask;
        $('#bgToggle').checked = S.keepBg;
        renderChart();
        renderChips();
        S.saved = false;
        updateSaveBtn();
        if (!auto) toast('图纸生成好了，' + S.W + '*' + S.H + ' 共 ' + S.total + ' 颗 · 想留着点「保存到图库」');
      } catch (err) {
        toast('生成失败，换张图片试试');
        $('#chartLoading').hidden = true;
        $('#chartEmpty').hidden = false;
        console.error(err);
      }
      S.busy = false;
      $('#genBtn').disabled = false;
      $('#genBtn').textContent = '生成图纸';
    }, 60);
  }
  $('#genBtn').addEventListener('click', function () { generate(false); });

  function resetAll() {
    S.img = null; S.imgName = ''; S.grid = null; S.counts = null; S.total = 0; S.tipCode = false;
    S.rawGrid = null; S.bgIdx = -1; S.keepBg = true;
    S.filter = -1; S.size = 32; S.pal = 'common'; S.view = 'code'; S.hasWork = false;
    $('#upEmpty').hidden = false; $('#upFilled').hidden = true;
    $$('#sizeGrid .opt').forEach(function (b) { b.classList.toggle('active', b.dataset.size === '32'); });
    $$('.pal-opt').forEach(function (b) { b.classList.toggle('active', b.dataset.pal === 'common'); });
    $$('#viewSwitch button').forEach(function (b) { b.classList.toggle('active', b.dataset.view === 'code'); });
    renderSwatches();
    $('#chart').hidden = true;
    $('#chartEmpty').hidden = false;
    $('#chartLoading').hidden = true;
    $('#chartTools').hidden = true;
    $('#filterWrap').hidden = true;
    $('#zoomHint').hidden = true;
    $('#chartCap').hidden = true;
    S.saved = false;
    updateSaveBtn();
    $('#bgWrap').hidden = true;
    $('#bgToggle').checked = true;
    $('#chartMeta').textContent = '等待生成';
    $('#chips').innerHTML = '';
    updateParam();
    toast('已重置，可以重新开始了');
  }
  $('#resetBtn').addEventListener('click', resetAll);

  $('#viewSwitch').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    S.view = b.dataset.view;
    $$('#viewSwitch button').forEach(function (x) { x.classList.toggle('active', x === b); });
    renderChart();
  });

  /* ---------------- 导出 ---------------- */
  function downloadCanvas(cv, filename) {
    cv.toBlob(function (b) {
      var url = URL.createObjectURL(b);
      var a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    }, 'image/png');
  }
  function safeName(n) { return (n || '拼豆图纸').replace(/[\\/:*?"<>|]/g, '_'); }

  /* 存文件：优先弹「另存为」让用户自己选位置；不支持就退回普通下载 */
  function saveCanvasFile(cv, filename, cb) {
    function fallback() {
      cv.toBlob(function (b) {
        var url = URL.createObjectURL(b);
        var a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
        toast('已下载到「下载」文件夹');
        if (cb) cb();
      }, 'image/png');
    }
    if (!window.showSaveFilePicker) { fallback(); return; }
    var pp;
    try {
      pp = window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: 'PNG 图片', accept: { 'image/png': ['.png'] } }]
      });
    } catch (e) { fallback(); return; }
    pp.then(function (h) { return h.createWritable(); }).then(function (w) {
      return new Promise(function (res, rej) {
        cv.toBlob(function (b) {
          if (!b) { rej(new Error('导出失败')); return; }
          w.write(b).then(function () { return w.close(); }).then(res, rej);
        }, 'image/png');
      });
    }).then(function () {
      toast('已保存');
      if (cb) cb();
    }).catch(function (err) {
      if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError' || err.name === 'SecurityError')) return;
      fallback();
    });
  }

  /* ---------------- 存图：电脑另存为 / 手机预览层 + 长按保存 ---------------- */
  var DL = { url: '', file: null, name: '' };

  function dlReset() {
    $('#dlTitle').textContent = '正在准备图纸…';
    $('#dlLoad').hidden = false;
    $('#dlErr').hidden = true;
    $('#dlTip').hidden = true;
    $('#dlShare').hidden = true;
    var img = $('#dlImg');
    img.hidden = true;
    img.removeAttribute('src');
  }
  function openDlLayer() {
    var L = $('#dlLayer');
    if (!L) return false;
    dlReset();
    L.hidden = false;
    document.body.style.overflow = 'hidden';
    return true;
  }
  function closeDlLayer() {
    var L = $('#dlLayer');
    if (!L || L.hidden) return;
    L.hidden = true;
    // 从放大查看里点开的存图：关掉后要恢复查看器的锁滚动
    var vw = $('#viewer');
    document.body.style.overflow = (vw && !vw.hidden) ? 'hidden' : '';
    if (DL.url) { try { URL.revokeObjectURL(DL.url); } catch (e) {} DL.url = ''; }
    DL.file = null;
  }
  function dlError(msg) {
    $('#dlLoad').hidden = true;
    $('#dlImg').hidden = true;
    var e = $('#dlErr');
    e.textContent = msg + '。可以改用放大查看，或先把图纸存到图库。';
    e.hidden = false;
    $('#dlTip').hidden = true;
    $('#dlTitle').textContent = '没能生成图片';
  }
  function dlShow(b, filename, cb) {
    if (DL.url) { try { URL.revokeObjectURL(DL.url); } catch (e) {} }
    DL.url = URL.createObjectURL(b);
    DL.name = filename;
    DL.file = null;
    try { DL.file = new File([b], filename, { type: 'image/png' }); } catch (e) {}
    var img = $('#dlImg');
    img.onload = function () {
      $('#dlLoad').hidden = true;
      $('#dlErr').hidden = true;
      img.hidden = false;
      $('#dlTip').hidden = false;
    };
    img.onerror = function () { dlError('图片显示不出来'); };
    img.src = DL.url;
    $('#dlTitle').textContent = String(filename).replace(/\.png$/i, '');
    var canShare = !!(DL.file && !IS_WX && navigator.canShare && navigator.canShare({ files: [DL.file] }));
    $('#dlShare').hidden = !canShare;
    $('#dlTip').textContent = canShare ? '点「存到相册」，或长按图片保存' : '长按图片 → 存储到相册';
    setTimeout(function () {   // 兜底：个别浏览器 onload 不触发
      if (img.hidden && !$('#dlLoad').hidden && $('#dlErr').hidden) {
        $('#dlLoad').hidden = true;
        img.hidden = false;
        $('#dlTip').hidden = false;
      }
    }, 3500);
    if (cb) cb();
  }
  /* 统一出口：build 是“生成画布的函数”，手机上先弹层再生成，绝不再“点了没反应” */
  function saveSheet(build, filename, cb) {
    if (!IS_MOBILE || !$('#dlLayer')) {
      var cv0;
      try { cv0 = build(); } catch (e) { toast('生成图片失败，请重试'); return; }
      saveCanvasFile(cv0, filename, cb);
      return;
    }
    openDlLayer();
    setTimeout(function () {
      var cv;
      try { cv = build(); } catch (e) { dlError('图纸太大，这台设备画布放不下'); return; }
      cv.toBlob(function (b) {
        if (!b) { dlError('这台设备没能生成图片'); return; }
        dlShow(b, filename, cb);
      }, 'image/png');
    }, 60);
  }
  $('#dlShare').addEventListener('click', function () {
    if (!DL.file) return;
    try {
      navigator.share({ files: [DL.file], title: 'Marino拼豆', text: '我做了一张拼豆图纸，照着摆就行' })
        .then(function () { toast('已保存'); })
        .catch(function () {});
    } catch (e) { toast('长按图片保存吧'); }
  });
  $('#dlClose').addEventListener('click', closeDlLayer);
  $('#dlDone').addEventListener('click', closeDlLayer);
  $('#dlLayer').addEventListener('click', function (e) { if (e.target === this) closeDlLayer(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#dlLayer').hidden) closeDlLayer();
  });

  /* 整页图纸：标题 + 网格 + 色号表 */
  function exportS() {
    saveSheet(function () {
      return buildSheet({
        name: S.imgName || '未命名图纸', W: S.W, H: S.H, pal: palOf(S.pal),
        grid: S.grid, counts: S.counts, targetW: 2100
      });
    }, safeName(S.imgName) + '_' + S.W + 'x' + S.H + '_图纸.png');
  }

  $('#downloadBtn').addEventListener('click', function () {
    if (!S.grid) { toast('先点下方按钮生成图纸'); return; }
    exportS();
  });

  /* 手动存入图库 */
  function updateSaveBtn() {
    var b = $('#saveBtn');
    if (!b) return;
    b.textContent = S.saved ? '✓ 已存图库' : '保存到图库';
    b.classList.toggle('done', !!S.saved);
    b.title = lsOK() ? '存到本机浏览器里，换浏览器或清缓存会丢'
                     : '当前预览环境不能长期保存图库，建议用 Edge/Chrome 打开本文件';
  }
  $('#saveBtn').addEventListener('click', function () {
    if (!S.grid) { toast('先点下方按钮生成图纸'); return; }
    if (S.saved) { toast('这张图纸已经在图库里了'); return; }
    var r = saveWork();
    if (!r.ok) { toast(r.msg); return; }          // 存失败就不改按钮，别骗人
    S.saved = true;
    updateSaveBtn();
    if (r.mode === 'disk') {
      toast('已保存到图库');
    } else if (r.mode === 'lowmem') {
      toast('浏览器本地空间不足，这张先存在本页，刷新会丢；删掉图库旧图后重存就能长期保留');
    } else {
      toast('已存入图库（当前预览环境无法长期保存，用 Edge/Chrome 打开文件才能留住）');
    }
  });

  /* ---------------- 本地存储 ---------------- */
  function b64enc(u8) {
    var s = '', chunk = 8192;
    for (var i = 0; i < u8.length; i += chunk) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(s);
  }
  function b64dec(str) {
    var s = atob(str), u8 = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  /* 本地存储可用性：内置预览面板有可能不给 localStorage，
     这时退到内存里存（当次能用，刷新就没了），并且必须如实告诉用户 */
  var MEM_WORKS = null;
  var LS_STATE = null;
  /* 探测“真的能存”：写进去还得读得回来。有些内置预览环境写入不报错但也不保存 */
  function lsOK() {
    if (LS_STATE !== null) return LS_STATE;
    try {
      var k = '__marino_probe__' + Date.now();
      localStorage.setItem(k, 'p');
      var back = localStorage.getItem(k);
      localStorage.removeItem(k);
      LS_STATE = (back === 'p');
    } catch (e) { LS_STATE = false; }
    return LS_STATE;
  }
  /* ---------------- 分享链接：把一张图纸压进网址 ----------------
     别人打开这个网址就能看到同一张图纸，不依赖服务器；
     代价是链接本身带着数据（越长越大），且各自保存的图库互不相通 */
  function b64urlEnc(u8) {
    return b64enc(u8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDec(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return b64dec(s);
  }
  function streamThrough(u8, mode) {
    var Ctor = mode === 'z' ? window.CompressionStream : window.DecompressionStream;
    if (!Ctor) return Promise.resolve(null);
    try {
      var st = new Blob([u8]).stream().pipeThrough(new Ctor('deflate-raw'));
      return new Response(st).arrayBuffer().then(function (b) { return new Uint8Array(b); });
    } catch (e) { return Promise.resolve(null); }
  }
  function packShare(w) {
    var grid = w.gridRaw || b64dec(w.grid);
    var head = new TextEncoder().encode(JSON.stringify({
      v: 1, n: w.name || '分享的图纸', W: w.W, H: w.H, p: w.pal || 'common'
    }));
    var all = new Uint8Array(2 + head.length + grid.length);
    all[0] = head.length & 255; all[1] = (head.length >> 8) & 255;
    all.set(head, 2);
    all.set(grid, 2 + head.length);
    return streamThrough(all, 'z').then(function (z) {
      if (z && z.length < all.length) return 'z' + b64urlEnc(z);
      return 'r' + b64urlEnc(all);
    });
  }
  function unpackShare(payload) {
    return new Promise(function (res, rej) {
      var tag = payload.charAt(0), u8;
      try { u8 = b64urlDec(payload.slice(1)); } catch (e) { rej(e); return; }
      (tag === 'z' ? streamThrough(u8, 'u') : Promise.resolve(u8)).then(function (buf) {
        if (!buf) { rej(new Error('解压失败')); return; }
        var tl = buf[0] | (buf[1] << 8);
        if (!tl || buf.length < 2 + tl) { rej(new Error('数据不完整')); return; }
        var head;
        try { head = JSON.parse(new TextDecoder().decode(buf.slice(2, 2 + tl))); } catch (e) { rej(e); return; }
        if (!head || !head.W || !head.H) { rej(new Error('数据不完整')); return; }
        res({ name: head.n, W: head.W, H: head.H, pal: head.p, grid: buf.slice(2 + tl) });
      }, rej);
    });
  }
  function copyText(txt) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      if (ok) { toast('分享链接已复制，发给别人就能看到这张图纸'); return; }
      toast('链接已生成，请在弹窗里手动复制');
      try { prompt('复制这个链接发给别人：', txt); } catch (e) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        toast('分享链接已复制，发给别人就能看到这张图纸');
      }, fallback);
    } else fallback();
  }
  /* 分享链接的站点前缀必须是别人打得开的网址。
     本地双击 html 打开时 location 是 file:///D:/...，别人打不开，
     这种情况自动换成已发布的线上地址 */
  var PUB_BASE = 'https://marino-pindou.app.workbuddy.host/?sharecode=J2UHUNEIS4';
  function shareBase() {
    var h = location.href.split('#')[0];
    return /^https?:/i.test(h) ? h : PUB_BASE;
  }
  function shareWork(w) {
    toast('正在生成分享链接…');
    packShare(w).then(function (payload) {
      copyText(shareBase() + '#s=' + payload);
    }).catch(function () { toast('分享链接生成失败，请重试'); });
  }

  function loadWorks() {
    if (MEM_WORKS) return MEM_WORKS.slice();
    if (!lsOK()) return [];
    try { return JSON.parse(localStorage.getItem(KEY_WORKS) || '[]'); } catch (e) { return []; }
  }
  /* 'disk' 真存进浏览器 / 'memory' 只在内存（本页可用，刷新会丢） / 'full' 配额确实不够 */
  function saveWorks(list) {
    MEM_WORKS = list.slice();
    if (!lsOK()) return 'memory';
    var tries = 0;
    while (tries < 4) {
      var txt = JSON.stringify(list);
      var threw = false;
      try { localStorage.setItem(KEY_WORKS, txt); } catch (e) { threw = true; }
      if (!threw) {
        var back = null;
        try { back = localStorage.getItem(KEY_WORKS); } catch (e2) { back = null; }
        return back === txt ? 'disk' : 'memory';   // 写得进读不回 = 环境不真存，不是空间问题
      }
      // 只有确实抛异常（配额不足）才瘦身重试：
      // 1) 只保留最近 6 条缩略图  2) 砍到 60%  3) 砍到 6 条
      tries++;
      if (tries === 1) {
        list = list.map(function (w, i) {
          if (i < 6) return w;
          var c = {};
          for (var k in w) c[k] = w[k];
          c.thumb = '';
          return c;
        });
      } else if (tries === 2) {
        list = list.slice(0, Math.max(6, Math.ceil(list.length * 0.6)));
      } else if (tries === 3) {
        list = list.slice(0, 6);
      }
      MEM_WORKS = list.slice();
    }
    return 'lowmem';
  }
  function makeThumb(grid, W, H, pal) {
    var px = 280;
    var cell = Math.max(2, Math.floor(px / Math.max(W, H)));
    var cv = document.createElement('canvas');
    drawGrid(cv, grid, W, H, pal, { cell: cell, code: false, filter: -1, grid: false, fine: false });
    return cv.toDataURL('image/jpeg', 0.76);
  }
  /* 把一条作品写进图库（同图同尺寸同色板覆盖旧条），返回存储模式 */
  function persistWork(item) {
    var list = loadWorks();
    var same = -1;
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (it.name === item.name && it.W === item.W && it.H === item.H && it.pal === item.pal) { same = i; break; }
    }
    if (same >= 0) { item.id = list[same].id; list[same] = item; }
    else list.unshift(item);
    if (list.length > 24) list.length = 24;
    var mode = saveWorks(list);
    renderGallery();
    return mode;
  }
  function saveWork() {
    var pal = palOf(S.pal);
    var item = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: S.imgName || '未命名图纸',
      W: S.W, H: S.H, pal: S.pal,
      grid: b64enc(S.grid),
      thumb: makeThumb(S.grid, S.W, S.H, pal),
      total: S.total,
      colors: Object.keys(S.counts).length,
      ts: Date.now()
    };
    var mode = persistWork(item);
    return { ok: true, id: item.id, mode: mode };
  }

  /* ---------------- 图库 ---------------- */
  function fmtDate(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + '-' + d.getDate() + ' ' +
      ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function renderGallery() {
    var list = loadWorks();
    $('#galleryCount').textContent = '共 ' + list.length + ' 张 · 只存在这台设备';
    var wrap = $('#galleryList');
    $('#galleryEmpty').hidden = list.length > 0;
    var tip = $('#galleryEmptyTip');
    if (tip) {
      tip.innerHTML = lsOK()
        ? '去首页生成第一张图纸吧，点「保存到图库」就会存在这里。<br>图库只存在你自己的浏览器里；想给别人看，用卡片上的「分享」生成链接。'
        : '去首页生成第一张图纸吧，点「保存到图库」就会出现在这里。<br><b>注意：当前预览环境不能长期保存，刷新就没了；用 Edge / Chrome 打开这个 html 文件才能留住。</b>';
    }
    if (!list.length) { wrap.innerHTML = ''; return; }
    var html = '';
    list.forEach(function (w) {
      // 旧数据没缩略图时临时补一张，别让卡片显示破图
      if (!w.thumb) {
        try { w.thumb = makeThumb(b64dec(w.grid), w.W, w.H, palOf(w.pal)); } catch (e) { w.thumb = ''; }
      }
      html += '<article class="g-card" data-id="' + w.id + '">' +
        '<div class="g-img" data-act="view"><img src="' + (w.thumb || '') + '" alt="' + w.name + '"></div>' +
        '<div class="g-body">' +
        '<div class="g-name" title="' + w.name + '">' + w.name + '</div>' +
        '<div class="g-meta">' + w.W + '*' + w.H + ' · ' + w.colors + ' 色 · ' + w.total + ' 颗 · ' + fmtDate(w.ts) + '</div>' +
        '<div class="g-acts">' +
        '<button class="btn-mini" data-act="view">查看</button>' +
        '<button class="btn-mini" data-act="rename">改名</button>' +
        '<button class="btn-mini" data-act="share">分享</button>' +
        '<button class="btn-mini" data-act="export">' + SAVE_WORD + '</button>' +
        '<button class="btn-mini" data-act="del">删除</button>' +
        '</div></div></article>';
    });
    wrap.innerHTML = html;
  }
  $('#galleryList').addEventListener('click', function (e) {
    var card = e.target.closest('.g-card');
    if (!card) return;
    var act = (e.target.closest('[data-act]') || {}).dataset;
    act = act ? act.act : 'view';
    var id = card.dataset.id;
    var list = loadWorks();
    var w = list.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    if (act === 'view') openViewer(w, true);
    else if (act === 'rename') renameWork(id);
    else if (act === 'share') shareWork({ name: w.name, W: w.W, H: w.H, pal: w.pal, grid: w.grid });
    else if (act === 'export') exportWork(w);
    else if (act === 'del') deleteWork(id);
  });
  function exportWork(w) {
    saveSheet(function () {
      var grid = b64dec(w.grid);
      return buildSheet({
        name: w.name, W: w.W, H: w.H, pal: palOf(w.pal),
        grid: grid, counts: countGrid(grid), targetW: 2100
      });
    }, safeName(w.name) + '_' + w.W + 'x' + w.H + '_图纸.png');
  }
  function renameWork(id) {
    var list = loadWorks();
    var w = list.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    openTextModal('重命名', w.name, function (val) {
      w.name = val || '未命名图纸';
      saveWorks(list);
      renderGallery();
      if (VW && VW.id === id) { VW.name = w.name; $('#viewerName').textContent = w.name; }
      toast('已改名');
    });
  }
  function deleteWork(id) {
    var list = loadWorks();
    var w = list.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    if (!confirm('删除「' + w.name + '」？删了就找不回来了。')) return;
    saveWorks(list.filter(function (x) { return x.id !== id; }));
    renderGallery();
    if (VW && VW.id === id) closeViewer();
    toast('已删除');
  }
  $('#goHomeBtn').addEventListener('click', function () { go('home'); });

  /* ---------------- 放大视图 ---------------- */
  var VW = null, VZ = { zoom: 1, fit: 8, code: false, coord: true, sel: null, cell: 8, pad: 0 };
  var BOARD = +(localStorage.getItem('marino_board') || 29);
  var MAXZ = 8;   // 最大放大倍数：大图纸也能放到一格够宽、放得下色号
  // 画布边长上限 2800px，免得放大后卡死
  function cellCap(W, H) { return Math.max(6, Math.floor(2800 / Math.max(W, H))); }
  // 当前缩放下一格有多少像素（已受画布上限约束）
  function cellAt(z) { return Math.max(2, Math.min(cellCap(VW.W, VW.H), Math.round(VZ.fit * z))); }
  // 某一倍数下画布会画成多大（和 drawGrid 里的算法保持一致，捏合拉伸时才能对得上）
  function sizeAt(z) {
    var cell = cellAt(z);
    var fs = VZ.coord ? Math.max(9, Math.min(13, Math.round(cell * 0.55))) : 0;
    var pad = VZ.coord ? Math.max(16, Math.round(fs * 2.6)) : 0;
    return { cell: cell, pad: pad, w: VW.W * cell + pad * 2, h: VW.H * cell + pad * 2 };
  }
  // 色号在现在这一档放得下吗
  function codesFit() {
    if (!VW) return false;
    return codeFontSize(cellAt(VZ.zoom), longestCode(VW.grid, palOf(VW.pal))) >= 5.6;
  }
  // 算“至少要放到多少倍，才放得下色号”
  function codeZoom() {
    if (!VW) return VZ.zoom;
    var code = longestCode(VW.grid, palOf(VW.pal)), z = VZ.zoom;
    while (z < MAXZ) {
      if (codeFontSize(cellAt(z), code) >= 6) break;
      z = Math.min(MAXZ, Math.round((z + .25) * 100) / 100);
    }
    return z;
  }
  function openViewer(data, fromGallery) {
    VW = {
      id: data.id || null,
      name: data.name || '当前图纸',
      W: data.W, H: data.H, pal: data.pal,
      grid: data.grid ? b64dec(data.grid) : data.gridRaw,
      filter: -1,
      fromGallery: !!fromGallery,
      shared: !!data.shared
    };
    if (!VW.grid) { VW.grid = data.gridRaw; }
    VZ.zoom = 1; VZ.code = true; VZ.sel = null;
    $$('#viewerSwitch button').forEach(function (b) { b.classList.toggle('active', b.dataset.v === 'code'); });
    $('#viewerName').textContent = VW.name;
    updateCoordText();
    var pal = palOf(VW.pal);
    var _cnt = countGrid(VW.grid);
    $('#viewerMeta').textContent = VW.W + '*' + VW.H + ' · ' + PAL_NAME[VW.pal] + ' · ' +
      sumCounts(_cnt) + ' 颗' + (VW.shared ? ' · 分享的图纸' : '');
    $('#viewerFt').querySelectorAll('#viewerRename,#viewerDelete').forEach(function (b) { b.hidden = !fromGallery; });
    $('#viewerSaveLib').hidden = !VW.shared;
    $('#viewer').hidden = false;
    document.body.style.overflow = 'hidden';
    renderViewerChips(pal);
    setTimeout(function () {
      renderViewer();
      // 等一帧让布局稳定，再按真实尺寸判断要不要放大（否则会量到旧尺寸，白放大一次）
      requestAnimationFrame(function () {
        renderViewer();
        if (VZ.code && VW && !codesFit()) {
          VZ.zoom = codeZoom();
          renderViewer();
          toast('格子太小，已放大到 ' + Math.round(VZ.zoom * 100) + '%，单指拖动移动、双指捏合缩放');
        }
      });
    }, 30);
  }
  function renderViewer(keepPos) {
    if (!VW) return;
    var stage = $('#viewerStage');
    var rx = .5, ry = .5;
    if (keepPos && stage.scrollWidth > stage.clientWidth) {
      rx = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth;
      ry = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight;
    }
    var availW = Math.max(200, stage.clientWidth - 24);
    var availH = Math.max(200, stage.clientHeight - 24);
    var fit = Math.max(2, Math.floor((Math.min(availW, availH) - 46) / Math.max(VW.W, VW.H)));
    VZ.fit = fit;
    var dim = sizeAt(VZ.zoom);
    var cell = dim.cell;
    var cv = $('#viewerCanvas');
    VZ.cell = cell;
    VZ.pad = dim.pad;
    var _palV = palOf(VW.pal);
    var _vcfs = codeFontSize(cell, longestCode(VW.grid, _palV));
    drawGrid(cv, VW.grid, VW.W, VW.H, _palV, {
      cell: cell, code: VZ.code && _vcfs >= 5.6, filter: VW.filter, fine: cell >= 7,
      coord: VZ.coord, board: BOARD, sel: VZ.sel
    });
    cv.style.width = cv.width + 'px';
    cv.style.height = cv.height + 'px';
    $('#zoomLabel').textContent = Math.round(VZ.zoom * 100) + '%';
    if (keepPos) {
      stage.scrollLeft = rx * stage.scrollWidth - stage.clientWidth / 2;
      stage.scrollTop = ry * stage.scrollHeight - stage.clientHeight / 2;
    }
  }
  function renderViewerChips(pal) {
    var counts = countGrid(VW.grid);
    var arr = Object.keys(counts).map(Number).sort(function (a, b) { return counts[b] - counts[a]; });
    var html = '<button class="chip' + (VW.filter < 0 ? ' active' : '') + '" data-idx="-1"><b>全部</b><em>' + arr.length + ' 色</em></button>';
    arr.forEach(function (idx) {
      var p = pal[idx];
      html += '<button class="chip' + (VW.filter === idx ? ' active' : '') + '" data-idx="' + idx + '">' +
        '<i style="background:' + p.hex + '"></i><b>' + p.code + '</b><em>' + p.name + ' ×' + counts[idx] + '</em></button>';
    });
    $('#viewerChips').innerHTML = html;
  }
  $('#viewerChips').addEventListener('click', function (e) {
    var c = e.target.closest('.chip');
    if (!c) return;
    VW.filter = +c.dataset.idx;
    renderViewerChips(palOf(VW.pal));
    renderViewer();
  });
  function updateCoordText() {
    var el = $('#coordText');
    if (!el) return;
    if (!VW || !VZ.sel) {
      el.classList.remove('on');
      el.textContent = '点图纸上任意一格，就能看到它的位置和色号';
      return;
    }
    var x = VZ.sel.x, y = VZ.sel.y;
    var pal = palOf(VW.pal);
    var gidx = VW.grid[y * VW.W + x];
    var board = BOARD;
    var cols = Math.ceil(VW.W / board);
    var bi = Math.floor(y / board) * cols + Math.floor(x / board) + 1;
    el.classList.add('on');
    if (gidx === EMPTY) {
      el.innerHTML = '第 ' + bi + ' 块板 · 第 ' + (y + 1) + ' 行 第 ' + (x + 1) + ' 列 · 留白（这格不铺豆）';
      return;
    }
    var p = pal[gidx];
    el.innerHTML = '第 ' + bi + ' 块板 · 第 ' + (y + 1) + ' 行 第 ' + (x + 1) + ' 列 · ' +
      '<i style="background:' + p.hex + '"></i>' + p.code + ' ' + p.name;
  }

  // 拖动过就不当成“点格子”，避免一拖就选中一格
  var PAN = { on: false, sx: 0, sy: 0, sl: 0, st: 0, moved: false, movedAt: 0 };

  // 挂在 stage 上而不是 canvas 上：拖动时指针被 stage 捕获，canvas 收不到 click
  $('#viewerStage').addEventListener('click', function (e) {
    if (!VW) return;
    if (PAN.moved && Date.now() - PAN.movedAt < 400) { PAN.moved = false; return; }
    var cv = $('#viewerCanvas');
    var r = cv.getBoundingClientRect();
    if (!r.width) return;
    var sx = cv.width / r.width;
    var gx = Math.floor(((e.clientX - r.left) * sx - VZ.pad) / VZ.cell);
    var gy = Math.floor(((e.clientY - r.top) * sx - VZ.pad) / VZ.cell);
    if (gx < 0 || gy < 0 || gx >= VW.W || gy >= VW.H) return;
    VZ.sel = { x: gx, y: gy };
    renderViewer(true);
    updateCoordText();
  });

  /* 拖动平移 + 双指捏合缩放：鼠标按住拖、手指按住滑；手机上两指撑开放大、捏合缩小 */
  (function () {
    var stage = $('#viewerStage');
    var PTRS = [];      // 当前按在图纸上的手指（只记前两只）
    var PINCH = null;   // 捏合中：起始距离、起始倍数、锚点
    var TICK = 0;       // 每帧最多重绘一次，避免手指一动就狂画

    function pDist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
    function pMid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    function find(id) { for (var i = 0; i < PTRS.length; i++) if (PTRS[i].id === id) return PTRS[i]; return null; }

    // 记下“两指中点压在图纸的哪个位置”（按比例记，缩放后仍能对上）
    function anchorAt(mx, my) {
      var cv = $('#viewerCanvas'), r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { fx: (mx - r.left) / r.width, fy: (my - r.top) / r.height, mx: mx, my: my };
    }
    // 缩放后把那个位置重新放回两指中点，画面不会乱跳
    function keepAnchor(a) {
      if (!a) return;
      var cv = $('#viewerCanvas'), r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // 注意方向：要让画面往右移，scrollLeft 得变小，所以是减
      stage.scrollLeft -= a.mx - (r.left + a.fx * r.width);
      stage.scrollTop -= a.my - (r.top + a.fy * r.height);
    }

    function down(e) {
      if (!VW) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var rec = find(e.pointerId);
      if (!rec) { PTRS.push({ id: e.pointerId, x: e.clientX, y: e.clientY }); rec = PTRS[PTRS.length - 1]; }
      else { rec.x = e.clientX; rec.y = e.clientY; }

      if (PTRS.length >= 2) {
        // 第二根手指落下：从“拖动”切到“捏合”
        PAN.on = false;
        stage.classList.add('grabbing');
        var a = PTRS[0], b = PTRS[1], mid = pMid(a, b);
        PINCH = { d0: Math.max(12, pDist(a, b)), z0: VZ.zoom, anchor: anchorAt(mid.x, mid.y) };
        PAN.moved = true; PAN.movedAt = Date.now();   // 捏合不算点格子
        if (e.cancelable) e.preventDefault();
        return;
      }

      // 单指 / 鼠标：平移
      PAN.on = true; PAN.moved = false;
      PAN.sx = e.clientX; PAN.sy = e.clientY;
      PAN.sl = stage.scrollLeft; PAN.st = stage.scrollTop;
      stage.classList.add('grabbing');
      if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (err) {} }
    }

    function pinchStep() {
      TICK = 0;
      if (!PINCH || !VW || PTRS.length < 2) return;
      var a = PTRS[0], b = PTRS[1], mid = pMid(a, b);
      var nz = Math.round(Math.max(.5, Math.min(MAXZ, PINCH.z0 * pDist(a, b) / PINCH.d0)) * 100) / 100;
      VZ.zoom = nz;
      // 手势进行中不重画：只把现有画面按比例拉伸（每帧重画整张大图手机会卡）
      var cv = $('#viewerCanvas'), dim = sizeAt(nz);
      cv.style.width = dim.w + 'px';
      cv.style.height = dim.h + 'px';
      $('#zoomLabel').textContent = Math.round(nz * 100) + '%';
      PINCH.anchor.mx = mid.x; PINCH.anchor.my = mid.y;
      keepAnchor(PINCH.anchor);
      PAN.moved = true; PAN.movedAt = Date.now();
    }

    // 松手后按最终倍数重画一次清晰版（拉伸过程中画面会略糊，属正常）
    function endPinch() {
      PINCH = null;
      if (TICK) { cancelAnimationFrame(TICK); TICK = 0; }
      PAN.moved = true; PAN.movedAt = Date.now();
      if (VW) renderViewer(true);
      if (!PAN.on) stage.classList.remove('grabbing');
    }

    function move(e) {
      var rec = find(e.pointerId);
      if (rec) { rec.x = e.clientX; rec.y = e.clientY; }
      if (!rec) return;

      if (PINCH && PTRS.length >= 2) {
        if (e.cancelable) e.preventDefault();
        if (!TICK) TICK = requestAnimationFrame(pinchStep);
        return;
      }
      if (!PAN.on) return;
      var dx = e.clientX - PAN.sx, dy = e.clientY - PAN.sy;
      if (!PAN.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      PAN.moved = true; PAN.movedAt = Date.now();
      if (e.cancelable) e.preventDefault();
      stage.scrollLeft = PAN.sl - dx;
      stage.scrollTop = PAN.st - dy;
    }

    function up(e) {
      var rec = find(e.pointerId);
      if (rec) PTRS.splice(PTRS.indexOf(rec), 1);
      if (PINCH) {
        if (PTRS.length < 2) endPinch();
        return;
      }
      if (!PAN.on) return;
      PAN.on = false;
      stage.classList.remove('grabbing');
    }

    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move, { passive: false });
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') up(e);
    });
    // 老版本 iOS：拦住 Safari 自己的页面双指缩放，交给图纸
    stage.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    stage.addEventListener('gesturechange', function (e) { e.preventDefault(); });
  })();

  $('#boardSel').value = String(BOARD);
  $('#boardSel').addEventListener('change', function () {
    BOARD = +this.value || 29;
    localStorage.setItem('marino_board', String(BOARD));
    if (S.grid) renderChart();
    if (VW) { renderViewer(); updateCoordText(); }
  });

  $('#coordToggle').addEventListener('change', function () {
    VZ.coord = this.checked;
    renderViewer();
  });

  function closeViewer() {
    $('#viewer').hidden = true;
    VW = null;
    document.body.style.overflow = '';
  }
  $('#viewerClose').addEventListener('click', closeViewer);
  $('#viewerBack').addEventListener('click', closeViewer);
  $('#viewer').addEventListener('click', function (e) { if (e.target === this) closeViewer(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#viewer').hidden) closeViewer(); });
  $('#zoomIn').addEventListener('click', function () { VZ.zoom = Math.min(MAXZ, VZ.zoom + .25); renderViewer(true); });
  $('#zoomOut').addEventListener('click', function () { VZ.zoom = Math.max(.5, VZ.zoom - .25); renderViewer(true); });
  $('#zoomFit').addEventListener('click', function () { VZ.zoom = 1; renderViewer(true); });
  $('#viewerSwitch').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    var was = VZ.code;
    VZ.code = b.dataset.v === 'code';
    $$('#viewerSwitch button').forEach(function (x) { x.classList.toggle('active', x === b); });
    // 切到色号时，如果现在这一档格子太窄放不下字，自动放大到放得下为止
    if (VZ.code && !was) {
      var need = codeZoom();
      if (need > VZ.zoom) {
        VZ.zoom = need;
        renderViewer();
        toast(codesFit()
          ? '已放大到 ' + Math.round(VZ.zoom * 100) + '%，这样每格才放得下色号'
          : '这张图太大，屏幕上看不清每个色号；点格子能看单格，下载的图纸里有完整色号');
        return;
      }
    }
    renderViewer();
    if (VZ.code && !codesFit()) toast('格子太窄，再点几次 ＋ 放大就能看到色号');
  });
  $('#viewerStage').addEventListener('wheel', function (e) {
    if (!VW) return;
    if (Math.abs(e.deltaY) < 2) return;
    e.preventDefault();
    VZ.zoom = Math.max(.5, Math.min(MAXZ, VZ.zoom + (e.deltaY < 0 ? .15 : -.15)));
    renderViewer(true);
  }, { passive: false });
  $('#viewerShare').addEventListener('click', function () {
    if (!VW) return;
    shareWork({ name: VW.name, W: VW.W, H: VW.H, pal: VW.pal, gridRaw: VW.grid });
  });

  /* 别人分享来的图纸：存一份到自己的图库（只存在本机浏览器） */
  $('#viewerSaveLib').addEventListener('click', function () {
    if (!VW) return;
    var pal = palOf(VW.pal);
    var cnt = countGrid(VW.grid);
    var item = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      name: VW.name || '分享的图纸',
      W: VW.W, H: VW.H, pal: VW.pal,
      grid: b64enc(VW.grid),
      thumb: makeThumb(VW.grid, VW.W, VW.H, pal),
      total: sumCounts(cnt),
      colors: Object.keys(cnt).filter(function (k) { return k !== '__total'; }).length,
      ts: Date.now()
    };
    var mode = persistWork(item);
    VW.id = item.id;
    toast(mode === 'disk' ? '已存到你的图库' : '已存在本页图库（当前环境不能长期保存）');
    this.hidden = true;
  });

  $('#viewerExport').addEventListener('click', function () {
    if (!VW) return;
    saveSheet(function () {
      return buildSheet({
        name: VW.name, W: VW.W, H: VW.H, pal: palOf(VW.pal),
        grid: VW.grid, counts: countGrid(VW.grid), targetW: 2100
      });
    }, safeName(VW.name) + '_' + VW.W + 'x' + VW.H + '_图纸.png');
  });
  $('#viewerRename').addEventListener('click', function () { if (VW && VW.id) renameWork(VW.id); });
  $('#viewerDelete').addEventListener('click', function () { if (VW && VW.id) deleteWork(VW.id); });

  $('#chartStage').addEventListener('click', function () {
    if (!S.grid) return;
    openViewer({ name: S.imgName || '当前图纸', W: S.W, H: S.H, pal: S.pal, gridRaw: S.grid }, false);
  });

  /* ---------------- 通用输入框 ---------------- */
  var tmCb = null;
  function openTextModal(title, value, cb) {
    $('#tmTitle').textContent = title;
    $('#tmInput').value = value || '';
    $('#textModal').hidden = false;
    tmCb = cb;
    setTimeout(function () { $('#tmInput').focus(); $('#tmInput').select(); }, 60);
  }
  $('#tmCancel').addEventListener('click', function () { $('#textModal').hidden = true; tmCb = null; });
  $('#tmOk').addEventListener('click', function () {
    var v = $('#tmInput').value.trim();
    $('#textModal').hidden = true;
    if (tmCb) tmCb(v);
    tmCb = null;
  });
  $('#tmInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#tmOk').click(); });

  /* ---------------- 我的 ---------------- */
  var P = { name: 'Marino', gender: '', sign: '', avatar: '' };
  function loadProfile() {
    try {
      var raw = localStorage.getItem(KEY_PROFILE);
      if (raw) P = Object.assign(P, JSON.parse(raw));
    } catch (e) {}
  }
  function saveProfile() {
    try { localStorage.setItem(KEY_PROFILE, JSON.stringify(P)); } catch (e) {}
  }
  function renderProfile() {
    $('#meName').textContent = P.name || '未命名';
    $('#meSub').textContent = (P.gender || '未设置性别') + ' · 拼豆新手';
    $('#meSign').textContent = P.sign || '还没有写签名，点右上角编辑一下';
    if (P.avatar) {
      $('#avatarImg').src = P.avatar;
      $('#avatarImg').hidden = false;
      $('#avatarPh').hidden = true;
    } else {
      $('#avatarImg').hidden = true;
      $('#avatarPh').hidden = false;
    }
    var list = loadWorks();
    $('#statWorks').textContent = list.length;
    var beads = list.reduce(function (a, w) { return a + (w.total || 0); }, 0);
    $('#statBeads').textContent = beads >= 10000 ? (beads / 10000).toFixed(1) + '万' : beads;
    $('#statPal').textContent = S.pal === 'common' ? '24 色' : (S.pal === 'mard' ? '221 色' : 'Artkal');
  }
  $('#meEdit').addEventListener('click', function () {
    $('#edName').value = P.name || '';
    $('#edGender').value = P.gender || '';
    $('#edSign').value = P.sign || '';
    $('#editModal').hidden = false;
  });
  $('#edCancel').addEventListener('click', function () { $('#editModal').hidden = true; });
  $('#edSave').addEventListener('click', function () {
    P.name = $('#edName').value.trim() || 'Marino';
    P.gender = $('#edGender').value;
    P.sign = $('#edSign').value.trim();
    saveProfile();
    renderProfile();
    $('#editModal').hidden = true;
    toast('资料已保存');
  });
  $('#avatarBtn').addEventListener('click', function () {
    var inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files[0];
      if (!f) return;
      var url = URL.createObjectURL(f);
      var im = new Image();
      im.onload = function () {
        var size = 220;
        var cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        var ctx = cv.getContext('2d');
        var s = Math.max(size / im.width, size / im.height);
        ctx.drawImage(im, (size - im.width * s) / 2, (size - im.height * s) / 2, im.width * s, im.height * s);
        P.avatar = cv.toDataURL('image/jpeg', 0.85);
        saveProfile();
        renderProfile();
        URL.revokeObjectURL(url);
        toast('头像已更新');
      };
      im.src = url;
    };
    inp.click();
  });

  /* ---------------- 分享 ---------------- */
  $('#shareBtn').addEventListener('click', function () {
    var list = loadWorks();
    if (!list.length) { toast('先生成一张图纸，再来分享'); return; }
    var w = list[0];
    var cv = buildSheet({
      name: w.name, W: w.W, H: w.H, pal: palOf(w.pal),
      grid: b64dec(w.grid), counts: countGrid(b64dec(w.grid)), targetW: 1300
    });
    cv.toBlob(function (blob) {
      var name = safeName(w.name) + '.png';
      var file;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Marino拼豆', text: '我做了一张拼豆图纸：' + w.name })
          .then(function () { toast('已分享'); })
          .catch(function () { downloadCanvas(cv, name); });
      } else {
        downloadCanvas(cv, name);
        toast('当前设备不支持直接分享，已下载图片');
      }
    }, 'image/png');
  });

  /* ---------------- 初始化 ---------------- */
  /* 打开带 #s=... 的链接时，直接显示别人分享的那张图纸 */
  function openSharedFromHash() {
    var m = /[#&]s=([^&]+)/.exec(location.hash || '');
    if (!m) return false;
    var payload = m[1];
    unpackShare(payload).then(function (d) {
      openViewer({
        name: d.name || '分享的图纸', W: d.W, H: d.H, pal: d.pal,
        gridRaw: d.grid, shared: true
      });
    }).catch(function () {
      toast('这个分享链接不完整（可能复制时被截断了），让对方重发一次');
    });
    return true;
  }
  /* 手机端：把「下载」改叫「存图」，上传文案换成相册/拍照 */
  function applyDeviceUI() {
    if (!IS_MOBILE) return;
    var d = $('#downloadBtn');
    if (d) d.textContent = SAVE_WORD;
    var v = $('#viewerExport');
    if (v) v.textContent = SAVE_WORD;
    var hint = $('#uploadHint');
    if (hint) hint.textContent = 'JPG / PNG · 相册或拍照';
    var ue = $('#upEmpty');
    if (ue) {
      var b = ue.querySelector('b'), s = ue.querySelector('span');
      if (b) b.textContent = '从相册选一张图片';
      if (s) s.textContent = '也可以直接拍照，或用截图粘贴';
    }
  }
  function init() {
    applyDeviceUI();
    renderPalDots();
    renderSwatches();
    loadProfile();
    renderProfile();
    renderGallery();
    updateParam();
    openSharedFromHash();
    window.addEventListener('resize', function () {
      if (VW) renderViewer();
    });
  }
  init();
})();
