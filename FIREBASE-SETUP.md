# 消防泡沫查驗 APP V2.0｜Firebase 設定

原網址： https://happy801019stu16-blip.github.io/1/
本機查驗、原計算公式、計時器和 CSV 保留。雲端啟用前使用 firebase-config.js 的 null 設定，APP 不會傳送任何資料。

1. 建立專用 Firebase 專案，使用 Spark 免費方案，不綁定付費帳單。不要啟用測試模式或開放公開讀寫。
2. Authentication → Sign-in method → Google（啟用）；Settings → Authorized domains 新增 happy801019stu16-blip.github.io。
3. Firestore Database → 建立 (default) 資料庫（Production mode）；部署本 repo 的 firestore.rules 到專案的 Firestore Rules。使用專用專案，切勿覆蓋其他現有應用程式的規則。
4. 在 Project settings → Your apps 新增 Web app，取 Web SDK Firebase config，填入 firebase-config.js 的 firebaseConfig。Web SDK config 是公開的專案識別資訊；禁止把服務帳號私鑰、密碼或其他憑證提交 GitHub。
5. 帳號登入後，管理者從 Firebase Authentication 的使用者清單取得 UID，或請使用者複製 APP 顯示的 UID。在 Firestore 建立 collection fireCheckMembers、document ID = 該 UID，boolean 欄位 active = true。已驗證 Google 帳號且 active=true 才能共同讀寫；管理者核對會員身分後才能新增。設 active=false 即撤銷後續存取。普通同仁不能自行加會員或修改其他紀錄。雲端資料保留為不可由客戶端修改、刪除的紀錄；僅管理者透過 Console 維護。
6. 兩個授權帳號實測新儲存同步、不同手機可讀同一筆、未授權帳號不可讀寫、登出後不顯示雲端紀錄、離線儲存並重新連線後補傳、舊紀錄匯入保留且重試不會重複。使用假資料測試。iPhone PWA 必須額外確認彈窗登入支援情況。
7. 上線前確認機關對公務、個資及外部雲端儲存的規定，僅將適合共用的資料上傳。舊本機紀錄須登入、取得授權後逐裝置明確按「匯入此裝置的舊紀錄」；不會直接刪除本機資料。
8. GitHub Pages 使用原 main/root 網址。V2 的 service worker 更新為連線時優先讀網路、離線時讀快取。已有 V1.1 的裝置可先用原網址加 ?v=2.0 載入，稍候再重開原 APP，不要清除瀏覽器儲存。
9. 注意同步是「儲存後」同步，不是其他人尚未儲存的輸入草稿即時共編；雲端清單預設顯示最新100筆，可載入更多。離線時資料留本機，恢復連線且同帳號已核准後補同步。登出清空雲端顯示，不清除原本本機資料。

可靠性：同一筆本機資料使用穩定 UUID，只有原作者的完全相同重試被規則允許，避免因網路中斷重複新增。正式上線前必須驗證 Firebase 實際規則、登入及兩裝置同步。
