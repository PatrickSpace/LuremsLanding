// Manual, explicitly authorized production QA. Never included in npm test.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {maintenanceDb} from '../functions/scripts/firebase-admin-db.mjs';
if (!process.argv.includes('--send-authorized-tests')) throw new Error('EXPLICIT_REAL_TEST_AUTHORIZATION_REQUIRED');
const privateFile=new URL('../output/private-email-test-accounts.json',import.meta.url);
const state=JSON.parse(await readFile(privateFile,'utf8'));
const parameters=Object.fromEntries((await readFile(new URL('../functions/.env.luremslanding',import.meta.url),'utf8'))
  .split('\n').filter(line=>line.includes('=')&&!line.startsWith('#')).map(line=>{const i=line.indexOf('=');return [line.slice(0,i),line.slice(i+1)];}));
const allowed=(parameters.EARLY_ACCESS_TEST_RECIPIENTS||'').split(',');
assert.equal(parameters.EARLY_ACCESS_EMAIL_ENABLED,'true','SENDING_MUST_BE_ENABLED_WITH_TEST_FILTER');
assert.equal(state.accounts.length,3,'THREE_SYNTHETIC_ACCOUNTS_REQUIRED');
for (const account of state.accounts) assert.ok(allowed.includes(account.address),'TEST_RECIPIENT_NOT_ALLOWLISTED');
const args=['--firebase-cli-root','/opt/homebrew/lib/node_modules/firebase-tools'];
const db=maintenanceDb('luremslanding',args);
const report={projectId:'luremslanding',startedAt:new Date().toISOString(),scenarios:[],contactTest:null};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const endpoint='https://us-central1-luremslanding.cloudfunctions.net/submitLead';
const cases={patient:{tipoUsuario:'Paciente',perfilPsicologo:''},
  psychologist:{tipoUsuario:'Psicólogo',perfilPsicologo:'Psicólogo clínico independiente'},
  interested_non_psychologist:{tipoUsuario:'Psicólogo',perfilPsicologo:'No soy psicólogo pero me interesa el proyecto'}};
