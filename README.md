# Toonflow Docker Deployment

以官方 [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) 為唯一應用程式來源，提供可透過 Docker Compose 部署的容器整合。

本專案著重於容器建置、資料持久化與 LAN HTTPS 入口。應用程式功能及其支援範圍均以官方 Toonflow 版本為準。

## 適用環境

適用於支援 Docker Compose 與 Bind Mount 的 NAS 或 Linux 主機，例如：

- Unraid
- OpenMediaVault
- TrueNAS SCALE
- Synology Container Manager
- QNAP Container Station
- 一般 Linux Docker 主機

各平台的 Compose 操作介面與路徑管理方式不同，請依平台調整主機端資料路徑。

## 更新策略

- 以官方 GitHub **Latest Release** 為版本來源，不追蹤官方 `master` 開發分支。
- GitHub Actions 每 6 小時檢查一次官方最新 Release。
- 發現新 Release 後，使用該 Release 的 tag 取得完整官方 Source，再套用本專案的 Dockerfile、EntryPoint 與 Nginx 設定。
- 建置與基本啟動測試成功後，才推送 Docker Hub。
- Docker Hub 更新兩個標籤：`latest` 與官方版本標籤（例如 `v2.0.12`）。
- 同一官方版本不會在每次排程重複建置；需要重建時可在 GitHub Actions 手動執行並啟用 Force rebuild。
- 部署時可使用 `x1ngz/toonflow-unraid:latest`；若要固定版本，可使用對應的官方版本 tag。

目前查到的官方最新 Release：[`v2.0.12`](https://github.com/HBAI-Ltd/Toonflow-app/releases/tag/v2.0.12)（2026-11-27）。後續以官方 Latest Release 為準。

## 部署架構

- 使用官方 Toonflow Server，保留官方建置流程與應用程式 Source。
- Nginx 與 Toonflow 位於同一容器，提供 HTTPS 入口（容器 TCP `8443`），反向代理至容器內的 Toonflow Server（`127.0.0.1:3001`）。
- TLS 憑證可掛載自有憑證；若憑證目錄沒有憑證，EntryPoint 會建立持久化的自簽憑證。
- Toonflow 以非 root 的 `bun` 使用者執行。
- App data、Workspace、憑證分開掛載，方便備份與管理。
- HTTPS 入口僅允許私有網段來源，建議維持 LAN 使用，不要直接公開到網際網路。

## Docker Compose 部署

使用專案根目錄的 `compose.yaml`。此設定不指定 Docker restart policy，容器啟動與自動重啟策略可交由 NAS 或 Docker 管理介面控制。

先複製環境變數範例：

```bash
cp .env.example .env
```

再依主機環境調整 `.env` 中的資料路徑與 TLS SAN。預設使用 Compose 專案目錄下的相對路徑：

| 變數 | 預設值 | 用途 |
|---|---|---|
| `TOONFLOW_HOST_PORT` | `3000` | 主機對外 HTTPS TCP Port，容器內固定為 `8443` |
| `TOONFLOW_DATA_PATH` | `./data` | Toonflow 持久化資料 |
| `TOONFLOW_WORKSPACE_PATH` | `./workspaces` | 專案工作區 |
| `TOONFLOW_CERT_PATH` | `./certs` | TLS 憑證與私鑰 |
| `TOONFLOW_TLS_SAN` | `DNS:localhost,IP:127.0.0.1` | 新憑證的 SAN；需加入用戶端實際使用的 LAN IP 或 DNS |

範例 `.env`：

```dotenv
TOONFLOW_HOST_PORT=3000
TOONFLOW_DATA_PATH=./data
TOONFLOW_WORKSPACE_PATH=./workspaces
TOONFLOW_CERT_PATH=./certs
TOONFLOW_TLS_SAN=DNS:localhost,IP:127.0.0.1,IP:192.168.1.10
```

請將範例中的 IP 或 DNS 名稱換成用戶端實際使用的連線位址。憑證 SAN 必須符合瀏覽器使用的網址。若既有憑證已經存在，單純修改 SAN 不會自動重新簽發；需自行替換憑證與私鑰。

啟動：

```bash
docker compose up -d
```

### Port 與 Volume

- Host TCP `3000`（可調整）映射至容器 TCP `8443`。
- Toonflow 內部 Port `3001` 不需映射到 Host。
- Workspace 掛載在 `/app/data/workspaces`，可與其他持久化資料分開管理。
- 憑證目錄需同時包含 `tls.crt` 與 `tls.key`；若兩者都不存在，容器會產生自簽憑證。

自簽憑證只提供傳輸加密，不會自動被用戶端信任。若要避免瀏覽器憑證警告，請在用戶端信任對應 CA，或掛載受信任的憑證。

## 專案檔案

- `Dockerfile`：容器建置定義。
- `docker-entrypoint.sh`：憑證初始化與容器啟動流程。
- `docker/nginx.conf`：LAN HTTPS 反向代理。
- `compose.yaml`：Docker Compose 部署設定。
- `.env.example`：主機 Port、資料路徑與憑證 SAN 範例。
- `.github/workflows/upstream-release.yml`：定期追蹤官方 Release、建置測試並發布 Docker Hub。

## 相關連結

- 官方專案：[HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app)
- 官方 Releases：[Toonflow Releases](https://github.com/HBAI-Ltd/Toonflow-app/releases)
- 本整合專案：[x1ngz-dev/toonflow-unraid](https://github.com/x1ngz-dev/toonflow-unraid)
- Docker Hub：[x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)

本專案為獨立社群整合，與 Toonflow 官方團隊無隸屬或背書關係。
