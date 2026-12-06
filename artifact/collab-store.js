/* 米拉諾筆記 — shared, live store for the Claude artifact version.
 * Same board logic as YVN.Store (createBoard, putItem, patchItems, trash, undo…), but every board lives in the
 * artifact's shared database, so everyone who opens the link sees the same boards and each other's edits live.
 *
 * Database layout (one document per board and one per card, so two people editing the same board don't
 * overwrite each other's cards):
 *   boards/<boardId>          board meta (title, colour, parent, deleted…)
 *   items/<boardId>~<itemId>  one card / line, plus _b = boardId
 *   blobs/<imageId>~<which>   { a: assetId, u: its /_blob/ url, e: editedAt }  pictures live in the artifact's assets
 */
(function (g) {
  'use strict';
  const YVN = g.YVN;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clean = (o) => { const r = {}; for (const k in o) if (k[0] !== '_' && o[k] !== undefined) r[k] = o[k]; return r; };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  class CollabStore extends YVN.Store {
    /** db: the artifact's db namespace; assets: its assets namespace (null = this viewer can't upload). */
    constructor(db, assets) {
      super('collab');
      this.cdb = db; this.assets = assets;
      this.meta = new Map();   // boardId → board meta (no items)
      this.cards = new Map();  // boardId → Map(itemId → item)
      this.blobRefs = new Map(); // "<imageId>:<which>" → { a, e }
      this.localBlobs = new Map(); // pictures added in this visit, shown before their upload finishes
      this.pending = new Map(); // path → body (null = delete) waiting to be written
      this.writing = new Set();
      this.onError = null;
      this.live = false;
    }

    open() { return Promise.resolve(true); }
    /** Subscribe to the three collections; resolves on the first answer (or after 10 s with whatever arrived). */
    init() {
      if (this._ready) return this._ready;
      this._ready = new Promise((res) => {
        const want = new Set(['boards', 'items', 'blobs']);
        const timer = setTimeout(res, 10000);
        const got = (name) => { want.delete(name); if (!want.size) { clearTimeout(timer); this.live = true; res(); } };
        const fail = (e) => { clearTimeout(timer); this.live = false; if (this.onError) this.onError(e); res(); };
        this.cdb.collection('boards').onSnapshot((s) => { this._apply('boards', s); got('boards'); }, fail);
        this.cdb.collection('items').onSnapshot((s) => { this._apply('items', s); got('items'); }, fail);
        this.cdb.collection('blobs').onSnapshot((s) => { this._apply('blobs', s); got('blobs'); }, fail);
      });
      return this._ready;
    }
    /** Other people's changes (and the first load) arrive here. */
    _apply(coll, snap) {
      const touched = new Set();
      for (const ch of snap.docChanges()) {
        const path = coll + '/' + ch.doc.id;
        if (this.pending.has(path) || this.writing.has(path)) continue; // our own newer state wins until it is written
        const gone = ch.type === 'removed';
        const body = gone ? null : ch.doc.data();
        if (coll === 'boards') {
          const id = ch.doc.id;
          if (gone) this.meta.delete(id);
          else if (!same(this.meta.get(id), body)) this.meta.set(id, clone(body));
          else continue;
          touched.add(id);
        } else if (coll === 'items') {
          const [bid, iid] = ch.doc.id.split('~');
          if (!this.cards.has(bid)) this.cards.set(bid, new Map());
          const m = this.cards.get(bid);
          if (gone) m.delete(iid);
          else { const it = clean(body); if (same(m.get(iid), it)) continue; m.set(iid, it); }
          touched.add(bid);
        } else {
          const key = ch.doc.id.replace('~', ':');
          if (gone) this.blobRefs.delete(key); else this.blobRefs.set(key, clone(body));
        }
      }
      for (const id of touched) this._emit('board:' + id);
    }

    // ---------- writes: one at a time per document, only the newest state ----------
    _write(path, body) {
      this.pending.set(path, body);
      if (!this.writing.has(path)) this._flush(path);
    }
    async _flush(path) {
      this.writing.add(path);
      try {
        while (this.pending.has(path)) {
          const body = this.pending.get(path);
          this.pending.delete(path);
          await this._slot();
          try {
            if (body === null) await this.cdb.doc(path).delete();
            else await this.cdb.doc(path).set(body);
          } catch (e) {
            // a busy moment or too many writes at once: wait a little and write the newest state again
            if (e && (e.code === 'unavailable' || e.code === 'resource_exhausted')) { await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200)); if (!this.pending.has(path)) this.pending.set(path, body); continue; }
            if (this.onError) this.onError(e);
          } finally { this._release(); }
        }
      } finally { this.writing.delete(path); if (!this.writing.size && this._idle) { const f = this._idle; this._idle = null; f(); } }
    }
    /** At most 6 writes in flight (a big import would otherwise hit the store's limits). */
    _slot() { this._busy = this._busy || 0; this._waiters = this._waiters || []; if (this._busy < 6) { this._busy++; return Promise.resolve(); } return new Promise((r) => this._waiters.push(r)); }
    _release() { const next = this._waiters.shift(); if (next) next(); else this._busy--; }
    /** Resolves once every queued write has been sent. */
    flushed() { return this.writing.size ? new Promise((r) => { this._idle = r; }) : Promise.resolve(); }

    // ---------- per-viewer conveniences (recent boards) stay in this browser ----------
    async kvGet(k) { try { const v = localStorage.getItem('mln:' + k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }
    async kvSet(k, v) { try { localStorage.setItem('mln:' + k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
    async kvDel(k) { try { localStorage.removeItem('mln:' + k); } catch (e) { /* ignore */ } }

    // ---------- boards ----------
    _assemble(id) {
      const m = this.meta.get(id);
      if (!m) return null;
      const items = [...(this.cards.get(id) || new Map()).values()].map(clone).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      return { ...clone(m), items };
    }
    async listBoards(includeDeleted) {
      const all = [...this.meta.keys()].map((id) => this._assemble(id)).filter(Boolean);
      return includeDeleted ? all : all.filter((b) => !b.deleted);
    }
    async getBoard(id) {
      const b = this._assemble(id);
      if (b) return b;
      return id === YVN.HOME ? { ...YVN.emptyBoard(YVN.HOME, 'Home'), _virtual: true } : null;
    }
    /** Read-modify-write one board: only the meta and the cards that really changed are written. */
    async _update(id, fn) {
      const cur = this._assemble(id);
      const next = fn(cur ? clone(cur) : null);
      if (!next) return null;
      const meta = clean(next); delete meta.items;
      if (!same(this.meta.get(id), meta)) { this.meta.set(id, meta); this._write('boards/' + id, meta); }
      if (!this.cards.has(id)) this.cards.set(id, new Map());
      const m = this.cards.get(id);
      for (const raw of next.items || []) {
        const it = clean(raw);
        if (it.purge) { // permanently deleted: drop the card's document
          if (m.has(it.id)) { m.delete(it.id); this._write('items/' + id + '~' + it.id, null); }
          continue;
        }
        if (same(m.get(it.id), it)) continue;
        m.set(it.id, it);
        this._write('items/' + id + '~' + it.id, { ...it, _b: id });
      }
      return next;
    }

    // ---------- pictures and files ----------
    async _putBlob(imageId, which, blob, dirty, editedAt) {
      const key = imageId + ':' + which;
      this.localBlobs.set(key, blob);
      if (!this.assets) throw new Error('You can view this board but not add pictures or files');
      const up = await this.assets.upload(blob);
      const ref = { a: up.id, u: typeof up.url === 'string' && up.url.startsWith('/_blob/') ? up.url : null, e: editedAt || 0 };
      this.blobRefs.set(key, ref);
      this._write('blobs/' + imageId + '~' + which, ref);
    }
    async _getBlob(imageId, which) {
      const key = imageId + ':' + which;
      if (this.localBlobs.has(key)) return { blob: this.localBlobs.get(key), editedAt: 0, dirty: true };
      const ref = this.blobRefs.get(key);
      if (!ref) return null;
      const r = await fetch(ref.u || '/_blob/' + encodeURIComponent(ref.a));
      if (!r.ok) return null;
      return { blob: await r.blob(), editedAt: ref.e, dirty: false };
    }
    async _delBlob() { /* assets stay until an editor removes them */ }
    /** The picture's URL: a local blob from this visit, else the shared asset. which: 'orig' | 'edit' | undefined (auto). */
    imageURL(img, which) {
      if (!img) return null;
      which = which || (img.edits ? 'edit' : 'orig');
      const key = img.id + ':' + which;
      const ref = this.blobRefs.get(key);
      const stale = which === 'edit' && ref && img.editedAt && ref.e && ref.e < img.editedAt;
      if (this.localBlobs.has(key) && (!ref || stale || !this.live)) return { blob: this.localBlobs.get(key) };
      if (ref && !stale) return { url: ref.u || '/_blob/' + encodeURIComponent(ref.a) };
      if (this.localBlobs.has(key)) return { blob: this.localBlobs.get(key) };
      if (which === 'edit') return this.imageURL(img, 'orig');
      return null;
    }
    async getImageBlob(img, which) {
      const r = this.imageURL(img, which);
      if (!r) return null;
      if (r.blob) return r.blob;
      const res = await fetch(r.url);
      return res.ok ? res.blob() : null;
    }
    sync() { return Promise.resolve({ pulled: false }); }
  }

  YVN.CollabStore = CollabStore;
})(typeof self !== 'undefined' ? self : globalThis);
