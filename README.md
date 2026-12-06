# 米拉諾筆記（YT-Vision-Notes）

YouTube 沉浸式截圖筆記：**Chrome 擴充功能**（在 YouTube 旁邊直接用白板做截圖筆記）＋ **GitHub Pages 知識庫網站**（像觀看紀錄一樣回顧），資料存在**你自己的 Google Drive**。

沒有建置步驟、沒有第三方套件、沒有伺服器 —— 全部是原生 JavaScript。

```
/shared      共用原始碼（唯一來源）：schema、白板引擎、Markdown、Drive API、IndexedDB 同步、Lightbox/畫布編輯器
/extension   Chrome Extension (Manifest V3)   ← 「載入未封裝項目」選這個資料夾
/docs        GitHub Pages 網站 (SPA)           ← Pages 設定選 main 分支的 /docs
/scripts     build.mjs：把 /shared 複製到 extension/shared 與 docs/shared；icons.mjs：把 assets/logo.svg 轉成擴充功能圖示與網站 favicon
```

> 修改 `/shared` 裡的檔案後請執行 `node scripts/build.mjs`，兩端才會拿到新版。

---

## 功能總覽

像 Milanote 一樣的白板筆記：**Board 裡可以再開 Board**，卡片自由擺放。YouTube 側邊面板、彈出視窗、知識庫網站用的是同一套白板，資料互通。

**在 YouTube 上（擴充功能）**
- 播放器控制列的大腦按鈕：右側推薦欄換成白板。**每次打開都從「首頁」開始**，自己選要新增 Board 還是進入舊的 Board。即使其他擴充功能（例如 FlowStudy 的「隱藏推薦影片」）把右側欄藏起來，白板仍會顯示。
- **`Capture`（左側工具欄最上面的紅色按鈕）**：用 `<canvas>` 抓 `video.html5-main-video` 的原始畫面（不含控制列、進度條），**直接在目前的 Board 新增一張截圖卡**，自動排在上一張旁邊；卡片記住時間戳和影片，點時間戳跳回那一秒。
- **`總結`**：針對整部影片的總結筆記（不含截圖），卡片上會標示影片，點一下回到影片。
- **可拖曳的分隔線**：播放器和筆記之間拖曳調整比例；雙擊分隔線在 1/3、1/2、2/3 之間切換；比例會記住。
- **彈出成獨立視窗**：面板右上角 ⧉，筆記變成獨立視窗，可拖到第二台螢幕。視窗裡按「截圖」一樣擷取 YouTube 分頁的畫面、點時間戳一樣讓 YouTube 跳轉；按「收回」回到右側。

