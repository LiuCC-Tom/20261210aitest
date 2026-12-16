# 05 驗收計畫及紀錄

|驗收項目|通過條件|技術證據索引|測試結果|校方驗收|
|---|---|---|---|---|
|AC-001／REQ-001 測試隔離|在開啟連接埠前結束；明示測試模式可取得 v1 警語。|TC-007|缺少或錯誤模式均退出，測試模式取得 200|待簽核|
|AC-002／REQ-002 雙碼與身分|拒絕且不透露錯誤欄位；正確配對及任一正確因子可進入下一步。|TC-008|生日與 LTU 各自成功，混合雙碼被拒|待簽核|
|AC-003／REQ-003 現場確認|瀏覽器確認本機畫面後才能進入身分步驟，所有結束路徑清除畫面及媒體軌。後端需自己的測試在場確認。|TC-008、TC-014|主控台確認生效一次。模擬相機拒絕時流程受阻，合成視訊可預覽、拍攝與確認；實體設備待測|待簽核|
|AC-004／REQ-004 選擇新密碼|最多只有一次有效更新；生日與 LTU 僅供身份驗證。|TC-009|兩次同時兌換僅一次 204，重播與逾時均被拒，另一帳號未變|待簽核|
|AC-005／REQ-005 失敗與隱私|回傳限流，時窗結束可重試，失敗不改密碼。相機畫面僅在本機暫存，結束即清除。|TC-010、TC-014|限流到期恢復，後端沒有敏感測資輸出。相機測試的 API 負載與儲存無畫面資料|待簽核|
|AC-006／REQ-006 草案與追溯|取得未經授權操作及法律責任草案，正式文字、核准人及驗收維持待定。|TC-005、TC-007、TC-010|取得含待核狀態、未經授權操作與法律責任的草案|待簽核|
|AC-007／REQ-007 響應式測試前端|以可操作的繁體中文介面完成測試流程並處理失敗、限流與資料清除。|TC-011、TC-012、TC-013、TC-014|Vue 建置成功。Chromium 通過既有鍵盤流程檢查及 320px 合成相機確認、錯誤、焦點與清除檢查|待簽核|
|AC-008／REQ-008 可重現前端建置|以已提交鎖檔從核定來源精確還原並建置。|TC-015|乾淨來源副本依已提交鎖檔離線還原 23 個固定套件，建置及本機測試通過|待簽核|

次要覆蓋檢查：TASK-001 至 TASK-015 分別由 TC-001 至 TC-015 對應。相機可及性檢查採 Chromium 可及性樹與鍵盤焦點。實體相機、作業系統權限提示、獨立讀屏語音、其他瀏覽器和實體手機尚未驗證。RFID、正式目錄整合與安全基準符合性尚未驗證。警語正式文字及核准人待校方提供。

簽核角色／姓名：待校方指定。決定、簽名及日期：待填。

## 本機技術測試紀錄

2026-12-16 於專案工作區執行。Windows 已安裝 .NET Framework 4.8.1、C# 編譯器 4.8.9221.0、Node.js v26.15.0、OpenSpec 2.3.0。此工作區沒有 HEAD 版次，紀錄對象為本機檔案。

```powershell
openspec new change add-test-card-password-reset
openspec instructions apply --change add-test-card-password-reset --json
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory "$env:TEMP\CardReset-b5cbea6f" -Test
openspec validate add-test-card-password-reset --strict
```

- TC-001 至 TC-005 已對讀需求、契約、工序、案例與簽核欄位，核對 6 個需求及 10 對工項／案例識別碼。
- TC-006 首輪以僅具介面的骨架編譯，測試命令退出碼為 1。Verification、Updates、Limits 三組均失敗。HTTP 測試也分別在啟動拒絕碼與測試站就緒檢查失敗。
- TC-007 至 TC-010 最終使用同一測試命令，退出碼為 0。三組 C# 行為測試及兩個 Node HTTP 測試均成功。HTTP 測試執行實際本機程序並檢查其輸出；核心測試使用可控制的時間驗證時窗、權杖與確認到期。
- OpenSpec 建立與 apply 指引命令退出碼均為 0。嚴格驗證結果為有效，退出碼為 0。校方正式驗收、獨立安全審查與發布審查均未執行。

