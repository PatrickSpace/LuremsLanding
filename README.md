# Lurems Landing

Landing web principal de Lurems, migrada como proyecto independiente con Vue, Vite, npm, Firebase Hosting y Firestore.

## Comandos

```bash
npm ci
npm run dev
npm run build
npm run preview
npm --prefix functions ci
npm test
npm run test:integration
node scripts/render-early-access-emails.mjs
```

## Firebase

El proyecto configurado es `luremslanding` y el sitio de Firebase Hosting es
`luremslanding`.

El formulario llama a la Cloud Function `submitLead` (`us-central1`, Node 22),
que valida y registra leads en Firestore mediante una transacción. Un correo
normalizado admite un paciente y un psicólogo; repetir el mismo tipo devuelve
el mensaje de duplicado. El cliente no consulta ni escribe Firestore.

Cada registro nuevo crea también un trabajo privado de correo en la misma
transacción. `sendEarlyAccessEmail` envía la confirmación de acceso temprano
por Microsoft Graph usando la plantilla del tipo y perfil correspondientes; un duplicado no
genera otra confirmación. Implementación local, todavía sin activar en nube.
Vistas previas, configuración del secreto y pruebas: [correos de acceso
temprano](./docs/email/README.md).

La configuración del SDK web se lee desde variables de entorno de Vite. Crea
un archivo local `.env.local` con:

```bash
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```

Firebase Analytics solo se inicializa en builds de producción para `lurems.lat`,
`www.lurems.lat` y los dominios predeterminados del sitio de Firebase Hosting.

Las reglas de `firestore.rules` deniegan todo acceso directo del cliente. La
función usa Admin SDK y un índice privado por correo, conservando cada tipo y
reconociendo documentos antiguos sin reescribirlos. Implementación local, sin
despliegue ni migración de producción en este encargo.

Las pruebas usan Firebase CLI, Java 21 y el proyecto aislado `demo-luremslanding`.
Para probar la UI con emuladores, usar configuración Firebase sintética de ese
proyecto y `VITE_USE_FIREBASE_EMULATORS=true` en desarrollo. Esa variable no
habilita emuladores en builds de producción.

Contrato, costo de lectura del histórico y orden de publicación futura:
[Functions de acceso temprano](./docs/ACCESO_TEMPRANO_FUNCTIONS.md). Publicar
requiere autorización; las reglas deben cerrar la escritura antigua antes de
habilitar la función y la nueva UI.


### Correo de bienvenida — preparación Graph

Implementado con Microsoft 365, client credentials y secreto en Firebase. Las tres Functions están desplegadas; RBAC limitado a contacto está verificado y las tres variantes se recibieron en pruebas reales. El estado de activación y sus límites constan en el [registro operativo](docs/deployments/graph-welcome-2026-11-21.json). [Activación y rotación](docs/ACTIVACION_CORREO_GRAPH.md) · [arquitectura](docs/ARQUITECTURA_CORREO_MICROSOFT365.md) · [verificación](docs/VERIFICACION_CORREO_GRAPH.md). Los antecedentes Gmail quedan sustituidos para esta integración.


## Medición GA4 — implementación del 24 de noviembre de 2026

Instrumentación local de once eventos, catálogos y saneamiento de URL/referrer, conservando el SDK Firebase existente. Propiedad/flujo verificados, once dimensiones, evento clave `generate_lead`, zona horaria Lima, retención de eventos de 14 meses y nueve pestañas de informes configuradas en GA4. Publicado solo Hosting con autorización explícita, versión `f13b4556961e3608`: 37 archivos verificados y ocho eventos no conversores recibidos en DebugView. La conversión se comprobó únicamente con emuladores; los informes necesitan procesamiento. Contrato, informe por sesiones, pruebas, alcance aislado y activación: [Analytics GA4](docs/ANALYTICS_GA4.md). Sin cambios del correo ni UptimeRobot.
