// Explicitly invoked administrative QA helper. No lead creation and no mail sending.
import { mkdir, readFile, writeFile, chmod } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
if (!process.argv.includes('--create')) throw new Error('Pass --create only for authorized real tests');
const file = new URL('../output/private-email-test-accounts.json', import.meta.url);
await mkdir(new URL('../output/', import.meta.url), {recursive:true});
let state;
try { state=JSON.parse(await readFile(file,'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; state={purpose:'Synthetic Lurems welcome QA',accounts:[]}; }
const save = async () => { await writeFile(file,JSON.stringify(state),{mode:0o600}); await chmod(file,0o600); };
async function request(path, body) {
  for (let attempt=0; attempt<3; attempt++) {
    const response=await fetch('https://api.mail.tm'+path,{method:body?'POST':'GET',
      headers:{'Content-Type':'application/json','Accept':'application/ld+json'},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
    if (response.status===429 && attempt<2) {
      const seconds=Number(response.headers.get('retry-after'));
      const delay=Number.isFinite(seconds)&&seconds>0?Math.min(seconds,30)*1000:15000;
      await new Promise(resolve=>setTimeout(resolve,delay)); continue;
    }
    if (!response.ok) throw new Error('TEMP_MAIL_HTTP_'+response.status);
    return response.json();
  }
}
try {
  const domains=await request('/domains');
  const domain=domains['hydra:member'].find(d=>d.isActive)?.domain;
  if (!domain) throw new Error('TEMP_MAIL_NO_ACTIVE_DOMAIN');
  for (const scenario of ['patient','psychologist','interested_non_psychologist']) {
    let account=state.accounts.find(a=>a.scenario===scenario);
    if (!account) {
      const address='lurems-qa-'+randomBytes(8).toString('hex')+'@'+domain;
      const password=randomBytes(32).toString('base64url');
      const created=await request('/accounts',{address,password});
      account={scenario,id:created.id,address,password};state.accounts.push(account);await save();
    }
    if (!account.token) {
      await new Promise(resolve=>setTimeout(resolve,1200));
      account.token=(await request('/token',{address:account.address,password:account.password})).token;await save();
    }
    await new Promise(resolve=>setTimeout(resolve,1200));
  }
  console.log(JSON.stringify({temporaryAccountsPrepared:state.accounts.filter(a=>a.token).length,realMessagesSent:0}));
} catch(error) {
  console.error(/^TEMP_MAIL_/.test(error.message)?error.message:'TEMP_MAIL_PREPARATION_FAILED');
  process.exitCode=1;
}
