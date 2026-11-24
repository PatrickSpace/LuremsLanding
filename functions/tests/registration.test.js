import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createHash } from "node:crypto";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { validateLeadRequest } from "../src/lead-validation.js";
import { registerLead } from "../src/register-lead.js";
import { recoverEarlyAccessEmails } from "../src/emails/recover.js";
import { reviewEmailJob } from "../src/review-email.js";
import { migrateIndexStep } from "../src/migrate-index.js";
import { deliverEarlyAccessEmail } from "../src/emails/deliver.js";

// Never run database fixtures or cleanup against a real project.
if (process.env.GCLOUD_PROJECT !== "demo-luremslanding"
  || process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") {
  throw new Error("Run using npm run test:integration with demo-luremslanding emulators only");
}
const app = initializeApp({ projectId: "demo-luremslanding" });
const db = getFirestore(app);
const endpoint = "http://127.0.0.1:5001/demo-luremslanding/us-central1/submitLead";
const profiles = ["Psicólogo clínico independiente", "Psicólogo clínico dependiente", "Psicólogo con otra especialidad", "No soy psicólogo pero me interesa el proyecto"];
const base = { nombre: "Persona sintética", email: "persona@example.test", tipoUsuario: "Paciente", perfilPsicologo: "", origenFormulario: "home-inline", pagePath: "/" };
let serial = 0;
const uniqueEmail = () => `synthetic-${++serial}@example.test`;
const keyFor = email => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const messages = {
  Paciente: "Ya te has registrado con este correo como paciente.",
  "Psicólogo": "Ya te has registrado con este correo como psicólogo.",
  ambos: "Ya te has registrado con este correo como paciente y psicólogo.",
};

async function call(data) {
  const response = await fetch(endpoint, {
    method: "POST", headers: {"Content-Type": "application/json", Origin: "http://127.0.0.1:4173"},
    body: JSON.stringify({data}), signal: AbortSignal.timeout(75000),
  });
  return {status: response.status, body: await response.json()};
}

async function records(email) {
  const result = await db.collection("leads").get();
  return result.docs.filter(doc => doc.data().email.trim().toLowerCase() === email).map(doc => ({id: doc.id, ...doc.data()}));
}

before(async () => {
  // Clear only the isolated, in-memory demo database.
  await fetch("http://127.0.0.1:8080/emulator/v1/projects/demo-luremslanding/databases/(default)/documents", {method: "DELETE"});
});
after(async () => { await db.terminate(); await deleteApp(app); });

test("callable: las ocho combinaciones consideran histórico y conservan cada tipo", async () => {
  for (const existing of [[], ["Paciente"], ["Psicólogo"], ["Paciente", "Psicólogo"]]) {
    for (const requested of ["Paciente", "Psicólogo"]) {
      const email = uniqueEmail();
      const old = [];
      for (const type of existing) {
        const ref = db.collection("leads").doc();
        const data = {...base, nombre: `Nombre anterior ${type}`, email: `  ${email.toUpperCase()}  `, tipoUsuario: type,
          perfilPsicologo: type === "Psicólogo" ? profiles[1] : "", createdAt: Timestamp.fromMillis(1000)};
        await ref.set(data);
        old.push({ref, data});
      }
      const result = await call({...base, email: ` ${email.toUpperCase()} `, tipoUsuario: requested,
        perfilPsicologo: requested === "Psicólogo" ? profiles[0] : ""});
      const duplicate = existing.includes(requested);
      if (duplicate) {
        assert.equal(result.status, 409);
        assert.equal(result.body.error.status, "ALREADY_EXISTS");
        assert.equal(result.body.error.message, messages[existing.length === 2 ? "ambos" : requested]);
        assert.deepEqual(result.body.error.details, {kind: "duplicate", types: existing});
      } else {
        assert.equal(result.status, 200);
        assert.deepEqual(result.body.result, {status: "created"});
      }
      const saved = await records(email);
      assert.equal(saved.length, existing.length + (duplicate ? 0 : 1));
      for (const previous of old) assert.deepEqual((await previous.ref.get()).data(), previous.data);
      if (!duplicate) {
        const created = saved.find(record => !old.some(previous => previous.ref.id === record.id));
        assert.equal(created.email, email);
        assert.equal(created.perfilPsicologo, requested === "Psicólogo" ? profiles[0] : "");
        assert.ok(created.createdAt instanceof Timestamp);
      }
    }
  }
});

