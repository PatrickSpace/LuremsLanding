import { createHash } from "node:crypto";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { userTypes } from "./lead-validation.js";

// Private maintenance code. No email jobs, provider requests or personal-data logs.
export async function migrateIndexStep(db, action, pageSize = 100) {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new Error("INVALID_PAGE_SIZE");
  const ref = db.collection("leadSystem").doc("indexMigration");
  return db.runTransaction(async tx => {
    const control = (await tx.get(ref)).data();
    if (action === "pause") {
      if (control?.mode === "paused" || control?.mode === "complete") throw new Error("MIGRATION_ALREADY_STARTED");
      tx.set(ref, {mode: "paused", phase: "backfill", cursor: null, scanned: 0, verified: 0});
      return {phase: "backfill"};
    }
    if (control?.mode !== "paused") throw new Error("REGISTRATIONS_MUST_BE_PAUSED");
    if (action === "restart") {
      tx.update(ref, {phase: "backfill", cursor: null, scanned: 0, verified: 0});
      return {phase: "backfill"};
    }
    if (action === "complete") {
      if (control.phase !== "covered" || control.scanned !== control.verified) throw new Error("COVERAGE_NOT_VERIFIED");
      tx.update(ref, {mode: "complete", completedAt: FieldValue.serverTimestamp()});
      return {phase: "complete"};
    }
    if (action !== control.phase || !["backfill", "verify"].includes(action)) throw new Error("INVALID_MIGRATION_PHASE");
    let query = db.collection("leads").orderBy(FieldPath.documentId()).limit(pageSize);
    if (control.cursor) query = query.startAfter(control.cursor);
    const page = await tx.get(query);
    const groups = new Map();
    for (const doc of page.docs) {
      const data = doc.data();
      const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
      if (!z.email().safeParse(email).success || !userTypes.includes(data.tipoUsuario)) throw new Error("INVALID_LEGACY_RECORD");
      const key = createHash("sha256").update(email).digest("hex");
      if (!groups.has(key)) groups.set(key, new Set());
      groups.get(key).add(data.tipoUsuario);
    }
    // All transaction reads precede writes; overlapping emails across pages merge.
    const entries = await Promise.all([...groups].map(async ([key, types]) => {
      const indexRef = db.collection("leadRegistrations").doc(key);
      const existing = (await tx.get(indexRef)).data();
      if (existing && (existing.version !== 1 || !Array.isArray(existing.types) || existing.types.length < 1
        || existing.types.length > 2 || new Set(existing.types).size !== existing.types.length
        || !existing.types.every(type => userTypes.includes(type)))) throw new Error("INVALID_INDEX_RECORD");
      if (action === "verify" && (!existing || [...types].some(type => !existing.types.includes(type)))) throw new Error("COVERAGE_MISSING");
      return {indexRef, types: userTypes.filter(type => types.has(type) || existing?.types.includes(type))};
    }));
    if (action === "backfill") for (const {indexRef, types} of entries) tx.set(indexRef, {
      version: 1, types, updatedAt: FieldValue.serverTimestamp(),
    });
    const done = page.size < pageSize;
    const phase = done ? action === "backfill" ? "verify" : "covered" : action;
    tx.update(ref, {phase, cursor: done ? null : page.docs.at(-1).id,
      [action === "backfill" ? "scanned" : "verified"]: FieldValue.increment(page.size)});
    return {phase, pageCount: page.size};
  });
}