async function register(account) {
  const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://lurems.lat'},
    body:JSON.stringify({data:{nombre:'Prueba <Lurems> & QA',email:account.address,...cases[account.scenario],origenFormulario:'home-inline',pagePath:'/'}}),
    signal:AbortSignal.timeout(75000)});
  const result=await response.json();
  return {httpStatus:response.status,status:result.result?.status,error:result.error?.status};
}
async function jobFor(account) {
  const leads=await db.collection('leads').where('email','==',account.address).select('tipoUsuario').limit(3).get();
  const matches=leads.docs.filter(d=>d.data().tipoUsuario===cases[account.scenario].tipoUsuario);
  assert.equal(matches.length,1,'EXPECTED_ONE_TEST_LEAD');
  return db.collection('leadEmails').doc(matches[0].id);
}
async function waitJob(ref) {
  const deadline=Date.now()+180000;
  while (Date.now()<deadline) {
    const job=(await ref.get()).data();
    if (['accepted','failed','needs_review'].includes(job?.status)) return {status:job.status,errorCode:job.errorCode||null,attempts:job.attempts};
    await pause(2000);
  }
  return {status:'pending_or_in_progress'};
}
async function inbox(account) {
  const headers={Authorization:'Bearer '+account.token};
  const deadline=Date.now()+120000;
  while (Date.now()<deadline) {
    const response=await fetch('https://api.mail.tm/messages',{headers,signal:AbortSignal.timeout(15000)});
    if (response.status===429) {await pause(15000);continue;}
    assert.equal(response.status,200,'INBOX_QUERY_FAILED');
    const list=(await response.json())['hydra:member'];
    if (list?.length) {
      assert.equal(list.length,1,'EXPECTED_ONE_MESSAGE_IN_TEST_INBOX');
      const detailResponse=await fetch('https://api.mail.tm/messages/'+encodeURIComponent(list[0].id),{headers,signal:AbortSignal.timeout(15000)});
      assert.equal(detailResponse.status,200,'INBOX_MESSAGE_FAILED');
      const detail=await detailResponse.json();
      assert.equal(detail.from?.address?.toLowerCase(),'contacto@lurems.lat','WRONG_SENDER');
      const html=Array.isArray(detail.html)?detail.html.join('\n'):detail.html||'';
      assert.ok(html.includes('&lt;Lurems&gt;')&&html.includes('&amp;'),'NAME_NOT_ESCAPED');
      assert.ok(detail.text?.includes('Prueba <Lurems> & QA'),'TEXT_ALTERNATIVE_MISSING');
      if (account.scenario==='interested_non_psychologist') assert.ok(!/como psicólogo|lista profesional/.test(detail.text),'NEUTRAL_COPY_REQUIRED');
      if (account.scenario==='psychologist') assert.ok(detail.text.includes('lista para psicólogos'),'PROFESSIONAL_COPY_REQUIRED');
      const sourceResponse=await fetch('https://api.mail.tm/sources/'+encodeURIComponent(list[0].id),{headers,signal:AbortSignal.timeout(15000)});
      let checks={};
      if (sourceResponse.ok) {
        const source=(await sourceResponse.json()).data||'';
        checks={multipartAlternative:/multipart\/alternative/i.test(source),replyTo:/^Reply-To:.*contacto@lurems\.lat/im.test(source),
          spfPass:/spf=pass/i.test(source),dkimPass:/dkim=pass/i.test(source),dmarcPass:/dmarc=pass/i.test(source)};
        assert.equal(checks.replyTo,true,'REPLY_TO_MISSING');
      }
      return {received:true,senderMatches:true,htmlAndTextVerified:true,...checks};
    }
    await pause(5000);
  }
  return {received:false};
}
try {
  for (const account of state.accounts) {
    const result={scenario:account.scenario};
    result.registration=await register(account);
    assert.ok(result.registration.status==='created'||result.registration.error==='ALREADY_EXISTS','TEST_REGISTRATION_FAILED');
    const ref=await jobFor(account);
    result.worker=await waitJob(ref);
    report.scenarios.push(result);
    await writeFile(new URL('../output/real-email-test-report.json',import.meta.url),JSON.stringify(report,null,2),{mode:0o600});
    assert.equal(result.worker.status,'accepted','MICROSOFT_ACCEPTANCE_NOT_CONFIRMED');
    result.inbox=await inbox(account);
    assert.equal(result.inbox.received,true,'REAL_RECEIPT_NOT_CONFIRMED');
    const duplicate=await register(account);
    assert.equal(duplicate.error,'ALREADY_EXISTS','DUPLICATE_MUST_BE_REJECTED');
    result.duplicateRejected=true;
    console.log(JSON.stringify(result));
    await writeFile(new URL('../output/real-email-test-report.json',import.meta.url),JSON.stringify(report,null,2),{mode:0o600});
    await pause(7000);
  }
  if (process.argv.includes('--contact-test')) {
    assert.ok(allowed.includes('contacto@lurems.lat'));
    const account={address:'contacto@lurems.lat',scenario:'patient'};
    const registration=await register(account);
    if (registration.status==='created') report.contactTest={registration:registration.status,worker:await waitJob(await jobFor(account)),receipt:'user_verification_required'};
    else {assert.equal(registration.error,'ALREADY_EXISTS','CONTACT_REGISTRATION_FAILED');report.contactTest={registration:registration.error,sent:false,reason:'existing_registration_preserved'};}
    console.log(JSON.stringify({contactTest:report.contactTest}));
  }
  report.finishedAt=new Date().toISOString();
  await writeFile(new URL('../output/real-email-test-report.json',import.meta.url),JSON.stringify(report,null,2),{mode:0o600});
} catch(error) {
  const firstLine=String(error.message||'').split('\n')[0];
  report.failureCode=/^[A-Z_]+$/.test(firstLine)?firstLine:'REAL_EMAIL_TESTS_INCOMPLETE';
  await writeFile(new URL('../output/real-email-test-report.json',import.meta.url),JSON.stringify(report,null,2),{mode:0o600});
  console.error(report.failureCode+': inspect sanitized report; do not resend uncertain jobs');
  process.exitCode=1;
} finally {await db.terminate();}
