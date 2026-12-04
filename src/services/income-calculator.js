// Monthly scenario in minor currency units; this is not a settlement engine.
export function calculateIncome(rate, patients, sessions) {
  const r = Number(rate), p = Number(patients), s = Number(sessions);
  const errors = {};
  if (String(rate).trim() === '' || !Number.isFinite(r) || r <= 0 || r > 100000 || Math.abs(r * 100 - Math.round(r * 100)) > 1e-7) {
    errors.rate = 'Introduce una tarifa mayor que 0 y de hasta S/100.000, con hasta dos decimales.';
  }
  if (String(patients).trim() === '' || !Number.isInteger(p) || p < 0 || p > 100) {
    errors.patients = 'Introduce un número entero entre 0 y 100 pacientes.';
  }
  if (!Number.isInteger(s) || s < 1 || s > 4) errors.sessions = 'Selecciona entre 1 y 4 sesiones.';
  if (Object.keys(errors).length) return {valid: false, errors};
  const sessionCount = p * s;
  const total = Math.round(r * 100) * sessionCount;
  const professional = Math.round(total * 70 / 100);
  return {valid: true, errors, sessionCount, total, professional, commission: total - professional};
}
