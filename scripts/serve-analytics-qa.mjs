// Local QA server only. No production SDK event or real backend is reachable here.
// Run real Firebase Functions/Firestore emulators with project demo-luremslanding.
import {createServer} from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
if (!process.argv.includes('--capture-only')) throw Error('QA_CAPTURE_FLAG_REQUIRED');
const root = new URL('../',import.meta.url).pathname;
const sdk = `
const events=[];
document.addEventListener('click',e=>{if(e.target.closest?.('[data-analytics-contact]'))e.preventDefault();},true);
function render(){let node=document.getElementById('qa-analytics-events');if(!node){node=document.createElement('pre');node.id='qa-analytics-events';node.hidden=true;document.body.append(node);}node.textContent=JSON.stringify(events);}
export async function isSupported(){return true;}
export function initializeAnalytics(_app,config){if(new URL(location.href).searchParams.get('qa_analytics')==='blocked')throw Error('blocked');render();return {};}
export function logEvent(_app,name,params){events.push({name,params});render();}
`;
const qa = {
  name:'analytics-qa-only',enforce:'pre',
  resolveId(id){if(id==='virtual:qa-analytics')return '\0qa-analytics';},
  load(id){if(id==='\0qa-analytics')return sdk;},
  transform(code,id){
    if(id.endsWith('/src/services/analytics.js'))return code.replace("'firebase/analytics'","'virtual:qa-analytics'").replace('import.meta.env.PROD','true').replace('allowedHosts.includes(window.location.hostname)','true').replace('window.location.href',"window.location.href.replace(window.location.origin, 'https://lurems.lat')");
    if(id.endsWith('/src/services/firebase.js'))return `import {initializeApp} from 'firebase/app'; export const firebaseApp=initializeApp({apiKey:'demo-key',projectId:'demo-luremslanding',appId:'1:123:web:synthetic'});`;
    if(id.endsWith('/src/services/leads.js'))return code.replace('  const response = await register({', `  if(new URL(location.href).searchParams.get('qa_backend')==='technical')throw Object.assign(new Error('synthetic'),{code:'functions/unavailable'});\n  const response = await register({`).replace('import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === "true"','true');
  },
};
const server=await createServer({root,configFile:false,plugins:[qa,vue(),tailwindcss()],server:{host:'127.0.0.1',port:4173,strictPort:true}});
await server.listen();console.log('QA capture server: http://127.0.0.1:4173 (demo backend only)');