test("callable: tipos adicionales, perfil y duplicado de ambos tras registros nuevos", async () => {
  for (const first of ["Paciente", "Psicólogo"]) {
    const email = uniqueEmail();
    const second = first === "Paciente" ? "Psicólogo" : "Paciente";
    for (const tipoUsuario of [first, second]) {
      if (first === "Paciente" && tipoUsuario === "Psicólogo") {
        const invalid = await call({...base, email, tipoUsuario, perfilPsicologo: ""});
        assert.equal(invalid.status, 400);
        assert.equal((await records(email)).length, 1);
      }
      const response = await call({...base, email, tipoUsuario, perfilPsicologo: profiles[2]});
      assert.equal(response.status, 200);
    }
    for (const tipoUsuario of [first, second]) {
      const response = await call({...base, email, tipoUsuario, perfilPsicologo: profiles[0]});
      assert.equal(response.status, 409);
      assert.equal(response.body.error.message, messages.ambos);
    }
    const saved = await records(email);
    assert.equal(saved.length, 2);
    assert.equal(saved.find(r => r.tipoUsuario === "Paciente").perfilPsicologo, "");
    assert.equal(saved.find(r => r.tipoUsuario === "Psicólogo").perfilPsicologo, profiles[2]);
  }
});

test("callable: validaciones se aplican sin confiar en el navegador", async () => {
  const email = uniqueEmail();
  for (const invalid of [
    {nombre: " "}, {nombre: "A"}, {nombre: "x".repeat(101)}, {email: "bad"}, {email: "a @example.test"},
    {email: `${"x".repeat(250)}@example.test`}, {tipoUsuario: "Otro"},
    {tipoUsuario: "Psicólogo", perfilPsicologo: ""}, {tipoUsuario: "Psicólogo", perfilPsicologo: "inventado"},
    {origenFormulario: "waitlist"}, {pagePath: "https://otro.test/"}, {pagePath: "/?email=synthetic@example.test"},
    {createdAt: "client-time"},
  ]) {
    const response = await call({...base, email, ...invalid});
    assert.equal(response.status, 400);
    assert.equal(response.body.error.status, "INVALID_ARGUMENT");
  }
  assert.equal((await records(email)).length, 0);
  assert.equal((await db.collection("leadRegistrations").doc(keyFor(email)).get()).exists, false);
  for (const perfilPsicologo of profiles) assert.equal(validateLeadRequest({...base, tipoUsuario: "Psicólogo", perfilPsicologo}).success, true);
});

test("callable: 8 solicitudes simultáneas del mismo tipo crean exactamente un lead", async () => {
  for (const tipoUsuario of ["Paciente", "Psicólogo"]) {
    const email = uniqueEmail();
    const responses = await Promise.all(Array.from({length: 8}, (_, index) => call({
      ...base, email: index % 2 ? ` ${email.toUpperCase()} ` : email, tipoUsuario, perfilPsicologo: profiles[0],
    })));
    assert.equal(responses.filter(r => r.status === 200).length, 1);
    assert.equal(responses.filter(r => r.status === 409).length, 7);
    const saved = await records(email);
    assert.equal(saved.length, 1);
    const job = (await db.collection("leadEmails").doc(saved[0].id).get()).data();
    assert.equal(job.leadId, saved[0].id);
    assert.equal(job.version, 2);
    assert.equal(job.attempts, 0);
    assert.ok(job.createdAt instanceof Timestamp);
    assert.ok(job.recoverAt instanceof Timestamp);
  }
});

