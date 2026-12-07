#!/usr/bin/env node
/* Daily Turso (libSQL) -> Google Drive database backup for Web Tok.
   - Runs automatically once per day inside server.js when Google Drive is configured.
   - Can also be run manually or from a Render Cron Job:
       npm run backup
       node tools/backup_db.js --local ./webtok-backup.sql.gz
   Environment:
     TURSO_DATABASE_URL, TURSO_AUTH_TOKEN (falls back to file:local.db)
     GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN, GDRIVE_FOLDER_ID
     GDRIVE_BACKUP_FOLDER_ID  (optional: override folder instead of "db-backups" subfolder)
     DB_BACKUP_ENABLED        (optional: set "false" to disable the built-in daily scheduler)
     DB_BACKUP_INTERVAL_HOURS (optional: hours between scheduled backups, default 24)
     DB_BACKUP_KEEP           (optional: number of backups to keep in Google Drive, default 14) */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { createClient } = require("@libsql/client");
const {
  isGDriveConfigured,
  gdriveFetch,
  getOrCreateUserFolder,
  uploadToGDrive,
  deleteFromGDrive
} = require("../routes/gdrive-storage");

const BACKUP_PREFIX = "webtok-db-";
const BACKUP_EXT = ".sql.gz";
const BACKUP_SUBFOLDER = "db-backups";
const PAGE_SIZE = 500;

let backupInFlight = false;

function ident(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return Number.isFinite(val) ? String(val) : "NULL";
  if (typeof val === "bigint") return val.toString();
  if (typeof val === "boolean") return val ? "1" : "0";
  if (Buffer.isBuffer(val)) return `X'${val.toString("hex")}'`;
  if (val instanceof Uint8Array) return `X'${Buffer.from(val).toString("hex")}'`;
  if (val instanceof ArrayBuffer) return `X'${Buffer.from(new Uint8Array(val)).toString("hex")}'`;
  const s = String(val);
  if (!s.includes("\0")) return `'${s.replace(/'/g, "''")}'`;
  return s.split("\0").map(p => `'${p.replace(/'/g, "''")}'`).join("||char(0)||");
}

function timestampSlug(date = new Date()) {
  return date.toISOString().replace("T", "_").replace(/:/g, "-").slice(0, 19);
}

