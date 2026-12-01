import type { Request } from "express";
import { lstat, mkdir, realpath, stat } from "@toonflow/file";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import conf from "@/utils/conf";
import { getMobileLinkConfig, isMobileLinkRequest } from "@/utils/mobileLink";
import { getRuntimePlatform } from "@/lib/platform";

export function isLocalHostRequest(req: Request) {
  if (isMobileLinkRequest(req) || req.res?.locals.multiTenantWeb || req.res?.locals.multiTenantUser?.role === "user") return false;
  if (conf.get("settings", {}).multiTenantEnabled === true && req.res?.locals.multiTenantUser?.role !== "admin") return false;
  const localAddress = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") && req.get("x-toonflow-local-client") !== "0";
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname);
  return localAddress && localHost;
}

export async function getWorkspaceRoot(req: Request) {
  const user = req.res?.locals.multiTenantUser;
  if (req.res?.locals.multiTenantWeb && !user) throw Object.assign(new Error("请先登录 Toonflow"), { status: 401 });
  if (user?.role === "user" && !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id)) {
    throw Object.assign(new Error("账号工作区身份无效"), { status: 403 });
  }
  let root = await realpath(dirname(conf.path));
  const parts = user?.role === "user" ? ["multiTenant", "workspaces", user.id] : ["workspaces"];
  for (const part of parts) {
    const path = resolve(root, part);
    try { await mkdir(path, { mode: 0o700 }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) throw Object.assign(new Error("工作区目录必须是普通目录"), { status: 403 });
    const actual = await realpath(path);
    const offset = relative(root, actual);
    if (offset === ".." || offset.startsWith(`..${sep}`) || isAbsolute(offset)) {
      throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
    }
    root = actual;
  }
  return root;
}

function parseIpAddress(input: string): { version: 4 | 6; value: bigint; bits: 32 | 128 } | null {
  let address = input.trim().toLowerCase();
  if (!address) return null;
  if (address.startsWith("::ffff:")) address = address.slice(7);

  const ipv4Parts = address.split(".");
  if (ipv4Parts.length === 4 && ipv4Parts.every(part => /^\\d{1,3}$/.test(part) && Number(part) <= 255)) {
    const value = ipv4Parts.reduce((result, part) => (result << 8n) | BigInt(Number(part)), 0n);
    return { version: 4, value, bits: 32 };
  }

  if (!address.includes(":")) return null;
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const parseGroups = (part: string) => part ? part.split(":").flatMap(group => {
    if (group.includes(".")) {
      const parsed = parseIpAddress(group);
      if (!parsed || parsed.version !== 4) return [];
      return [Number((parsed.value >> 16n) & 0xffffn).toString(16), Number(parsed.value & 0xffffn).toString(16)];
    }
    return /^[0-9a-f]{1,4}$/.test(group) ? [group] : [];
  }) : [];
  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (halves.length === 2 && missing < 1) return null;
  const groups = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const value = groups.reduce((result, group) => (result << 16n) | BigInt(parseInt(group, 16)), 0n);
  return { version: 6, value, bits: 128 };
}

function isIpInCidr(address: string, cidr: string): boolean {
  const [networkAddress, prefixText, ...extra] = cidr.trim().split("/");
  if (!networkAddress || extra.length) return false;
  const addressIp = parseIpAddress(address);
  const networkIp = parseIpAddress(networkAddress);
  if (!addressIp || !networkIp || addressIp.version !== networkIp.version) return false;
  const prefix = prefixText === undefined ? networkIp.bits : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > networkIp.bits) return false;
  const shift = BigInt(networkIp.bits - prefix);
  return (addressIp.value >> shift) === (networkIp.value >> shift);
}

function isTrustedNetworkRequest(req: Request): boolean {
  if (isMobileLinkRequest(req) || req.res?.locals.multiTenantWeb || req.res?.locals.multiTenantUser?.role === "user") return false;
  if (conf.get("settings", {}).multiTenantEnabled === true && req.res?.locals.multiTenantUser?.role !== "admin") return false;
  const trustedNetworks = process.env.TOONFLOW_TRUSTED_NETWORKS
    ?.split(",")
    .map(network => network.trim())
    .filter(Boolean) ?? [];
  const remoteAddress = req.socket.remoteAddress ?? "";
  return trustedNetworks.some(network => isIpInCidr(remoteAddress, network));
}

export function isLocalWorkspaceRequest(req: Request) {
  const origin = req.get("origin");
  const localOrigin = `${req.protocol}://${req.get("host")}`;
  const sameOrigin = origin === undefined ? req.get("referer")?.startsWith(`${localOrigin}/`) : origin === localOrigin;
  return (isLocalHostRequest(req) || isTrustedNetworkRequest(req)) && sameOrigin && req.get("x-toonflow-workspace") === "1";
}

export async function resolveWorkspace(req: Request, path: string) {
  if (!isAbsolute(path)) throw Object.assign(new Error("工作目录必须是绝对路径"), { status: 400 });
  const user = req.res?.locals.multiTenantUser;
  if (req.res?.locals.multiTenantWeb && !user) throw Object.assign(new Error("请先登录 Toonflow"), { status: 401 });
  const userRoot = user?.role === "user" ? await getWorkspaceRoot(req) : null;
  if (userRoot) {
    const offset = relative(userRoot, resolve(path));
    if (offset === ".." || offset.startsWith(`..${sep}`) || isAbsolute(offset)) {
      throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
    }
  }
  const directory = await realpath(path).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") throw Object.assign(new Error("工作目录不存在，请重新选择文件夹"), { status: 404 });
    throw err;
  });
  if (!(await stat(directory)).isDirectory()) throw Object.assign(new Error("工作目录不是文件夹，请重新选择"), { status: 404 });
  if (getRuntimePlatform().desktop) {
    // 桌面程序目录会被更新替换且可能只读：macOS 为 .app（bun 位于 Contents/MacOS），其他系统为 bin 的上一级。
    const appRoot = await realpath(resolve(process.execPath, process.platform === "darwin" ? "../../.." : "../.."));
    const offset = relative(appRoot, directory);
    if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) {
      throw Object.assign(new Error("不能使用应用安装目录作为工作目录，请选择其他文件夹"), { status: 400 });
    }
  }
  if (user?.role === "admin") return directory;
  if (userRoot) {
    const offset = relative(userRoot, directory);
    if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
    throw Object.assign(new Error("只能访问当前账号的工作区"), { status: 403 });
  }
  if (getRuntimePlatform().local && isLocalWorkspaceRequest(req)) return directory;

  if (isMobileLinkRequest(req)) {
    for (const root of getMobileLinkConfig().directories) {
      const offset = relative(root, directory);
      if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
    }
  }

  const root = await realpath(resolve(dirname(conf.path), "workspaces")).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return null;
    throw err;
  });
  if (root) {
    const offset = relative(root, directory);
    if (offset !== ".." && !offset.startsWith(`..${sep}`) && !isAbsolute(offset)) return directory;
  }
  throw Object.assign(new Error("服务器部署只能使用服务器工作区"), { status: 403 });
}
