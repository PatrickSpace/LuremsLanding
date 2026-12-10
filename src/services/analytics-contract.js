// Bounded, public taxonomy. Never derive values from visitor input or link text.
export const allowedHosts = ['lurems.lat', 'www.lurems.lat', 'luremslanding.web.app', 'luremslanding.firebaseapp.com'];
export const sections = ['hero', 'audiences', 'patient_proposal', 'how_it_works', 'continuity', 'psychologists', 'development', 'faq', 'brand', 'waitlist', 'footer'];
export const origins = ['home-inline', 'modal', 'waitlist'];
export const userTypes = ['Paciente', 'Psicólogo'];
export const profiles = ['Psicólogo clínico independiente', 'Psicólogo clínico dependiente', 'Psicólogo con otra especialidad', 'No soy psicólogo pero me interesa el proyecto'];
export const fields = ['nombre', 'email', 'tipoUsuario', 'perfilPsicologo'];
export const errorCodes = ['invalid_fields', 'invalid_argument', 'already_exists', 'unavailable', 'deadline_exceeded', 'permission_denied', 'resource_exhausted', 'internal'];
export const errorTypes = ['validation', 'duplicate', 'connectivity', 'permissions', 'limit', 'internal'];
export const placements = ['navbar', 'navbar_desktop', 'navbar_mobile', 'hero', 'audiences', 'continuity', 'psychologists', 'development', 'footer', 'floating', 'unspecified'];
export const contacts = ['email', 'whatsapp', 'linkedin', 'instagram', 'twitter'];
export const ctas = {
  brand_home: {target: 'home', placements: ['navbar']},
  nav_how: {target: 'how_it_works', placements: ['navbar_desktop', 'navbar_mobile']},
  nav_psychologists: {target: 'psychologists', placements: ['navbar_desktop', 'navbar_mobile']},
  nav_faq: {target: 'faq', placements: ['navbar_desktop', 'navbar_mobile']},
  nav_access: {target: 'modal', placements: ['navbar_desktop', 'navbar_mobile']},
  hero_access: {target: 'waitlist', placements: ['hero']},
  hero_how: {target: 'how_it_works', placements: ['hero']},
  hero_discover: {target: 'how_it_works', placements: ['hero']},
  audience_patient: {target: 'waitlist', placements: ['audiences']},
  audience_psychologist: {target: 'psychologists', placements: ['audiences']},
  continuity_access: {target: 'waitlist', placements: ['continuity']},
  professional_access: {target: 'modal', placements: ['psychologists']},
  development_access: {target: 'modal', placements: ['development']},
  footer_patient: {target: 'modal', placements: ['footer']},
  footer_psychologist: {target: 'modal', placements: ['footer']},
  footer_how: {target: 'how_it_works', placements: ['footer']},
  footer_professional: {target: 'psychologists', placements: ['footer']},
  footer_faq: {target: 'faq', placements: ['footer']},
  footer_access: {target: 'waitlist', placements: ['footer']},
  footer_income_projection: {target: 'income_calculator', placements: ['footer']},
};
export function navigationCta(href, footer = false) {
  return (footer ? {'/#como-funciona': 'footer_how', '/#para-psicologos': 'footer_professional', '/#preguntas': 'footer_faq', '/#waitlist-section': 'footer_access', '/para-psicologos#calculadora': 'footer_income_projection'}
    : {'/#como-funciona': 'nav_how', '/#para-psicologos': 'nav_psychologists', '/#preguntas': 'nav_faq'})[href];
}
// Only named, non-personal campaigns are collected. Extend deliberately before a campaign.
export const campaignValues = {
  utm_source: ['google', 'bing', 'linkedin', 'instagram', 'facebook', 'newsletter', 'qa'],
  utm_medium: ['organic', 'cpc', 'social', 'email', 'referral', 'qa'],
  utm_campaign: ['early_access', 'lanzamiento', 'qa_analytics'],
  utm_content: ['hero', 'navbar', 'footer', 'patient', 'psychologist', 'qa'],
  utm_term: ['lurems', 'brand', 'qa'],
};
const referrerHosts = [...allowedHosts, 'google.com', 'www.google.com', 'google.com.pe', 'www.google.com.pe', 'bing.com', 'www.bing.com', 'duckduckgo.com', 'linkedin.com', 'www.linkedin.com', 'instagram.com', 'www.instagram.com', 'l.instagram.com', 'facebook.com', 'www.facebook.com', 'l.facebook.com', 'twitter.com', 't.co', 'x.com', 'youtube.com', 'www.youtube.com'];
export const pageTitle = 'Lurems — Claridad en tu camino terapéutico';
export function sanitizedLocation(value) {
  try {
    const url = new URL(value);
    if (!allowedHosts.includes(url.hostname) || url.protocol !== 'https:' || url.username || url.password || url.port) return 'https://lurems.lat/';
    // Only public routes are allowed; never transmit arbitrary path segments.
    const clean = new URL(url.pathname === "/para-psicologos" ? "/para-psicologos" : "/", url.origin);
    for (const [key, values] of Object.entries(campaignValues)) {
      const entries = url.searchParams.getAll(key);
      if (entries.length === 1 && values.includes(entries[0])) clean.searchParams.set(key, entries[0]);
    }
    return clean.href;
  } catch { return 'https://lurems.lat/'; }
}
export function sanitizedReferrer(value) {
  try {const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && referrerHosts.includes(u.hostname) ? u.origin + '/' : '';}
  catch {return '';}
}
const enums = {section_id: sections, origen_formulario: origins, method: origins, tipo_usuario: userTypes, perfil_psicologo: profiles,
  placement: placements, error_type: errorTypes, error_code: errorCodes, contact_type: contacts};