test("callable: tipos distintos concurrentes conservan dos leads y el perfil", async () => {
  const email = uniqueEmail();
  const responses = await Promise.all(Array.from({length: 8}, (_, index) => call({
    ...base, email, tipoUsuario: index % 2 ? "Psicólogo" : "Paciente", perfilPsicologo: profiles[3],
  })));
  assert.equal(responses.filter(r => r.status === 200).length, 2);
  assert.equal(responses.filter(r => r.status === 409).length, 6);
  const saved = await records(email);
  assert.equal(saved.length, 2);
  assert.equal(saved.find(r => r.tipoUsuario === "Psicólogo").perfilPsicologo, profiles[3]);
  assert.deepEqual((await db.collection("leadRegistrations").doc(keyFor(email)).get()).data().types, ["Paciente", "Psicólogo"]);
});

test("callable: agregar psicólogo concurrentemente a paciente histórico crea solo un registro adicional", async () => {
  const email = uniqueEmail();
  const ref = db.collection("leads").doc();
  const old = {...base, email: ` ${email.toUpperCase()} `, createdAt: Timestamp.fromMillis(1000)};
  await ref.set(old);
  const responses = await Promise.all(Array.from({length: 8}, () => call({
    ...base, email, tipoUsuario: "Psicólogo", perfilPsicologo: profiles[0],
  })));
  assert.equal(responses.filter(r => r.status === 200).length, 1);
  assert.equal(responses.filter(r => r.status === 409).length, 7);
  assert.equal((await records(email)).length, 2);
  assert.deepEqual((await ref.get()).data(), old);
});

test("callable: múltiples duplicados históricos no se reescriben ni amplían", async () => {
  const email = uniqueEmail();
  for (const variant of [email, email.toUpperCase(), ` ${email} `]) {
    await db.collection("leads").add({...base, email: variant, createdAt: Timestamp.fromMillis(1000)});
  }
  assert.equal((await call({...base, email})).status, 409);
  assert.equal((await records(email)).length, 3);
  assert.equal((await call({...base, email, tipoUsuario: "Psicólogo", perfilPsicologo: profiles[0]})).status, 200);
  assert.equal((await records(email)).length, 4);
});

test("índice inconsistente y errores de almacenamiento nunca se toman como disponibilidad", async () => {
  const email = uniqueEmail();
  await db.collection("leadRegistrations").doc(keyFor(email)).set({version: 1, types: ["Otro"]});
  assert.equal((await call({...base, email})).status, 500);
  assert.equal((await records(email)).length, 0);
  for (const code of [7, 14]) {
    let reads = 0;
    let writes = 0;
    const failingDb = {
      collection: () => ({doc: () => ({}), select: () => ({})}),
      runTransaction: async callback => callback({
        get: async () => { if (++reads <= 2) return {exists: false, data: () => undefined}; throw {code}; },
        create: () => { writes++; }, set: () => { writes++; },
      }),
    };
    await assert.rejects(registerLead(failingDb, {...base, email}), error => error.code === code);
    assert.equal(reads, 3);
    assert.equal(writes, 0);
  }
  await db.collection("leadRegistrations").doc(keyFor(email)).delete();
});

test("reglas: cliente público no puede leer ni escribir leads o índice", async () => {
  const root = "http://127.0.0.1:8080/v1/projects/demo-luremslanding/databases/(default)/documents";
  for (const collection of ["leads", "leadRegistrations", "leadEmails", "emailTestDeliveries"]) {
    assert.equal((await fetch(`${root}/${collection}`)).status, 403);
    assert.equal((await fetch(`${root}/${collection}/synthetic`)).status, 403);
    assert.equal((await fetch(`${root}/${collection}?documentId=synthetic`, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({fields: {email: {stringValue: "synthetic@example.test"}}}),
    })).status, 403);
    assert.equal((await fetch(`${root}/${collection}/synthetic`, {method: "DELETE"})).status, 403);
  }
});