## 前端本機技術測試紀錄

2026-12-16 於本機以 Node.js v26.15.0、npm 11.21.3 及既有 Windows 測試後端執行。記錄對象為本機檔案；測資為合成紀錄。

```powershell
node --test tests/frontend-flow.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory "$env:TEMP\CardReset-frontend-0f548f" -Test
$env:CARD_RESET_TEST_EXE = "$env:TEMP\CardReset-frontend-0f548f\CardReset.TestHost.exe"
node --test tests/frontend-host.test.mjs
node --test tests/frontend-view.test.mjs
node --test tests/frontend-flow.test.mjs tests/frontend-host.test.mjs tests/frontend-view.test.mjs
npm.cmd pack vue@3.5.13 --offline --ignore-scripts --dry-run --no-audit --no-fund
npm.cmd --prefix frontend run build
openspec validate add-test-card-password-reset --strict
```

- TC-011 骨架先執行，10 個案例因缺少階段及行為而失敗（退出碼 1）。實作後 10 個案例通過。
- TC-012 骨架先執行，測試後端已編譯，3 個案例因啟動碼及 HTTP 狀態不符而失敗（退出碼 1）。實作後 3 個案例通過，實際代理確認後端拒絕未在場與重播請求。
- TC-013 骨架先執行，4 個案例因缺少表單語意與狀態而失敗（退出碼 1）。渲染函式實作後 4 個案例通過。瀏覽器操作結果另見續測紀錄。
- 前端合併測試 17 個案例、後端 3 組核心行為與 2 個 HTTP 案例均通過，命令退出碼 0。前端 5 個 JavaScript 模組通過 `node --check`。OpenSpec 嚴格驗證退出碼 0。
- 首次建置命令退出碼 1，主因本機沒有 Vue 3.5.13；離線快取查詢回報 `ENOTCACHED`。續測已安裝指定版本並完成建置。

## TC-013 瀏覽器續測

2026-12-16 於 Windows 的 Orca Chromium 156.0.8078.129 測試，使用 893px 桌面視窗與 320×640 模擬行動視窗。輔助技術檢查使用瀏覽器可及性樹、鍵盤焦點與即時狀態區。後端與前端只監聽本機連接埠，使用合成測資及既有主控台確認。

```powershell
npm.cmd --prefix frontend install --ignore-scripts --no-audit --no-fund --save-exact vue@3.5.13
npm.cmd --prefix frontend ls vue --depth=0
npm.cmd --prefix frontend ci --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix frontend run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory "$env:TEMP\CardReset-browser-20261216" -Test
$env:CARD_RESET_TEST_EXE = "$env:TEMP\CardReset-browser-20261216\CardReset.TestHost.exe"
node --test tests/frontend-flow.test.mjs tests/frontend-host.test.mjs tests/frontend-view.test.mjs
openspec validate add-test-card-password-reset --strict
```

- 指定版本安裝、本機離線重裝、Vue 建置與 OpenSpec 嚴格驗證均退出 0；前端 17 個、後端 3 組核心行為與 2 個 HTTP 測試通過。
- 桌面生日流程以 Tab、Enter 和空白鍵操作。焦點進入欄位、步驟標題與錯誤提示。實際提交顯示載入狀態；兩次密碼不一致時未送出重設請求，輸入一致後收到成功畫面。
- 320px 視窗通過 LTU 重設；切換因子清除原生日輸入。雙碼、警語、LTU、密碼、錯誤、鎖定與成功畫面無水平溢出。
- 缺少在場確認時回到空白雙碼步驟；後端重啟使授權失效，介面清除密碼。第九次請求觸發 429，介面鎖定重試，60 秒倒數結束後即時狀態區通知可重新開始。取消及離頁返回後欄位空白；測試期間檢查本機及工作階段儲存與 cookie 均空白。
- 可及性樹可辨識繁體中文標題、表單標籤、必要欄位、警語與鎖定狀態；實際讀屏語音、非 Chromium 瀏覽器與實體設備待另測。校方驗收、正式整合與發布維持待辦。

