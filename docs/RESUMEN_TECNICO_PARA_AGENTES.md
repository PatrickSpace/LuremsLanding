# LuremsLanding — contexto técnico para agentes

Referencia actualizada localmente el 21 de noviembre de 2026. Los datos de publicación del 5/13 de noviembre son antecedentes, no una comprobación actual de producción. Código de [`origin/main` en `7800ccf`](https://github.com/PatrickSpace/LuremsLanding/tree/7800ccfef1aea3dffd4124327ea1d5de0ae03741). Guía ampliada en [Notion · Landing Page Principal](https://app.notion.com/p/41715a5d59778026a998e3951bbf25a2).

## Alcance y versión

- `LuremsLanding` sirve [lurems.lat](https://lurems.lat/). Es una SPA de Vue 3, Vue Router 4, Vite 7 y Tailwind 4. Presenta el producto y captura interesados en acceso temprano. La app clínica es otro proyecto.
- Firebase Hosting y Firestore usan `luremslanding`. Las Functions v2 usan Node 22, región `us-central1` y codebase `landing`. La versión de Hosting registrada es `1ecad8cb45e8392d` del 5 de noviembre. El HTML y el JavaScript principal servidos el 13 de noviembre coinciden con [el manifiesto](https://github.com/PatrickSpace/LuremsLanding/blob/7800ccf/docs/deployments/full-landing-2026-11-05.json).
- La callable `submitLead` está publicada. `sendEarlyAccessEmail` y la recuperación Graph están preparadas localmente, pendientes de configuración y despliegue. La falta del secreto Gmail pertenece al antecedente anterior. El formulario confirma el alta en la lista. Un alta crea un trabajo de correo, cuya entrega depende del worker.
- Si tu checkout carece de `functions/` o todavía llama `addDoc` desde el navegador, compara `HEAD` con `origin/main` antes de trabajar. El checkout local revisado estaba en `866f6cf`, seis commits por detrás. Conserva los cambios locales y revisa `AGENTS.md`, `CONTEXTO_PROYECTO.md` y `SISTEMA_DISENO.md` en la rama que uses.

## Mapa de archivos

| Ruta | Responsabilidad |
| --- | --- |
| `index.html`, `src/main.js`, `src/router.js`, `src/App.vue` | Metadatos y arranque. Router de una sola página con anclas. App monta navegación, vista, pie y modal. |
| `src/pages/Home.vue`, `src/data/site.js`, `src/components/` | Secciones, copy y FAQ. Portada de video, área de psicólogos, estado del producto y formulario inline/modal. |
| `src/index.css`, `public/brand/`, `public/media/` | Tokens y estilos, logos y medios. `public/` también contiene recursos de SEO. |
| `src/services/{firebase,leads,lead-validation,lead-errors,analytics}.js` | SDK base, callable cargada al enviar, validación Zod, errores públicos y Analytics. |
| `functions/src/{index,lead-validation,register-lead}.js` | Exporta Functions v2, valida el contrato y escribe mediante el Admin SDK. |
| `functions/src/emails/`, `docs/email/` | Worker Graph, recuperación programada y renderer de tres variantes. El renderer es la fuente de las plantillas HTML/TXT y vistas previas. |
| `.firebaserc`, `firebase.json`, `firestore.rules` | Proyecto y Hosting, emuladores y reglas de acceso. Hay un `package-lock.json` en la raíz y otro en `functions/`. |

## Contrato de registro y Firestore

`WaitlistForm.vue` → validación local → `src/services/leads.js` → callable `submitLead` → validación estricta → transacción en Firestore.

- Entrada: `nombre`, `email`, `tipoUsuario`, `perfilPsicologo`, `origenFormulario` (`modal` o `home-inline`) y `pagePath` sin query/hash. Tipos exactos `Paciente` y `Psicólogo`. El perfil va vacío para pacientes y debe pertenecer al catálogo para psicólogos.
- El email se recorta y se convierte a minúsculas. La transacción usa `leadRegistrations/{sha256(emailNormalizado)}` para permitir un alta por correo y tipo. Si falta índice, consulta la proyección histórica de correo/tipo y reconoce registros antiguos con IDs aleatorios. Las lecturas crecen con el histórico hasta completar la migración privada paginada con pausa y cobertura; después `leadSystem/indexMigration.mode=complete` omite el fallback. No se migraron datos reales.
- Una creación escribe `leads/{leadId}` con los datos y timestamp de servidor, `leadRegistrations/{hash}` con versión y tipos, y `leadEmails/{leadId}` con un trabajo v2 `pending` y `recoverAt`. El duplicado devuelve `already-exists` con `details.kind="duplicate"` y `types`, sin nuevas escrituras. Solo `status: "created"` confirma la UI y emite `generate_lead`.
- `firestore.rules` deniega toda lectura y escritura de clientes. La callable accede con Admin SDK e IAM. El hash es un identificador privado. Conserva la operación transaccional si agregas otra vía de registro.
- El worker escucha nuevas creaciones de `leadEmails`. Selecciona plantilla por tipo/perfil y usa Graph con client credentials. Registra `accepted` (202, no entrega garantizada), `failed` o `needs_review`. La recuperación programada cada cinco minutos procesa v2 desde el corte explícito; excluye v1 e histórico. El interruptor está apagado por defecto. En emuladores captura localmente sin Microsoft.
- Analytics se habilita en build de producción y solo en los dominios permitidos. El flujo registra eventos de navegación y segmentación, sin enviar nombre ni email.

## Entorno y ejecución

Instala Node 22. Usa npm y ambos lockfiles. Para emuladores, instala Firebase CLI y Java 21 y comprueba que el `java` correcto esté en `PATH`.

```bash
npm ci
npm --prefix functions ci
npm test
npm run build
npm run test:integration
```

`npm run dev` inicia Vite. Para probar la UI y el alta de extremo a extremo, crea `.env.local` en la raíz con valores sintéticos del proyecto demo:

```dotenv
VITE_FIREBASE_API_KEY=demo-api-key
VITE_FIREBASE_AUTH_DOMAIN=demo-luremslanding.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=demo-luremslanding
VITE_FIREBASE_STORAGE_BUCKET=demo-luremslanding.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=000000000000
VITE_FIREBASE_APP_ID=1:000000000000:web:0000000000000000
VITE_FIREBASE_MEASUREMENT_ID=
VITE_USE_FIREBASE_EMULATORS=true
```

- `npm run test:integration` prepara `functions/.env.demo-luremslanding` y `functions/.secret.local` con valores sintéticos si faltan. Después inicia y detiene los emuladores. Para una sesión manual, prepara esos archivos primero en la copia de pruebas y ejecuta `firebase emulators:start --project demo-luremslanding --only firestore,functions` y, en otra terminal, `npm run dev -- --host 127.0.0.1 --port 4173`. Functions escucha en 5001 y Firestore en 8080. El flag solo surte efecto en modo dev. `npm run preview` sirve un build de producción.
- Para compilar con Firebase real, toma los siete campos del SDK web desde Configuración del proyecto → Tus aplicaciones → App web en Firebase Console. Deja fuera el flag de emuladores y recompila. `VITE_*` se incorpora al JavaScript público. Mantén cualquier contraseña o credencial de servicio en el entorno de servidor.
- Correo real: parámetros tenant/client/mailbox, interruptor y corte en `functions/.env.luremslanding`. Secreto `EARLY_ACCESS_CLIENT_SECRET` mediante prompt seguro de Firebase CLI. Ver `functions/.env.example` y [guía de activación](./ACTIVACION_CORREO_GRAPH.md). `submitLead` no consume el secreto. La publicación del entry point completo requiere configurarlo previamente por los exports de correo.
- Hosting sirve `dist/` y reescribe rutas a `index.html`. Verifica el proyecto antes de cualquier despliegue autorizado. Mantén el cierre de escritura directa de Firestore. Un rollback a la UI histórica con `addDoc` rompería el registro bajo las reglas actuales.

## Fuentes para profundizar

- [Repositorio LuremsLanding](https://github.com/PatrickSpace/LuremsLanding/tree/7800ccfef1aea3dffd4124327ea1d5de0ae03741) · `docs/ACCESO_TEMPRANO_FUNCTIONS.md`, `docs/email/README.md` y `docs/deployments/full-landing-2026-11-05.json`. Para estado publicado, prevalece el manifiesto sobre las secciones históricas del README.
- [Variables de Vite](https://vite.dev/guide/env-and-mode.html) · [Entorno y secretos de Cloud Functions](https://firebase.google.com/docs/functions/config-env).



## Preparación Graph del 21 de noviembre

Base actualizada a `7800ccf`, cambios previos conservados y conflicto de metadatos resuelto por el fundador. Billing habilitado comprobado en `luremslanding` mediante Firebase CLI. Sin sesión Microsoft administrativa disponible: buzón/alias, tenant y RBAC siguen pendientes. No hubo despliegue ni activación. Arquitectura vigente: [Microsoft 365](./ARQUITECTURA_CORREO_MICROSOFT365.md); evidencia: [verificación local](./VERIFICACION_CORREO_GRAPH.md). El diseño anterior de federación/Cloud Tasks/cupos diarios no representa la decisión actual.
