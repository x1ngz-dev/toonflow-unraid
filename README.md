# Toonflow Docker 部署整合

本專案以官方 [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) 為唯一應用程式來源，提供可透過 Docker Compose 部署的容器映像與整合設定。

這不是 Toonflow 官方發行版，也不修改官方應用程式功能。專案重點是容器建置、資料持久化，以及供區域網路使用的 HTTPS 入口。

## 適用環境

只要平台支援 Docker Engine 與 Docker Compose，原則上即可使用本專案，例如：

- NAS：Unraid、TrueNAS SCALE、Synology DSM、QNAP、OpenMediaVault
- Linux 主機：Debian、Ubuntu、Fedora 等
- 其他提供 Docker Compose 執行環境的伺服器或家用主機

以上是依 Docker／Compose 相容性列出的適用環境，並不代表每個平台都已完成實機測試。各平台的資料夾路徑、權限設定與 Compose 管理介面可能不同，請依實際環境調整。

## 官方版本更新

- 以官方 GitHub **Latest Release** 為版本來源，不追蹤官方 `master` 開發分支。
- GitHub Actions 每 6 小時檢查一次官方最新 Release。
- 發現新 Release 後，使用該 Release tag 取得官方 Source，再套用本專案的 Dockerfile、EntryPoint 與 Nginx 設定。
- 建置及基本啟動測試成功後，才推送 Docker Hub。
- Docker Hub 更新 `latest` 與官方版本標籤（例如 `v2.0.12`）。
- 同一官方版本不會在每次排程重複建置；需要重建時，可在 GitHub Actions 手動執行並啟用 Force rebuild。

## 部署架構

- 使用官方 Toonflow Server，保留官方建置流程與應用程式 Source。
- Nginx 與 Toonflow 位於同一容器，提供 HTTPS 入口（容器 TCP `8443`），反向代理至容器內的 Toonflow Server（`127.0.0.1:3001`）。
- 可掛載自己的 TLS 憑證；若憑證目錄沒有憑證，EntryPoint 會建立持久化的自簽憑證。
- Toonflow 以非 root 的 `bun` 使用者執行。
- 應用程式資料、Workspace 與憑證分開掛載，方便備份及遷移。
- Nginx 預設僅允許私有網段來源，服務設計為 LAN 使用，請勿直接公開到網際網路。

**功能界線：**本專案只處理容器、持久化與 LAN HTTPS 部署；應用程式功能以官方 Toonflow 版本實際提供者為準，不修改官方 Source 來開啟尚未支援的功能。

## Docker Compose 部署

使用專案根目錄的 `compose.yaml`。設定刻意不指定 Docker restart policy，讓使用者依照所在平台的服務管理方式決定自動啟動與重啟策略。

執行：`docker compose up -d`

可透過專案根目錄的 `.env` 檔案，或部署平台提供的環境變數欄位調整設定：

| 變數 | 預設值 | 用途 |
|---|---|---|
| `TOONFLOW_HOST_PORT` | `3000` | Host 對外 HTTPS TCP Port，容器內固定為 `8443` |
| `TOONFLOW_DATA_PATH` | `./data` | Toonflow 持久化資料 |
| `TOONFLOW_WORKSPACE_PATH` | `./workspaces` | 專案工作區 |
| `TOONFLOW_CERT_PATH` | `./certs` | TLS 憑證與私鑰 |
| `TOONFLOW_TLS_SAN` | `DNS:localhost,IP:127.0.0.1` | 新憑證的 SAN，需包含用戶端實際使用的 LAN IP 或 DNS |

範例 `.env`：

```dotenv
TOONFLOW_HOST_PORT=3000
TOONFLOW_DATA_PATH=./data
TOONFLOW_WORKSPACE_PATH=./workspaces
TOONFLOW_CERT_PATH=./certs
TOONFLOW_TLS_SAN=DNS:localhost,IP:127.0.0.1,IP:YOUR_SERVER_LAN_IP
```

首次啟動前，請將 `YOUR_SERVER_LAN_IP` 換成實際主機的 LAN IP，或加入實際使用的 DNS 名稱。憑證 SAN 必須符合瀏覽器使用的連線網址。若既有憑證已存在，單純修改 SAN 不會自動重新簽發；需自行替換憑證與私鑰。

### Port 與 Volume

- Host TCP `3000`（可調整）映射至容器 TCP `8443`。
- 不要將內部 Toonflow Port `3001` 映射到 Host。
- Workspace 掛載在容器路徑 `/app/data/workspaces`，可與其他資料分開管理。
- 憑證目錄需同時包含 `tls.crt` 與 `tls.key`；若兩者都不存在，容器會產生自簽憑證。
- 自簽憑證只提供傳輸加密，不會自動被用戶端信任。若要避免瀏覽器憑證警告，請在用戶端信任對應 CA，或掛載受信任的憑證。

## 安全與限制

- Nginx 預設允許私有 IPv4／IPv6 網段，其他來源拒絕；這是額外的來源限制，不取代主機或路由器防火牆。
- 僅供 LAN 使用，不要透過公開反向代理或路由器 Port Forwarding 對外開放。
- 不信任用戶端自行提供的轉送或本機用戶端識別標頭。
- 本專案不提供 GPU 推論服務；硬體加速需求依官方應用程式功能而定。

## 專案檔案

- `Dockerfile`：容器建置定義。
- `docker-entrypoint.sh`：憑證初始化與服務啟動。
- `docker/nginx.conf`：LAN HTTPS 反向代理設定。
- `compose.yaml`：Docker Compose 部署設定。
- `.env.example`：連接埠、資料路徑與憑證 SAN 範例。
- `.github/workflows/upstream-release.yml`：定期追蹤官方 Release、建置測試並發布 Docker Hub。

## 相關連結

- 官方專案：[HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app)
- 官方 Releases：[Toonflow Releases](https://github.com/HBAI-Ltd/Toonflow-app/releases)
- 部署整合專案：[GitHub Repository](https://github.com/x1ngz-dev/toonflow-unraid)
- Docker Hub：[x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)

本專案為獨立社群整合，與 Toonflow 官方團隊無隸屬或背書關係。