## TC-014 相機確認與 TC-015 建置重現

2026-12-16 於 Windows 本機執行。視訊均為合成畫面，瀏覽器測試以 Canvas 產生實際 MediaStream，權限拒絕由測試程式模擬。

```powershell
node --test tests/frontend-camera.test.mjs tests/frontend-view.test.mjs tests/frontend-host.test.mjs
node --test --test-name-pattern '繪製畫面未匯出|畫面逾時' tests/frontend-camera.test.mjs
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory "$env:TEMP\CardReset-camera-20261216" -Test
$env:CARD_RESET_TEST_EXE = "$env:TEMP\CardReset-camera-20261216\CardReset.TestHost.exe"
node --test tests/frontend-camera.test.mjs tests/frontend-flow.test.mjs tests/frontend-view.test.mjs tests/frontend-host.test.mjs
git cat-file -e HEAD:frontend/package-lock.json
npm.cmd --prefix frontend run build
openspec validate add-test-card-password-reset --strict
```

- 前兩條命令於實作前退出 1。第一輪 14 個案例失敗，確認相機門檻、媒體軌清除與權限政策未生效。第二輪 3 個案例預期失敗，確認隱私測試要求實際繪製，且涵蓋預覽和拍攝後的逾時。
- 實作後後端 3 組核心行為及 2 個 HTTP 案例通過，前端 31 個案例通過，兩項命令均退出 0。
- Orca Chromium 的 320×640 測試通過。鍵盤可開啟、拍攝、確認、取消。權限拒絕與 30 秒逾時均聚焦錯誤並停在現場步驟。暫存畫面標籤及狀態可由可及性樹讀取，確認、取消及逾時皆有清除證據。沒有操作員確認時，後端拒絕授權；補齊操作員確認後可完成合成資料重設。測試中同源資源檢查、瀏覽器儲存及 cookie 檢查通過。
- 首次 Git 鎖檔查核退出 128。當時以本機已有的 23 個固定套件建置，退出 0 並輸出 `camera.mjs`。提交鎖檔後的實測另見下列續測。
- OpenSpec 嚴格驗證退出 0。實體相機與 OS 權限提示、獨立讀屏語音、其他瀏覽器與實體裝置尚待驗證。校方驗收及發布待辦。

## TC-015 乾淨環境續測

2026-12-16 於 Windows 以 Node.js v26.15.0、npm 11.21.3 從 Git 匯出相機修正暫存樹 `c3cea17255bad4a4db4521af9a5fb7d3722f78cf`。匯出副本初始無 `frontend/node_modules` 和 `frontend/dist`。檢查鎖檔依 Git 的換行轉換後與提交 `9070dab` 一致。套件全部來自本機離線快取，生命週期腳本停用。

```powershell
git cat-file -e 9070dab:frontend/package-lock.json
git archive --format=tar --output=$archivePath c3cea17255bad4a4db4521af9a5fb7d3722f78cf
tar.exe -xf $archivePath -C $sourceTree
npm.cmd --prefix frontend ci --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix frontend ls vue --depth=0
npm.cmd --prefix frontend run build
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory $testOutput -Test
$env:CARD_RESET_TEST_EXE = Join-Path $testOutput 'CardReset.TestHost.exe'
node --test tests/frontend-camera.test.mjs tests/frontend-flow.test.mjs tests/frontend-view.test.mjs tests/frontend-host.test.mjs
openspec validate add-test-card-password-reset --strict
```

上述 npm、建置、測試及 OpenSpec 命令退出 0。23 個已安裝版本逐一符合鎖檔，含 Vue 3.5.13。前端 31 個案例、後端 3 組核心行為與 2 個 HTTP 案例通過。依檔名排序後串接各產物檔名與內容計算的 SHA-256 為 `bcce6e00a96d79e949745b37570d68283ff4586fc018b2195b618cc4c713f7a9`。
