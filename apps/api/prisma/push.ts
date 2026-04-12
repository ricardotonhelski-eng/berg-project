import "dotenv/config";

import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

const projectRoot = process.cwd();
const schemaPath = path.join(projectRoot, "prisma", "schema.prisma");
const sqlOutputPath = path.join(projectRoot, "prisma", ".schema.sql");

function resolveDatabasePath(databaseUrl: string) {
  if (!databaseUrl.startsWith("file:")) {
    throw new Error("This local push script only supports SQLite file URLs.");
  }

  const filePath = databaseUrl.slice("file:".length);
  return path.resolve(projectRoot, filePath);
}

function main() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required.");
  }

  execSync(`npx prisma migrate diff --from-empty --to-schema "${schemaPath}" --script --output "${sqlOutputPath}"`, {
    cwd: projectRoot,
    stdio: "inherit"
  });

  const databasePath = resolveDatabasePath(databaseUrl);

  if (fs.existsSync(databasePath)) {
    fs.rmSync(databasePath, { force: true });
  }

  const sql = fs.readFileSync(sqlOutputPath, "utf8");
  const db = new Database(databasePath);

  try {
    db.pragma("foreign_keys = ON");
    db.exec(sql);
  } finally {
    db.close();

    if (fs.existsSync(sqlOutputPath)) {
      fs.rmSync(sqlOutputPath, { force: true });
    }
  }
}

main();
