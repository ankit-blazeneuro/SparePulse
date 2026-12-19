import dns from "node:dns";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const webRoot = path.resolve(__dirname, "..");
export const repoRoot = path.resolve(webRoot, "../..");

export function loadEnvFiles() {
  const candidates = [
    path.join(webRoot, ".env.local"),
    path.join(webRoot, ".env"),
    path.join(repoRoot, ".env.local"),
    path.join(repoRoot, ".env"),
  ];

  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

export function getDirectDatabaseUrl() {
  loadEnvFiles();
  const url =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL_UNPOOLED or DATABASE_URL must be set in .env.local.",
    );
  }
  return url;
}

const fallbackResolver = new dns.Resolver();
fallbackResolver.setServers(["8.8.8.8", "1.1.1.1"]);

function fallbackLookup(hostname, options, callback) {
  if (typeof options === "function") {
    callback = options;
    options = {};
  }
  dns.lookup(hostname, options, (err, address, family) => {
    if (!err) {
      callback(null, address, family);
      return;
    }
    fallbackResolver.resolve4(hostname, (rErr, addrs) => {
      if (rErr || !addrs || addrs.length === 0) {
        callback(err, "", 4);
        return;
      }
      if (options && options.all) {
        callback(
          null,
          addrs.map((addr) => ({ address: addr, family: 4 })),
        );
        return;
      }
      callback(null, addrs[0], 4);
    });
  });
}

export function createPgSocket() {
  const socket = new net.Socket();
  const origConnect = socket.connect.bind(socket);
  socket.connect = (portOrOpts, hostOrCb, cb) => {
    if (typeof portOrOpts === "number" && typeof hostOrCb === "string") {
      return origConnect(
        { port: portOrOpts, host: hostOrCb, lookup: fallbackLookup },
        cb,
      );
    }
    if (portOrOpts && typeof portOrOpts === "object") {
      return origConnect(
        { ...portOrOpts, lookup: fallbackLookup },
        typeof hostOrCb === "function" ? hostOrCb : cb,
      );
    }
    return origConnect(portOrOpts, hostOrCb, cb);
  };
  return socket;
}
