/* YT-Vision-Notes (米拉諾筆記) — Lightbox + canvas image editor (zoom/pan, crop, pen, highlighter, arrow, rect, ellipse,
 * text, undo/redo, clear all). Every shape stays selectable and draggable after it is drawn; text has its own size control
 * and a corner handle; download as PNG or JPG. Shared by the extension panel and the web app.
 *
 * YVN.Editor.open({
 *   images: [{ id, ts, edits, load: async () => Blob|string(url) }],   // load() returns the ORIGINAL frame
 *   index: 0,
 *   onSave: async (image, { edits, blob }) => {},   // edits=null & blob=null → reverted to original
 *   onSeek: (ts, image) => {},                      // optional: timestamp chip click
 *   readOnly: false,
 * })
 *
 * edits = { crop: {x,y,w,h}|null, shapes: [ {type:'pen'|'hl', color, size, pts:[[x,y]...]}
 *                                         | {type:'arrow'|'line'|'rect'|'ellipse'|'spot', color, size, x1,y1,x2,y2}
 *                                         | {type:'num', color, size, x, y, n}
 *                                         | {type:'text', color, size, x, y, text} ] }
 * All coordinates are in ORIGINAL image pixels, so crop and annotations stay independent and re-editable.
 */
(function (g) {
  'use strict';
  const YVN = (g.YVN = g.YVN || {});

  const COLORS = ['#ff3b30', '#ff9f0a', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ffffff', '#111111'];
  const TOOLS = [
    ['pan', '✋', 'Select & move (V): drag a shape to move it, drag empty space to pan'],
    ['pen', '✏️', 'Pen (P)'],
    ['hl', '🖍️', 'Highlighter (H)'],
    ['arrow', '↗', 'Arrow (A)'],
    ['line', '╱', 'Line, no arrowhead (L)'],
    ['rect', '▭', 'Rectangle (R)'],
    ['ellipse', '◯', 'Ellipse (E)'],
    ['text', 'T', 'Text (T, or double-click the image)'],
    ['num', '①', 'Numbered marker (N): each click adds the next number'],
    ['spot', '🔦', 'Spotlight (S): drag a box to keep it bright and dim everything else'],
    ['crop', '⛶', 'Crop (C)'],
  ];
  const KEY_TOOL = { v: 'pan', p: 'pen', h: 'hl', a: 'arrow', l: 'line', r: 'rect', e: 'ellipse', t: 'text', n: 'num', s: 'spot', c: 'crop' };
  const BOXY = new Set(['rect', 'ellipse', 'spot']); // shapes with four corner handles
  const LINEY = new Set(['arrow', 'line']);         // shapes with two end handles

  const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif';
  const emptyEdits = () => ({ crop: null, shapes: [] });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const isEmpty = (e) => !e || (!e.crop && !(e.shapes && e.shapes.length));

  function drawShape(ctx, s) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = s.size;
    if (s.type === 'pen' || s.type === 'hl') {
      if (s.type === 'hl') { ctx.globalAlpha = 0.38; ctx.lineWidth = s.size * 4; ctx.lineCap = 'butt'; }
      ctx.beginPath();
      s.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.01, s.pts[0][1]);
      ctx.stroke();
    } else if (s.type === 'rect') {
      ctx.strokeRect(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.abs(s.x2 - s.x1), Math.abs(s.y2 - s.y1));
    } else if (s.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, Math.abs(s.x2 - s.x1) / 2, Math.abs(s.y2 - s.y1) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.type === 'arrow') {
      const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
      const head = Math.max(s.size * 4, 12);
      const bx = s.x2 - Math.cos(ang) * head * 0.8, by = s.y2 - Math.sin(ang) * head * 0.8;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s.x2, s.y2);
      ctx.lineTo(s.x2 - head * Math.cos(ang - 0.45), s.y2 - head * Math.sin(ang - 0.45));
      ctx.lineTo(s.x2 - head * Math.cos(ang + 0.45), s.y2 - head * Math.sin(ang + 0.45));
      ctx.closePath(); ctx.fill();
    } else if (s.type === 'line') {
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    } else if (s.type === 'num') {
      const r = numR(s);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = Math.max(1.5, r / 8); ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.fillStyle = light(s.color) ? '#111111' : '#ffffff';
      ctx.font = `700 ${r * (String(s.n).length > 1 ? 1.05 : 1.3)}px ${FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(s.n), s.x, s.y + r * 0.06);
    } else if (s.type === 'spot') {
      // the dimming itself is drawn once for all spotlights by drawShapes(); this is just a thin frame
      ctx.lineWidth = Math.max(1, s.size / 3); ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.strokeRect(Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.abs(s.x2 - s.x1), Math.abs(s.y2 - s.y1));
    } else if (s.type === 'text') {
      const fs = s.size * 6;
      ctx.font = `700 ${fs}px ${FONT}`;
      ctx.textBaseline = 'top';
      ctx.lineWidth = Math.max(2, fs / 7);
      ctx.strokeStyle = s.color === '#111111' ? '#ffffff' : 'rgba(0,0,0,.85)';
      String(s.text).split('\n').forEach((line, i) => {
        ctx.strokeText(line, s.x, s.y + i * fs * 1.25);
        ctx.fillText(line, s.x, s.y + i * fs * 1.25);
      });
    }
    ctx.restore();
  }

  const numR = (s) => Math.max(6, s.size * 4);
  function light(hex) {
    const n = parseInt(String(hex).slice(1), 16);
    return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 160;
  }
  /** Draw all shapes in layer order. Spotlights dim the photo once (a hole for every spotlight) under all the annotations,
   *  so arrows, markers and text stay bright wherever they are. */
  function drawShapes(ctx, shapes, W, H, skip) {
    if (shapes.some((s) => s.type === 'spot')) {
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5 + W, 2e5 + H);
      for (const p of shapes) if (p.type === 'spot') { const b = bounds(p); ctx.rect(b.x, b.y, b.w, b.h); }
      ctx.fill('evenodd'); ctx.restore();
    }
    shapes.forEach((s, i) => { if (!(skip && skip(i))) drawShape(ctx, s); });
  }

  // ---------- shape geometry (hit testing, bounds, moving) — all in image pixels ----------
  let mctx = null;
  function textBox(s) {
    const fs = s.size * 6, lines = String(s.text).split('\n');
    mctx = mctx || document.createElement('canvas').getContext('2d');
    mctx.font = `700 ${fs}px ${FONT}`;
    const w = Math.max(...lines.map((l) => mctx.measureText(l).width), fs * 0.3);
    return { x: s.x, y: s.y, w, h: lines.length * fs * 1.25 };
  }
  function bounds(s) {
    if (s.type === 'text') return textBox(s);
    if (s.type === 'num') { const r = numR(s); return { x: s.x - r, y: s.y - r, w: r * 2, h: r * 2 }; }
    if (s.pts) {
      const xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    return { x: Math.min(s.x1, s.x2), y: Math.min(s.y1, s.y2), w: Math.abs(s.x2 - s.x1), h: Math.abs(s.y2 - s.y1) };
  }
  function segDist(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  /** Does point p touch shape s? tol is in image pixels; loose = also count the inside of rectangles / ellipses. */
  function hits(s, p, tol, loose) {
    const half = (s.type === 'hl' ? s.size * 2 : s.size / 2) + tol;
    if (s.type === 'text') { const b = textBox(s); return p[0] >= b.x - tol && p[0] <= b.x + b.w + tol && p[1] >= b.y - tol && p[1] <= b.y + b.h + tol; }
    if (s.pts) { for (let i = 0; i < s.pts.length; i++) if (segDist(p, s.pts[i], s.pts[Math.min(i + 1, s.pts.length - 1)]) <= half) return true; return false; }
    if (LINEY.has(s.type)) return segDist(p, [s.x1, s.y1], [s.x2, s.y2]) <= half;
    if (s.type === 'num') return Math.hypot(p[0] - s.x, p[1] - s.y) <= numR(s) + tol;
    const b = bounds(s);
    if (s.type === 'rect' || s.type === 'spot') {
      const inOuter = p[0] >= b.x - half && p[0] <= b.x + b.w + half && p[1] >= b.y - half && p[1] <= b.y + b.h + half;
      const inInner = p[0] > b.x + half && p[0] < b.x + b.w - half && p[1] > b.y + half && p[1] < b.y + b.h - half;
      return inOuter && (loose || !inInner);
    }
    if (s.type === 'ellipse') {
      const rx = Math.max(b.w / 2, 1), ry = Math.max(b.h / 2, 1), d = Math.hypot((p[0] - b.x - rx) / rx, (p[1] - b.y - ry) / ry);
      return loose ? d <= 1 + half / Math.min(rx, ry) : Math.abs(d - 1) * Math.min(rx, ry) <= half;
    }
    return false;
  }
  function moveShape(s, dx, dy) {
    if (s.pts) s.pts = s.pts.map((p) => [p[0] + dx, p[1] + dy]);
    else if (s.type === 'text' || s.type === 'num') { s.x += dx; s.y += dy; }
    else { s.x1 += dx; s.y1 += dy; s.x2 += dx; s.y2 += dy; }
  }

  /** Render original + edits to an image blob: WebP by default (used on save), or 'image/png' / 'image/jpeg' for downloads. */
  async function renderEdited(img, edits, quality, type) {
    const R = (edits && edits.crop) || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const c = document.createElement('canvas');
    c.width = Math.round(R.w); c.height = Math.round(R.h);
    const ctx = c.getContext('2d');
    if (type === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); } // JPG has no transparency
    ctx.translate(-R.x, -R.y);
    ctx.drawImage(img, 0, 0);
    drawShapes(ctx, (edits && edits.shapes) || [], img.naturalWidth, img.naturalHeight);
    return new Promise((res) => c.toBlob(res, type || 'image/webp', quality || 0.92));
  }

  function loadImage(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('image load failed'));
      im.src = src;
    });
  }

  function open(opts) {
    const images = opts.images || [];
    if (!images.length) return;
    const readOnly = !!opts.readOnly;
    let idx = Math.min(images.length - 1, Math.max(0, opts.index || 0));
    // per-image session state
    const st = images.map((im) => ({ img: null, url: null, edits: clone(im.edits || emptyEdits()), undo: [], redo: [], dirty: false }));
    let tool = 'pan', color = COLORS[0], sizeLv = 3, textFs = null; // textFs: text size in image pixels (null = default for the image)
    let view = { s: 1, ox: 0, oy: 0 };
    let drag = null, pendingCrop = null, spaceDown = false, closed = false, textInput = null;
    let sel = null; // index of the selected shape in cur().edits.shapes

    // ---------- DOM ----------
    const root = document.createElement('div');
    root.className = 'yvne-root';
    root.tabIndex = -1;
    YVN.setHTML(root, `
      <div class="yvne-top">
        <div class="yvne-tools"></div>
        <div class="yvne-sep"></div>
        <div class="yvne-colors"></div>
        <label class="yvne-size" title="Line width"><span>Width</span><input type="range" min="1" max="10" value="3"></label>
        <div class="yvne-tsize" title="Text size — or drag the corner of a selected text">
          <span>Text size</span>
          <button class="yvne-btn yvne-sm" data-act="tsize-down" title="Smaller text ( [ )">A−</button>
          <input type="number" min="6" max="2000" step="1" aria-label="Text size in pixels">
          <button class="yvne-btn yvne-sm" data-act="tsize-up" title="Larger text ( ] )">A+</button>
          <span class="yvne-presets"><button class="yvne-btn yvne-sm" data-tp="0.5">S</button><button class="yvne-btn yvne-sm" data-tp="1">M</button><button class="yvne-btn yvne-sm" data-tp="1.6">L</button><button class="yvne-btn yvne-sm" data-tp="2.5">XL</button></span>
        </div>
        <span class="yvne-selbtns">
          <button class="yvne-btn" data-act="fwd" title="Bring forward one layer (Ctrl+])">⬆ Forward</button>
          <button class="yvne-btn" data-act="back" title="Send backward one layer (Ctrl+[)">⬇ Backward</button>
          <button class="yvne-btn" data-act="delete" title="Delete the selected shape (Delete)">🗑</button>
        </span>
        <div class="yvne-sep"></div>
        <button class="yvne-btn" data-act="undo" title="Undo (Ctrl+Z)">↶</button>
        <button class="yvne-btn" data-act="redo" title="Redo (Ctrl+Y)">↷</button>
        <button class="yvne-btn" data-act="clear" title="Clear all: back to the original uncropped, unannotated image">Clear All</button>
        <div class="yvne-grow"></div>
        <button class="yvne-btn yvne-ts" data-act="seek" title="Jump to this moment"></button>
        <span class="yvne-count"></span>
        <button class="yvne-btn" data-act="fit" title="Fit to window (0)">⤢</button>
        <button class="yvne-btn" data-act="copy" title="Copy the edited image to the clipboard (Ctrl+Shift+C)">📋 Copy</button>
        <div class="yvne-dl">
          <button class="yvne-btn" data-act="download" title="Download this image as PNG or JPG">⬇ Download</button>
          <div class="yvne-dlmenu" hidden>
            <button class="yvne-btn" data-act="dl-png" title="Lossless, best for text and sharp lines">PNG</button>
            <button class="yvne-btn" data-act="dl-jpg" title="Smaller file, best for photos">JPG</button>
          </div>
        </div>
        <button class="yvne-btn yvne-primary" data-act="save">Save changes</button>
        <button class="yvne-btn" data-act="close" title="Close (Esc)">✕</button>
      </div>
      <div class="yvne-stage">
        <canvas></canvas>
        <button class="yvne-nav yvne-prev" data-act="prev" title="Previous (←)">‹</button>
        <button class="yvne-nav yvne-next" data-act="next" title="Next (→)">›</button>
        <div class="yvne-cropbar" hidden>
          <span>Drag to select the area to keep</span>
          <button class="yvne-btn yvne-primary" data-act="crop-apply">Apply crop (Enter)</button>
          <button class="yvne-btn" data-act="crop-reset">Cancel crop</button>
        </div>
        <div class="yvne-msg" hidden></div>
      </div>
      <div class="yvne-strip"></div>`);
    const $ = (sel) => root.querySelector(sel);
    const canvas = $('canvas'), ctx = canvas.getContext('2d'), stage = $('.yvne-stage');
    const toolsEl = $('.yvne-tools'), colorsEl = $('.yvne-colors'), stripEl = $('.yvne-strip');
    const msgEl = $('.yvne-msg'), cropbar = $('.yvne-cropbar');

    for (const [id, icon, title] of TOOLS) {
      if (readOnly && id !== 'pan') continue;
      const b = document.createElement('button');
      b.className = 'yvne-btn yvne-tool'; b.dataset.tool = id; b.title = title; b.textContent = icon;
      toolsEl.appendChild(b);
    }
    for (const c of COLORS) {
      const b = document.createElement('button');
      b.className = 'yvne-color'; b.dataset.color = c; b.style.background = c; b.title = c;
      colorsEl.appendChild(b);
    }
    const tsizeEl = $('.yvne-tsize'), tsizeIn = $('.yvne-tsize input'), sizeEl = $('.yvne-size'), delBtn = $('.yvne-selbtns'), dlMenu = $('.yvne-dlmenu');
    if (readOnly) for (const q of ['.yvne-colors', '.yvne-size', '.yvne-tsize', '.yvne-selbtns', '[data-act=undo]', '[data-act=redo]', '[data-act=clear]', '[data-act=save]']) $(q).style.display = 'none';
    if (!opts.onSeek) $('[data-act=seek]').disabled = true;

    images.forEach((im, i) => {
      const t = document.createElement('button');
      t.className = 'yvne-thumb'; t.dataset.i = i;
      const badge = document.createElement('span');
      badge.textContent = im.ts == null ? '' : YVN.fmtTime(im.ts);
      t.appendChild(badge);
      stripEl.appendChild(t);
    });
    if (images.length < 2) { stripEl.style.display = 'none'; $('.yvne-prev').style.display = $('.yvne-next').style.display = 'none'; }

    (opts.mount || document.body).appendChild(root);
    root.focus();

    // ---------- geometry ----------
    const cur = () => st[idx];
    const region = () => {
      const s = cur();
      const full = { x: 0, y: 0, w: s.img.naturalWidth, h: s.img.naturalHeight };
      return tool === 'crop' ? full : s.edits.crop || full;
    };
    const baseSize = () => Math.max(1, cur().img.naturalWidth / 420) * sizeLv;
    const defTextFs = () => Math.round(Math.max(1, cur().img.naturalWidth / 420) * 3 * 6);
    const curTextFs = () => textFs || (cur().img ? defTextFs() : 48);
    const selShape = () => (sel != null && cur().edits.shapes[sel]) || null;
    const tol = () => 6 / view.s; // 6 screen pixels, in image pixels
    /** Topmost shape under point p (loose: also the inside of rectangles / ellipses). */
    function shapeAt(p, loose) {
      const sh = cur().edits.shapes;
      for (let i = sh.length - 1; i >= 0; i--) if (textInput && textInput.edit === i) continue; else if (hits(sh[i], p, tol(), loose)) return i;
      return -1;
    }
    /** The resize handle of a selected text: bottom-right corner of its box. */
    function handlePt(s) { const b = textBox(s), pad = 6 / view.s; return [b.x + b.w + pad, b.y + b.h + pad]; }
    /** Handles of a shape: text scales from its corner; boxes resize from 4 corners; lines and arrows move either end. */
    function handles(s) {
      if (!s) return [];
      if (s.type === 'text') return [{ k: 'scale', p: handlePt(s) }];
      if (BOXY.has(s.type)) return [['x1', 'y1'], ['x2', 'y1'], ['x1', 'y2'], ['x2', 'y2']].map(([a, b]) => ({ k: [a, b], p: [s[a], s[b]] }));
      if (LINEY.has(s.type)) return [{ k: ['x1', 'y1'], p: [s.x1, s.y1] }, { k: ['x2', 'y2'], p: [s.x2, s.y2] }];
      return [];
    }
    function onHandle(p) { return handles(selShape()).find((h) => Math.hypot(p[0] - h.p[0], p[1] - h.p[1]) <= 10 / view.s) || null; }
    const toImg = (ev) => {
      const r = canvas.getBoundingClientRect(), R = region();
      return [(ev.clientX - r.left - view.ox) / view.s + R.x, (ev.clientY - r.top - view.oy) / view.s + R.y];
    };
    function fit() {
      if (!cur().img) return;
      const R = region(), w = stage.clientWidth, h = stage.clientHeight, pad = 24;
      view.s = Math.min((w - pad * 2) / R.w, (h - pad * 2) / R.h);
      view.ox = (w - R.w * view.s) / 2; view.oy = (h - R.h * view.s) / 2;
      draw();
    }
    function resize() {
      const dpr = g.devicePixelRatio || 1;
      canvas.width = Math.round(stage.clientWidth * dpr); canvas.height = Math.round(stage.clientHeight * dpr);
      canvas.style.width = stage.clientWidth + 'px'; canvas.style.height = stage.clientHeight + 'px';
      draw();
    }

    function draw() {
      const s = cur(), dpr = g.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!s.img) return;
      const R = region();
      ctx.save();
      ctx.translate(view.ox, view.oy); ctx.scale(view.s, view.s); ctx.translate(-R.x, -R.y);
      ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.clip();
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(s.img, 0, 0);
      const live = drag && drag.shape ? s.edits.shapes.concat([drag.shape]) : s.edits.shapes;
      drawShapes(ctx, live, s.img.naturalWidth, s.img.naturalHeight, (i) => textInput && textInput.edit === i);
      const ss = tool !== 'crop' && !textInput && selShape();
      if (ss) {
        // selection: dashed box around the shape (+ a resize handle on text)
        const b = bounds(ss), pad = (ss.type === 'hl' ? ss.size * 2 : ss.size / 2) + 6 / view.s;
        ctx.save();
        ctx.lineWidth = 1.5 / view.s; ctx.setLineDash([6 / view.s, 4 / view.s]);
        ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
        ctx.lineDashOffset = 5 / view.s; ctx.strokeStyle = '#6e9bff'; ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
        ctx.setLineDash([]); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3e63dd'; ctx.lineWidth = 2 / view.s;
        for (const h of handles(ss)) {
          ctx.beginPath();
          if (h.k === 'scale') ctx.arc(h.p[0], h.p[1], 6 / view.s, 0, Math.PI * 2); else ctx.rect(h.p[0] - 5 / view.s, h.p[1] - 5 / view.s, 10 / view.s, 10 / view.s);
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
      if (tool === 'crop') {
        const c = pendingCrop || s.edits.crop;
        if (c) {
          ctx.fillStyle = 'rgba(0,0,0,.6)';
          ctx.beginPath(); ctx.rect(R.x, R.y, R.w, R.h); ctx.rect(c.x, c.y, c.w, c.h); ctx.fill('evenodd');
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / view.s; ctx.setLineDash([8 / view.s, 6 / view.s]);
          ctx.strokeRect(c.x, c.y, c.w, c.h);
        }
      }
      ctx.restore();
    }

    // ---------- state helpers ----------
    function refreshUI() {
      const s = cur();
      toolsEl.querySelectorAll('.yvne-tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
      colorsEl.querySelectorAll('.yvne-color').forEach((b) => b.classList.toggle('on', b.dataset.color === color));
      stripEl.querySelectorAll('.yvne-thumb').forEach((b, i) => { b.classList.toggle('on', i === idx); b.classList.toggle('dirty', st[i].dirty); });
      $('[data-act=undo]').disabled = !s.undo.length;
      $('[data-act=redo]').disabled = !s.redo.length;
      const anyDirty = st.some((x) => x.dirty);
      const saveBtn = $('[data-act=save]');
      saveBtn.disabled = !anyDirty; saveBtn.textContent = anyDirty ? 'Save changes ●' : 'Save changes';
      $('.yvne-ts').textContent = '⏱ ' + YVN.fmtTime(images[idx].ts);
      $('.yvne-ts').style.visibility = images[idx].ts == null ? 'hidden' : '';
      $('.yvne-count').textContent = `${idx + 1} / ${images.length}`;
      cropbar.hidden = tool !== 'crop';
      const ss = selShape();
      // text size shows for the text tool, a selected text or a text being typed; line width for the drawing tools
      const textMode = tool === 'text' || !!textInput || (ss && ss.type === 'text');
      if (!readOnly) {
        tsizeEl.style.display = textMode ? '' : 'none';
        sizeEl.style.display = !textMode && (['pen', 'hl', 'arrow', 'line', 'rect', 'ellipse', 'num', 'spot'].includes(tool) || ss) ? '' : 'none';
        delBtn.style.display = ss && !textInput ? '' : 'none';
        const fs = ss && ss.type === 'text' ? Math.round(ss.size * 6) : textInput ? Math.round(textInput.size * 6) : Math.round(curTextFs());
        if (document.activeElement !== tsizeIn) tsizeIn.value = fs;
      }
      setCursor();
    }
    function setCursor(over) {
      canvas.style.cursor = drag && (drag.move || drag.scale || drag.reshape) ? 'grabbing' : over === 'handle' ? 'nwse-resize' : over === 'shape' ? 'move'
        : tool === 'pan' ? (drag ? 'grabbing' : 'grab') : tool === 'text' ? 'text' : 'crosshair';
    }
    function select(i) { sel = i == null || i < 0 ? null : i; refreshUI(); draw(); }
    function commit(mutator) {
      const s = cur();
      s.undo.push(JSON.stringify(s.edits));
      if (s.undo.length > 100) s.undo.shift();
      s.redo.length = 0;
      mutator(s.edits);
      s.dirty = true;
      refreshUI(); draw();
    }
    /** Push an already-taken snapshot (e.g. before a drag) onto the undo stack. */
    function pushUndo(before) { const s = cur(); s.undo.push(before); if (s.undo.length > 100) s.undo.shift(); s.redo.length = 0; s.dirty = true; }
    function undo() { const s = cur(); if (!s.undo.length) return; s.redo.push(JSON.stringify(s.edits)); s.edits = JSON.parse(s.undo.pop()); s.dirty = true; pendingCrop = null; sel = null; refreshUI(); tool === 'crop' ? draw() : fit(); }
    function redo() { const s = cur(); if (!s.redo.length) return; s.undo.push(JSON.stringify(s.edits)); s.edits = JSON.parse(s.redo.pop()); s.dirty = true; pendingCrop = null; sel = null; refreshUI(); tool === 'crop' ? draw() : fit(); }
    /** Move the selected shape one layer up (1) or down (-1): past the next shape it overlaps, else to the top / bottom. */
    function restack(dir) {
      const sh = cur().edits.shapes, i = sel;
      if (i == null || !sh[i]) return;
      const b = bounds(sh[i]), pad = sh[i].size || 0;
      const over = (o) => { const c = bounds(o); return b.x - pad < c.x + c.w && c.x < b.x + b.w + pad && b.y - pad < c.y + c.h && c.y < b.y + b.h + pad; };
      let j = i + dir;
      while (j >= 0 && j < sh.length && !over(sh[j])) j += dir;
      if (j < 0 || j >= sh.length) j = dir > 0 ? sh.length - 1 : 0;
      if (j === i) { say(dir > 0 ? 'Already on the top layer' : 'Already on the bottom layer'); setTimeout(() => say(''), 1200); return; }
      sel = j;
      commit((e) => { const [x] = e.shapes.splice(i, 1); e.shapes.splice(j, 0, x); });
    }
    async function copyImage() {
      const s = cur(); if (!s.img) return;
      commitText();
      try {
        if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('clipboard not available');
        // pass the blob as a promise so the copy still counts as part of the click
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': renderEdited(s.img, s.edits, undefined, 'image/png') })]);
        say('Copied to clipboard ✓');
      } catch (e) { say('Copy failed: ' + e.message); }
      setTimeout(() => say(''), 1500);
    }
    function deleteSelected() { if (sel == null || !selShape()) return; const i = sel; sel = null; commit((e) => e.shapes.splice(i, 1)); }
    /** Change the text size: of the text being typed, the selected text, and for new text. */
    function setTextFs(fs) {
      fs = Math.max(6, Math.min(2000, Math.round(fs)));
      textFs = fs;
      if (textInput) { textInput.size = fs / 6; textInput.ta.style.fontSize = Math.max(8, fs * view.s) + 'px'; autosize(textInput.ta); }
      const ss = selShape();
      if (ss && ss.type === 'text' && Math.round(ss.size * 6) !== fs) { const i = sel; commit((e) => { e.shapes[i].size = fs / 6; }); }
      refreshUI(); draw();
    }
    function stepTextFs(dir) { const fs = selShape() && selShape().type === 'text' ? selShape().size * 6 : textInput ? textInput.size * 6 : curTextFs(); setTextFs(dir > 0 ? Math.max(fs + 2, fs * 1.15) : Math.min(fs - 2, fs / 1.15)); }
    function setTool(t) {
      if (readOnly && t !== 'pan') return;
      commitText();
      const was = tool; tool = t; pendingCrop = null;
      if (t === 'crop') sel = null;
      refreshUI();
      if ((was === 'crop') !== (t === 'crop')) fit(); else draw();
    }
    function say(text) { msgEl.textContent = text || ''; msgEl.hidden = !text; }

    async function show(i) {
      commitText();
      idx = (i + images.length) % images.length;
      pendingCrop = null; drag = null; sel = null;
      if (tool === 'crop') tool = 'pan';
      const s = cur();
      refreshUI();
      if (!s.img) {
        say('Loading…'); draw();
        try {
          if (!s.url) {
            const src = await images[idx].load();
            if (closed) return;
            if (!src) throw new Error('no image');
            if (!s.url) s.url = typeof src === 'string' ? src : URL.createObjectURL(src);
          }
          s.img = await loadImage(s.url);
          const th = stripEl.children[idx];
          if (th) th.style.backgroundImage = `url("${s.url}")`;
        } catch (e) { say('Image failed to load (not synced yet, or offline)'); return; }
      }
      if (closed || s !== cur()) return;
      say(''); resize(); fit(); refreshUI();
    }
    // lazily fill thumbnails of the other images
    images.forEach(async (im, i) => {
      if (images.length < 2) return;
      try {
        const src = await im.load();
        if (closed || !src) return;
        if (!st[i].url) st[i].url = typeof src === 'string' ? src : URL.createObjectURL(src);
        stripEl.children[i].style.backgroundImage = `url("${st[i].url}")`;
      } catch (e) { /* ignore */ }
    });

    // ---------- text tool ----------
    function autosize(ta) {
      ta.style.width = '0px'; ta.style.height = '0px';
      ta.style.width = Math.max(120, ta.scrollWidth + 4) + 'px'; ta.style.height = ta.scrollHeight + 'px';
    }
    /** Type new text at image point pt, or (edit = index) re-edit an existing text shape in place. */
    function startText(pt, edit) {
      if (readOnly) return;
      commitText();
      const old = edit != null ? cur().edits.shapes[edit] : null;
      const size = old ? old.size : curTextFs() / 6, c = old ? old.color : color;
      if (old) { pt = [old.x, old.y]; color = c; }
      const R = region();
      const ta = document.createElement('textarea');
      ta.className = 'yvne-text'; ta.rows = 1; ta.placeholder = 'Type text — Enter to confirm, Shift+Enter for a new line';
      ta.spellcheck = false;
      // the textarea sits exactly where the text will be drawn (padding 2px + border 1px)
      Object.assign(ta.style, { left: (pt[0] - R.x) * view.s + view.ox - 3 + 'px', top: (pt[1] - R.y) * view.s + view.oy - 3 + 'px', color: c, fontSize: Math.max(8, size * 6 * view.s) + 'px' });
      if (old) ta.value = old.text;
      stage.appendChild(ta);
      textInput = { ta, pt, color: c, size, edit: old ? edit : null };
      sel = null;
      autosize(ta);
      refreshUI(); draw();
      ta.focus();
      setTimeout(() => { if (textInput && textInput.ta === ta) { ta.focus(); if (old) ta.select(); } }, 0);
      ta.addEventListener('input', () => autosize(ta));
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(); }
        else if (e.key === 'Escape') { e.preventDefault(); ta.remove(); textInput = null; root.focus(); refreshUI(); draw(); }
        e.stopPropagation();
      });
      ta.addEventListener('blur', (e) => {
        // clicking the text-size or colour controls keeps the text open
        if (e.relatedTarget && root.querySelector('.yvne-top').contains(e.relatedTarget)) return;
        setTimeout(commitText, 0);
      });
    }
    function commitText() {
      if (!textInput) return;
      const { ta, pt, color: c, size, edit } = textInput;
      textInput = null;
      const text = ta.value.replace(/\s+$/, '');
      ta.remove();
      if (edit != null) {
        const old = cur().edits.shapes[edit];
        if (!text.trim()) { sel = null; commit((e) => e.shapes.splice(edit, 1)); }
        else if (old && (old.text !== text || old.color !== c || old.size !== size)) { sel = edit; commit((e) => { e.shapes[edit] = { ...old, text, color: c, size }; }); }
        else { sel = edit; refreshUI(); draw(); }
      } else if (text.trim()) {
        commit((e) => e.shapes.push({ type: 'text', color: c, size, x: pt[0], y: pt[1], text }));
        sel = cur().edits.shapes.length - 1; refreshUI(); draw();
      } else { refreshUI(); draw(); }
      root.focus();
    }

    // ---------- pointer ----------
    canvas.addEventListener('pointerdown', (ev) => {
      if (!cur().img) return;
      if (textInput) { commitText(); if (tool === 'text') return; }
      dlMenu.hidden = true;
      canvas.setPointerCapture(ev.pointerId);
      const pt = toImg(ev);
      if (ev.button === 1 || ev.button === 2 || spaceDown) {
        drag = { pan: true, x: ev.clientX, y: ev.clientY, ox: view.ox, oy: view.oy };
        refreshUI(); ev.preventDefault(); return;
      }
      if (tool !== 'crop' && !readOnly) {
        // shapes stay live: press on one (with any tool) to select it and drag it around; Alt+drag draws over it instead
        const hd = onHandle(pt);
        if (hd && hd.k !== 'scale') {
          drag = { reshape: hd.k, before: JSON.stringify(cur().edits), changed: false };
          refreshUI(); ev.preventDefault(); return;
        }
        if (hd) {
          const s = selShape();
          drag = { scale: true, before: JSON.stringify(cur().edits), size0: s.size, d0: Math.hypot(handlePt(s)[0] - s.x, handlePt(s)[1] - s.y), x0: s.x, y0: s.y, changed: false };
          refreshUI(); ev.preventDefault(); return;
        }
        const i = ev.altKey ? -1 : shapeAt(pt, tool === 'pan' || (sel != null && sel === shapeAt(pt, true)));
        if (i >= 0) {
          sel = i;
          drag = { move: true, before: JSON.stringify(cur().edits), last: pt, moved: false };
          refreshUI(); draw(); ev.preventDefault(); return;
        }
      }
      if (tool === 'pan') {
        sel = null;
        drag = { pan: true, x: ev.clientX, y: ev.clientY, ox: view.ox, oy: view.oy };
      } else if (tool === 'text') {
        sel = null; ev.preventDefault(); startText(pt); return;
      } else if (tool === 'crop') {
        drag = { crop: true, start: pt };
        pendingCrop = { x: pt[0], y: pt[1], w: 0, h: 0 };
      } else if (tool === 'num') {
        // a numbered marker lands where you click (next number on this image) and can be dragged right away
        const n = cur().edits.shapes.reduce((m, x) => (x.type === 'num' ? Math.max(m, x.n) : m), 0) + 1;
        commit((e) => e.shapes.push({ type: 'num', color, size: baseSize(), x: pt[0], y: pt[1], n }));
        sel = cur().edits.shapes.length - 1;
        drag = { move: true, before: null, last: pt, moved: false };
      } else if (tool === 'pen' || tool === 'hl') {
        sel = null;
        drag = { shape: { type: tool, color, size: baseSize(), pts: [pt] } };
      } else {
        sel = null;
        drag = { shape: { type: tool, color, size: baseSize(), x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] } };
      }
      refreshUI(); draw(); ev.preventDefault();
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!drag) {
        // hover feedback: a move cursor over shapes, a resize cursor over a text's corner handle
        if (!cur().img || readOnly || tool === 'crop' || textInput) return;
        const pt = toImg(ev);
        setCursor(onHandle(pt) ? 'handle' : !ev.altKey && shapeAt(pt, tool === 'pan') >= 0 ? 'shape' : null);
        return;
      }
      if (drag.pan) { view.ox = drag.ox + ev.clientX - drag.x; view.oy = drag.oy + ev.clientY - drag.y; draw(); return; }
      const pt = toImg(ev);
      if (drag.move) {
        const sh = selShape(); if (!sh) return;
        moveShape(sh, pt[0] - drag.last[0], pt[1] - drag.last[1]);
        drag.last = pt; drag.moved = true; draw(); return;
      }
      if (drag.reshape) {
        const sh = selShape(); if (!sh) return;
        sh[drag.reshape[0]] = pt[0]; sh[drag.reshape[1]] = pt[1];
        drag.changed = true; draw(); return;
      }
      if (drag.scale) {
        const sh = selShape(); if (!sh) return;
        const d = Math.hypot(pt[0] - drag.x0, pt[1] - drag.y0);
        sh.size = Math.max(1, drag.size0 * d / Math.max(1, drag.d0));
        drag.changed = true; textFs = Math.round(sh.size * 6);
        if (document.activeElement !== tsizeIn) tsizeIn.value = textFs;
        draw(); return;
      }
      if (drag.crop) {
        const im = cur().img, cl = (v, a, b) => Math.min(b, Math.max(a, v));
        const x1 = cl(drag.start[0], 0, im.naturalWidth), y1 = cl(drag.start[1], 0, im.naturalHeight);
        const x2 = cl(pt[0], 0, im.naturalWidth), y2 = cl(pt[1], 0, im.naturalHeight);
        pendingCrop = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
      } else if (drag.shape.pts) drag.shape.pts.push(pt);
      else { drag.shape.x2 = pt[0]; drag.shape.y2 = pt[1]; }
      draw();
    });
    const endDrag = () => {
      if (!drag) return;
      const d = drag; drag = null;
      if (d.move && d.moved) {
        const sh = selShape();
        if (sh && sh.pts) sh.pts = sh.pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
        if (d.before) pushUndo(d.before); // (a new numbered marker is already one undo step)
      }
      if ((d.scale || d.reshape) && d.changed) pushUndo(d.before);
      if (d.shape) {
        const sh = d.shape;
        const tiny = !sh.pts && Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1) < 3 / view.s;
        if (!tiny) {
          if (sh.pts) sh.pts = sh.pts.map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
          commit((e) => e.shapes.push(sh));
          sel = cur().edits.shapes.length - 1; // the new shape is selected, so it can be dragged right away
        }
      }
      if (d.crop && pendingCrop && (pendingCrop.w < 8 || pendingCrop.h < 8)) pendingCrop = null;
      refreshUI(); draw();
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('dblclick', (ev) => {
      if (!cur().img || tool === 'crop' || readOnly) return;
      const pt = toImg(ev), i = shapeAt(pt, false);
      const sh = i >= 0 && cur().edits.shapes[i];
      if (sh && sh.type === 'text') startText(pt, i); // double-click a text to edit it
      else if (!sh) startText(pt);
    });
    canvas.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      if (!cur().img) return;
      const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      const f = Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0015));
      const ns = Math.min(40, Math.max(0.05, view.s * f));
      view.ox = mx - ((mx - view.ox) * ns) / view.s; view.oy = my - ((my - view.oy) * ns) / view.s; view.s = ns;
      draw();
    }, { passive: false });

    function applyCrop() {
      if (!pendingCrop) { setTool('pan'); return; }
      const c = { x: Math.round(pendingCrop.x), y: Math.round(pendingCrop.y), w: Math.round(pendingCrop.w), h: Math.round(pendingCrop.h) };
      pendingCrop = null;
      commit((e) => { e.crop = c; });
      setTool('pan');
    }

    // ---------- actions ----------
    async function save() {
      if (!opts.onSave) return;
      const btn = $('[data-act=save]');
      btn.disabled = true; btn.textContent = 'Saving…';
      try {
        for (let i = 0; i < st.length; i++) {
          const s = st[i];
          if (!s.dirty || !s.img) continue;
          if (isEmpty(s.edits)) await opts.onSave(images[i], { edits: null, blob: null });
          else await opts.onSave(images[i], { edits: clone(s.edits), blob: await renderEdited(s.img, s.edits) });
          images[i].edits = isEmpty(s.edits) ? null : clone(s.edits);
          s.dirty = false;
        }
      } catch (e) { console.error(e); say('Save failed: ' + e.message); setTimeout(() => say(''), 3000); }
      refreshUI();
    }
    function close(force) {
      if (!force && st.some((s) => s.dirty) && !confirm('You have unsaved changes. Close anyway?')) return;
      closed = true;
      g.removeEventListener('keydown', onKey, true);
      g.removeEventListener('keyup', onKeyUp, true);
      g.removeEventListener('resize', resize);
      for (const s of st) if (s.url && s.url.startsWith('blob:')) URL.revokeObjectURL(s.url);
      root.remove();
      if (opts.onClose) opts.onClose();
    }
    async function download(fmt) {
      const s = cur(); if (!s.img) return;
      dlMenu.hidden = true;
      commitText();
      const jpg = fmt === 'jpg';
      const blob = await renderEdited(s.img, s.edits, jpg ? 0.92 : undefined, jpg ? 'image/jpeg' : 'image/png');
      const ts = images[idx].ts;
      const name = (images[idx].id || 'image') + (ts != null ? '_' + YVN.fmtTime(ts).replace(/:/g, '-') : '');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `${name}.${jpg ? 'jpg' : 'png'}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    root.addEventListener('click', (ev) => {
      if (!ev.target.closest('.yvne-dl')) dlMenu.hidden = true;
      const t = ev.target.closest('[data-act],[data-tool],[data-color],[data-i],[data-tp]');
      if (!t || !root.contains(t)) return;
      if (t.dataset.tool) return setTool(t.dataset.tool);
      if (t.dataset.tp) { if (textInput) textInput.ta.focus(); return setTextFs(defTextFs() * +t.dataset.tp); }
      if (t.dataset.color) {
        color = t.dataset.color;
        if (textInput) { textInput.ta.style.color = textInput.color = color; textInput.ta.focus(); }
        const ss = !textInput && selShape(); // recolour the selected shape too
        if (ss && ss.color !== color) { const i = sel; commit((e) => { e.shapes[i].color = color; }); }
        return refreshUI();
      }
      if (t.dataset.i) return show(+t.dataset.i);
      switch (t.dataset.act) {
        case 'undo': return undo();
        case 'redo': return redo();
        case 'clear': if (!isEmpty(cur().edits)) { sel = null; commit((e) => { e.crop = null; e.shapes = []; }); setTool('pan'); fit(); } return;
        case 'delete': return deleteSelected();
        case 'fwd': return restack(1);
        case 'back': return restack(-1);
        case 'copy': return copyImage();
        case 'tsize-up': if (textInput) textInput.ta.focus(); return stepTextFs(1);
        case 'tsize-down': if (textInput) textInput.ta.focus(); return stepTextFs(-1);
        case 'dl-png': return download('png');
        case 'dl-jpg': return download('jpg');
        case 'fit': return fit();
        case 'save': return save();
        case 'close': return close();
        case 'prev': return show(idx - 1);
        case 'next': return show(idx + 1);
        case 'download': dlMenu.hidden = !dlMenu.hidden; return;
        case 'seek': if (opts.onSeek) { opts.onSeek(images[idx].ts, images[idx]); close(); } return;
        case 'crop-apply': return applyCrop();
        case 'crop-reset': pendingCrop = null; if (cur().edits.crop) commit((e) => { e.crop = null; }); return setTool('pan');
      }
    });
    // line width: for new shapes, and live on the selected shape (one undo step per drag of the slider)
    let sizeBefore = null;
    $('.yvne-size input').addEventListener('input', (e) => {
      sizeLv = +e.target.value;
      const ss = selShape();
      if (ss && ss.type !== 'text') { if (sizeBefore == null) sizeBefore = JSON.stringify(cur().edits); ss.size = baseSize(); draw(); }
    });
    $('.yvne-size input').addEventListener('change', () => { if (sizeBefore != null) { pushUndo(sizeBefore); sizeBefore = null; refreshUI(); } });
    tsizeIn.addEventListener('change', () => { if (+tsizeIn.value > 0) setTextFs(+tsizeIn.value); if (textInput) textInput.ta.focus(); });
    tsizeIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); tsizeIn.blur(); } });

    // Capture keys at window level so the host page (YouTube hotkeys) never sees them while the editor is open.
    function onKey(ev) {
      if (closed) return;
      // typing in the text box or the text-size field: their own handlers run (and stop the key from reaching the page)
      if ((textInput && ev.target === textInput.ta) || ev.target === tsizeIn) return;
      ev.stopImmediatePropagation();
      const k = ev.key.toLowerCase(), mod = ev.ctrlKey || ev.metaKey;
      if (k === ' ') { spaceDown = true; ev.preventDefault(); return; }
      if (k === 'escape') { ev.preventDefault(); if (!dlMenu.hidden) dlMenu.hidden = true; else if (tool === 'crop') setTool('pan'); else if (sel != null) select(null); else close(); return; }
      if ((k === 'delete' || k === 'backspace') && sel != null) { ev.preventDefault(); deleteSelected(); return; }
      if (!mod && (k === '[' || k === ']') && (tool === 'text' || (selShape() && selShape().type === 'text'))) { ev.preventDefault(); stepTextFs(k === ']' ? 1 : -1); return; }
      if (mod && (ev.code === 'BracketRight' || ev.code === 'BracketLeft') && sel != null) { ev.preventDefault(); restack(ev.code === 'BracketRight' ? 1 : -1); return; }
      if (mod && ev.shiftKey && k === 'c') { ev.preventDefault(); copyImage(); return; }
      if (mod && k === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
      if (mod && k === 'y') { ev.preventDefault(); redo(); return; }
      if (mod && k === 's') { ev.preventDefault(); save(); return; }
      if (mod) return;
      if (k === 'arrowleft') { ev.preventDefault(); show(idx - 1); }
      else if (k === 'arrowright') { ev.preventDefault(); show(idx + 1); }
      else if (k === 'enter' && tool === 'crop') { ev.preventDefault(); applyCrop(); }
      else if (k === '0') fit();
      else if (KEY_TOOL[k]) { ev.preventDefault(); setTool(KEY_TOOL[k]); }
    }
    function onKeyUp(ev) { if (closed) return; ev.stopImmediatePropagation(); if (ev.key === ' ') spaceDown = false; }
    g.addEventListener('keydown', onKey, true);
    g.addEventListener('keyup', onKeyUp, true);
    g.addEventListener('resize', resize);

    show(idx);
    return { close: () => close(true) };
  }

  YVN.Editor = { open, renderEdited, drawShape, drawShapes };
})(typeof self !== 'undefined' ? self : globalThis);
