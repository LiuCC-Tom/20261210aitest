# 學生證密碼重設文件

依序閱讀五份文件。

1. [01-requirements.md](01-requirements.md)

2. [02-system-analysis.md](02-system-analysis.md)

3. [03-development-plan.md](03-development-plan.md)

4. [04-test-plan.md](04-test-plan.md)

5. [05-acceptance.md](05-acceptance.md)

[OpenSpec 變更與工項](../openspec/changes/add-test-card-password-reset/tasks.md) 記錄實作狀態。後端、前端流程與本機代理已用合成資料測試。前端建置及實際瀏覽器驗證待備妥離線 Vue 套件。校方簽核、安全基準審查及正式整合待辦。

## 在本機重現

在此工作區的 PowerShell 執行下列命令。測試使用已安裝的 .NET Framework 4.8.1、Node.js 及本機連接埠 18741。編譯輸出位於指定的暫存目錄。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\backend\build.ps1 -OutputDirectory "$env:TEMP\CardReset-b5cbea6f" -Test
```

若要手動操作測試 API，完成上述命令後執行下列命令。依 02 契約呼叫 API，驗證前在主控台輸入 `present`，完成後以 Ctrl+C 結束程序。

```powershell
& "$env:TEMP\CardReset-b5cbea6f\CardReset.TestHost.exe" --test-kiosk
```

第一筆合成學生資料的兩碼為 `TEST-A1`、`TEST-B1`；生日為 `2000-01-01`，LTU 為 `TEST-LTU1`。只以合成資料進行操作。

## 本機前端

前端採固定版本 Vue 3.5.13 與 Node.js 內建工具；建置只複製靜態資產和本機 Vue 瀏覽器執行階段。套件須由核准的離線來源備妥。若離線快取已有套件及相依項，可執行下列命令。

```powershell
npm.cmd --prefix frontend install --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend start
```

在另一個主控台獨立啟動上述後端，等候 `READY`。開啟本機 `http://127.0.0.1:18742/`。以合成資料輸入內外碼並閱讀草案；填妥一種身分資料後，請本機操作員在後端主控台輸入 `present`。見到 `PRESENCE` 後於 30 秒內送出，再輸入並確認自選測試密碼。結束時在兩個主控台各按 Ctrl+C。

前端測試會啟動並結束獨立的本機程序。先關閉手動啟動的測試站，以釋放 18741 與 18742。

```powershell
$env:CARD_RESET_TEST_EXE = "$env:TEMP\CardReset-b5cbea6f\CardReset.TestHost.exe"
node --test tests/frontend-flow.test.mjs tests/frontend-host.test.mjs tests/frontend-view.test.mjs
```

瀏覽器需支援 JavaScript 模組、Fetch 和 AbortSignal。實際鍵盤與讀屏、日期輸入在不同瀏覽器的呈現及手機版面仍待驗證。本機操作使用手動輸入與伺服端的測試確認。
