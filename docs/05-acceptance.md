# 05 驗收計畫及紀錄

|驗收項目|通過條件|技術證據索引|測試結果|校方驗收|
|---|---|---|---|---|
|AC-001／REQ-001 測試隔離|在開啟連接埠前結束；明示測試模式可取得 v1 警語。|TC-007|缺少或錯誤模式均退出，測試模式取得 200|待簽核|
|AC-002／REQ-002 雙碼與身分|拒絕且不透露錯誤欄位；正確配對及任一正確因子可進入下一步。|TC-008|生日與 LTU 各自成功，混合雙碼被拒|待簽核|
|AC-003／REQ-003 現場確認|拒絕核發重設授權；影像不是 API 輸入。|TC-008|主控台確認生效一次，未確認、過期或自報在場被拒|待簽核|
|AC-004／REQ-004 選擇新密碼|最多只有一次有效更新；生日與 LTU 僅供身份驗證。|TC-009|兩次同時兌換僅一次 204，重播與逾時均被拒，另一帳號未變|待簽核|
|AC-005／REQ-005 失敗與隱私|回傳限流；時窗結束可重試，失敗不改密碼。|TC-010|第九次 429，時窗到期恢復；敏感測資未出現在主程式標準輸出或錯誤輸出|待簽核|
|AC-006／REQ-006 草案與追溯|取得未經授權操作及法律責任草案，正式文字、核准人及驗收維持待定。|TC-005、TC-007、TC-010|取得含待核狀態、未經授權操作與法律責任的草案|待簽核|
|AC-007／REQ-007 響應式測試前端|以可操作的繁體中文介面完成測試流程並處理失敗、限流與資料清除。|TC-011、TC-012、TC-013|流程、介面語意、代理整合已測試；Vue 建置及實際瀏覽器操作待驗|待簽核|

次要覆蓋檢查：TASK-001 至 TASK-013 分別由 TC-001 至 TC-013 對應。TC-013 的實際瀏覽器、讀屏及 320px 版面測試待執行。相機、RFID、正式目錄整合與安全基準符合性尚未驗證。警語正式文字及核准人待校方提供。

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
- TC-013 骨架先執行，4 個案例因缺少表單語意與狀態而失敗（退出碼 1）。渲染函式實作後 4 個案例通過。瀏覽器原生流程、鍵盤焦點、讀屏及響應式版面待驗。
- 前端合併測試 17 個案例、後端 3 組核心行為與 2 個 HTTP 案例均通過，命令退出碼 0。前端 5 個 JavaScript 模組通過 `node --check`。OpenSpec 嚴格驗證退出碼 0。
- 建置命令退出碼 1，主因本機沒有 Vue 3.5.13；離線快取查詢回報 `ENOTCACHED`。TASK-013 維持待驗。
