import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { validateLeadRequest } from "../lead-validation.js";
import { renderEarlyAccessEmail } from "./early-access.js";

export const leaseMs = 120000;
export const sendGapMs = 6000; // at most 10 starts/minute; shared across BOTH functions
const maxAttempts = 5;
const busy = () => Object.assign(new Error("Email attempt in progress"), {code: "EMAIL_BUSY"});
const timestamp = () => FieldValue.serverTimestamp();
const at = ms => Timestamp.fromMillis(ms);

export function enabledPolicy({enabled = false, activationTime = ""} = {}) {
  const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
  const cutoff = typeof activationTime === "number" ? activationTime : isoUtc.test(activationTime) ? Date.parse(activationTime) : NaN;
  return {enabled: enabled === true && Number.isFinite(cutoff), cutoff};
}

// Production callers must explicitly enable a valid cutoff. No historical replay.
export async function deliverEarlyAccessEmail({db, jobRef, createTransport, now = Date.now, policy = enabledPolicy()}) {
  if (!policy.enabled || !Number.isFinite(policy.cutoff)) return;
  const attemptId = randomUUID();
  const gateRef = db.collection("leadEmailControl").doc("mailbox");
  const claim = await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(jobRef);
    if (!snapshot.exists) return null;
    const job = snapshot.data();
    if (!["pending", "preparing", "sending"].includes(job.status)) return null;
    if (job.version !== 2 || !job.createdAt || job.createdAt.toMillis() < policy.cutoff) return null;
    if (["preparing", "sending"].includes(job.status)) {
      if (job.leaseUntil?.toMillis() > now()) throw busy();
      if (job.status === "sending") {
        transaction.update(jobRef, {status: "needs_review", errorCode: "GRAPH_RESULT_UNKNOWN",
          recoverAt: FieldValue.delete(), updatedAt: timestamp()});
        return null;
      }
    }
    if (job.nextAttemptAt?.toMillis() > now()) return null;
    if (job.leadId !== jobRef.id || !Number.isInteger(job.attempts) || job.attempts < 0 || job.attempts >= maxAttempts) {
      transaction.update(jobRef, {status: "failed", errorCode: "INVALID_OR_EXHAUSTED_EMAIL_JOB",
        recoverAt: FieldValue.delete(), updatedAt: timestamp()});
      return null;
    }
    transaction.update(jobRef, {status: "preparing", attemptId, attempts: job.attempts + 1,
      leaseUntil: at(now() + leaseMs), recoverAt: at(now() + leaseMs), updatedAt: timestamp()});
    return {attempts: job.attempts + 1, leadId: job.leadId};
  });
  if (!claim) return;

  async function change(status, extra = {}, allowed = ["preparing", "sending"], releaseGate = false) {
    return db.runTransaction(async transaction => {
      const snapshot = await transaction.get(jobRef);
      const gate = releaseGate ? (await transaction.get(gateRef)).data() : null;
      const job = snapshot.data();
      if (!job || job.attemptId !== attemptId || !allowed.includes(job.status)) return false;
      transaction.update(jobRef, {status, recoverAt: FieldValue.delete(), ...extra, updatedAt: timestamp()});
      if (gate?.attemptId === attemptId) {
        transaction.set(gateRef, {attemptId: null, until: at(now() + Math.max(sendGapMs, extra.retryDelayMs || 0))});
      }
      return true;
    });
  }
  async function failed(error, phase) {
    const safeCode = /^(GRAPH_(TOKEN_(AUTH|NETWORK|HTTP|RESPONSE)|MIME|RESULT_UNKNOWN|[0-9]{3})|EMAIL_(CONFIG|RECIPIENT))$/;
    const code = safeCode.test(error?.code) ? error.code : phase === "send" ? "GRAPH_RESULT_UNKNOWN" : "GRAPH_TOKEN_NETWORK";
    const uncertain = phase === "send" && (error?.uncertain === true || !safeCode.test(error?.code));
    const permanent = ["EMAIL_CONFIG", "EMAIL_RECIPIENT", "GRAPH_TOKEN_AUTH", "GRAPH_MIME"].includes(code);
    const retry = !uncertain && !permanent && (phase === "preflight" || error?.retryable === true) && claim.attempts < maxAttempts;
    const delay = Math.max(30000 * 2 ** (claim.attempts - 1), Number(error?.retryAfterMs) || 0);
    await change(uncertain ? "needs_review" : retry ? "pending" : "failed", {errorCode: code,
      ...(code === "GRAPH_429" ? {retryDelayMs: delay} : {}),
      ...(retry ? {nextAttemptAt: at(now() + delay), recoverAt: at(now() + delay), retryDelayMs: delay} : {}),
    }, [phase === "send" ? "sending" : "preparing"], phase === "send");
  }

  let transport;
  let content;
  let lead;
  try {
    const data = (await db.collection("leads").doc(claim.leadId).get()).data();
    const parsed = validateLeadRequest(data && {
      nombre: data.nombre, email: data.email, tipoUsuario: data.tipoUsuario,
      perfilPsicologo: data.perfilPsicologo, origenFormulario: data.origenFormulario, pagePath: data.pagePath,
    });
    if (!parsed.success) throw Object.assign(new Error("EMAIL_RECIPIENT"), {code: "EMAIL_RECIPIENT"});
    lead = parsed.data;
    // During authorized real QA, keep other registrations pending without using attempts.
    if (policy.testRecipients?.length && !policy.testRecipients.includes(lead.email)) {
      const resumeAt = at(now() + 600000);
      await change("pending", {attempts: claim.attempts - 1, nextAttemptAt: resumeAt,
        recoverAt: resumeAt, heldForTest: true}, ["preparing"]);
      return;
    }
    content = renderEarlyAccessEmail(lead);
    transport = createTransport(jobRef.id);
    await transport.verify();
  } catch (error) { await failed(error, "preflight"); return; }

  // Reserve shared cooldown AND sending state atomically. Never sleep in a function.
  const sending = await db.runTransaction(async transaction => {
    const [snapshot, gate] = await Promise.all([transaction.get(jobRef), transaction.get(gateRef)]);
    const job = snapshot.data();
    if (job?.attemptId !== attemptId || job.status !== "preparing" || job.leaseUntil?.toMillis() <= now()) throw busy();
    const until = gate.data()?.until?.toMillis() || 0;
    if (until > now()) {
      transaction.update(jobRef, {status: "pending", attempts: claim.attempts - 1,
        nextAttemptAt: at(until), recoverAt: at(until), updatedAt: timestamp()});
      return false;
    }
    transaction.set(gateRef, {attemptId, until: at(now() + leaseMs + sendGapMs)});
    transaction.update(jobRef, {status: "sending", leaseUntil: at(now() + leaseMs),
      recoverAt: at(now() + leaseMs), updatedAt: timestamp()});
    return true;
  });
  if (!sending) return;
  let info;
  try {
    info = await transport.send({to: lead.email, subject: content.subject, html: content.html, text: content.text,
      messageId: `<lurems-early-access-v2-${jobRef.id}@lurems.lat>`});
  } catch (error) { await failed(error, "send"); return; }
  if (info?.status !== 202) {
    await failed({code: "GRAPH_RESULT_UNKNOWN", uncertain: true}, "send");
    return;
  }
  // A failed commit leaves 'sending'. Recovery holds it for human review, never resends.
  await change("accepted", {acceptedAt: timestamp(), errorCode: FieldValue.delete()}, ["sending", "needs_review"], true);
}
