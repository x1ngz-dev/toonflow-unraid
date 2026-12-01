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
- AI-assisted code can contain mistakes, bugs, or security weaknesses.
- Test updates in a non-critical environment before relying on them.
- Do not expose the application directly to the public internet without independently evaluating authentication, access controls, and network security.

**Use at your own discretion. You are responsible for evaluating whether this software is suitable for your environment.**

## What This Fork Changes

This fork follows the upstream Toonflow application and applies two compatibility fixes intended for Unraid deployments.

### 1. Bun runtime — data directory permissions

**Problem**

The application could encounter file permission errors when Bun attempted to write application settings or temporary files under the mounted `/app/data` directory. An example error is:

```text
EACCES: Permission denied
```

**Fix**

The customized container startup process corrects ownership of the required application data directories before starting the application as the non-root `bun` user.

This is intended to allow Toonflow to write to Unraid host-mounted directories without running the application itself as root.

### 2. Local network access over HTTP — browser compatibility

**Problem**

When Toonflow is opened through an Unraid server's local IP address over HTTP, the browser may not expose all Web Crypto APIs available in a secure context. In particular, the application may fail when calling `crypto.randomUUID()`.

**Fix**

A frontend compatibility patch provides a `crypto.randomUUID()` fallback based on `crypto.getRandomValues()`, addressing this specific issue when accessing Toonflow over a local HTTP connection.

This patch does not provide HTTPS or replace proper network security. It is intended for trusted local network access.

---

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

### 4. Start Toonflow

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
