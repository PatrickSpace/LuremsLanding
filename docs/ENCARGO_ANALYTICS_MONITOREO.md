# Encargo para implementar Analytics y alertas de disponibilidad

Rol destinatario: desarrollador. Este encargo no cambia el rol del chat de arquitectura ni crea otro chat. Para iniciar un nuevo chat, el fundador puede pegar las instrucciones siguientes y facilitar allí, de forma privada, el correo de alertas ya confirmado. No guardar ese correo personal en el repositorio.

```text
Trabaja con el rol DESARROLLADOR. Esta es mi elección explícita para este chat.

Implementa la medición de tráfico y conversión de la landing de Lurems, y prepara/configura el monitoreo externo de caídas con alertas por correo.

Repositorio:
/Users/patricklostaunau/Developer/Projects/Lurems/LuremsLanding

Sistema: landing pública https://lurems.lat/, proyecto y sitio Firebase luremslanding. La app clínica queda fuera del alcance.

Lee las instrucciones aplicables de AGENTS.md, tu rol, el flujo, el contexto y SISTEMA_DISENO.md. La especificación principal es docs/ARQUITECTURA_ANALYTICS_MONITOREO.md. Contrasta el estado actual antes de actuar; los documentos históricos no prueban producción.

OBJETIVO

Dejar medición útil de fuentes de tráfico, campañas, dispositivos, interacción con secciones y CTA, embudo del formulario, altas observadas y errores. Añadir un monitor externo que avise de caída y recuperación al correo que te indicaré en este chat.

DECISIONES Y PROPUESTA

- Reutilizar Google Analytics 4 mediante el SDK Firebase existente y la propiedad/flujo correctos. No duplicar etiquetas ni añadir Tag Manager como requisito.
- Preferir UptimeRobot Free para comprobaciones cada cinco minutos y avisos por correo. Es una recomendación del encargo: verifica las condiciones actuales y la cuenta antes de activar. No contratar planes de pago.
- Mantener la gestión en Firebase/GA4 y el proveedor de monitoreo. No exigir entrar a Google Cloud Console ni desplegar otra plataforma de observabilidad.
- No guardar el correo personal de alertas en archivos versionables, frontend, eventos ni logs.
- El monitor debe avisar directamente desde su proveedor, sin depender de la Function de correo de bienvenida.

PRESERVAR EL ESTADO ACTUAL

El checkout revisado el 23 de noviembre estaba en 7800ccf, con numerosos cambios locales de Microsoft Graph, documentos, firebase.json e index.html. Comprueba git status y conserva todo trabajo ajeno. No hagas reset ni reviertas archivos. No publiques cambios del correo como efecto secundario.

No cambies los textos, estilos, captación, validación, deduplicación, reglas, Functions ni correo de bienvenida por esta tarea. No leas o copies secretos, valores de .env a documentación, leads reales ni información clínica.

INSTRUMENTACIÓN

Revisa src/services/analytics.js, src/router.js, src/App.vue, WaitlistForm.vue y los puntos reales de CTA/contacto. Ya existen page_view, open_lead_form, select_user_type, lead_form_error y generate_lead.

Implementa el contrato de eventos definido en la especificación: page_view, section_view, cta_click, open_lead_form, lead_form_view, lead_form_start, select_user_type, lead_form_submit, lead_form_error, generate_lead y contact_click. Mantén los nombres existentes y los parámetros de catálogo cuando corresponda.

Una entrada debe producir una sola vista; cambiar de ancla no es otra página. Revisa también Enhanced Measurement en GA4: send_page_view:false por sí solo no elimina el tracking automático del historial. Evita contar el formulario oculto o su montaje como interacción y evita duplicados por medición automática de formularios.

generate_lead solo se emite tras creación confirmada del backend. Duplicados, validación, errores técnicos y resultado desconocido no son altas nuevas. Clasifica errores sin transmitir sus mensajes completos.

Sanea URLs y referrers sin perder atribución de campañas permitidas. No envíes nombres, correos, teléfonos, datos de salud, texto libre, identificadores de leads o contenido del formulario a Analytics. Usa catálogos de valores y parámetros permitidos. Analytics nunca debe bloquear la landing ni su registro.

CONFIGURACIÓN DE GA4

Comprueba la propiedad y su vínculo con Firebase; configura zona horaria America/Lima, dimensiones necesarias, generate_lead como evento clave y la retención propuesta de 14 meses. Prepara un resumen e informe de embudo por origen inline/modal. Explica las diferencias entre eventos, sesiones, usuarios e inscripciones efectivas del backend.

Comprueba propiedad de la cuenta y accesos. No habilites Google Signals, publicidad, remarketing, BigQuery ni nuevas herramientas como efecto secundario. Respeta preferencias de consentimiento existentes; no inventes una política o una interfaz nueva sin definir su alcance.

MONITOREO

Prepara un monitor HTTPS para https://lurems.lat/ con comprobación del contenido estático esperado si la opción está disponible. Un monitor para www es opcional y requiere verificar su destino real.

Configura avisos de caída confirmada y recuperación al correo privado indicado, con verificación del contacto y las comprobaciones de confirmación del proveedor. No prometas detección instantánea ni que HTTP 200 prueba funcionamiento de Vue o del formulario.

No realices chequeos recurrentes enviando registros reales. Para probar las alertas usa la simulación del proveedor o un monitor aislado de prueba; no apagues la web ni cambies temporalmente el monitor de producción hacia una URL fallida. Comprueba la recepción real cuando exista acceso autorizado y distingue esa comprobación del simple estado “enviado”.

No inventes incidentes anteriores: el histórico confiable comienza en la activación del monitor, salvo evidencia previa existente.

PRUEBAS Y CIERRE

Usa datos sintéticos y emuladores para altas y fallos. Captura los eventos de Analytics sin contaminar la propiedad con conversiones falsas. Prueba entrada, anclas, CTA, formulario inline/modal, primera interacción, validación, duplicado, fallo técnico, éxito y Analytics bloqueado. Comprueba ausencia de datos personales en los payloads y conteos únicos.

Ejecuta build y pruebas pertinentes. Revisa estados y escritorio/móvil conforme al sistema de diseño; no rediseñes la landing. Configuración del código, DebugView, informes y alertas son verificaciones distintas: informa cuál completaste.

Avanza con toda la implementación local que no dependa del acceso a cuentas. Si falta login, permisos o verificación del destinatario, deja el trabajo revisable y pide únicamente ese paso concreto. No solicites contraseñas ni tokens por chat.

No publiques antes de preparar el diff probado y obtener autorización concreta para su alcance; tampoco aceptes compras. La existencia de otros cambios locales no permite publicar el checkout completo. No crees otros chats ni delegues a subagentes.

Entrega archivos modificados, eventos y parámetros, configuración de cuentas completada o pendiente, pruebas y evidencia, costos/consumos previstos, estado del monitor y los pasos exactos para activar lo pendiente. No digas que las alertas están activas ni que GA4 recibe datos hasta haberlo comprobado.
```
