import MailComposer from "nodemailer/lib/mail-composer/index.js";
import { promisify } from "node:util";

const failure = (code, {retryable = false, uncertain = false, retryAfterMs = 0} = {}) =>
  Object.assign(new Error(code), {code, retryable, uncertain, retryAfterMs});

export function retryAfterMs(value, now = Date.now()) {
  if (!value) return 0;
  const seconds = Number(value);
  const duration = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(value) - now;
  return Number.isFinite(duration) ? Math.max(0, duration) : 0;
}

// One instance per warm runtime: single-flight token acquisition, no refresh tokens.
export function createGraphTransport({tenantId, clientId, clientSecret, mailboxId}, {
  fetchImpl = fetch, now = Date.now, timeoutMs = 15000,
} = {}) {
  const guid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  if (!guid.test(tenantId) || !guid.test(clientId) || !clientSecret?.trim()
    || typeof mailboxId !== "string" || !mailboxId.trim() || /[\r\n]/.test(mailboxId)) {
    throw failure("EMAIL_CONFIG");
  }
  let cached;
  let acquiring;
  async function acquire() {
    if (cached && now() < cached.renewAt) return cached.token;
    if (acquiring) return acquiring;
    acquiring = (async () => {
      const started = now();
      let response;
      try {
        response = await fetchImpl(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
          headers: {"Content-Type": "application/x-www-form-urlencoded"},
          body: new URLSearchParams({client_id: clientId, client_secret: clientSecret,
            scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials"}),
        });
      } catch { throw failure("GRAPH_TOKEN_NETWORK", {retryable: true}); }
      if (!response.ok) {
        // Do not read/log provider error bodies: they can contain personal data.
        throw failure(response.status === 400 || response.status === 401 || response.status === 403
          ? "GRAPH_TOKEN_AUTH" : "GRAPH_TOKEN_HTTP", {
          retryable: response.status === 429 || response.status >= 500,
          retryAfterMs: retryAfterMs(response.headers.get("retry-after"), now()),
        });
      }
      let data;
      try { data = await response.json(); }
      catch { throw failure("GRAPH_TOKEN_RESPONSE", {retryable: true}); }
      const lifetime = Number(data.expires_in) * 1000;
      if (typeof data.access_token !== "string" || !data.access_token || !Number.isFinite(lifetime) || lifetime <= 0) {
        throw failure("GRAPH_TOKEN_RESPONSE", {retryable: true});
      }
      cached = {token: data.access_token, renewAt: started + lifetime - Math.min(60000, lifetime * 0.1)};
      return cached.token;
    })();
    try { return await acquiring; } finally { acquiring = undefined; }
  }
  return {
    verify: acquire,
    async send(message) {
      // MIME preserves multipart/alternative (plain text + HTML) in a single sendMail.
      // Build before the POST; file and URL access are explicitly disabled.
      const composer = new MailComposer({...message, from: 'Lurems <contacto@lurems.lat>',
        replyTo: 'contacto@lurems.lat', disableFileAccess: true, disableUrlAccess: true}).compile();
      let mime;
      try { mime = await promisify(composer.build.bind(composer))(); }
      catch { throw failure("GRAPH_MIME", {retryable: false}); }
      const token = await acquire(); // acquisition still cannot send a message
      let response;
      try {
        response = await fetchImpl(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(mailboxId)}/sendMail`, {
          method: "POST", redirect: "error", signal: AbortSignal.timeout(timeoutMs),
          headers: {Authorization: `Bearer ${token}`, "Content-Type": "text/plain"},
          body: mime.toString("base64"),
        });
      } catch { throw failure("GRAPH_RESULT_UNKNOWN", {uncertain: true}); }
      if (response.status === 202) return {status: 202};
      if (response.status === 401) cached = undefined;
      if (response.status === 401 || response.status === 429) {
        throw failure(`GRAPH_${response.status}`, {retryable: true,
          retryAfterMs: retryAfterMs(response.headers.get("retry-after"), now())});
      }
      // 408 and 5xx may follow processing: hold rather than risk a second message.
      const uncertain = response.status === 408 || response.status >= 500 || response.status < 400;
      throw failure(uncertain ? "GRAPH_RESULT_UNKNOWN" : `GRAPH_${response.status}`, {uncertain});
    },
  };
}