async function dumpDatabaseSql(db) {
  const lines = [
    `-- Web Tok database backup`,
    `-- Created: ${new Date().toISOString()}`,
    `PRAGMA foreign_keys=OFF;`,
    `BEGIN TRANSACTION;`,
    ""
  ];

  const tablesRs = await db.execute(
    "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_litestream_%' ORDER BY name"
  );

  let totalRows = 0;
  const tableCount = tablesRs.rows.length;

  for (const row of tablesRs.rows) {
    const tableName = String(row[0]);
    const createSql = String(row[1]).trim().replace(/;+$/, "");
    lines.push(`${createSql};`);

    let offset = 0;
    while (true) {
      const dataRs = await db.execute({
        sql: `SELECT * FROM ${ident(tableName)} LIMIT ? OFFSET ?`,
        args: [PAGE_SIZE, offset]
      });
      if (!dataRs.rows.length) break;

      const colList = dataRs.columns.map(ident).join(", ");
      const tableIdent = ident(tableName);
      for (const r of dataRs.rows) {
        const vals = [];
        for (let i = 0; i < dataRs.columns.length; i++) vals.push(sqlLiteral(r[i]));
        lines.push(`INSERT INTO ${tableIdent} (${colList}) VALUES (${vals.join(", ")});`);
      }
      totalRows += dataRs.rows.length;
      if (dataRs.rows.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
    }
    lines.push("");
  }

  for (const type of ["index", "trigger", "view"]) {
    const objRs = await db.execute({
      sql: "SELECT sql FROM sqlite_master WHERE type = ? AND sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY name",
      args: [type]
    });
    for (const row of objRs.rows) {
      const ddl = String(row[0]).trim().replace(/;+$/, "");
      if (ddl) lines.push(`${ddl};`);
    }
  }

  lines.push("COMMIT;");
  lines.push("PRAGMA foreign_keys=ON;");
  lines.push("");

  return {
    sql: lines.join("\n"),
    tableCount,
    totalRows
  };
}

async function resolveBackupFolderId() {
  const override = String(process.env.GDRIVE_BACKUP_FOLDER_ID || "").trim();
  if (override) return override;
  return getOrCreateUserFolder(BACKUP_SUBFOLDER);
}

async function listDriveBackups(folderId) {
  const q = `'${folderId}' in parents and name contains '${BACKUP_PREFIX}' and trashed=false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime%20desc&fields=files(id,name,createdTime,size)&pageSize=100`;
  const res = await gdriveFetch(url, { method: "GET", signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Could not list Drive backups (${res.status}): ${txt.slice(0, 200)}`);
  }
  const j = await res.json().catch(() => ({}));
  return (j.files || []).filter(f => typeof f.name === "string" && f.name.startsWith(BACKUP_PREFIX) && f.name.endsWith(BACKUP_EXT));
}

async function pruneOldBackups(folderId, keepCount) {
  const keep = Math.max(1, Number(keepCount) || 14);
  const files = await listDriveBackups(folderId);
  if (files.length <= keep) return 0;
  const toDelete = files.slice(keep).map(f => f.id);
  await deleteFromGDrive(toDelete);
  return toDelete.length;
}

async function runBackup({ db, localPath = null, keep = Number(process.env.DB_BACKUP_KEEP || 14) } = {}) {
  if (backupInFlight) {
    return { skipped: true, reason: "already_running" };
  }
  backupInFlight = true;
  const startedAt = Date.now();
  try {
    const client = db || createClient({
      url: process.env.TURSO_DATABASE_URL || "file:local.db",
      authToken: process.env.TURSO_AUTH_TOKEN
    });

    const filename = `${BACKUP_PREFIX}${timestampSlug()}${BACKUP_EXT}`;
    const { sql, tableCount, totalRows } = await dumpDatabaseSql(client);
    const rawBytes = Buffer.byteLength(sql, "utf8");
    const gzipped = zlib.gzipSync(sql, { level: 9 });

    if (localPath) {
      const target = localPath === true ? path.resolve(process.cwd(), filename) : path.resolve(process.cwd(), localPath);
      const isPlainSql = target.toLowerCase().endsWith(".sql");
      fs.writeFileSync(target, isPlainSql ? sql : gzipped);
      return {
        skipped: false,
        destination: "local",
        path: target,
        filename: path.basename(target),
        tableCount,
        totalRows,
        rawBytes,
        compressedBytes: isPlainSql ? rawBytes : gzipped.length,
        durationMs: Date.now() - startedAt
      };
    }

    if (!isGDriveConfigured()) {
      throw new Error("Google Drive credentials are not configured (set GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN, GDRIVE_FOLDER_ID).");
    }

    const folderId = await resolveBackupFolderId();
    const fileId = await uploadToGDrive(gzipped, filename, "application/gzip", gzipped.length, null, folderId);
    const pruned = await pruneOldBackups(folderId, keep).catch(e => {
      console.warn("[db-backup] Prune warning:", e.message);
      return 0;
    });

    return {
      skipped: false,
      destination: "gdrive",
      fileId,
      folderId,
      filename,
      tableCount,
      totalRows,
      rawBytes,
      compressedBytes: gzipped.length,
      pruned,
      durationMs: Date.now() - startedAt
    };
  } finally {
    backupInFlight = false;
  }
}

async function runScheduledCheck(db, intervalMs, keep) {
  if (backupInFlight || !isGDriveConfigured()) return;
  try {
    const folderId = await resolveBackupFolderId();
    const existing = await listDriveBackups(folderId);
    if (existing.length > 0 && existing[0].createdTime) {
      const ageMs = Date.now() - Date.parse(existing[0].createdTime);
      if (Number.isFinite(ageMs) && ageMs < intervalMs) {
        return;
      }
    }
    const res = await runBackup({ db, keep });
    if (!res.skipped) {
      const kb = (res.compressedBytes / 1024).toFixed(1);
      console.log(
        `[db-backup] Saved ${res.filename} to Google Drive (${res.tableCount} tables, ${res.totalRows} rows, ${kb} KB, pruned ${res.pruned} old) in ${res.durationMs}ms`
      );
    }
  } catch (e) {
    console.warn("[db-backup] Scheduled backup failed:", e.message);
  }
}

function startDailyBackupScheduler(db) {
  if (String(process.env.DB_BACKUP_ENABLED || "true").trim().toLowerCase() === "false") {
    return null;
  }
  if (!isGDriveConfigured()) {
    return null;
  }
  const intervalHours = Math.max(1, Number(process.env.DB_BACKUP_INTERVAL_HOURS) || 24);
  const intervalMs = intervalHours * 60 * 60 * 1000;
  const keep = Math.max(1, Number(process.env.DB_BACKUP_KEEP) || 14);

  // Wait 60s after boot so startup stays fast, then check every hour.
  // Checking Google Drive's latest backup timestamp avoids duplicate backups on Render restarts.
  const initialTimer = setTimeout(() => {
    runScheduledCheck(db, intervalMs, keep);
  }, 60 * 1000);
  initialTimer.unref();

  const hourlyTimer = setInterval(() => {
    runScheduledCheck(db, intervalMs, keep);
  }, 60 * 60 * 1000);
  hourlyTimer.unref();

  console.log(`[db-backup] Daily Google Drive backup scheduler active (every ${intervalHours}h, keeping last ${keep} backups).`);
  return {
    stop() {
      clearTimeout(initialTimer);
      clearInterval(hourlyTimer);
    }
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  let localPath = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--local") {
      localPath = args[i + 1] && !args[i + 1].startsWith("--") ? args[++i] : true;
    } else if (args[i] === "--help" || args[i] === "-h") {
      console.log("Usage: node tools/backup_db.js [--local [output.sql.gz|output.sql]]");
      process.exit(0);
    }
  }

  runBackup({ localPath })
    .then(res => {
      const kb = (res.compressedBytes / 1024).toFixed(1);
      if (res.destination === "local") {
        console.log(`Backup saved locally: ${res.path} (${res.tableCount} tables, ${res.totalRows} rows, ${kb} KB, ${res.durationMs}ms)`);
      } else {
        console.log(`Backup uploaded to Google Drive: ${res.filename} (id=${res.fileId}, ${res.tableCount} tables, ${res.totalRows} rows, ${kb} KB, pruned ${res.pruned} old, ${res.durationMs}ms)`);
      }
    })
    .catch(e => {
      console.error("Backup failed:", e.message);
      process.exit(1);
    });
}

module.exports = {
  dumpDatabaseSql,
  runBackup,
  startDailyBackupScheduler,
  _sqlLiteral: sqlLiteral
};
