import assert from "node:assert/strict";
import { test } from "node:test";
import { enabledPolicy } from "../src/emails/deliver.js";
import { createGraphTransport, retryAfterMs } from "../src/emails/graph.js";
const config = {tenantId: "11111111-1111-1111-1111-111111111111", clientId: "22222222-2222-2222-2222-222222222222",
  mailboxId: "33333333-3333-3333-3333-333333333333", clientSecret: "synthetic-only-never-real"};
const message = {to: "synthetic@example.test", subject: "Acceso temprano", text: "Texto sintético", html: "<p>Texto sintético</p>", messageId: "<synthetic@lurems.lat>"};
const tokenResponse = () => new Response(JSON.stringify({access_token: "synthetic-token", expires_in: 100}), {status: 200});

test("token vigente compartido, renovación antes de vencer, expiración y MIME sin SMTP", async () => {
  let time = 1000;
  let tokens = 0;
  let sends = 0;
  const transport = createGraphTransport(config, {now: () => time, fetchImpl: async (url, options) => {
    assert.equal(options.redirect, "error");
    assert.ok(options.signal instanceof AbortSignal);
    if (url.includes("/token")) {
      tokens++;
      assert.equal(options.body.get("grant_type"), "client_credentials");
      assert.equal(options.body.get("scope"), "https://graph.microsoft.com/.default");
      assert.equal(options.body.get("client_secret"), config.clientSecret);
      assert.equal(options.body.has("refresh_token"), false);
      return tokenResponse();
    }
    sends++;
    assert.equal(url, `https://graph.microsoft.com/v1.0/users/${config.mailboxId}/sendMail`);
    assert.equal(options.headers.Authorization, "Bearer synthetic-token");
    const mime = Buffer.from(options.body, "base64").toString();
    assert.match(mime, /multipart\/alternative/);
    assert.match(mime, /text\/plain/);
    assert.match(mime, /text\/html/);
    assert.match(mime, /From: Lurems <contacto@lurems.lat>/);
    assert.match(mime, /Reply-To: contacto@lurems.lat/);
    assert.match(mime, /Message-ID: <synthetic@lurems.lat>/);
    return new Response(null, {status: 202});
  }});
  await Promise.all(Array.from({length: 10}, () => transport.verify()));
  assert.equal(tokens, 1);
  time = 90000;
  await transport.send(message);
  assert.equal(tokens, 1);
  time = 91001;
  await transport.verify();
  assert.equal(tokens, 2);
  time = 300000;
  await transport.verify();
  assert.equal(tokens, 3);
  assert.equal(sends, 1);
});

test("202 aceptación; 401 invalida token; 403 definitivo; 429 respeta Retry-After", async () => {
  for (const status of [202, 401, 403, 429, 400, 408, 500, 503]) {
    let tokens = 0;
    let posts = 0;
    const transport = createGraphTransport(config, {fetchImpl: async url => {
      if (url.includes("/token")) { tokens++; return tokenResponse(); }
      posts++;
      return new Response(null, {status, headers: {"Retry-After": "120"}});
    }});
    await transport.verify();
    if (status === 202) assert.deepEqual(await transport.send(message), {status: 202});
    else await assert.rejects(transport.send(message), e => {
      assert.equal(e.retryable, [401, 429].includes(status));
      assert.equal(e.uncertain, [408, 500, 503].includes(status));
      if (status === 429) assert.equal(e.retryAfterMs, 120000);
      assert.doesNotMatch(e.message, /synthetic-token|synthetic-only/);
      return true;
    });
    await transport.verify();
    assert.equal(tokens, status === 401 ? 2 : 1);
    assert.equal(posts, 1);
  }
  assert.equal(retryAfterMs("Thu, 01 Jan 1970 00:01:00 GMT", 1000), 59000);
  assert.equal(retryAfterMs("garbage"), 0);
});

test("timeouts de token son seguros y los del POST son inciertos", async () => {
  for (const phase of ["token", "send"]) {
    const transport = createGraphTransport(config, {timeoutMs: 5, fetchImpl: async (url, {signal}) => {
      if (phase === "send" && url.includes("/token")) return tokenResponse();
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 100);
        signal.addEventListener("abort", () => {clearTimeout(timer); reject(new Error("synthetic-sensitive"));}, {once: true});
      });
    }});
    if (phase === "token") await assert.rejects(transport.verify(), e => e.retryable && !e.uncertain && e.code === "GRAPH_TOKEN_NETWORK");
    else await assert.rejects(transport.send(message), e => e.uncertain && !e.retryable && e.code === "GRAPH_RESULT_UNKNOWN");
  }
});

test("autenticación rechazada y respuestas malformadas no exponen cuerpos", async () => {
  for (const status of [400, 401, 403, 429, 500]) {
    const transport = createGraphTransport(config, {fetchImpl: async () => new Response("synthetic-sensitive", {status})});
    await assert.rejects(transport.verify(), e => {
      assert.equal(e.retryable, [429, 500].includes(status));
      assert.doesNotMatch(e.message, /sensitive/); return true;
    });
  }
  const transport = createGraphTransport(config, {fetchImpl: async () => new Response('{"expires_in":0}')});
  await assert.rejects(transport.verify(), {code: "GRAPH_TOKEN_RESPONSE"});
  assert.throws(() => createGraphTransport({...config, clientSecret: ""}), {code: "EMAIL_CONFIG"});
});


test("interruptor por defecto y corte ausente o sin zona horaria impiden envío", () => {
  assert.equal(enabledPolicy().enabled, false);
  assert.equal(enabledPolicy({enabled: true}).enabled, false);
  assert.equal(enabledPolicy({enabled: true, activationTime: "2026-11-21"}).enabled, false);
  assert.equal(enabledPolicy({enabled: "true", activationTime: "2026-11-21T00:00:00Z"}).enabled, false);
  assert.equal(enabledPolicy({enabled: true, activationTime: "2026-11-21T00:00:00Z"}).enabled, true);
});
