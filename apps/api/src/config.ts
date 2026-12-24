import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, "../../../.env") });
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

function flag(name: string): boolean {
  return ["1", "true", "yes", "on"].includes((process.env[name] ?? "").toLowerCase());
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl: required("DATABASE_URL", "postgres://trivista:trivista@127.0.0.1:5432/trivista"),
  sessionSecret: required("SESSION_SECRET", "dev-only-session-secret-change-me"),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  webDist: process.env.WEB_DIST ?? "",
  filemaker: {
    host: process.env.FILEMAKER_HOST ?? "192.168.1.2",
    user: process.env.FILEMAKER_USER ?? "",
    password: process.env.FILEMAKER_PASSWORD ?? "",
    mock: flag("FILEMAKER_MOCK"),
    timeoutMs: Number(process.env.FILEMAKER_TIMEOUT_MS ?? 8000),
  },
  embed: {
    token: process.env.EMBED_TOKEN ?? "",
    username: process.env.EMBED_USERNAME ?? "",
    password: process.env.EMBED_PASSWORD ?? "",
    timeoutMs: Number(process.env.EMBED_TIMEOUT_MS ?? 5000),
    mock: flag("EMBED_MOCK"),
  },
  pushover: {
    token: process.env.PUSHOVER_TOKEN ?? "",
    user: process.env.PUSHOVER_USER ?? "",
    mock: flag("PUSHOVER_MOCK") || !(process.env.PUSHOVER_TOKEN && process.env.PUSHOVER_USER),
  },
};

export const isProduction = config.nodeEnv === "production";
