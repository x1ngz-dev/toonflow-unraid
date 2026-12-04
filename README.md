# Toonflow for Unraid

以官方 [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) 為唯一應用程式來源，提供 Unraid Docker Compose Manager 使用的部署整合。

這不是 Toonflow 官方發行版，也不修改 Toonflow 的應用程式功能。目標是讓 Unraid 使用 Docker Hub 預先建置的映像檔，不在 NAS 上編譯。

## 更新策略

- 以官方 GitHub **Latest Release** 為版本來源，不追蹤官方 `master` 開發分支。
- GitHub Actions 每 6 小時檢查一次官方最新 Release。
- 發現新 Release 後，使用該 Release 的 tag 取得完整官方 Source，再套用本專案的 Dockerfile、EntryPoint 與 Nginx 設定。
- 建置與基本啟動測試成功後，才推送 Docker Hub。
- Docker Hub 更新兩個標籤：`latest` 與官方版本標籤（例如 `v2.0.12`）。
- 同一官方版本不會在每次排程重複建置；需要重建時可在 GitHub Actions 手動執行並啟用 Force rebuild。
- Unraid 只需拉取 `x1ngz/toonflow-unraid:latest`；若要固定版本，可使用對應的官方版本 tag。

目前查到的官方最新 Release：[`v2.0.12`](https://github.com/HBAI-Ltd/Toonflow-app/releases/tag/v2.0.12)（2026-11-27）。後續以官方 Latest Release 為準。

## 部署架構

- 官方 Toonflow Server，保留官方建置流程與應用程式 Source。
- Nginx 與 Toonflow 位於同一容器，提供 HTTPS 入口（容器 TCP `8443`），反向代理至容器內的 Toonflow Server（`127.0.0.1:3001`）。
- TLS 憑證可掛載自有憑證；若憑證目錄沒有憑證，EntryPoint 會建立持久化的自簽憑證。
- Toonflow 以非 root 的 `bun` 使用者執行。
- Appdata、Workspace、憑證分開掛載至 Unraid Host。
- Nginx 僅允許私有網段來源；請勿將服務公開到網際網路。

**功能界線：**本專案只處理容器、持久化與 LAN HTTPS 部署，不修改官方應用程式 Source 來開啟尚未支援的功能。官方 Server Runtime 目前會限制 Browser Tool；安裝 Chromium 或設定 HTTPS 都不代表 Browser Runtime 已啟用。因此映像不額外安裝 Chromium，也不宣稱支援官方 Server Runtime 尚未提供的 Browser Tool。MCP、裝置互聯等功能仍以官方程式實際支援及各自的網路設定為準。

## Unraid Docker Compose Manager

使用 `compose.unraid.yaml`。此檔案刻意不設定 Docker restart policy，由 Unraid 自己管理容器開機自動啟動，避免服務出錯時無限重啟妨礙除錯。

Compose 可透過專案 `.env` 檔案或 Compose Manager 提供的變數欄位覆寫以下預設值：

| 變數 | 預設值 | 用途 |
|---|---|---|
| `TOONFLOW_HOST_PORT` | `3000` | Unraid Host 對外 TCP Port，容器內固定為 `8443` |
| `TOONFLOW_DATA_PATH` | `/mnt/user/appdata/toonflow/data` | Toonflow 持久化資料 |
| `TOONFLOW_WORKSPACE_PATH` | `/mnt/user/AI/Toonflow/workspaces` | 專案工作區 |
| `TOONFLOW_CERT_PATH` | `/mnt/user/appdata/toonflow/certs` | TLS 憑證與私鑰 |
| `TOONFLOW_TLS_SAN` | `DNS:localhost,IP:127.0.0.1` | 新憑證的 SAN；需加入用戶端實際使用的 LAN IP 或 DNS |

範例 `.env`：

```dotenv
TOONFLOW_HOST_PORT=3000
TOONFLOW_DATA_PATH=/mnt/user/appdata/toonflow/data
TOONFLOW_WORKSPACE_PATH=/mnt/user/AI/Toonflow/workspaces
TOONFLOW_CERT_PATH=/mnt/user/appdata/toonflow/certs
TOONFLOW_TLS_SAN=DNS:localhost,IP:127.0.0.1,IP:YOUR_UNRAID_LAN_IP
```

首次啟動前，請將 `YOUR_UNRAID_LAN_IP` 換成實際 Unraid LAN IP。憑證 SAN 必須符合瀏覽器使用的連線網址。若既有憑證已經存在，單純修改 SAN 不會自動重新簽發；需自行替換憑證與私鑰。

### Port 與 Volume

- Host TCP `3000`（可調整）映射至容器 TCP `8443`。
- 不要將內部 Toonflow Port `3001` 映射到 Host。
- Workspace 掛載在 `/app/data/workspaces`，可與其他 Appdata 分開管理。
- 憑證目錄需同時包含 `tls.crt` 與 `tls.key`；若兩者都不存在，容器會產生自簽憑證。

自簽憑證只提供傳輸加密，不會自動被用戶端信任。若要避免瀏覽器憑證警告，請在用戶端信任對應 CA，或掛載受信任的憑證。

## 安全與限制

- Nginx 允許私有 IPv4/IPv6 網段，其他來源拒絕；這是額外的來源限制，不取代 Unraid 防火牆。
- 僅供 LAN 使用，不要透過公開反向代理或路由器 Port Forwarding 對外開放。
- 不信任用戶端自行提供的 `X-Forwarded-For`、`X-Real-IP` 或 `X-Toonflow-Local-Client`。
- 不需要 GPU passthrough；本專案不提供 GPU 推論服務。
- 官方未支援的功能不會透過修改應用程式 Source 強行開啟。

## 專案檔案

- `Dockerfile`：以官方 Dockerfile 為基礎的容器部署定義。
- `docker-entrypoint.sh`：憑證初始化、啟動 Toonflow 與監督 Nginx。
- `docker/nginx.conf`：LAN HTTPS 反向代理。
- `compose.unraid.yaml`：Unraid Compose Manager 使用的 Image-only 部署檔。
- `.env.example`：Host Port、路徑與憑證 SAN 預設值範例。
- `.github/workflows/upstream-release.yml`：定期追蹤官方 Release、建置測試並發布 Docker Hub。

## 相關連結

- 官方專案：[HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app)
- 官方 Releases：[Toonflow Releases](https://github.com/HBAI-Ltd/Toonflow-app/releases)
- 本整合專案：[x1ngz-dev/toonflow-unraid](https://github.com/x1ngz-dev/toonflow-unraid)
- Docker Hub：[x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)

本專案為獨立社群整合，與 Toonflow 官方團隊無隸屬或背書關係。
