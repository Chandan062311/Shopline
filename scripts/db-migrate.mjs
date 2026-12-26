import fs from "node:fs";
import path from "node:path";
import pg from "pg";

function loadEnv() {
  const envPath = path.resolve(".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}
loadEnv();
const conn = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!conn) { console.error("No database URL in env"); process.exit(1); }
const pool = new pg.Pool({ connectionString: conn, ssl: { rejectUnauthorized: false } });
const sql = fs.readFileSync(path.resolve("scripts/schema.sql"), "utf8");
try {
  await pool.query(sql);
  console.log("✅ schema applied");
} finally {
  await pool.end();
}
