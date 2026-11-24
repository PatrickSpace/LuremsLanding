import { maintenanceDb } from "./firebase-admin-db.mjs";
import { reviewEmailJob } from "../src/review-email.js";
const args = process.argv.slice(2);
const value = flag => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
const project = value("--project");
if (!["demo-luremslanding", "luremslanding"].includes(project) || !args.includes("--apply")
  || (project === "demo-luremslanding" && process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080")
  || (project === "luremslanding" && (process.env.FIRESTORE_EMULATOR_HOST || !args.includes("--confirm-production-maintenance")))) {
  throw new Error("EXPLICIT_PRIVATE_MAINTENANCE_REQUIRED");
}
let db;
try {
  db = maintenanceDb(project, args);
  console.log(JSON.stringify(await reviewEmailJob(db, value("--job"), value("--decision"), args.includes("--confirm-non-acceptance"))));
} catch { console.error("EMAIL_REVIEW_FAILED: verify state and evidence privately; no recipient data logged"); process.exitCode = 1; }
finally { if (db) await db.terminate(); }
