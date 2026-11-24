// Run through the browser skill with an existing tab and viewport capability.
// Requires scripts/serve-analytics-qa.mjs and demo Firebase emulators.
import assert from 'node:assert/strict';
export async function runAnalyticsCase(tab, viewport, width) {
  await viewport.set({width,height:width < 768 ? 812 : 900});
  const stamp = Date.now();
  const base='http://127.0.0.1:4173/?utm_source=qa&utm_medium=qa&utm_campaign=qa_analytics';
  const events=async()=>JSON.parse(await tab.playwright.locator('#qa-analytics-events').textContent());
  const snapshot=async()=>{await tab.ax.get();};
  const until=async(predicate)=>{
    for(let n=0;n<70;n++) {const value=await events();if(predicate(value))return value;await new Promise(r=>setTimeout(r,150));}
    throw Error('Expected captured analytics event did not arrive');
  };
  const has=(list,name)=>list.filter(e=>e.name===name);
  async function open(){
    if(width<768 && !await tab.playwright.getByRole('button',{name:'Acceso temprano',exact:true}).isVisible()){await tab.playwright.getByRole('button',{name:'Abrir menú',exact:true}).click();await snapshot();}
    await tab.playwright.getByRole('button',{name:'Acceso temprano',exact:true}).click();await snapshot();
  }
  const modal=()=>tab.playwright.locator('[data-analytics-modal]');
  if(await tab.url()===base) await tab.reload(); else await tab.goto(base);await snapshot();
  let initial=await until(e=>has(e,'section_view').some(v=>v.params.section_id==='hero'));
  assert.equal(has(initial,'page_view').length,1);
  assert.equal(has(initial,'lead_form_view').length,0);
  assert.equal(has(initial,'lead_form_start').length,0);
  await open();
  let opened=await until(e=>has(e,'lead_form_view').length===1);
  assert.equal(has(opened,'lead_form_start').length,0);
  assert.equal(has(opened,'select_user_type').length,0);
  assert.equal(has(opened,'open_lead_form')[0].params.placement,width<768?'navbar_mobile':'navbar_desktop');
  // Re-selecting the default starts interaction, but is not a change of type.
  await modal().getByRole('button',{name:/^(Soy )?Paciente$/}).click();await snapshot();
  assert.equal(has(await events(),'select_user_type').length,0);
  await modal().getByRole('button',{name:'Quiero recibir el aviso',exact:true}).click();await snapshot();
  await until(e=>has(e,'lead_form_error').some(v=>v.params.error_code==='invalid_fields'));
  assert.equal(has(await events(),'lead_form_submit').length,0);
  await modal().getByRole('textbox',{name:'Tu nombre',exact:true}).fill('Prueba Sintética Analytics');
  await modal().getByRole('textbox',{name:'Correo electrónico',exact:true}).fill(`qa-${width}-${stamp}@example.test`);
  await modal().getByRole('button',{name:'Quiero recibir el aviso',exact:true}).click();await snapshot();
  let success=await until(e=>has(e,'generate_lead').length===1);
  assert.equal(has(success,'lead_form_start').length,1);
  assert.equal(has(success,'lead_form_submit').length,1);
  assert.equal(has(success,'generate_lead')[0].params.origen_formulario,'modal');
  // Automatic dismissal can be faster than a visibility assertion of the success panel.
  await tab.playwright.locator('[data-analytics-modal]').waitFor({state:'detached',timeout:5000});await snapshot();
  await open();
  await modal().getByRole('textbox',{name:'Tu nombre',exact:true}).fill('Prueba Sintética Analytics');
  await modal().getByRole('textbox',{name:'Correo electrónico',exact:true}).fill(`qa-${width}-${stamp}@example.test`);
  await modal().getByRole('button',{name:'Quiero recibir el aviso',exact:true}).click();await snapshot();
  let duplicate=await until(e=>has(e,'lead_form_error').some(v=>v.params.error_type==='duplicate'));
  assert.equal(has(duplicate,'generate_lead').length,1);
  await modal().getByRole('button',{name:'Cerrar',exact:true}).click();await snapshot();
  // An anchor navigation preserves one page_view and exposes the inline form.
  await tab.playwright.locator('[data-analytics-cta="continuity_access"]').press('Enter');await snapshot();
  const inline=tab.playwright.locator('#waitlist-section form');
  // Let native smooth anchor scrolling settle, then expose the whole form.
  await new Promise(r=>setTimeout(r,1100));
  const position=await inline.evaluate(e=>({top:e.getBoundingClientRect().top,height:e.getBoundingClientRect().height,viewport:innerHeight}));
  const delta=position.top-Math.max(80,(position.viewport-position.height)/2);
  if(Math.abs(delta)>10){await tab.ax.scroll([width/2,400],delta>0?'down':'up',Math.abs(delta)/position.viewport);await snapshot();}

  let visible=await until(e=>has(e,'lead_form_view').some(v=>v.params.origen_formulario==='home-inline'));
  assert.equal(has(visible,'page_view').length,1);
  await inline.getByRole('button',{name:/^(Soy )?Psicólogo$/}).click();await snapshot();
  await inline.getByRole('combobox').selectOption('No soy psicólogo pero me interesa el proyecto');
  await inline.getByRole('textbox',{name:'Tu nombre',exact:true}).fill('Prueba Sintética Analytics');
  await inline.getByRole('textbox',{name:'Correo electrónico',exact:true}).fill(`inline-${width}-${stamp}@example.test`);
  await inline.getByRole('button',{name:'Quiero recibir el aviso',exact:true}).click();await snapshot();
  const all=await until(e=>has(e,'generate_lead').length===2);
  assert.equal(has(all,'select_user_type').length,1);
  assert.equal(has(all,'generate_lead')[1].params.perfil_psicologo,'No soy psicólogo pero me interesa el proyecto');
  assert.ok(!JSON.stringify(all).includes('@example.test'));
  assert.ok(!JSON.stringify(all).includes('Prueba Sintética'));
  assert.equal(has(all,'page_view').length,1);
  assert.equal(new Set(has(all,'section_view').map(v=>v.params.section_id)).size,has(all,'section_view').length);
  const geometry=await tab.playwright.evaluate(()=>({viewport:innerWidth,width:document.documentElement.scrollWidth}));
  assert.ok(geometry.width<=geometry.viewport);
  return {width,passed:true,events:all,geometry};
}
export async function runAnalyticsResilience(tab) {
  const read=async()=>JSON.parse(await tab.playwright.locator('#qa-analytics-events').textContent());
  const base='http://127.0.0.1:4173/';
  const result={};
  for (const flag of ['qa_backend=technical','qa_analytics=blocked']) {
    await tab.goto(base+'?'+flag);await tab.ax.get();
    await tab.playwright.getByRole('button',{name:'Acceso temprano',exact:true}).click();await tab.ax.get();
    const modal=tab.playwright.locator('[data-analytics-modal]');
    await modal.getByRole('textbox',{name:'Tu nombre',exact:true}).fill('Prueba Analytics Resiliencia');
    await modal.getByRole('textbox',{name:'Correo electrónico',exact:true}).fill(`resilience-${Date.now()}@example.test`);
    await modal.getByRole('button',{name:'Quiero recibir el aviso',exact:true}).click();await tab.ax.get();
    if(flag.startsWith('qa_backend')) {
      await modal.getByText('No pudimos confirmar tu registro por un problema de conexión. Revisa tu conexión e intenta de nuevo.',{exact:true}).waitFor({state:'visible'});
      const e=await read();assert.equal(e.filter(v=>v.name==='generate_lead').length,0);
      assert.equal(e.filter(v=>v.name==='lead_form_error')[0].params.error_code,'unavailable');
      result.technicalError={passed:true,events:e};
    } else {
      await tab.playwright.locator('[data-analytics-modal]').waitFor({state:'detached',timeout:12000});await tab.ax.get();
      assert.equal(await tab.playwright.locator('#qa-analytics-events').count(),0);
      result.blockedAnalytics={passed:true,registrationSucceeded:true,events:0};
    }
  }
  await tab.goto(base);await tab.ax.get();
  const contactEvents=[];
  for (const contact of ['email','whatsapp','linkedin','instagram','twitter']) {
    await tab.playwright.locator(`[data-analytics-contact="${contact}"]`).press('Enter');await tab.ax.get();
    const e=await read();assert.ok(e.some(v=>v.name==='contact_click'&&v.params.contact_type===contact));
    contactEvents.push(e.filter(v=>v.name==='contact_click').at(-1));
  }
  result.contacts={passed:true,events:contactEvents};
  await tab.playwright.locator('[data-analytics-cta="professional_access"]').click();await tab.ax.get();
  const e=await read();assert.equal(e.filter(v=>v.name==='select_user_type').length,0);
  assert.equal(e.filter(v=>v.name==='open_lead_form').at(-1).params.tipo_usuario,'Psicólogo');
  result.preselection={passed:true,noSelectionEvent:true};
  return result;
}
