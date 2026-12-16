# 學生證密碼重設文件

依序閱讀五份文件。

1. [01-requirements.md](01-requirements.md)

2. [02-system-analysis.md](02-system-analysis.md)

3. [03-development-plan.md](03-development-plan.md)

4. [04-test-plan.md](04-test-plan.md)

5. [05-acceptance.md](05-acceptance.md)

[OpenSpec 變更與工項](../openspec/changes/add-test-card-password-reset/tasks.md) 記錄實作狀態。前後端使用合成資料測試。相機測試使用模擬授權結果與合成視訊。校方簽核、安全基準審查及正式整合待辦。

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

前端採 Vue 3.5.13 與 Node.js 內建工具。已提交的 [套件鎖檔](../frontend/package-lock.json) 固定 Vue 與所有間接相依版本。乾淨環境從核定來源的離線快取還原，已有符合版本的本機安裝時可直接建置。

```powershell
npm.cmd --prefix frontend ci --offline --ignore-scripts --no-audit --no-fund
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend start
```

在另一個主控台獨立啟動上述後端，等候 `READY`。開啟本機 `http://127.0.0.1:18742/`，輸入合成內外碼並閱讀草案。啟用相機後 30 秒內拍攝並確認一張畫面。相機權限被拒絕或裝置不可用時，介面會顯示錯誤並停在現場確認步驟。畫面僅存在當前頁面記憶體，拍攝時停止串流，結束或逾時即清除畫面。

填妥一種身分資料後，請本機操作員在後端主控台輸入 `present`。見到 `PRESENCE` 後於 30 秒內送出，再輸入並確認自選測試密碼。兩個 30 秒時限各自計算。結束時在兩個主控台各按 Ctrl+C。

前端測試會啟動並結束獨立的本機程序。先關閉手動啟動的測試站，以釋放 18741 與 18742。

```powershell
$env:CARD_RESET_TEST_EXE = "$env:TEMP\CardReset-b5cbea6f\CardReset.TestHost.exe"
node --test tests/frontend-camera.test.mjs tests/frontend-flow.test.mjs tests/frontend-host.test.mjs tests/frontend-view.test.mjs
```

瀏覽器需支援 JavaScript 模組、Fetch、AbortSignal 及安全來源的相機權限。本次以 Chromium 驗證鍵盤、可及性樹、合成視訊與 320px 模擬視窗。實體相機的權限與硬體行為、獨立讀屏語音及其他瀏覽器留待驗證。
