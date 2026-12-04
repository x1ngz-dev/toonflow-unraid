# Toonflow for Unraid

An Unraid-oriented container integration for the official [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app).

The target deployment is **Unraid Docker Compose Manager + a prebuilt Docker Hub image**. Unraid should pull the image; it should not compile Toonflow.

> This is an independent community project, not an official Toonflow release. Validate the image on your Unraid host before relying on it for important work.

## Current architecture

- Official Toonflow server source and build process.
- Nginx in the same container/network namespace as Toonflow.
- Nginx HTTPS listener on container port `8443`, proxying to Toonflow on loopback `127.0.0.1:3001`.
- Chromium installed for headless execution and smoke testing.
- Persistent application data and workspace mounts.
- Toonflow application process runs as the non-root `bun` user. The entrypoint only changes ownership of the mounted directory roots; it does not recursively chown user files.
- LAN private-range allowlist in Nginx. Keep the published port private and do not expose it to the public internet.

**Important Browser Runtime distinction:** installing Chromium does not enable Toonflow's server-side Browser Tool. Official server source currently gates browser context on its runtime platform capability. Enabling that capability is a separate next development phase and is intentionally not patched in this phase.

## GitHub development and publishing flow

The `unraid-rebuild` branch is the development line.

The container CI workflow:
1. Checks out this integration repository.
2. Checks out the official Toonflow source from `HBAI-Ltd/Toonflow-app`.
3. Overlays this repository's Dockerfile, entrypoint, and Nginx configuration.
4. Builds the image from the official source tree.
5. Starts the container and smoke-tests HTTPS, Chromium, and writable persistent data.
6. Publishes the exact tested image to Docker Hub as `latest` and a short commit-SHA tag after successful tests on `unraid-rebuild`.

Pull requests do not publish images.

## Unraid Compose Manager deployment

Use the image-only `compose.unraid.yaml`. The Compose file deliberately has **no `restart` policy**; manage automatic startup from Unraid's Docker settings. This also prevents Docker from repeatedly restarting a failing container while you are diagnosing it.

Compose variable defaults are provided for the host port and all host paths. Set overrides in the project's `.env` file (or the Compose Manager environment/variable editor if available in your installation). A supplied value overrides the default; if omitted, the default shown below is used.

| Variable | Default | Purpose |
|---|---|---|
| `TOONFLOW_HOST_PORT` | `3000` | Unraid host TCP port; container port remains `8443` |
| `TOONFLOW_DATA_PATH` | `/mnt/user/appdata/toonflow/data` | Persistent app data |
| `TOONFLOW_WORKSPACE_PATH` | `/mnt/user/AI/Toonflow/workspaces` | Workspace files |
| `TOONFLOW_CERT_PATH` | `/mnt/user/appdata/toonflow/certs` | TLS certificate and key |
| `TOONFLOW_TLS_SAN` | `DNS:localhost,IP:127.0.0.1` | Certificate SAN; add the LAN IP/DNS name used by clients |

Example `.env`:

```dotenv
TOONFLOW_HOST_PORT=3000
TOONFLOW_DATA_PATH=/mnt/user/appdata/toonflow/data
TOONFLOW_WORKSPACE_PATH=/mnt/user/AI/Toonflow/workspaces
TOONFLOW_CERT_PATH=/mnt/user/appdata/toonflow/certs
TOONFLOW_TLS_SAN=DNS:localhost,IP:127.0.0.1,IP:YOUR_UNRAID_LAN_IP
```

Replace `YOUR_UNRAID_LAN_IP` with the actual LAN IP before first start. The SAN must match the URL used by client devices. The defaults for the port and paths can be changed independently.

### Port mapping

The Compose mapping is `${TOONFLOW_HOST_PORT:-3000}:8443` (TCP). Do not publish internal Toonflow port `3001`; Nginx reaches it through loopback inside the container.

### Path mappings

| Variable | Container path | Access |
|---|---|---|
| `TOONFLOW_DATA_PATH` | `/app/data` | Read/Write |
| `TOONFLOW_WORKSPACE_PATH` | `/app/data/workspaces` | Read/Write |
| `TOONFLOW_CERT_PATH` | `/etc/nginx/certs` | Read/Write |

The workspace mount is nested under `/app/data` so application data and workspace files can be stored separately.

If both `tls.crt` and `tls.key` already exist in the mapped certificate directory, the container uses them. If neither exists, it creates a persistent self-signed certificate. A self-signed certificate encrypts transport but is not automatically trusted by client devices; install/trust your own CA-issued certificate on clients for a clean secure-context experience.

If a certificate was generated with the wrong SAN, replace the certificate/key pair with a correct pair. Changing `TOONFLOW_TLS_SAN` alone does not regenerate an existing certificate.

## Security notes

- Nginx allows private IPv4/IPv6 ranges and denies other source addresses. This is an additional filter, not a substitute for Unraid firewall policy.
- Do not publish the HTTPS port through a public reverse proxy or expose it to the internet.
- Do not forward or trust client-supplied `X-Forwarded-For`, `X-Real-IP`, or `X-Toonflow-Local-Client` assertions.
- Nginx rewrites the upstream Host/Origin/Referer to the loopback HTTP origin so the upstream request is seen as a same-origin loopback request. The browser-facing connection remains HTTPS.
- The container is not privileged and does not require GPU passthrough for Chromium headless smoke tests.

## Development files

- `Dockerfile` — container image definition, based on the official Toonflow Dockerfile.
- `docker-entrypoint.sh` — TLS certificate initialization, app startup, and Nginx supervision.
- `docker/nginx.conf` — LAN-only HTTPS reverse proxy to loopback.
- `compose.yaml` — local build/test Compose definition.
- `compose.unraid.yaml` — image-only deployment definition for Unraid Compose Manager.
- `.env.example` — default values and editable host settings for Compose interpolation.
- `.github/workflows/container-ci.yml` — build, smoke-test, and Docker Hub publishing workflow.

## Next development phase: Browser Runtime

Investigate the official runtime gate separately:
- `browserSupported` and `runtimeHost` behavior.
- Browser context creation and browser API routes.
- Chromium executable discovery and Puppeteer launch configuration.
- Minimal opt-in patch, security boundary, and regression tests.

Do not infer Browser Tool support from Chromium being installed or from Nginx/HTTPS working.

## Upstream

- Official project: https://github.com/HBAI-Ltd/Toonflow-app
- This integration repository: https://github.com/x1ngz-dev/toonflow-unraid
- Docker Hub repository: https://hub.docker.com/r/x1ngz/toonflow-unraid

This is an independent integration project and is not affiliated with or endorsed by the Toonflow project.
