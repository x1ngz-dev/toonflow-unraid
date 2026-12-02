# Toonflow for Unraid

An Unraid-focused Docker fork of [Toonflow](https://github.com/HBAI-Ltd/Toonflow-app), with compatibility fixes for running the application in an Unraid Docker environment.

**Docker Hub:** [x1ngz/toonflow-unraid](https://hub.docker.com/r/x1ngz/toonflow-unraid)  
**Docker image:** `x1ngz/toonflow-unraid:latest`

This is an independent community fork maintained by **X1NGZ**. It is not an official Toonflow release.

## Important Notice — AI-Assisted Development

This fork was developed with assistance from **OpenAI Codex**. Codex was used to help inspect, modify, troubleshoot, and build the Docker configuration and compatibility patches.

The image has been tested in the maintainer's Unraid environment, but this does not constitute a full security audit or guarantee compatibility with every system.

Please use it with care:

- Review the Docker configuration and source changes before deploying.
- Back up your application data and workspace files before installation or upgrades.
- The Canvas SHA-256 fallback is regression-tested against Node's native crypto implementation in the Docker build workflow.
- AI-assisted code can contain mistakes, bugs, or security weaknesses.
- Test updates in a non-critical environment before relying on them.
- Do not expose the application directly to the public internet without independently evaluating authentication, access controls, and network security.

**Use at your own discretion. You are responsible for evaluating whether this software is suitable for your environment.**

## What This Fork Changes

This fork keeps the upstream Toonflow application source unchanged. The upstream release is checked out and built as-is; Unraid-specific compatibility work is applied to the compiled web assets when the container starts.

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

This fork does not add a blanket trusted-LAN bypass and does not set TOONFLOW_TRUSTED_NETWORKS. Upstream workspace, Origin, authentication, and device-link checks remain intact. Device interconnection is not enabled or relaxed by this fork.

### 5. Upstream updates

The Docker workflow checks out the exact upstream release, copies only the Dockerfile, entrypoint, and runtime compatibility scripts, and builds the image. It does not run a script that edits upstream TypeScript source files. A new upstream bundle that no longer matches the expected runtime patch signatures fails closed and requires review before publishing.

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

### 3. Path mappings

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

### 4. Trusted networks for plugin management (optional)

By default, tool/plugin configuration remains restricted to Toonflow's original local-management check. To allow a private Unraid deployment to manage built-in tool settings from selected LAN or Tailscale clients, add this environment variable in the Unraid Docker template:

| Setting | Value |
|---|---|
| Name | `TOONFLOW_TRUSTED_NETWORKS` |
| Key | `TOONFLOW_TRUSTED_NETWORKS` |
| Example Value | `192.168.1.0/24,100.101.102.103/32` |

The value is a comma-separated list of IPv4 or IPv6 CIDR networks. Replace the example LAN subnet with your actual home subnet. Replace `100.101.102.103/32` with the Tailscale IP address of each device that should be allowed to manage tools. Use `/32` for one IPv4 device; add multiple addresses separated by commas when needed.

For convenience, a broader Tailscale CGNAT range such as `100.64.0.0/10` can be used, but it is much broader than a single tailnet device address. Prefer specific Tailscale device IPs or a narrowly scoped subnet whenever possible.

Leave the variable unset or empty to keep the original local-only behavior. Changes require recreating/restarting the container.

**Security notes**
- This setting grants tool configuration access, including the ability to save API keys. Only list networks/devices you trust.
- The permission check uses the TCP peer address seen by the Toonflow container and does not trust client-supplied forwarding headers. If you put a reverse proxy or another network layer in front of Toonflow, verify which source address reaches the container before relying on this setting.
- Keep Toonflow private. This setting is not a substitute for authentication, firewall rules, Tailscale ACLs, or safe network design, and must not be used to expose the service to the public internet.
- The existing same-origin check and multi-tenant restrictions remain in place. This setting only broadens the trusted source-network check for tool configuration; it does not make arbitrary remote clients trusted.

### 5. Start Toonflow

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
