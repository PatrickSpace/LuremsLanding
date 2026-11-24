# Correo de bienvenida con Microsoft 365 y Graph

Revisión local: 21 de noviembre de 2026. Implementación preparada, **sin desplegar ni activar**. Las decisiones expresas del fundador en este encargo sustituyen la propuesta previa de federación, Cloud Tasks y cupos diarios/mensuales. Operación paso a paso: [activación y mantenimiento](./ACTIVACION_CORREO_GRAPH.md). Evidencia: [verificación local](./VERIFICACION_CORREO_GRAPH.md).

## Decisiones y alcance

- Microsoft Graph, aplicación de un solo tenant y client credentials con secreto de Entra. Sin federación, contraseña de buzón ni refresh tokens. Se reutiliza Microsoft 365 Business Standard y el buzón autorizado; no se contrata otro proveedor.
- Tenant, client ID y mailbox ID son parámetros privados del servidor. `EARLY_ACCESS_CLIENT_SECRET` usa `defineSecret`, asociado solo a los dos workers. Firebase CLI administra el secreto y su rotación.
- Remitente y Reply-To: `contacto@lurems.lat`. El mailbox ID será el Object ID o UPN **del buzón real**, una vez comprobado; no se deduce del alias.
- Solo confirmación inicial de acceso temprano. Sin cuenta creada, reserva, cupo garantizado, campaña o panel administrativo.
- Se conserva `submitLead`, su transacción y el trigger Firestore. Se añade una sola recuperación programada mediante Firebase. No se añade Cloud Tasks.
- El envío está apagado por defecto. Ni las pruebas ni esta implementación envían correos reales o cambian DNS, recursos, permisos o despliegues externos.

## Estado administrativo comprobado

`git fetch origin` confirmó `origin/main` en `7800ccfef1aea3dffd4124327ea1d5de0ae03741`. Se avanzó por fast-forward desde `866f6cf`, conservando los tres documentos locales; la versión previa de `index.html` queda respaldada en el stash `preserve-user-index-before-graph`. El fundador resolvió su conflicto: descripciones recientes de acceso temprano y `contactPoint` con `contacto@lurems.lat`.

