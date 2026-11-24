import { Timestamp } from "firebase-admin/firestore";
import { deliverEarlyAccessEmail } from "./deliver.js";

// Every invocation is bounded. Terminal states have no recoverAt and cannot starve it.
export async function recoverEarlyAccessEmails({db, createTransport, policy, now = Date.now, limit = 10, onError = () => {}}) {
  if (!policy?.enabled || !Number.isFinite(policy.cutoff)) return {examined: 0, errors: 0};
  const jobs = await db.collection("leadEmails").where("version", "==", 2)
    .where("createdAt", ">=", Timestamp.fromMillis(policy.cutoff))
    .where("recoverAt", "<=", Timestamp.fromMillis(now()))
    .orderBy("createdAt").orderBy("recoverAt").limit(limit).get();
  let errors = 0;
  for (const job of jobs.docs) {
    try { await deliverEarlyAccessEmail({db, jobRef: job.ref, createTransport, policy, now}); }
    catch { errors++; onError(); }
  }
  return {examined: jobs.size, errors};
}
