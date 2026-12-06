/* 米拉諾筆記 — Claude artifact version: the same boards as the website, kept in the artifact's shared database so
 * everyone the link is shared with works on them together, live. No Google sign-in: the artifact is the account. */
(() => {
  'use strict';
  const YVN = window.YVN;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = YVN.el;
  const SNAP = window.MLN_SNAPSHOT || null;
  let readOnly = !!SNAP; // snapshot build, signed-out visitor or Viewer: no Import / Export, no editing
  const strip = (v) => { if (!v) return null; const o = {}; for (const k in v) if (k[0] !== '_') o[k] = v[k]; return o; };

  // ---------- the viewer's frame: no confirm(), no window.open, downloads only through the platform ----------
  try { window.confirm = () => true; } catch (e) { /* ignore */ }
  const openLink = (url) => {
    if (!/^https?:\/\//.test(String(url || ''))) return null;
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    return null;
  };
  try { window.open = openLink; } catch (e) { /* ignore */ }
  let downloads = null;
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download') && /^(blob|data):/.test(this.href)) {
      const name = this.getAttribute('download') || 'download';
      fetch(this.href).then((r) => r.blob()).then((blob) => {
        if (!downloads) throw { code: 'unavailable' };
        return downloads.save({ filename: name, data: blob });
      }).catch((e) => { if (e && e.code !== 'declined') toast(e && e.code === 'unavailable' ? 'Downloads are not available here' : 'Download failed'); });
      return;
    }
    return origClick.call(this);
  };

  // ---------- toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  }

  // ---------- status chip: live / view only / this browser only ----------
  const status = el('span', { class: 'yb-hbtn app-sync', title: '' }, el('i', { class: 'dot busy' }), el('span', {}, 'Connecting…'));
  function setStatus(kind, text, title) {
    status.querySelector('.dot').className = 'dot ' + kind;
    status.querySelector('span').textContent = text;
    status.title = title || '';
  }

  // ---------- mini "open on YouTube" bar for timestamps (other sites can't be embedded here) ----------
  function seek(video, ts) {
    if (!video) return toast('This card has no video');
    $('#miniTitle').textContent = `${video.title || video.id} · ${YVN.fmtTime(ts)}`;
    $('#miniOpen').href = `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}&t=${Math.floor(ts)}s`;
    $('#mini').hidden = false;
  }
  $('#miniClose').onclick = () => { $('#mini').hidden = true; };

  // ---------- export the current board layout as PDF / PNG ----------
  let h2iLoad = null;
  const loadH2I = () => h2iLoad || (h2iLoad = new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js';
    sc.onload = () => res(window.htmlToImage);
    sc.onerror = () => { h2iLoad = null; rej(new Error('Could not load the exporter')); };
    document.head.append(sc);
  }));
  const toBlob = (canvas, type, q) => new Promise((res) => canvas.toBlob(res, type, q));
  async function jpegPdf(jpeg, wPx, hPx, imgW, imgH) {
    const k = Math.min(0.75, 14400 / Math.max(wPx, hPx));
    const pw = +(wPx * k).toFixed(2), ph = +(hPx * k).toFixed(2);
    const enc = new TextEncoder();
    const img = new Uint8Array(await jpeg.arrayBuffer());
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
      [`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, '\nendstream'],
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ];
    const parts = [new Uint8Array([...enc.encode('%PDF-1.4\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 10])];
    let pos = parts[0].length;
    const offs = [];
    objs.forEach((o, i) => {
      offs.push(pos);
      for (const p of [`${i + 1} 0 obj\n`, ...[].concat(o), '\nendobj\n']) { const u = typeof p === 'string' ? enc.encode(p) : p; parts.push(u); pos += u.length; }
    });
    const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
    parts.push(enc.encode(xref));
    return new Blob(parts, { type: 'application/pdf' });
  }
  async function exportBoard(kind) {
    toast('Exporting…');
    try {
      const h2i = await loadH2I();
      const out = await view.renderCanvas(h2i, kind === 'pdf' ? 1 : kind === 'pdfhq' ? 3 : 2);
      if (!out) return toast('This board is empty');
      const { canvas, width, height } = out;
      const blob = kind === 'png'
        ? await toBlob(canvas, 'image/png')
        : await jpegPdf(await toBlob(canvas, 'image/jpeg', kind === 'pdf' ? 0.8 : 0.95), width, height, canvas.width, canvas.height);
      const b = await store.getBoard(view.boardId);
      const safe = (!b || b.id === YVN.HOME ? 'Home' : b.title || 'board').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
      if (!downloads) return toast('Downloads are not available here');
      await downloads.save({ filename: `${safe}.${kind === 'png' ? 'png' : 'pdf'}`, data: blob });
      toast('Exported');
    } catch (e) {
      if (e && e.code === 'declined') return;
      console.error(e);
      toast('Export failed: ' + (e.message || e.code || e));
    }
  }
  function exportMenu(e) {
    view._menuAt(e.currentTarget, [
      { heading: 'Export the current board layout' },
      { label: 'PDF standard (small file size)', icon: 'pdf', run: () => exportBoard('pdf') },
      { label: 'PDF high quality (large file size)', icon: 'pdf', run: () => exportBoard('pdfhq') },
      { label: 'PNG image', icon: 'png', run: () => exportBoard('png') },
    ]);
  }

  // ---------- import a backup exported from the website (⚙ Settings → Export backup) ----------
  const importInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importBackup(f); } });
  document.body.append(importInput);
  async function importBackup(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { return toast('That file is not a 米拉諾筆記 backup'); }
    if (!data || data.format !== 'milano-notes-backup' || !Array.isArray(data.boards)) return toast('That file is not a 米拉諾筆記 backup');
    const imgs = Object.entries(data.images || {});
    let done = 0, failed = 0, firstErr = '';
    if (imgs.length && !store.assets) toast('Pictures can only be imported by the owner or an Editor/Contributor of this page');
    setStatus('busy', 'Importing…');
    try {
      for (const [key, rec] of imgs) {
        const i = key.lastIndexOf(':');
        try { await store._putBlob(key.slice(0, i), key.slice(i + 1), await YVN.dataURLToBlob(rec.data), false, rec.editedAt || 0); }
        catch (e) { failed++; firstErr = firstErr || (e && (e.message || e.code)) || String(e); console.warn(e); }
        done++;
        if (done % 3 === 0 || done === imgs.length) setStatus('busy', `Importing pictures ${done}/${imgs.length}`);
      }
      let n = 0;
      for (const b of data.boards) {
        if (!b || typeof b.id !== 'string' || !/^[\w-]+$/.test(b.id)) continue;
        const items = (Array.isArray(b.items) ? b.items : []).filter((it) => it && typeof it.id === 'string' && /^[\w-]+$/.test(it.id));
        await store._update(b.id, (cur) => {
          if (!cur) return { ...b, items };
          // already here (Home, or an earlier import): keep its title / colour, add or refresh the imported cards
          const byId = new Map(cur.items.map((it) => [it.id, it]));
          for (const it of items) byId.set(it.id, it);
          return { ...cur, items: [...byId.values()], updatedAt: Date.now() };
        });
        n++;
        setStatus('busy', `Importing boards ${n}/${data.boards.length}`);
      }
      await store.flushed();
      toast(`Imported ${n} boards and ${imgs.length - failed} of ${imgs.length} pictures` + (failed ? `. ${failed} failed: ${firstErr}` : ''));
    } catch (e) { console.error(e); toast('Import stopped: ' + (e.message || e.code || e)); }
    setStatus('ok', 'Live', 'Shared: everyone with access sees changes as they happen');
    view.open(YVN.HOME);
  }

  // ---------- board API over the store (shared database, or this browser if the database is unavailable) ----------
  let store = null, user = null;
  const urlCache = new Map();
  const api = {
    getBoard: async (id) => strip(await store.getBoard(id)),
    summaries: () => store.summaries(),
    createBoard: (p, o) => store.createBoard(p, o),
    updateBoard: (id, patch) => store.updateBoard(id, patch).then(strip),
    putItem: async (b, it, dataURL) => store.putItem(b, it, dataURL ? { orig: await YVN.dataURLToBlob(dataURL) } : null),
    patchItems: (b, p) => store.patchItems(b, p).then(() => true),
    deleteItems: (b, ids, o) => store.deleteItems(b, ids, o),
    moveItems: (f, t, ids, pos) => store.moveItems(f, t, ids, pos),
    saveImageEdit: (b, id, edits, blob) => store.saveImageEdit(b, id, edits, blob).then(() => true),
    async getImage(boardId, it, which) {
      const img = it.image || it.file;
      if (!img) return null;
      if (store.imageURL) {
        const r = store.imageURL(img, which);
        if (!r) return null;
        if (r.url) return r.url;
        const key = `${img.id}:${which || ''}:${img.editedAt || 0}:local`;
        if (!urlCache.has(key)) urlCache.set(key, URL.createObjectURL(r.blob));
        return urlCache.get(key);
      }
      const w = which || (img.edits ? 'edit' : 'orig');
      const key = `${img.id}:${w}:${img.editedAt || 0}`;
      if (urlCache.has(key)) return urlCache.get(key);
      const blob = await store.getImageBlob(img, w, null);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urlCache.set(key, url);
      return url;
    },
    restoreItems: (b, items) => store.restoreItems(b, items),
    trash: () => store.trash(),
    restoreFromTrash: (b, id) => store.restoreFromTrash(b, id),
    purgeTrash: (entries) => store.purgeTrash(entries),
    async me() {
      if (!user) return null;
      try { const p = await user.me(); return { name: (p && p.name) || '', photo: '' }; } catch (e) { return null; }
    },
    search: (q) => store.search(q),
    recent: () => store.recent(),
    touchRecent: (id) => store.touchRecent(id),
    onChange: (fn) => store.onChange((w) => fn(w.startsWith('board:') ? w.slice(6) : null)),
  };

  // ---------- routing (inside the page) ----------
  const parseHash = () => {
    const m = /^#\/b\/([^/]+)(?:\/([^/]+))?/.exec(location.hash);
    return m ? { board: decodeURIComponent(m[1]), item: m[2] ? decodeURIComponent(m[2]) : null } : { board: YVN.HOME, item: null };
  };
  let ignoreHash = false;
  const boardEl = $('#board');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const applyTheme = () => {
    const t = document.documentElement.dataset.theme;
    boardEl.classList.toggle('yb-dark', t ? t === 'dark' : dark.matches);
  };
  dark.addEventListener('change', applyTheme);
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  let view = null;
  function start() {
    view = new YVN.BoardView(boardEl, api, {
      mode: 'web',
      seek,
      toast,
      headerExtras: [
        !readOnly && el('button', { class: 'yb-hbtn', title: 'Import a backup exported from the 米拉諾筆記 website (⚙ Settings → Export backup)', onclick: () => importInput.click() }, 'Import'),
        !readOnly && el('button', { class: 'yb-hbtn', onclick: exportMenu }, 'Export'), status].filter(Boolean),
      onNavigate: (id) => {
        const want = id === YVN.HOME ? '#/' : `#/b/${encodeURIComponent(id)}`;
        if (location.hash !== want && !(id === YVN.HOME && !location.hash)) { ignoreHash = true; try { location.hash = want; } catch (e) { /* ignore */ } }
        store.getBoard(id).then((b) => { document.title = `${b && b.id !== YVN.HOME ? b.title + ' — ' : ''}米拉諾筆記`; });
      },
    });
    applyTheme();
    window.addEventListener('hashchange', () => {
      if (ignoreHash) { ignoreHash = false; return; }
      const r = parseHash();
      view.open(r.board, r.item);
    });
    window.yvnApp = { store, view };
  }

  // ---------- read-only snapshot: a database that answers from the page's own data and ignores writes ----------
  function snapDb(s) {
    return {
      collection: (name) => ({ onSnapshot(cb) { setTimeout(() => cb({ docChanges: () => (s[name] || []).map((d) => ({ type: 'added', doc: { id: d.id, data: () => JSON.parse(JSON.stringify(d.data)) } })) })); return () => {}; } }),
      doc: () => ({ set: async () => {}, delete: async () => {} }),
    };
  }
  /** Looking around (pan, zoom, open boards, search, links) works; anything that would change a card is stopped. */
  function lockEditing(root) {
    if (document.body.classList.contains('mln-snap')) return;
    document.body.classList.add('mln-snap');
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('.yb-item') && !e.target.closest('a,.yb-colfold')) e.stopPropagation(); }, true);
    for (const t of ['dblclick', 'contextmenu', 'paste', 'drop', 'dragover', 'cut']) root.addEventListener(t, stop, true);
    window.addEventListener('paste', stop, true);
    root.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (e.target.closest && e.target.closest('.yb-search')) return;
      if ((mod && k === 'f') || k === 'escape' || k === '+' || k === '-' || k === '=' || k.startsWith('arrow')) return;
      e.stopPropagation();
      if (mod || k === 'delete' || k === 'backspace' || k.length === 1) e.preventDefault();
    }, true);
  }

  // ---------- boot ----------
  (async () => {
    // the read-only build, or a signed-out visitor of the live page: show the boards that ship with the page
    const bootSnapshot = async (data, kind, text, title) => {
      readOnly = true;
      store = new YVN.CollabStore(snapDb(data), null);
      await store.init();
      setStatus(kind, text, title);
      start();
      lockEditing(boardEl);
      const r0 = parseHash();
      await view.open(r0.board, r0.item);
      if (!r0.item) requestAnimationFrame(() => setTimeout(() => view.fit(), 120));
    };
    if (SNAP) return bootSnapshot(SNAP, 'ok', 'Read-only', `A snapshot of these notes${SNAP.takenAt ? ' from ' + SNAP.takenAt : ''}: anyone with the link can look, nothing here can be changed`);
    const cl = window.claude;
    const [db, assets, u, dl] = cl && cl.use
      ? await Promise.all(['db', 'assets', 'user', 'downloads'].map((n) => cl.use(n).catch(() => null)))
      : [null, null, null, null];
    user = u; downloads = dl;
    if (db) {
      store = new YVN.CollabStore(db, assets);
      store.onError = (e) => {
        const code = e && e.code;
        if (code === 'invalid_argument') { setStatus('err', 'View only', 'You can look at these boards; ask the owner for Contributor access to edit'); toast('You have view-only access to these boards'); if (view) lockEditing(boardEl); }
        else if (code === 'quota_exceeded') toast('The shared notebook is full: ' + (e.message || ''));
        else if (code === 'revoked') setStatus('err', 'Disconnected', 'This page lost its connection to the shared notes');
        else toast('Could not save: ' + ((e && (e.message || e.code)) || e));
      };
      await store.init();
      let canWrite = null;
      try { canWrite = user ? await user.can('data.write') : null; } catch (e) { canWrite = null; }
      if (!store.live) setStatus('err', 'Offline', 'The shared notes could not be reached yet');
      else if (canWrite === false) setStatus('err', 'View only', 'You can look at these boards; ask the owner for Contributor access to edit');
      else setStatus('ok', 'Live', 'Shared: everyone with access sees changes as they happen');
      if (store.live && canWrite === false) { readOnly = true; start(); lockEditing(boardEl); const r1 = parseHash(); await view.open(r1.board, r1.item); return; }
    } else if (window.MLN_FALLBACK) {
      const F = window.MLN_FALLBACK;
      await bootSnapshot(F, 'err', 'Snapshot · sign in for live', `Signed out: these are the notes as of ${F.takenAt || 'the last update'}. Sign in to Claude to watch changes live.`);
      toast('Sign in to Claude to see these notes live');
      return;
    } else {
      store = new YVN.Store('milano-artifact');
      try { await store.init(); } catch (e) { /* ignore */ }
      setStatus('', 'This browser only', 'Sign in to Claude to work on the shared boards');
    }
    start();
    const r = parseHash();
    await view.open(r.board, r.item);
  })();
})();
