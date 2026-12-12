# iztro Cloudflare Workers MCP Server (Streamable HTTP)

本資料夾可直接解壓縮至 `iztro` 專案根目錄並覆蓋，即可在 Cloudflare Workers 部署支援 **Streamable HTTP** 的遠端 MCP Server（可直接添加成為 Gemini 連接器）。

## 部署步驟

1. 將此壓縮檔解壓縮至 `iztro` 專案根目錄（會建立 `mcp-server/` 資料夾，不影響原本 `iztro` 套件結構）。
2. 若使用 **Cloudflare Workers Git 自動部署**：
   - 在 Cloudflare 後台 **Settings -> Build -> Build configuration** 將 **Root directory** 設為 `mcp-server`。
   - **Build command** 設為 `npm install && npx wrangler deploy`。
3. 取得 Worker 網址後在結尾加上 `/mcp`（例如 `https://iztro.<你的子網域>.workers.dev/mcp`），貼入 Gemini 自訂連接器（傳輸類型選 **Streamable HTTP**）。

## 內建 MCP Tools
- `iztro_get_astrolabe`: 排出完整本命盤（支援陽曆/農曆、天盤/地盤/人盤、六語系）
- `iztro_get_horoscope`: 查詢指定日期與時辰的大限、小限、流年、流月、流日、流時運限盤
- `iztro_get_decadal_and_yearly_list`: 取得完整十二大限一覽表與指定大限的十年流年明細
