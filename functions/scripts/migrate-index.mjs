import { maintenanceDb } from "./firebase-admin-db.mjs";
import { migrateIndexStep } from "../src/migrate-index.js";
const args = process.argv.slice(2);
const project = args[args.indexOf("--project") + 1];
const action = args[args.indexOf("--action") + 1];
if (!args.includes("--project") || !["demo-luremslanding", "luremslanding"].includes(project)
  || !args.includes("--action") || !["pause", "backfill", "verify", "complete", "restart"].includes(action)
  || !args.includes("--apply")
  || (project === "demo-luremslanding" && process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080")
  || (project === "luremslanding" && (process.env.FIRESTORE_EMULATOR_HOST || !args.includes("--confirm-production-maintenance")))) {
  throw new Error("Explicit project/action/apply required; production additionally requires --confirm-production-maintenance and authorized Firebase CLI login");
}
let db;
try {
  db = maintenanceDb(project, args);
  // One page per invocation; persist checkpoint and bound the work and cost.
  console.log(JSON.stringify(await migrateIndexStep(db, action)));
} catch {
  console.error("MIGRATION_STEP_FAILED: review phase/coverage with an authorized administrator; no personal data logged");
  process.exitCode = 1;
} finally { if (db) await db.terminate(); }