Firebase CLI identificó `luremslanding` (número `18887098340`) como proyecto activo. Una consulta **de lectura**, usando la autenticación y el módulo de comprobación de billing de Firebase CLI 15.15.0, devolvió `billingEnabled: true`. Corresponde al requisito de facturación habilitada para Blaze; no se modificó el plan ni la cuenta. [Planes Firebase](https://firebase.google.com/pricing).

No había sesión administrativa de Microsoft disponible. Quedan sin comprobar el tipo de `contacto@lurems.lat`, su UPN/Object ID, tenant, permisos RBAC, vencimiento permitido del secreto, cuotas efectivas y autenticación DNS. Los manifiestos del 5 de noviembre son antecedentes históricos: no se consultaron datos de leads ni se acreditó el estado actual de producción con ellos.

## Registro y cola

`WaitlistForm.vue` → servicio `submitLead` → validación servidor → transacción Firestore. Un alta válida guarda juntos:

1. `leads/{leadId}` con los datos validados y fecha del servidor.
2. `leadRegistrations/{sha256(emailNormalizado)}` con los tipos presentes.
3. `leadEmails/{leadId}` con `version: 2`, `pending`, `attempts: 0`, `createdAt` y `recoverAt` del servidor.

Correo y tipo siguen deduplicándose transaccionalmente entre instancias. Un duplicado no crea otro trabajo. Microsoft nunca participa en esa transacción ni en la respuesta al navegador; un fallo de correo conserva la inscripción. Las reglas existentes deniegan todo acceso de clientes a leads, índices, cola y controles privados.

Se conservan las plantillas paciente y psicólogo. El perfil exacto «No soy psicólogo pero me interesa el proyecto» elige una variante neutra con los mismos recursos, estructura y tokens de marca. El servidor escapa el nombre en HTML y genera texto plano. La landing y su formulario no cambian.

## Transporte y autenticación

`graph.js` solicita un token en el endpoint v2 del tenant con `grant_type=client_credentials` y `scope=https://graph.microsoft.com/.default`. Reutiliza el token en memoria y comparte solicitudes concurrentes. Calcula la renovación desde `expires_in`, descontando el menor de 60 segundos y el 10 % de la vigencia. No fija una duración de token ni almacena refresh tokens. [Flujo de Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-client-creds-grant-flow).

El adaptador construye MIME `multipart/alternative` con Nodemailer como compositor, **sin transporte SMTP**, acceso a archivos ni URLs. Envía el MIME codificado en base64 mediante `POST /v1.0/users/{mailboxId}/sendMail`. Token y POST tienen timeout de 15 segundos, sin seguir redirecciones ni repetir internamente el POST. Un 401 invalida el token en caché para el siguiente intento seguro. [Contrato sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0).

El secreto, los tokens y los datos personales no se registran. Se descartan cuerpos de error del proveedor y excepciones originales antes de devolver errores al runtime. Los logs de aplicación contienen eventos, códigos enumerados o cantidades; las capturas con contenido existen exclusivamente en el proyecto demo.

## Estados, exclusión y reintentos

| Estado | Comportamiento |
| --- | --- |
| `pending` | Elegible al llegar `nextAttemptAt`, con envío habilitado y corte válido. |
| `preparing` | Reserva transaccional de 120 s; validación y autenticación sin enviar. Una reserva vencida es recuperable. |
| `sending` | Antes del POST, se confirma propiedad del intento y se reserva el control global en la misma transacción. |
| `accepted` | Microsoft respondió HTTP 202. No garantiza entrega ni recepción en bandeja. |
| `failed` | Configuración, destinatario, rechazo definitivo o cinco intentos agotados. Revisión privada. |
| `needs_review` | POST incierto, estado `sending` vencido o aceptación cuyo guardado se perdió. No se reenvía automáticamente. |

Un identificador aleatorio de intento excluye workers antiguos. Un error previo al envío admite hasta cinco preparaciones; 401 y 429 del POST son rechazos seguros y admiten reintento dentro del mismo límite. El backoff parte de 30 s y se duplica; se respeta un `Retry-After` mayor, en segundos o fecha HTTP. Un 403 u otro rechazo 4xx definitivo falla. Por precaución, 408, 5xx, respuestas inesperadas o desconexión/timeout tras iniciar el POST se consideran inciertos.

La aceptación y la liberación del control de ritmo se guardan transaccionalmente. Si falla ese commit, el trabajo sigue `sending`; ni el replay ni la recuperación vuelven a enviarlo. El Message-ID estable facilita la revisión, pero **no garantiza exactamente una entrega**.

## Ritmo y recuperación

El documento privado `leadEmailControl/mailbox` es compartido por trigger y recuperación, incluso si existen varias instancias. Reserva un envío activo y mantiene una pausa mínima de **6 segundos desde que termina**, con techo conservador de 10 inicios/minuto. Incluye rechazos y reintentos; una invocación adelantada se difiere en Firestore, sin dormir ni consumir un intento. Si el proceso se interrumpe, el bloqueo vence a los 126 s. El timeout de la función es 60 s, menor que la reserva; no aumentar uno sin revisar el otro.

Las pruebas de carreras comprueban un solo inicio simultáneo, diez inicios en una ventana de 60 s y conservación del resto de trabajos. Una instancia sola no se utiliza como garantía de ritmo. El límite publicado de Exchange es independiente y compartido con el correo humano; la configuración real del tenant debe revisarse. No se implementan los antiguos cupos propuestos de 100 diarios ni 1.000 mensuales. [Límites de Exchange](https://learn.microsoft.com/en-us/office365/servicedescriptions/exchange-online-service-description/exchange-online-limits).

`recoverEarlyAccessEmails` se declara con `onSchedule`, cada cinco minutos, mínimo cero instancias. Consulta como máximo diez documentos por ejecución con `version == 2`, `createdAt >= corte` y `recoverAt <= ahora`. El índice compuesto está en `firestore.indexes.json`; ordena por fecha de creación y recuperación para excluir primero el histórico anterior al corte. Los estados terminales pierden `recoverAt`. [Consultas con varios rangos](https://firebase.google.com/docs/firestore/query-data/multiple-range-fields).

No hay bucle permanente. En ráfagas, el control global puede permitir solo un envío por ejecución de recuperación; el resto queda diferido. A este volumen se prioriza costo y simplicidad sobre vaciar una ráfaga inmediatamente. La recuperación puede tardar cinco minutos o más con acumulación, throttling o errores. Scheduler no se ejecuta automáticamente en los emuladores usados: las pruebas llaman al mismo handler de recuperación contra Firestore demo.

Las Functions v2 usan internamente Cloud Run, Eventarc/transporte de eventos y servicios de build. La programación añade Cloud Scheduler y su función autenticada; el secreto utiliza Secret Manager. Firebase CLI declara y despliega estos recursos. No se pide gestionar Google Cloud Console. [Programación Firebase](https://firebase.google.com/docs/functions/schedule-functions), [parámetros y secretos](https://firebase.google.com/docs/functions/config-env).

## Interruptor y corte del histórico

Se requieren simultáneamente `EARLY_ACCESS_EMAIL_ENABLED=true` y un `EARLY_ACCESS_ACTIVATION_TIME` válido. Sus valores por defecto impiden envíos. No se ejecuta transporte ni consulta de recuperación con el interruptor apagado.

La primera publicación debe fijar un corte UTC `T0` y mantener el interruptor apagado. Al activarlo, conservar `T0` permite recuperar trabajos v2 creados durante esa pausa. Elegir un corte posterior excluye los anteriores. Los trabajos v1 del worker antiguo y los leads históricos sin trabajo nunca se convierten ni se envían automáticamente. No cambiar el corte hacia atrás sin una revisión administrativa explícita. La migración del índice no crea trabajos de correo.

## Índice histórico y costo de lecturas

Antes de completar la migración se conserva el fallback que proyecta email/tipo de todos los leads cuando falta el índice. No es una lectura barata por usar proyección: para `H` leads previos y `M` direcciones nuevas, supone aproximadamente `M×H + M×(M−1)/2` lecturas, además de reintentos.

Se añade una migración privada en `migrate-index.js` y su script local. Cada invocación procesa hasta 100 leads ordenados por ID, fusiona tipos y guarda cursor/contadores en `leadSystem/indexMigration` en la misma transacción. La pausa de altas se lee en cada transacción de registro; no se cachea. Una verificación separada comprueba la cobertura de todos los leads y el recuento antes del corte `mode=complete`. Solo entonces se omite el fallback para nuevas direcciones. Errores o datos inválidos conservan la pausa; existe reinicio seguro de la pasada. No se ejecutó sobre datos reales. Procedimiento y autenticación privada en la guía.

Después del corte, un alta nueva necesita normalmente dos lecturas de documentos (control e índice) y tres escrituras, sin consulta histórica. El recorrido de correo aceptado añade aproximadamente seis lecturas y cinco escrituras (claim, lead, reserva del buzón y commit final), sin conflictos ni recuperación. Para 1.000 altas son unas 8.000 lecturas y 8.000 escrituras del flujo completo. Cada recuperación sin resultados añade al menos una lectura de consulta; con dos campos de rango pueden cobrarse entradas de índice. Las transacciones concurrentes, retrasos y reintentos aumentan esos consumos.

Cada cinco minutos equivale a 8.640 invocaciones programadas en un mes de 30 días, incluso sin registros; apagado evita consultas pero no la invocación programada. Las Functions permanecen en mínimo cero instancias. Para un supuesto de 1 s/ejecución vacía y 256 MiB, serían 8.640 vCPU-s y 2.160 GiB-s, aparte del tráfico real y cold starts. Es planificación, no medición de producción.

Se busca un costo incremental bajo para hasta 1.000 registros/mes. La antigua reserva de US$0–2/mes no es garantía ni presupuesto autorizado. Cuotas compartidas, región/edición de Firestore, entradas de índice, duración real, transferencia, logs, builds, imágenes y versiones de secreto pueden cambiar el costo. No se contrató ningún servicio ni se impusieron cupos comerciales. Revisar consumo y factura después de la futura activación; la cobertura del índice es necesaria para que esta estimación resulte útil. [Precios Firebase](https://firebase.google.com/pricing), [precios de Scheduler](https://cloud.google.com/scheduler/pricing), [Secret Manager](https://cloud.google.com/secret-manager/pricing).

## Límites pendientes

Las pruebas usan datos sintéticos y HTTP simulado. No prueban RBAC real, autenticación de dominio, recepción en Outlook/Gmail, rebotes o entregabilidad. Los límites de abuso de la callable y App Check no se amplían en esta tarea; el control de envío no contiene por sí solo todas las lecturas o altas abusivas. No hay alertas externas nuevas ni seguimiento automático de entrega: revisar los códigos de fallo en Firebase y la trazabilidad administrativa de Exchange. Ninguna funcionalidad queda marcada activa por existir su código.


## Actualización operativa posterior

El fundador autorizó despliegue y pruebas reales. El índice y las tres Functions ya se publicaron con envío apagado. Se confirmó el buzón compartido, la aplicación de un tenant y el secreto habilitado en Firebase (sin leer su valor). Se prepara el ámbito RBAC y un filtro temporal `EARLY_ACCESS_TEST_RECIPIENTS` para limitar las pruebas a los destinatarios autorizados; otros trabajos se difieren diez minutos sin consumir intentos. Esta modificación del filtro se verifica antes de su despliegue. Estado granular en [el registro operativo](./deployments/graph-welcome-2026-11-21.json); los apartados anteriores conservan el contexto del cierre local.
