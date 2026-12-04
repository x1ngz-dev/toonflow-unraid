# Toonflow for Unraid

An Unraid-oriented container integration for the official [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app).

The target deployment is **Unraid Docker GUI + a prebuilt Docker Hub image**. Unraid should pull the image; it should not compile Toonflow.

> This is an independent community project, not an official Toonflow release. The image and configuration are under development. Do not treat the image tag as production-ready until the CI build and deployment tests pass.

## Current architecture

- Official Toonflow server source and build process.
- Nginx in the same container/network namespace as Toonflow.
- Nginx HTTPS listener on container port `8443`, proxying to Toonflow on loopback `127.0.0.1:3001`.
- Chromium installed for headless execution and smoke testing.
- Persistent application data and workspace mounts.
- Toonflow application process runs as the non-root `bun` user. The entrypoint only changes ownership of the mounted directory roots; it does not recursively chown user files.
- LAN private-range allowlist in Nginx. Keep the published port private and do not expose it to the public internet.

**Important Browser Runtime distinction:** installing Chromium does not enable Toonflow's server-side Browser Tool. Official server source currently gates browser context on its runtime platform capability. Enabling that capability is a separate next development phase and is intentionally not patched in this phase.

## GitHub development flow

The `unraid-rebuild` branch is the clean development line.

The container CI workflow:
1. Checks out this integration repository.
2. Checks out the official Toonflow source from `HBAI-Ltd/Toonflow-app`.
3. Overlays this repository's Dockerfile, entrypoint, and Nginx configuration.
4. Builds the image from the official source tree.
5. Starts the container and smoke-tests HTTPS, Chromium, and writable persistent data.

The current CI workflow validates the build; it does not publish to Docker Hub yet. Publishing will be enabled after the image cleanup and smoke tests are complete.

## Unraid Docker GUI configuration

Use **Docker → Add Container**. The following values are the intended template for the first published image. The new image is not ready to pull until CI passes and publishing is enabled.

| Setting | Value |
|---|---|
| Name | `Toonflow` |
| Repository | `x1ngz/toonflow-unraid:latest` |
| Network Type | `Bridge` |
| Extra Parameters | `--init` |
| Privileged | Off |
| Restart Policy | Unless stopped |

### Port mapping

| Host Port | Container Port | Protocol |
|---:|---:|---|
| `3003` (or another unused LAN port) | `8443` | TCP |

Do **not** publish the internal Toonflow application port `3001`. Nginx reaches it through loopback inside the container.

### Path mappings

Use your own Unraid share paths. The paths below are examples:

| Name | Host Path example | Container Path | Access |
|---|---|---|---|
| Application data | `/mnt/user/appdata/toonflow/data` | `/app/data` | Read/Write |
| Workspaces | `/mnt/user/AI/Toonflow/workspaces` | `/app/data/workspaces` | Read/Write |
| TLS certificates | `/mnt/user/appdata/toonflow/certs` | `/etc/nginx/certs` | Read/Write |

Keep the Workspaces mapping nested under `/app/data` if you want application data and workspace files stored separately.

### Environment variables

| Key | Value |
|---|---|
| `TOONFLOW_SERVER_PORT` | `3001` |
| `TOONFLOW_TLS_SAN` | `DNS:localhost,IP:127.0.0.1,IP:YOUR_UNRAID_LAN_IP` |

Replace `YOUR_UNRAID_LAN_IP` with the LAN IP used to access Toonflow. Set the SAN value before the first start if the entrypoint is going to generate a self-signed certificate.

If both `tls.crt` and `tls.key` already exist in the mapped certificate directory, the container uses them. If neither exists, it creates a persistent self-signed certificate. A self-signed certificate is encrypted transport but is not automatically trusted by client devices; install/trust your own CA-issued certificate on clients for a clean secure-context experience.

If a certificate was generated with the wrong SAN, replace the certificate/key pair with a correct pair. Changing the environment variable alone does not regenerate an existing certificate.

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
- `compose.unraid.yaml` — image-only deployment reference; Unraid Docker GUI is the preferred deployment path.
- `.github/workflows/container-ci.yml` — build and smoke-test workflow.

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
- Intended Docker Hub repository: https://hub.docker.com/r/x1ngz/toonflow-unraid

This is an independent integration project and is not affiliated with or endorsed by the Toonflow project.
