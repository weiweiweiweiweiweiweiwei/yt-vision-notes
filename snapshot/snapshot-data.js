/* 米拉諾筆記 — read-only snapshot of the shared boards (taken from the Claude artifact's database, 2026-12-06).
 * Same shape as the artifact database: boards/<id>, items/<boardId>~<itemId>, blobs/<imageId>~<which>. */
window.MLN_SNAPSHOT = {
  boards: [
    { id: 'home', data: { color: '#3e63dd', createdAt: 1796546799188, deleted: false, id: 'home', metaUpdatedAt: 0, parentId: null, schemaVersion: 2, title: 'Home', updatedAt: 1796551808142 } },
  ],
  items: [
    { id: 'home~i_mxbjf0d663bi3o', data: { createdAt: 1796543168154, deleted: false, h: null, id: 'i_mxbjf0d663bi3o', title: '強化石', type: 'column', updatedAt: 1796551800457, w: 344, x: 380, y: 450 } },
    { id: 'home~i_mxbilspzbcu4zn', data: { col: 'i_mxbjf0d663bi3o', comments: [], createdAt: 1796541805223, deleted: false, id: 'i_mxbilspzbcu4zn', ord: 1, text: '改進：無法批量分解裝備', type: 'note', updatedAt: 1796545263071, w: 260, x: 530, y: 940 } },

    { id: 'home~i_mxbojiu5cnybbj', data: { createdAt: 1796551776797, deleted: false, id: 'i_mxbojiu5cnybbj', title: '傳送券', type: 'column', updatedAt: 1796551805480, w: 300, x: 750, y: 450 } },
    { id: 'home~i_mxbojwmnbjki66', data: { col: 'i_mxbojiu5cnybbj', comments: [], createdAt: 1796551794671, deleted: false, id: 'i_mxbojwmnbjki66', ord: 0, row: null, text: '出發去地圖很遠的地方，可以用「傳送券」，但想要回家，「回城券」居然要用寶石買。', type: 'note', updatedAt: 1796551797115, w: 260, x: 900, y: 690 } },

    { id: 'home~i_mxbjehdxo6mpbe', data: { createdAt: 1796543143557, deleted: false, h: 302, id: 'i_mxbjehdxo6mpbe', title: '裝備預設集', type: 'column', updatedAt: 1796551803956, w: 293, x: 1090, y: 450 } },
    { id: 'home~i_mxbi504o42x3cf', data: { col: 'i_mxbjehdxo6mpbe', comments: [], createdAt: 1796541021672, deleted: false, id: 'i_mxbi504o42x3cf', ord: 1, text: '設置一個「裝備預設集」，因為不同職業(物理、魔法輸出)，會需要不同的裝備。而且有時要刷小怪、有時要屠王，也會需要更換裝備。', type: 'note', updatedAt: 1796549585675, w: 260, x: 660, y: 1710 } },
    { id: 'home~i_mxbisrfv5viv45', data: { col: 'i_mxbjehdxo6mpbe', comments: [], createdAt: 1796542130155, deleted: false, id: 'i_mxbisrfv5viv45', ord: 2, text: '或者 自己可以重新給裝備取名字', type: 'note', updatedAt: 1796549585675, w: 260, x: 170, y: 940 } },

    { id: 'home~i_mxbn9pk56rtqqz', data: { createdAt: 1796549639333, deleted: false, id: 'i_mxbn9pk56rtqqz', title: '裝備強度', type: 'column', updatedAt: 1796551808141, w: 300, x: 1430, y: 430 } },
    { id: 'home~i_mxbj55gund0gol', data: { col: 'i_mxbn9pk56rtqqz', createdAt: 1796542708206, deleted: false, id: 'i_mxbj55gund0gol', ord: 0, row: 'i_mxbj55gund0gol', text: '', type: 'image', updatedAt: 1796549659339, w: 162, x: 1640, y: 840,
      image: { editedAt: 1796542790996, edits: { crop: null, shapes: [] }, h: 1020, id: 'img_mxbj55gsbjbrue', w: 521 } } },
    { id: 'home~i_mxbj10u8qo77sv', data: { col: 'i_mxbn9pk56rtqqz', createdAt: 1796542515584, deleted: false, id: 'i_mxbj10u8qo77sv', ord: 1, row: 'i_mxbj55gund0gol', text: '', type: 'image', updatedAt: 1796549659339, w: 153, x: 1820, y: 850,
      image: { editedAt: 1796542759522, edits: { crop: null, shapes: [] }, h: 1013, id: 'img_mxbj10u6i1eucs', w: 505 } } },
    { id: 'home~i_mxbjbdq95ztu6f', data: { col: 'i_mxbn9pk56rtqqz', comments: [], createdAt: 1796542998849, deleted: false, id: 'i_mxbjbdq95ztu6f', ord: 2, row: null, text: 'Lv. 60 和 Lv.50 的基礎數值很接近，有沒有幾乎沒差 XD\n\n反而，下面"隨機附加能力"才是重點。', type: 'note', updatedAt: 1796549659339, w: 260, x: 1180, y: 1000 } },
  ],
  blobs: [
    { id: 'img_mxbj55gsbjbrue~edit', data: { a: '', u: 'img/lv60.webp', e: 1796542790996 } },
    { id: 'img_mxbj10u6i1eucs~edit', data: { a: '', u: 'img/lv50.webp', e: 1796542759522 } },
  ],
};