async function manualJob(extra = {}) {
  const ref = db.collection("leads").doc();
  await ref.set({...base, email: uniqueEmail(), createdAt: Timestamp.fromMillis(1000)});
  const jobRef = db.collection("emailDeliveryTestJobs").doc(ref.id);
  await jobRef.set({leadId: ref.id, version: 2, status: "pending", attempts: 0,
    createdAt: Timestamp.fromMillis(1000), recoverAt: Timestamp.fromMillis(1000), ...extra});
  return jobRef;
}
const policy = {enabled: true, cutoff: 0};
// The trigger has a separate gate; mocked jobs share this gate to test concurrency.
const workerDb = {
  collection: name => db.collection(name === "leadEmailControl" ? "emailTestControl" : name),
  runTransaction: callback => db.runTransaction(callback),
};
let clock = Date.now();
const now = () => clock;
async function resetGate() { clock += 1000000; await db.collection("emailTestControl").doc("mailbox").delete(); }
const accepted = async () => ({status: 202});
const transport = send => () => ({verify: async () => true, send});
const deliver = args => deliverEarlyAccessEmail({db: workerDb, policy, now, ...args});

test("registro nuevo mantiene correo pendiente cuando interruptor está apagado; histórico sin trabajo", async () => {
  const email = uniqueEmail();
  assert.equal((await call({...base, email})).status, 200);
  const record = (await records(email))[0];
  const ref = db.collection("leadEmails").doc(record.id);
  await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal((await ref.get()).data().status, "pending");
  let sends = 0;
  await deliverEarlyAccessEmail({db, jobRef: ref, createTransport: transport(async () => {sends++; return {status: 202};})});
  assert.equal(sends, 0);
  const legacy = db.collection("leads").doc();
  await legacy.set({...base, email: uniqueEmail(), createdAt: Timestamp.fromMillis(1000)});
  assert.equal((await db.collection("leadEmails").doc(legacy.id).get()).exists, false);
});

test("workers concurrentes y replay no envían dos veces", async () => {
  await resetGate();
  const jobRef = await manualJob();
  let sends = 0;
  const createTransport = transport(async () => {sends++; return {status: 202};});
  const outcomes = await Promise.allSettled(Array.from({length: 8}, () => deliver({jobRef, createTransport})));
  assert.ok(outcomes.every(r => r.status === "fulfilled" || r.reason.code === "EMAIL_BUSY"));
  await deliver({jobRef, createTransport});
  assert.equal(sends, 1);
  assert.equal((await jobRef.get()).data().status, "accepted");
  assert.equal((await jobRef.get()).data().attempts, 1);
});

test("preflight seguro respeta demora y conserva el lead; credenciales fallan sin POST", async () => {
  await resetGate();
  const jobRef = await manualJob();
  let sends = 0;
  await deliver({jobRef, createTransport: () => ({verify: async () => {throw {code: "GRAPH_TOKEN_NETWORK", retryable: true, message: "synthetic-sensitive"};}})});
  const job = (await jobRef.get()).data();
  assert.equal(job.status, "pending");
  assert.ok(!JSON.stringify(job).includes("sensitive"));
  const createTransport = transport(async () => {sends++; return {status: 202};});
  await deliver({jobRef, createTransport});
  assert.equal(sends, 0);
  clock += 30001;
  await deliver({jobRef, createTransport});
  assert.equal(sends, 1);
  assert.ok((await db.collection("leads").doc(jobRef.id).get()).exists);
  for (const code of ["EMAIL_CONFIG", "GRAPH_TOKEN_AUTH"]) {
    const bad = await manualJob();
    await deliver({jobRef: bad, createTransport: () => ({verify: async () => {throw {code};}, send: async () => {sends++;}})});
    assert.equal((await bad.get()).data().status, "failed");
  }
  assert.equal(sends, 1);
});

