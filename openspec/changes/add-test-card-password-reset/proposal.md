# Proposal

## Why

先讓校方以合成資料檢查學生持卡自助重設的身分與操作順序，再決定設備及目錄整合。

## What Changes

建立本機測試用 v1 API、合成學生資料、測試現場確認、一次性授權、限流及五階段文件，提供具本機相機預覽與暫存畫面確認的繁體中文自助重設介面，並以固定套件鎖檔重現建置。

## Capabilities

### New Capabilities

- `student-card-reset` 支援學生雙碼與身分驗證後選擇新密碼。

### Modified Capabilities

無。

## Impact

涵蓋 docs、backend、frontend、tests 及本變更。正式 AD、資料庫、RFID 與部署均留待後續。
