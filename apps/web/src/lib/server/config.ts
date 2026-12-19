import fs from "node:fs";
import path from "node:path";

let envLoaded = false;

function loadRootEnvFiles() {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env.local"),
    path.resolve(process.cwd(), "../../.env"),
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

function getEnv(key: string, fallback: string): string {
  const val = process.env[key]?.trim();
  return val ? val : fallback;
}

function getEnvInt(key: string, fallback: number): number {
  const val = process.env[key]?.trim();
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface ServerConfig {
  appEnv: string;
  databaseUrl: string;
  databaseUrlUnpooled: string;
  jwtSecret: string;
  tokenTtlHours: number;
  responseTokenTtlHours: number;
  publicAppUrl: string;
  blobReadWriteToken: string;
  visionProvider: string;
  openAiApiKey: string;
}

export function getServerConfig(requestOrigin?: string): ServerConfig {
  loadRootEnvFiles();

  const databaseUrl = process.env.DATABASE_URL?.trim() || "";
  const publicAppUrl = getEnv(
    "PUBLIC_APP_URL",
    requestOrigin || "http://localhost:3000",
  ).replace(/\/+$/, "");

  return {
    appEnv: getEnv("APP_ENV", process.env.NODE_ENV || "development"),
    databaseUrl,
    databaseUrlUnpooled: getEnv("DATABASE_URL_UNPOOLED", databaseUrl),
    jwtSecret: getEnv("JWT_SECRET", "dev-insecure-change-me-in-production"),
    tokenTtlHours: getEnvInt("TOKEN_TTL_HOURS", 72),
    responseTokenTtlHours: getEnvInt("RESPONSE_TOKEN_TTL_HOURS", 24),
    publicAppUrl,
    blobReadWriteToken: process.env.BLOB_READ_WRITE_TOKEN?.trim() || "",
    visionProvider: getEnv("VISION_PROVIDER", "none").toLowerCase(),
    openAiApiKey: process.env.OPENAI_API_KEY?.trim() || "",
  };
}
