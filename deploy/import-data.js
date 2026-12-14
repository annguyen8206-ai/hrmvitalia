#!/usr/bin/env node
/**
 * Import dữ liệu HRM đã export vào MySQL trên VPS mới.
 *
 * Usage:
 *   node deploy/import-data.js <path-to-export.json>
 *
 * Đọc cấu hình DB từ .env trong thư mục gốc app.
 */

const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

// Load .env
const envPath = path.join(__dirname, "..", ".env");
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const t = line.trim();
      if (!t || t.startsWith("#")) return;
      const i = t.indexOf("=");
      if (i === -1) return;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))
        v = v.slice(1, -1);
      if (k && process.env[k] === undefined) process.env[k] = v;
    });
}

const exportFile = process.argv[2];
if (!exportFile) {
  console.error("Usage: node deploy/import-data.js <path-to-export.json>");
  process.exit(1);
}

async function main() {
  console.log(`Reading export file: ${exportFile}`);
  const raw = JSON.parse(fs.readFileSync(exportFile, "utf8"));

  const data = raw.data || raw;
  const meta = raw._export_meta;

  if (meta) {
    console.log(`Export from: ${meta.source_url} at ${meta.exported_at}`);
    console.log(`Collections: ${meta.collections?.join(", ")}`);
    if (meta.record_counts) {
      const total = Object.values(meta.record_counts).reduce((a, b) => a + b, 0);
      console.log(`Total records: ${total}`);
    }
  }

  const table = process.env.DB_STATE_TABLE || "hrm_state";
  const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: "utf8mb4",
    connectionLimit: 2,
  });

  console.log(`Connecting to MySQL: ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME}`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS \`${table}\` (
      id VARCHAR(64) NOT NULL PRIMARY KEY,
      data LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `);

  // Kiểm tra data hiện có
  const [existing] = await pool.query(`SELECT LENGTH(data) as size FROM \`${table}\` WHERE id = 'main'`);
  if (existing.length && existing[0].size > 10) {
    console.log(`\n  WARNING: Database đã có data (${existing[0].size} bytes).`);
    console.log(`  Import sẽ GHI ĐÈ toàn bộ data hiện tại.`);

    const readline = require("readline");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((resolve) => rl.question("  Tiếp tục? (yes/no): ", resolve));
    rl.close();
    if (answer.trim().toLowerCase() !== "yes") {
      console.log("Hủy import.");
      await pool.end();
      return;
    }
  }

  const jsonStr = JSON.stringify(data);
  console.log(`Importing ${(jsonStr.length / 1024 / 1024).toFixed(2)} MB data...`);

  await pool.query(
    `INSERT INTO \`${table}\` (id, data) VALUES ('main', ?) ON DUPLICATE KEY UPDATE data = VALUES(data)`,
    [jsonStr]
  );

  // Verify
  const [verify] = await pool.query(`SELECT LENGTH(data) as size FROM \`${table}\` WHERE id = 'main'`);
  console.log(`Verified: ${verify[0].size} bytes in database.`);

  // Backup ra file local
  const backupPath = path.join(__dirname, "..", "data", `hrm-db-imported-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(data, null, 2), "utf8");
  console.log(`Backup saved: ${backupPath}`);

  await pool.end();
  console.log("\nImport XONG!");
}

main().catch((err) => {
  console.error("Import FAILED:", err.message);
  process.exit(1);
});