test("202 aceptado, 401 seguro, 403 definitivo, 429 y Retry-After, 5xx y timeout inciertos", async () => {
  for (const status of [202, 401, 403, 429, 500, "timeout"]) {
    await resetGate();
    const jobRef = await manualJob();
    let sends = 0;
    const createTransport = transport(async () => {
      sends++;
      if (status === 202) return {status: 202};
      throw {code: [500, "timeout"].includes(status) ? "GRAPH_RESULT_UNKNOWN" : `GRAPH_${status}`,
        uncertain: [500, "timeout"].includes(status), retryable: [401, 429].includes(status), retryAfterMs: 120000};
    });
    await deliver({jobRef, createTransport});
    const job = (await jobRef.get()).data();
    assert.equal(job.status, status === 202 ? "accepted" : [401, 429].includes(status) ? "pending" : status === 403 ? "failed" : "needs_review");
    await deliver({jobRef, createTransport});
    assert.equal(sends, 1);
    if ([401, 429].includes(status)) {
      assert.ok(job.nextAttemptAt.toMillis() >= clock + 120000);
      clock += 120001;
      await deliver({jobRef, createTransport: transport(accepted)});
      assert.equal((await jobRef.get()).data().status, "accepted");
    }
  }
});

test("máximo cinco intentos seguros sin alterar inscripción", async () => {
  await resetGate();
  const jobRef = await manualJob();
  let sends = 0;
  for (let i = 0; i < 8; i++) {
    await deliver({jobRef, createTransport: transport(async () => {sends++; throw {code: "GRAPH_429", retryable: true};})});
    clock += 1000000;
  }
  assert.equal(sends, 5);
  assert.equal((await jobRef.get()).data().status, "failed");
});

test("preparación vencida recuperable y worker antiguo excluido", async () => {
  await resetGate();
  const jobRef = await manualJob();
  let entered, release;
  const started = new Promise(resolve => {entered = resolve;});
  let sends = 0;
  const first = deliver({jobRef, createTransport: () => ({verify: async () => {entered(); await new Promise(resolve => {release = resolve;});}, send: async () => {sends++; return {status: 202};}})});
  await started;
  clock += 120001;
  await deliver({jobRef, createTransport: transport(async () => {sends++; return {status: 202};})});
  release();
  await assert.rejects(first, {code: "EMAIL_BUSY"});
  assert.equal(sends, 1);
});

test("sending vencido y fallo del commit posterior a 202 nunca reenvían", async () => {
  await resetGate();
  const expired = await manualJob({status: "sending", attemptId: "expired", leaseUntil: Timestamp.fromMillis(1), attempts: 1});
  await deliver({jobRef: expired, createTransport: () => {throw new Error("must not send");}});
  assert.equal((await expired.get()).data().status, "needs_review");
  const jobRef = await manualJob();
  let sends = 0;
  const createTransport = transport(async () => {sends++; return {status: 202};});
  const failingDb = {collection: name => workerDb.collection(name), runTransaction: callback => db.runTransaction(tx => callback({
    get: ref => tx.get(ref), set: (ref, value) => tx.set(ref, value), update: (ref, value) => {
      if (value.status === "accepted") throw new Error("synthetic commit failure");
      return tx.update(ref, value);
    },
  }))};
  await assert.rejects(deliver({db: failingDb, jobRef, createTransport}));
  assert.equal((await jobRef.get()).data().status, "sending");
  clock += 120001;
  await deliver({jobRef, createTransport});
  assert.equal(sends, 1);
  assert.equal((await jobRef.get()).data().status, "needs_review");
});

