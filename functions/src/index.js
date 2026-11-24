import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret, defineString, defineBoolean } from "firebase-functions/params";
import { duplicateMessage, validateLeadRequest } from "./lead-validation.js";
import { registerLead } from "./register-lead.js";
import { createGraphTransport } from "./emails/graph.js";
import { recoverEarlyAccessEmails as recoverEarlyAccessEmailsBatch } from "./emails/recover.js";
import { deliverEarlyAccessEmail, enabledPolicy } from "./emails/deliver.js";

initializeApp();
const db = getFirestore();
const tenantId = defineString("EARLY_ACCESS_TENANT_ID", {default: "not-configured"});
const clientId = defineString("EARLY_ACCESS_CLIENT_ID", {default: "not-configured"});
const mailboxId = defineString("EARLY_ACCESS_MAILBOX_ID", {default: "not-configured"});
const clientSecret = defineSecret("EARLY_ACCESS_CLIENT_SECRET");
const emailEnabled = defineBoolean("EARLY_ACCESS_EMAIL_ENABLED", {default: false});
const activationTime = defineString("EARLY_ACCESS_ACTIVATION_TIME", {default: ""});
const testRecipients = defineString("EARLY_ACCESS_TEST_RECIPIENTS", {default: ""});
let graphTransport;
const policy = () => ({...enabledPolicy({enabled: emailEnabled.value(), activationTime: activationTime.value()}),
  testRecipients: testRecipients.value().split(",").map(value => value.trim().toLowerCase()).filter(Boolean)});
const createTransport = jobId => {
  // Unconditionally capture in emulators, including misconfigured test environments.
  if (process.env.FUNCTIONS_EMULATOR === "true") {
    if (process.env.GCLOUD_PROJECT !== "demo-luremslanding") throw Object.assign(new Error("EMAIL_CONFIG"), {code: "EMAIL_CONFIG"});
    return {verify: async () => true, send: async message => {
      await db.collection("emailTestDeliveries").doc(jobId).create(message);
      return {status: 202};
    }};
  }
  graphTransport ??= createGraphTransport({tenantId: tenantId.value(), clientId: clientId.value(),
    mailboxId: mailboxId.value(), clientSecret: clientSecret.value()});
  return graphTransport;
};
const workerOptions = {region: "us-central1", minInstances: 0, maxInstances: 1, concurrency: 1,
  memory: "256MiB", timeoutSeconds: 60, secrets: [clientSecret]};

export const sendEarlyAccessEmail = onDocumentCreated({
  ...workerOptions, document: "leadEmails/{leadId}", retry: true,
}, async event => {
  if (!event.data) return;
  try {
    await deliverEarlyAccessEmail({db, jobRef: event.data.ref, createTransport, policy: policy()});
  } catch {
    logger.warn("early_access_email_retry", {code: "EMAIL_WORKER_RETRY"});
    // Sanitize before handing an exception to the Functions runtime.
    throw new Error("EMAIL_WORKER_RETRY");
  }
});

export const recoverEarlyAccessEmails = onSchedule({
  ...workerOptions, schedule: "every 5 minutes", timeZone: "Etc/UTC", retryCount: 0,
}, async () => {
  try {
    const result = await recoverEarlyAccessEmailsBatch({db, createTransport, policy: policy(),
      onError: () => logger.warn("early_access_email_recovery_failed", {code: "EMAIL_RECOVERY_JOB"})});
    if (result.errors) logger.warn("early_access_email_recovery_partial", {count: result.errors});
  } catch {
    logger.warn("early_access_email_recovery_failed", {code: "EMAIL_RECOVERY_QUERY"});
    throw new Error("EMAIL_RECOVERY_QUERY");
  }
});

export const submitLead = onCall({
  region: "us-central1",
  minInstances: 0,
  maxInstances: 3,
  concurrency: 10,
  memory: "256MiB",
  timeoutSeconds: 60,
  cors: [
    "https://lurems.lat", "https://www.lurems.lat",
    "https://luremslanding.web.app", "https://luremslanding.firebaseapp.com",
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  ],
}, async request => {
  const parsed = validateLeadRequest(request.data);
  if (!parsed.success) {
    throw new HttpsError("invalid-argument", "Revisa los datos del formulario.", {
      fields: [...new Set(parsed.error.issues.map(issue => issue.path[0]).filter(field => typeof field === "string"))],
    });
  }

  try {
    const result = await registerLead(db, parsed.data);
    if (result.status === "duplicate") {
      throw new HttpsError("already-exists", duplicateMessage(result.types), {
        kind: "duplicate",
        types: result.types,
      });
    }
    return result;
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    // Do not log payloads, emails, names, document IDs or exception messages.
    const code = typeof error?.code === "number" ? error.code : "unknown";
    logger.error("lead_registration_failed", { code });
    const publicCode = ({ 4: "deadline-exceeded", 7: "permission-denied", 8: "resource-exhausted", 10: "aborted", 14: "unavailable" })[code] || "internal";
    throw new HttpsError(publicCode, "No pudimos confirmar tu registro. Intenta de nuevo.");
  }
});