- **左側固定工具欄（YouTube 面板、彈出視窗與網站）**：白板左邊固定一整欄工具，不再用右鍵輪盤（在白板空白處按右鍵不會跳出工具）。由上而下：Capture、AI notes（只在 YouTube 面板／彈出視窗）、Note、Heading、Link、To-do、Image、Document、Line、Board、Column、Comment；「More」裡有 Summary、Video、Upload、Node、Tidy nodes、Undo／Redo；最下面是 Trash。工具可以點一下（卡片排在上一張旁邊），或**直接拖到白板上**，卡片建立在放開的位置。Table、Color、Sketch、Draw、Map、Audio 目前完全隱藏（舊的這類卡片仍會正常顯示）。在卡片上按右鍵仍是卡片選單。貼上（Ctrl+V）的圖片、文字或連結會放在滑鼠所在的位置。工具欄下方的 **Forward／Backward**（或右鍵選單、Ctrl+] ／ Ctrl+[）把選取的卡片往上一層、往下一層（越過與它重疊的下一張卡片）。

**AI 筆記（Gemini）**
- YouTube 面板或彈出視窗按「AI notes」：選擇「Summary + key moments」「Step-by-step tutorial」或只用你的指示、筆記語言、最多幾張截圖，也可以寫補充指示（例如「專注在節點設定和數值」）。
- Gemini 直接看這部公開影片（畫面＋聲音），回傳總結與各個重點的時間點；擴充功能再自動跳到這些時間點擷取畫面，最後在目前的 Board 放上一張總結卡，旁邊一個欄依序放好每個重點（有截圖的是截圖卡＋說明，沒截圖的是附時間戳的筆記）。按一次 Ctrl+Z 可全部復原。
- 設定：到 <https://aistudio.google.com/apikey> 建立 API 金鑰，貼到擴充功能彈出視窗的「Gemini API key」。金鑰只存在這台電腦的瀏覽器，不會同步也不會進 Git。模型用下拉選單選擇：清單直接向 Google 查詢這把金鑰能用的模型，最新最強的排在最前面並自動選好（標示「★ strongest」）；如果之後選的模型被 Google 停用，會自動換成目前最強的模型再試一次。
- 限制：只支援公開影片；很長的影片可能超過單次請求上限；受 DRM 保護的影片無法截圖；擷取時影片會自動跳轉，完成後回到原本的時間點。

**白板操作（三處相同）**
- **節點（仿 DaVinci Resolve 節點樹）**：`Alt+S` 在選取的節點後面新增串接節點（原本的輸出改接到新節點，後面的節點自動往右讓位）；`Alt+P` 在下方新增平行節點（共用同樣的輸入與輸出）；沒選取時接在最右邊的節點後面。也可以從左側工具欄 More → Node 新增。節點左側綠色三角形是輸入、右側綠色方塊是輸出，從綠點拖到另一個節點即可連線，拖到空白處會直接新增一個已連好的節點。節點以「相連的一串」為單位編號：每一串（以及每個獨立的節點）都從 01 開始，串內依連線順序 01、02…（同層再依由左到右）；右鍵 Rename 可在節點上方命名；雙擊節點進入它自己的空間（和 Board 一樣）。節點中的縮圖位置先保留。
- **Note／Column 的節點模式**：在筆記或欄按右鍵選 Node mode，就會多出綠色輸入輸出，上方顯示大字編號（01、02…，靠左）。右鍵 Rename 或雙擊編號可改成任何文字或清空，也可改名稱顏色，「Show number again」恢復編號；再次右鍵可選綠點在「左右」或「上下」。每串的 01 不顯示輸入點，但仍可把線拖到它身上連接。**Tidy nodes**（左側工具欄的 More 裡）：把相連的節點依連線順序重新排好，頂端對齊、間距相同，平行分支依序排在下方；有選取節點時只整理那幾串，Ctrl+Z 可復原。選取節點模式的筆記／欄按 Alt+S、Alt+P 會建立同類型的節點，並沿著它的方向（左右或上下）延伸。拖曳一條節點連線就會直接剪斷它。刪除任何東西（包括 Board）都不再跳出確認視窗。
- 卡片種類：筆記（Markdown、`#標籤`、`[[連結]]`、`[mm:ss]`）、截圖、圖片、Board、待辦（可直接勾選）、連結（YouTube 連結會顯示縮圖）。
- 介面文字為英文（Milanote 風格）。三處都用左側工具欄（可點選或拖曳到白板）。用工具建立的卡片即使沒有輸入內容也會保留（雙擊空白處建立的空白筆記仍會自動消失）。
- **自由調整卡片大小**：拖右下角可同時改寬和高，筆記、留言、表格、文件、欄等可以事先拉出比內容更大的空間（縮到比內容小時會貼齊內容）；圖片、影片、地圖、草圖維持原比例只調寬度。
- **Alt + 拖曳**卡片＝複製一份（欄會連同裡面的卡片一起複製；圖片與檔案會複製成獨立的檔案）。
- 右鍵選單有 **Lock Position**（鎖定位置後無法拖曳與調整大小，再按一次解鎖）。卡片不再顯示 ⋯ 按鈕，功能都在右鍵選單。
- **欄（Column）**：滑鼠移到欄上，右上角會出現「−」可摺疊（變成「+」展開）。欄的右鍵選單只保留 Lock Position、拉線、顏色。
- **欄（Column）**：標題置中、顯示卡片數；把卡片拖進欄就會整齊排成一直排；把圖片拖到欄裡另一張圖片的左半或右半，就會**並排成一列**：這一列永遠填滿欄寬、跟著欄等比例放大縮小（各張依長寬比分配寬度，高度一致），不會因為欄變窄而變成上下排；把其中一張拖出欄，其餘的會恢復滿寬。欄的寬度沒有上限，可在欄內調整順序、拖出來恢復自由擺放；拖欄的標題可整欄移動，雙擊標題改名。
- **連線（Line）**：工具列「連線」後，從一張卡片拖到另一張卡片（也可以拉到空白處）。卡片移動時線會跟著走；選取後可拖端點重新連接；**拖中間的圓點可以把線彎成曲線**（雙擊圓點或右鍵 Straighten 變回直線），右鍵可改單向／雙向／無箭頭、反轉方向、改顏色、加文字（也可雙擊線）。
- **留言串（Comment）**：工具列「留言」新增一張留言卡，可以回覆、編輯、刪除，顯示 Google 帳號的名稱與頭像和時間；也能拖進欄裡。（選取文字也能直接加上文字留言。）
- **待辦（To-do）**：新增時只有一個勾選框和「Add a task…」，直接輸入；Enter 新增下一個勾選框、空白時 Backspace 刪除該列、↑↓ 移動；點方塊打勾（劃掉）。預設沒有標題，右鍵「Add title」可加上標題。
- （已隱藏的工具：表格 Table、色票 Color、草圖 Sketch、繪圖 Draw、地圖 Map、音訊 Audio。之前建立的這些卡片仍可顯示與編輯。）
- **標題、影片、文件**：標題（大字、沒有卡片背景）、影片（在 More 裡；YouTube／Vimeo 嵌入或上傳影片檔，點一下在卡片裡播放）、文件（Milanote 式：卡片是文件圖示＋標題＋字數；雙擊在畫面中央開啟編輯頁，背景變暗，左側有 Text style、Insert、粗斜體、清單、縮排、置中、程式碼、連結、留言工具列）。
- **上傳**：任何檔案（PDF、音訊、影片…，單檔 25 MB 以內）都能拖進白板或用「上傳」，會同步到 Drive，雙擊下載。
- **移動畫布**：滾輪、按住**滑鼠中鍵**拖曳，或按住空白鍵拖曳；`Ctrl + 滾輪` 縮放。**左鍵在空白處拖曳＝框選**（Shift 加選）。雙擊空白處新增筆記；雙擊卡片編輯；拖右下角改寬度。
- **把卡片拖到 Board 卡上 → 移進那個 Board**；右鍵選單也能「移到 Board…／移到上一層」、改顏色、刪除。
- `Delete` 刪除、`Ctrl + F` 搜尋所有 Board、可直接貼上或拖入圖片與網址。
- 麵包屑顯示目前位置（首頁 › DaVinci 調色 › 節點技巧），雙擊目前的名稱可改名。
- **貼上保留格式**：從其他筆記或網頁複製的列點、編號、粗體、連結等貼上時會保留（轉成筆記本身的格式，不會帶入外來的樣式）；清單可用 Indent／Outdent 做多層。
- **所見即所得的文字編輯**：雙擊卡片直接在原地編輯；選取文字會浮出格式列——粗體、斜體、刪除線、底線、項目清單、編號清單、置中、行內程式碼、超連結、留言。行首輸入 `- `、`1. `、`[] ` 會自動變成清單／待辦。快捷鍵 `Ctrl+B / I / U`、`Ctrl+Shift+X`（刪除線）、`Ctrl+E`（程式碼）、`Ctrl+K`（連結）。
- **留言**：選取文字 → 留言，文字會以螢光標記，卡片角落顯示留言數，點標記可查看、編輯、刪除。
- **復原／重做**：`Ctrl+Z`、`Ctrl+Y`（移動、刪除、改色、編輯內容都可以復原）。
- **垃圾桶**：只有用右鍵選單的 **Delete** 刪除的卡片才會進垃圾桶，保留 30 天，可以還原；清空後才會從 Drive 移除圖片。用 Delete 鍵等其他方式刪除的不進垃圾桶（仍可 Ctrl+Z 復原）。

**Lightbox / 畫布編輯器**（雙擊截圖開啟）
- 滾輪縮放、拖曳平移、`← →` 切換同一個 Board 的截圖。
- 裁切、畫筆、螢光筆、箭頭、矩形、圓形、文字；Undo / Redo / Clear All。原始截圖永遠保留，標註可隨時再編輯。
- **每個物件畫完後都還能拖曳**：用任何工具按住已畫好的箭頭、框、筆跡或文字就能拖動（剛畫好的物件會自動選取，顯示虛線框）；✋ 工具下點物件內部也能拖，點空白處則是平移畫面。按住 Alt 可以直接在物件上面畫新的。選取後按 Delete 或 🗑 刪除、點顏色可改色、拖 Width 滑桿可改粗細。
- **文字大小**：選文字工具或選取文字時，上方出現「Text size」：A− / A+、直接輸入數字，或 S／M／L／XL 一鍵套用；也可以拖選取文字右下角的圓點直接放大縮小，或按 `[`、`]`。雙擊文字可修改內容。
- **下載**：⬇ Download → 選 PNG（無損，適合文字、線條）或 JPG（檔案較小）。
- **📋 Copy**（Ctrl+Shift+C）：把編輯後的圖片複製到剪貼簿，直接貼到其他 App。
- **直線 ╱**（L）：沒有箭頭的線。**編號標記 ①**（N）：每點一下放下一個號碼，可拖曳、換色，用 Width 調大小。**聚光燈 🔦**（S）：拉出方框，框外變暗（可放多個），標註本身不會被調暗。
- **調整大小**：選取方框、圓形、聚光燈會出現四個角的控制點；直線、箭頭可拖兩端。
- **圖層**：選取物件後按「⬆ Forward／⬇ Backward」（Ctrl+] ／ Ctrl+[）往上一層、往下一層。

**知識庫網站**
- 全螢幕白板，左側固定工具欄；點時間戳會在右下角開小播放器。
- **Export**：把目前 Board 的整個版面匯出成 PDF（標準／高畫質）或 PNG 圖片。

> 從 0.1 版升級：重新載入擴充功能後，舊的「影片 → 筆記」會自動依分類轉成 Board（例如「DaVinci 調色」），每部影片的筆記變成卡片；Drive 上舊的 `videos/` 檔案原樣保留當備份。

---

## Claude Artifact 版（分享連結、多人共同編輯）

`artifact/` 是同一套白板的 Claude Artifact 版本，資料存在 Artifact 的共用資料庫（每個 Board 一份、每張卡片一份文件，多人同時編輯同一個 Board 不會互相覆蓋），圖片存成 Artifact 的 assets，改動即時同步給所有開著頁面的人。

- 分享：在 claude.ai 打開 Artifact → Share。要讓對方能編輯，給 **Contributor**（或 Editor）權限；Viewer / Commenter 只能看。
- 和網站版、擴充功能的資料是分開的（不連 Google 雲端硬碟）。**匯入原本的筆記**：在網站版登入並同步 → ⚙ Settings → Export backup (.json)，再到 Artifact 按 **Import** 選這個檔案（Board、卡片、圖片都會帶過來，可重複匯入，同一張卡片會被更新而不是重複）。
- 限制：其他網站無法內嵌（YouTube 時間碼改成「Open on YouTube」連結、連結卡片沒有預覽縮圖）；下載與匯出會先跳出確認。
- 本機測試：`.claude/launch.json` 的 `artifact`（port 4174），開 `dev-mock.html` 會用瀏覽器內的模擬資料庫（可開兩個分頁測同步）。`node scripts/build.mjs` 也會同步 `shared/` 到 `artifact/shared`。

## 安裝步驟

### 1. 載入擴充功能（先做，因為需要它的 ID）
1. Chrome 開 `chrome://extensions` → 右上開啟「開發人員模式」→「載入未封裝項目」→ 選 `extension` 資料夾。
2. 記下卡片上的 **ID**（32 個小寫字母）。只要資料夾路徑不變，這個 ID 就不會變。

即使還沒設定 Google，筆記也已經可以使用（存在本機），之後登入會自動上傳。

### 2. Google Cloud Console 設定
兩個 OAuth 用戶端**必須建在同一個專案**：`drive.file` 權限是以「專案」為單位，這樣網站才讀得到擴充功能建立的檔案。

1. 到 <https://console.cloud.google.com/> 建立專案（例如 `yt-vision-notes`）。
2. **API 和服務 → 程式庫** → 搜尋 **Google Drive API** → 啟用。
3. **API 和服務 → OAuth 同意畫面**（Google Auth Platform）
   - 使用者類型：**外部**；填應用程式名稱與你的 Email。
   - 資料存取權／範圍：新增 `https://www.googleapis.com/auth/drive.file`（這是非機密範圍，不需要 Google 審核）。
   - 目標對象：在「測試使用者」加入你自己的 Google 帳號。
     測試狀態下授權每 7 天會過期需重新登入；想免除可按「發布應用程式」（只用 `drive.file` 不需驗證）。
4. **憑證 → 建立憑證 → OAuth 用戶端 ID**，建立兩個：

   | 類型 | 設定 | 用在哪 |
   |---|---|---|
   | **Chrome 擴充功能** | 「項目 ID」填步驟 1 的擴充功能 ID | `extension/manifest.json` 的 `oauth2.client_id` |
   | **網頁應用程式** | 「已授權的 JavaScript 來源」加入 `https://<你的帳號>.github.io`（本機測試再加 `http://localhost:4173`）。不需要重新導向 URI。 | `docs/config.js` 的 `clientId`（或在網站 ⚙ 設定裡貼上） |

5. 把兩個 Client ID 貼到對應檔案；回 `chrome://extensions` 按擴充功能的「重新載入」。
6. 點工具列的擴充功能圖示 → **登入 Google**。

### 3. 部署網站到 GitHub Pages
```bash
git init
git add .
git commit -m "YT-Vision-Notes"
git branch -M main
git remote add origin https://github.com/<你的帳號>/<repo>.git
git push -u origin main
```
GitHub repo → **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾選 **`/docs`**。
網址會是 `https://<你的帳號>.github.io/<repo>/`，把它貼到擴充功能彈出視窗的「知識庫網站網址」，面板上的 ↗ 與標籤就能直接跳到網站。

> 網站原始碼公開沒關係：裡面沒有任何筆記資料，Client ID 也不是機密。筆記只存在你的 Google Drive 與各裝置瀏覽器的 IndexedDB。

本機預覽：`npx serve docs -l 4173`

---

## 資料 Schema（v2）

Google Drive 結構（都在你雲端硬碟的 `YT-Vision-Notes/` 內）：

```
YT-Vision-Notes/
├── index.json                    每個 Board 的摘要（標題、顏色、上層、卡片數、updatedAt）
├── boards/{boardId}.json         一個 Board 的所有卡片（首頁的 id 是 home）
├── images/{imageId}.webp         原始截圖（不會被覆寫）
├── images/{imageId}.edit.webp    套用裁切/標註後的成品
└── videos/ , images/{videoId}/   0.1 版的舊資料（只讀、當備份）
```

### `boards/{boardId}.json`
```jsonc
{
  "schemaVersion": 2,
  "id": "b_xxx", "title": "節點技巧", "color": "#3e63dd", "parentId": "home",
  "createdAt": 0, "updatedAt": 0, "metaUpdatedAt": 0, "deleted": false,
  "items": [
    { "id": "i_1", "type": "board", "boardId": "b_child", "x": 40, "y": 40, "w": 120 },
    { "id": "i_2", "type": "note", "text": "Markdown…", "video": { "id": "dQw4w9WgXcQ", "title": "…" },  // video = 總結筆記
      "x": 200, "y": 40, "w": 260, "color": "#f5a524" },
    { "id": "i_3", "type": "shot", "ts": 312, "text": "說明", "video": { "id": "…", "title": "…" },
      "x": 480, "y": 40, "w": 240,
      "image": { "id": "img_x", "w": 1920, "h": 1080, "fileId": "…", "editedFileId": "…", "editedAt": 0,
                 "edits": { "crop": { "x": 0, "y": 0, "w": 800, "h": 450 }, "shapes": [ … ] } } },
    { "id": "i_4", "type": "image", "image": { … } },
    { "id": "i_5", "type": "link", "url": "https://…", "title": "…" },
    { "id": "i_6", "type": "column", "title": "步驟", "x": 0, "y": 0, "w": 300 },
    { "id": "i_7", "type": "note", "col": "i_6", "ord": 0, "text": "…" },                // col = 放在哪個欄、ord = 欄內順序
    { "id": "i_8", "type": "line", "from": { "id": "i_2", "x": 0, "y": 0 }, "to": { "x": 600, "y": 200 },
      "arrow": "end", "label": "因為", "color": null },                                    // 端點黏在卡片 (id) 或空白處 (x,y)
    { "id": "i_9", "type": "color", "hex": "#1e90ff", "name": "天空藍", "w": 160 }
    // 每張卡片都有 createdAt / updatedAt / deleted
  ]
}
```

### 同步方式（Delta Sync）
- 兩端各有自己的 IndexedDB，畫面永遠先讀本機 → 秒開、可離線。
- 同步時：讀 `index.json` → 只下載 `updatedAt` 改變的 Board → 以「卡片為單位、最後修改者勝」合併（刪除用墓碑標記）→ 只上傳有變動的 Board 與新圖片 → 更新 `index.json`。
- 圖片在要顯示時才從 Drive 下載並快取。
- **每個操作立即上傳**：修改後 0.3 秒開始上傳（連續拖曳或打字合併成一次，最多等 1.5 秒）；同步中又有修改，會在這次完成後馬上再傳一次。
- **其他裝置的修改**：YouTube 面板、彈出視窗、網站在畫面上時每 15 秒檢查一次（沒有變動時只讀一個很小的 `index.json`），切回分頁時也會立刻檢查；擴充功能另外每 30 分鐘背景同步。
- **登入時效**：擴充功能用 Chrome 內建的 Google 登入，會自動續期，不需要重新登入。網站的 Google 登入每次只有 1 小時（Google 對沒有伺服器的網站的限制）；過期後，下一次點擊頁面就會自動續期（登入視窗會自己閃一下就關閉）。

---

## 已知限制
- **受 DRM 保護的影片**（部分電影、YouTube Premium 內容）瀏覽器不允許讀取畫面，會提示無法擷取。
- 網站的 Google 登入權杖有效約 1 小時，過期後按一下右上角「重新連線」即可（Google 對純前端網站的限制）；擴充功能端不受影響。
- 擴充功能使用 `chrome.identity`，需在 Google Chrome 使用（Edge/Brave 的行為不同）。
- 同一張卡片在兩台裝置上「同時」被修改時（例如一邊移動、一邊改文字），較晚的那次修改整張卡片勝出。
- 白板目前還沒有：表格（Table）、手繪（Draw）。
- YouTube 改版若更動 `.ytp-right-controls`、`#columns`、`#secondary` 或 `--ytd-watch-flexy-sidebar-width` 等，需調整 `extension/content.js` / `content.css`。