test("ritmo global: carreras, reintentos y dos workers comparten pausa de 6 segundos", async () => {
  await resetGate();
  const jobs = await Promise.all(Array.from({length: 12}, () => manualJob()));
  const starts = [];
  const createTransport = transport(async () => {starts.push(clock); return {status: 202};});
  await Promise.all(jobs.map(jobRef => deliver({jobRef, createTransport})));
  assert.equal(starts.length, 1);
  // A loser can observe the in-flight lease before the winner releases it.
  // Conservatively deferred jobs stay safe until that reservation expires.
  clock += 126000;
  for (let i = 0; i < 10; i++) {
    clock += 6000;
    for (const jobRef of jobs) await deliver({jobRef, createTransport});
  }
  assert.equal(starts.length, 11);
  assert.equal(starts.filter(time => time >= starts[1] && time < starts[1] + 60000).length, 10);
  for (const start of starts) assert.ok(starts.filter(time => time >= start && time < start + 60000).length <= 10);
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= 6000);
  const pending = (await Promise.all(jobs.map(ref => ref.get()))).filter(doc => doc.data().status === "pending");
  assert.equal(pending.length, 1);
  assert.ok(pending.every(doc => doc.data().attempts === 0));
});

test("recuperación acotada procesa pendientes seguros apagados y excluye histórico/terminales", async () => {
  await resetGate();
  const cutoff = clock - 1000;
  const recoveryDb = {collection: name => name === "leadEmails" ? db.collection("recoveryTestJobs") : workerDb.collection(name),
    runTransaction: callback => db.runTransaction(callback)};
  const refs = [];
  for (const extra of [
    {}, {version: 1}, {createdAt: Timestamp.fromMillis(cutoff - 1)},
    {status: "needs_review", recoverAt: undefined},
    {status: "sending", leaseUntil: Timestamp.fromMillis(1), attempts: 1},
  ]) {
    const source = await manualJob();
    const ref = db.collection("recoveryTestJobs").doc(source.id);
    const data = {...(await source.get()).data(), createdAt: Timestamp.fromMillis(clock), recoverAt: Timestamp.fromMillis(clock), ...extra};
    if (!data.recoverAt) delete data.recoverAt;
    await ref.set(data); refs.push(ref);
  }
  let sends = 0;
  const options = {db: recoveryDb, policy: {enabled: false, cutoff}, now, createTransport: transport(async () => {sends++; return {status: 202};})};
  assert.equal((await recoverEarlyAccessEmails(options)).examined, 0);
  assert.equal(sends, 0);
  const result = await recoverEarlyAccessEmails({...options, policy: {enabled: true, cutoff}});
  assert.equal(result.examined, 2);
  assert.equal(sends, 1);
  assert.equal((await refs[0].get()).data().status, "accepted");
  assert.equal((await refs[1].get()).data().status, "pending");
  assert.equal((await refs[2].get()).data().status, "pending");
  assert.equal((await refs[4].get()).data().status, "needs_review");
  assert.equal((await recoverEarlyAccessEmails({...options, policy: {enabled: true, cutoff}})).examined, 0);
});

