import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as contract from '../src/services/analytics-contract.js';

test('URL/referrer: preserves only approved attribution and removes personal/free data', () => {
  const raw='https://lurems.lat/private/person@example.test?utm_source=qa&utm_medium=qa&utm_campaign=qa_analytics&utm_content=qa&utm_term=qa&email=persona@example.test&gclid=secret#health';
  assert.equal(contract.sanitizedLocation(raw),'https://lurems.lat/?utm_source=qa&utm_medium=qa&utm_campaign=qa_analytics&utm_content=qa&utm_term=qa');
  for (const value of ['persona@example.test','51999999999','depresion','free_text','qa&email=x','%40']) {
    assert.equal(new URL(contract.sanitizedLocation('https://lurems.lat/?utm_campaign='+encodeURIComponent(value))).search,'');
  }
  assert.equal(contract.sanitizedLocation('https://lurems.lat/?utm_source=qa&utm_source=google'),'https://lurems.lat/');
  for (const url of ['javascript:alert(1)','https://attacker.test/','https://user:secret@lurems.lat/','http://lurems.lat/']) assert.equal(contract.sanitizedLocation(url),'https://lurems.lat/');
  assert.equal(contract.sanitizedLocation('https://lurems.lat/para-psicologos?rate=100&patients=10#calculadora'),'https://lurems.lat/para-psicologos');
  assert.equal(contract.sanitizedLocation('https://lurems.lat/para-psicologos/private'),'https://lurems.lat/');
  assert.equal(contract.sanitizedReferrer('https://www.google.com/search?q=person@example.test'),'https://www.google.com/');
  assert.equal(contract.sanitizedReferrer('https://person.private.test/health?x=y'),'');
});

test('event allowlists reject arbitrary events/values and strip payload data', () => {
  assert.equal(contract.eventParams('visitor_name',{}),null);
  assert.equal(contract.eventParams('section_view',{section_id:'free_input'}),null);
  assert.equal(contract.eventParams('cta_click',{cta_id:'hero_access',placement:'footer'}),null);
  assert.deepEqual(contract.eventParams('cta_click',{cta_id:'hero_access',placement:'hero',target:'mailto:private@example.test'}),{cta_id:'hero_access',placement:'hero',target:'waitlist'});
  const params=contract.eventParams('generate_lead',{method:'modal',origen_formulario:'modal',tipo_usuario:'Paciente',perfil_psicologo:contract.profiles[0],nombre:'Synthetic Name',email:'private@example.test',leadId:'private'});
  assert.deepEqual(params,{method:'modal',origen_formulario:'modal',tipo_usuario:'Paciente'});
  assert.deepEqual(contract.eventParams('lead_form_error',{error_type:'validation',error_code:'invalid_fields',origen_formulario:'modal',error_fields:'email,secret,nombre,email'}),{error_type:'validation',error_code:'invalid_fields',error_fields:'nombre,email',origen_formulario:'modal'});
});

test('footer separates the professional overview from professional income calculator clicks', () => {
  assert.notEqual(contract.navigationCta('/#para-psicologos', true), contract.navigationCta('/para-psicologos#calculadora', true));
  assert.deepEqual(contract.eventParams('cta_click',{
    cta_id:contract.navigationCta('/para-psicologos#calculadora', true),placement:'footer'
  }),{cta_id:'footer_income_projection',placement:'footer',target:'income_calculator'});
});

test('backend errors are classified without provider messages/details', () => {
  const cases={'already-exists':['duplicate','already_exists'],'invalid-argument':['validation','invalid_argument'],unavailable:['connectivity','unavailable'],'deadline-exceeded':['connectivity','deadline_exceeded'],'permission-denied':['permissions','permission_denied'],'resource-exhausted':['limit','resource_exhausted'],internal:['internal','internal'],unknown:['internal','internal']};
  for(const [code,[error_type,error_code]] of Object.entries(cases)) assert.deepEqual(contract.classifiedError({code:'functions/'+code,message:'private@example.test',details:{secret:'x'}}),{error_type,error_code});
});

