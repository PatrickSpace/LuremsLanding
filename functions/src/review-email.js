import { FieldValue, Timestamp } from "firebase-admin/firestore";
// Only explicit, private administrative decisions can resolve uncertain jobs.
export async function reviewEmailJob(db, id, decision, confirmedNonAcceptance = false) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !["accepted", "failed", "retry-safe"].includes(decision)) throw new Error("INVALID_REVIEW");
  return db.runTransaction(async tx => {
    const ref = db.collection("leadEmails").doc(id);
    const job = (await tx.get(ref)).data();
    if (!job || job.version !== 2 || !["needs_review", "failed"].includes(job.status)) throw new Error("REVIEW_STATE_REQUIRED");
    if (decision === "retry-safe" && !confirmedNonAcceptance) throw new Error("CONFIRM_NON_ACCEPTANCE_REQUIRED");
    tx.update(ref, {status: decision === "retry-safe" ? "pending" : decision,
      ...(decision === "retry-safe" ? {attempts: 0, nextAttemptAt: Timestamp.now(), recoverAt: Timestamp.now()} : {recoverAt: FieldValue.delete()}),
      errorCode: FieldValue.delete(), reviewedAt: FieldValue.serverTimestamp(),
      reviewDecision: decision, attemptId: FieldValue.delete(), leaseUntil: FieldValue.delete(),
    });
    return {status: decision === "retry-safe" ? "pending" : decision};
  });
}