test("migración privada paginada reanudable comprueba cobertura antes del corte", async () => {
  const migration = db.collection("leadSystem").doc("indexMigration");
  await assert.rejects(migrateIndexStep(db, "complete"));
  const jobsBefore = (await db.collection("leadEmails").get()).size;
  await migrateIndexStep(db, "pause");
  await assert.rejects(registerLead(db, {...base, email: uniqueEmail()}), e => e.code === 14);
  for (let i = 0; i < 100; i++) {
    const result = await migrateIndexStep(db, "backfill", 10);
    if (result.phase === "verify") break;
    if (i === 99) assert.fail("pagination did not finish");
  }
  await assert.rejects(migrateIndexStep(db, "complete"), /COVERAGE_NOT_VERIFIED/);
  const firstLegacy = (await db.collection("leads").orderBy("__name__").limit(1).get()).docs[0].data();
  const missingIndex = db.collection("leadRegistrations").doc(keyFor(firstLegacy.email));
  const savedIndex = (await missingIndex.get()).data();
  await missingIndex.delete();
  await assert.rejects(migrateIndexStep(db, "verify", 10), /COVERAGE_MISSING/);
  await missingIndex.set(savedIndex);

  for (let i = 0; i < 100; i++) {
    const result = await migrateIndexStep(db, "verify", 10);
    if (result.phase === "covered") break;
    if (i === 99) assert.fail("verification did not finish");
  }
  assert.equal((await db.collection("leadEmails").get()).size, jobsBefore);
  await migrateIndexStep(db, "complete");
  assert.equal((await migration.get()).data().mode, "complete");
  // A new missing index no longer scans historical leads after verified cutoff.
  const noScanDb = {runTransaction: callback => db.runTransaction(callback), collection: name => {
    const collection = db.collection(name);
    if (name !== "leads") return collection;
    return {doc: () => collection.doc(), select: () => {throw new Error("Historical scan after cutoff");}};
  }};
  assert.equal((await registerLead(noScanDb, {...base, email: uniqueEmail()})).status, "created");
  assert.equal((await registerLead(db, {...base, email: firstLegacy.email.trim().toLowerCase(), tipoUsuario: firstLegacy.tipoUsuario})).status, "duplicate");
});


test("revisión privada exige evidencia antes de reintentar un resultado incierto", async () => {
  const ref = db.collection("leadEmails").doc();
  await ref.set({version: 2, status: "needs_review", leadId: ref.id, attempts: 1, createdAt: Timestamp.now()});
  await assert.rejects(reviewEmailJob(db, ref.id, "retry-safe"), /CONFIRM_NON_ACCEPTANCE_REQUIRED/);
  assert.equal((await ref.get()).data().status, "needs_review");
  await reviewEmailJob(db, ref.id, "retry-safe", true);
  assert.equal((await ref.get()).data().status, "pending");
  assert.ok((await ref.get()).data().recoverAt instanceof Timestamp);
  await assert.rejects(reviewEmailJob(db, ref.id, "retry-safe", true), /REVIEW_STATE_REQUIRED/);
});

test("worker selecciona las tres variantes desde el lead y escapa su nombre", async () => {
  await resetGate();
  for (const [tipoUsuario, perfilPsicologo] of [["Paciente", ""], ["Psicólogo", profiles[0]], ["Psicólogo", profiles[3]]]) {
    const jobRef = await manualJob();
    await db.collection("leads").doc(jobRef.id).update({nombre: "<Persona> & sintética", tipoUsuario, perfilPsicologo});
    let captured;
    await deliver({jobRef, createTransport: transport(async message => {captured = message; return {status: 202};})});
    assert.ok(captured);
    assert.match(captured.html, /&lt;Persona&gt; &amp; sintética/);
    assert.match(captured.text, /<Persona> & sintética/);
    if (perfilPsicologo === profiles[3]) assert.doesNotMatch(captured.text, /como psicólogo/);
    assert.match(captured.messageId, /@lurems.lat>$/);
    clock += 6000;
  }
});


test("pruebas reales retienen destinatarios ajenos sin consumir intentos", async () => {
  await resetGate();
  const jobRef = await manualJob();
  let sends = 0;
  const createTransport = transport(async () => {sends++; return {status: 202};});
  await deliver({jobRef, createTransport, policy: {...policy, testRecipients: ["other-synthetic@example.test"]}});
  assert.equal(sends, 0);
  const held = (await jobRef.get()).data();
  assert.equal(held.status, "pending");
  assert.equal(held.attempts, 0);
  assert.equal(held.heldForTest, true);
  clock += 600001;
  const email = (await db.collection("leads").doc(jobRef.id).get()).data().email;
  await deliver({jobRef, createTransport, policy: {...policy, testRecipients: [email]}});
  assert.equal(sends, 1);
  assert.equal((await jobRef.get()).data().status, "accepted");
});
