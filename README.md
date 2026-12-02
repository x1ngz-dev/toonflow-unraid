# Toonflow for Unraid

An Unraid-focused Docker fork of [Toonflow](https://github.com/HBAI-Ltd/Toonflow-app), with compatibility fixes for running the application in an Unraid Docker environment.

**Docker Hub:** [x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)  
**Docker image:** `x1ngz/toonflow-unraid:latest`

This is an independent community fork maintained by **X1NGZ**. It is not an official Toonflow release.

## Important Notice — AI-Assisted Development

This fork was developed with assistance from **OpenAI Codex**. Codex was used to help inspect, modify, troubleshoot, and build the Docker configuration and compatibility patches.

The image has been tested in the maintainer's Unraid environment, but this does not constitute a full security audit or guarantee compatibility with every system.

Please use it with care:

- Review the Docker configuration and runtime compatibility scripts before deploying.
- Back up your application data and workspace files before installation or upgrades.
- Runtime compatibility changes are covered by a dedicated regression-test workflow; check its result before deploying.
- AI-assisted code can contain mistakes, bugs, or security weaknesses.
- Test updates in a non-critical environment before relying on them.
- Do not expose the application directly to the public internet without independently evaluating authentication, access controls, and network security.

**Use at your own discretion. You are responsible for evaluating whether this software is suitable for your environment.**

## What This Fork Changes

The upstream Toonflow repository is not modified. The Docker build checks out a pinned upstream release and applies narrowly scoped, fail-closed compatibility patches to the checked-out source before compiling, plus the browser compatibility patch at container startup. The patches are maintained separately in this fork.

### 1. Bun runtime — bind-mount permissions

Unraid host path mappings replace the ownership of directories created inside the image. The entrypoint starts as root only long enough to create /app/data and /app/data/workspaces when needed and assign ownership of those two mount-point directories to bun:bun. It does not recursively change ownership of workspace contents. Toonflow itself then runs as the non-root bun user.

### 2. Browser compatibility — runtime-only patch

At container startup, scripts/unraid-compat.mjs inspects the compiled frontend under /app/build/web. It applies narrowly scoped replacements to compiled JavaScript call sites for:

- crypto.subtle.digest("SHA-256", ...): use the native API when available, otherwise use a SHA-256 fallback with the same digest output.
- crypto.randomUUID(): use the native API when available, otherwise generate a UUID v4 using the browser's cryptographically secure crypto.getRandomValues().

The runtime script injects unraid-compat-browser.js before the application module scripts. It does not overwrite window.crypto, crypto.subtle, or browser security flags. It checks that the expected call sites exist, marks patched bundles for idempotency, and stops startup if the upstream build structure is not recognized.

### 3. HTTP limitations and HTTPS

A private-LAN HTTP address is not automatically a browser secure context. This runtime patch only addresses the specific SHA-256 and UUID call sites described above. It does not make HTTP equivalent to HTTPS and does not bypass browser permission requirements for camera, microphone, service workers, clipboard access, notifications, or other secure-context APIs.

For the most complete browser feature support, use HTTPS through a trusted reverse proxy such as Nginx Proxy Manager. The Toonflow container can remain on its internal HTTP port.

### 4. Server-side access controls

This fork does not add a blanket trusted-LAN bypass and does not set TOONFLOW_TRUSTED_NETWORKS. Upstream workspace, Origin, authentication, and device-link checks remain intact. The test image routes device-interconnection traffic through a separate LAN-filtered Nginx listener; it does not bypass upstream pairing or device-token authorization.

### 5. Upstream updates

The Docker workflow checks out the exact upstream release and applies the fork's compatibility scripts before building. The device-link source patch verifies expected upstream code anchors and stops the build if the upstream implementation changes. Browser runtime patches likewise validate expected bundle signatures and stop container startup if the compiled frontend no longer matches. Review and test each upstream update before publishing.

## Installation on Unraid

The following settings reflect the Unraid Docker configuration used to test this fork.

### 1. Add the container

In Unraid, open **Docker** and select **Add Container**.

Configure the general settings as follows:

| Setting | Value |
|---|---|
| Name | `Toonflow` |
| Repository | `x1ngz/toonflow-unraid:latest` |
| Network Type | `Bridge` |
| WebUI | `http://[IP]:[PORT:3000]` |
| Extra Parameters | `--init` |
| Post Arguments | Leave blank |
| Privileged | Off |
| Tailscale | Off |

Leave CPU pinning and fixed MAC address at their defaults unless your environment requires otherwise.

### 2. Port mapping

Add one TCP port mapping:

| Setting | Value |
|---|---|
| Host Port | `3000` |
| Container Port | `3000` |
| Protocol | TCP |


### 3. Device interconnection (test image)

The `device-link-test-v1` image adds a separate LAN-only device-interconnection entry point:

| Setting | Value |
|---|---|
| Host Port | `43123` (default) |
| Container Port | `43123` |
| Protocol | TCP |
| Device Link Host / IP | Your Unraid LAN IP, e.g. `192.168.1.102` |
| Device Link Public Port | Must match the Host Port; default `43123` |

The image's Nginx listens on container port `43123` and proxies to Toonflow's device-link listener on loopback port `43124`. The backend listener is not directly exposed on the container network. The Nginx listener applies the same private-network allowlist model as the Web UI entry point.

Set `TOONFLOW_MOBILE_LINK_HOST` to the Unraid IP that other devices should use. Set `TOONFLOW_MOBILE_LINK_PORT` to the external Host Port. If you change the Host Port in Unraid, update the public-port variable to the same value. The pairing QR code and manual connection address use these settings. If the host variable is blank, Toonflow falls back to its network-interface discovery.

This is a test-only feature. It does not update `latest` or stable version tags. Test pairing, device access, file/workspace operations, and revocation from a second device before relying on it. Do not forward port `43123` from your router to the public internet. The Nginx allowlist is network filtering, not per-user authentication; Toonflow's pairing token checks remain responsible for device authorization.

### 4. Path mappings

Add the following two **Read/Write** path mappings.

**Application data**

| Setting | Value |
|---|---|
| Name | `appdata` |
| Host Path | `/mnt/cache/appdata/Toonflow-app/data` |
| Container Path | `/app/data` |
| Access | Read/Write |

**Workspaces**

| Setting | Value |
|---|---|
| Name | `Workspaces` |
| Host Path | `/mnt/cache/AI/Toonflow/workspaces` |
| Container Path | `/app/data/workspaces` |
| Access | Read/Write |

These mappings keep application data and workspace files outside the container so they persist when the container is recreated.

**Important:** The Workspaces mapping is nested under the `/app/data` container path. Keep both mappings as shown if you want to use the same directory layout.

### 5. Network access and security

No trusted-network bypass is enabled by this fork. Do not add `TOONFLOW_TRUSTED_NETWORKS` to the container. Upstream Origin, workspace, authentication, and device-link checks remain unchanged. Device interconnection is optional; only publish its separate TCP port when you intend to use it.

For browser features that require a secure context, use HTTPS through a trusted reverse proxy. The runtime compatibility patch does not turn a private HTTP address into HTTPS.

### 6. Start Toonflow

Click **Apply** and wait for the image to download and the container to start.

Open the WebUI at:

```text
http://YOUR-UNRAID-IP:3000
```

Replace `YOUR-UNRAID-IP` with the local IP address of your Unraid server.

---

## Updating

The recommended image is:

```text
x1ngz/toonflow-unraid:latest
```

This fork is intended to track upstream Toonflow changes while reapplying the Unraid compatibility fixes during the image build. Upstream changes can introduce regressions or require updates to the patches.

Before updating:

1. Back up `/mnt/cache/appdata/Toonflow-app/data`.
2. Back up `/mnt/cache/AI/Toonflow/workspaces`.
3. Pull the updated image in Unraid.
4. Check the container logs and verify that the WebUI and existing projects work as expected.

Do not assume that every upstream update is automatically compatible.

## Credits

- **Original project:** [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app)
- **Docker Hub image:** [x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)
- **Unraid integration and compatibility modifications:** X1NGZ
- **AI development assistance:** OpenAI Codex

This is an independent fork and is not affiliated with, endorsed by, or officially maintained by the Toonflow project. Original trademarks, copyrights, and third-party components remain the property of their respective owners.