const analyticsSource = await readFile(new URL('../src/services/analytics.js',import.meta.url),'utf8');
async function runtime({production=true,host='lurems.lat',blocked=false}={}) {
  const events=[],configs=[];
  const window={location:{hostname:host,href:'https://'+host+'/?utm_source=qa&utm_campaign=qa_analytics&email=private@example.test#anchor',pathname:'/'}};
  const sandbox={...contract,URL,window,document:{referrer:'https://www.google.com/search?q=private@example.test'},firebaseApp:{},isSupported:async()=>true,initializeAnalytics:(_app,c)=>{configs.push(c);if(blocked)throw Error('blocked');return {};},logEvent:(_a,name,params)=>events.push({name,params})};
  vm.createContext(sandbox);
  vm.runInContext(analyticsSource.replace(/^import .*;$/gm,'').replaceAll('import.meta.env.PROD',String(production)).replaceAll('export ', '')+'\nthis.api={trackEvent,trackPageView};',sandbox);
  return {...sandbox.api,events,configs};
}
test('one entry page_view; anchors/query changes do not add views; payload and init are safe',async()=>{
  const r=await runtime();r.trackPageView({path:'/',fullPath:'/?email=private@example.test'});r.trackPageView({path:'/',fullPath:'/#preguntas'});r.trackPageView({path:'/',fullPath:'/?utm_source=google'});
  await r.trackEvent('lead_form_view',{origen_formulario:'modal',email:'private@example.test'});
  assert.equal(r.events.filter(e=>e.name==='page_view').length,1);
  assert.equal(r.configs[0].config.send_page_view,false);
  assert.ok(!JSON.stringify([r.events,r.configs]).includes('private@example.test'));
  assert.ok(r.events[0].params.page_location.includes('utm_campaign=qa_analytics'));
});
test('nonproduction, unapproved domains and blocked Analytics are no-ops',async()=>{
  for(const options of [{production:false},{host:'localhost'},{host:'staging.lurems.lat'},{blocked:true}]) {
    const r=await runtime(options);await assert.doesNotReject(r.trackEvent('generate_lead',{method:'modal',origen_formulario:'modal',tipo_usuario:'Paciente'}));assert.equal(r.events.length,0);
  }
});

test('exposure excludes background tabs and supports sections taller than the viewport', async()=>{
  const source=await readFile(new URL('../src/services/analytics-exposure.js',import.meta.url),'utf8');
  const tasks=new Map(),handlers={};let sequence=0,views=0,opacity='1';
  const doc={visibilityState:'visible',body:{},addEventListener:(k,f)=>handlers[k]=f,removeEventListener:()=>{}};
  let rect={top:68,bottom:1500,left:0,right:390,width:390,height:1432};
  const element={isConnected:true,getClientRects:()=>[rect],getBoundingClientRect:()=>rect};
  const sandbox={getComputedStyle:()=>({opacity,visibility:'visible'}),window:{innerWidth:390,innerHeight:812,addEventListener:(k,f)=>handlers[k]=f,removeEventListener:()=>{}},document:doc,
    setTimeout:(f,ms)=>{tasks.set(++sequence,{f,ms});return sequence;},clearTimeout:id=>tasks.delete(id),requestAnimationFrame:f=>{f();return 1;},cancelAnimationFrame:()=>{},MutationObserver:class{observe(){}disconnect(){}}};
  vm.createContext(sandbox);vm.runInContext(source.replace('export function','function')+'\nthis.observe=observeExposure;',sandbox);
  const stop=sandbox.observe(element,()=>views++);
  assert.equal([...tasks.values()][0].ms,1000);
  doc.visibilityState='hidden';const first=[...tasks.keys()][0];const callback=tasks.get(first).f;tasks.delete(first);callback();assert.equal(views,0);
  stop();
  doc.visibilityState='visible';opacity='0';const stopHidden=sandbox.observe(element,()=>views++);assert.equal(tasks.size,0);stopHidden();
  opacity='1';sandbox.observe(element,()=>views++);
  [...tasks.values()].at(-1).f();assert.equal(views,1);
});

test('registration service rejects every response without explicit status created',async()=>{
  const source=await readFile(new URL('../src/services/leads.js',import.meta.url),'utf8');
  let response={status:'created'};
  const sandbox={firebaseApp:{},window:{location:{pathname:'/'}},getFunctions:()=>({}),connectFunctionsEmulator:()=>{throw Error('unexpected emulator setup');},httpsCallable:()=>async()=>({data:response})};
  vm.createContext(sandbox);
  vm.runInContext(source.replace(/^import .*;$/gm,'').replaceAll('import.meta.env.DEV','false').replaceAll('import.meta.env.VITE_USE_FIREBASE_EMULATORS','undefined').replaceAll('export ','')+'\nthis.submit=submitLead;',sandbox);
  const synthetic={nombre:'Prueba QA',email:'synthetic@example.test',tipoUsuario:'Paciente',origenFormulario:'modal'};
  await assert.doesNotReject(sandbox.submit(synthetic));
  for(const data of [{status:'duplicate'},{status:'accepted'}, {},undefined]) {response=data;await assert.rejects(sandbox.submit(synthetic),error=>error.code==='functions/internal');}
});