const schemas = {
  page_view: [], section_view: ['section_id'], cta_click: ['cta_id', 'placement', 'target'],
  open_lead_form: ['tipo_usuario', 'placement', 'origen_formulario'], lead_form_view: ['origen_formulario'],
  lead_form_start: ['origen_formulario'], select_user_type: ['tipo_usuario', 'origen_formulario'],
  lead_form_submit: ['origen_formulario'], lead_form_error: ['error_type', 'error_code', 'error_fields', 'tipo_usuario', 'origen_formulario'],
  generate_lead: ['method', 'origen_formulario', 'tipo_usuario', 'perfil_psicologo'], contact_click: ['contact_type', 'placement'],
};
export function eventParams(name, params = {}) {
  if (!Object.hasOwn(schemas, name)) return null;
  const clean = {};
  for (const key of schemas[name]) {
    const value = params[key];
    if (enums[key]?.includes(value)) clean[key] = value;
    if (key === 'error_fields' && typeof value === 'string') {
      const keys = new Set(value.split(','));
      const accepted = fields.filter(f => keys.has(f));
      if (accepted.length) clean[key] = accepted.join(',');
    }
  }
  if (name === 'cta_click') {
    const cta = Object.hasOwn(ctas, params.cta_id) ? ctas[params.cta_id] : null;
    if (!cta || !cta.placements.includes(params.placement)) return null;
    return {cta_id: params.cta_id, placement: params.placement, target: cta.target};
  }
  const required = schemas[name].filter(k => !['perfil_psicologo', 'error_fields', 'tipo_usuario'].includes(k));
  if (required.some(k => !clean[k])) return null;
  if (['generate_lead', 'open_lead_form', 'select_user_type'].includes(name) && !clean.tipo_usuario) return null;
  if (name === 'generate_lead' && clean.tipo_usuario !== 'Psicólogo') delete clean.perfil_psicologo;
  return clean;
}
export function classifiedError(error) {
  const code = typeof error?.code === 'string' ? error.code.replace(/^functions\//, '') : '';
  const mapping = {
    'already-exists': ['duplicate', 'already_exists'], 'invalid-argument': ['validation', 'invalid_argument'],
    unavailable: ['connectivity', 'unavailable'], 'deadline-exceeded': ['connectivity', 'deadline_exceeded'],
    'permission-denied': ['permissions', 'permission_denied'], 'resource-exhausted': ['limit', 'resource_exhausted'],
  };
  const [error_type, error_code] = Object.hasOwn(mapping, code) ? mapping[code] : ['internal', 'internal'];
  return {error_type, error_code};
}
