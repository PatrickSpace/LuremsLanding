# Medición y disponibilidad de la landing de Lurems

Especificación de arquitectura del 23 de noviembre de 2026. La landing necesita conocer su adquisición y conversión, y avisar al fundador cuando no esté disponible. Se propone conservar Google Analytics 4 integrado con Firebase para comportamiento y usar un monitor externo independiente para disponibilidad. La dirección de alertas fue confirmada en el chat y se configurará de forma privada en el proveedor, sin publicarla en el repositorio.

El fundador eligió mantener este chat en arquitectura y preparar un encargo para desarrollo. La instrumentación adicional y UptimeRobot son propuestas técnicas; este documento no configura cuentas, publica código ni activa alertas. [Encargo para desarrollo](./ENCARGO_ANALYTICS_MONITOREO.md).

## Estado comprobado

El repositorio local está en `7800ccf`, con numerosos cambios locales del trabajo de Microsoft Graph, documentos y metadatos. No se deben revertir, mezclar en una publicación ni sobrescribir esos cambios como parte de esta tarea. La web pública corresponde a `lurems.lat` y el proyecto y sitio Firebase son `luremslanding`; la app clínica es otro sistema.

La inspección del código encontró:

- `src/services/analytics.js` inicializa Analytics únicamente en producción y en hosts permitidos. Reutiliza una promesa, configura `send_page_view: false` y evita bloquear la experiencia si falla Analytics.
- `src/router.js` llama a `trackPageView` después de cada navegación. `trackPageView` utiliza `fullPath`: puede contar cambios de ancla como vistas y transmitir consultas completas. Son riesgos identificados en código, pendientes de comprobar con eventos capturados.
- Ya existen `page_view`, `open_lead_form`, `select_user_type`, `lead_form_error` para validación y `generate_lead` tras una creación confirmada. El error técnico del backend no tiene evento propio en el catch del formulario.
- La implementación actual no distingue el CTA que abrió el modal ni mide la exposición al formulario inline y su primera interacción. No se encontró configuración de monitoreo de disponibilidad en el repositorio. Esto no descarta que exista un monitor en una cuenta externa.
- La presencia del SDK no prueba que la propiedad correcta esté recibiendo datos. El acceso, la vinculación Firebase/GA4, las dimensiones y los informes deben comprobarse en la cuenta.

El 23 de noviembre se efectuó una petición HTTPS de lectura a `https://lurems.lat/`: devolvió HTTP 200, HTML y el título de Lurems. Esta comprobación puntual no acredita funcionamiento del JavaScript, el registro o el correo, ni disponibilidad histórica. No se enviaron formularios ni se ejecutó un navegador contra la web durante esta comprobación.

## Fuentes de información

| Fuente | Qué responde | Límite |
| --- | --- | --- |
| GA4 con Firebase Analytics | Origen del tráfico, dispositivos, interacción y embudo observado | Consentimiento, bloqueadores y pérdida de eventos impiden registrar todas las visitas y conversiones. Usuarios no equivale a personas identificadas. |
| Firestore y estados de correo | Cantidad efectiva de inscripciones y estado operativo de sus confirmaciones | Un correo aceptado no garantiza bandeja de entrada. No copiar datos personales a GA4. |
| Monitor externo | Respuesta HTTPS y períodos de indisponibilidad desde su activación | Un HTTP 200 no garantiza que Vue funcione ni que el formulario registre. Los intervalos pueden omitir caídas muy breves. |

No se usará ausencia de tráfico como prueba de caída. Las alertas de cambios de tráfico de GA4 pueden añadirse cuando exista una línea base, pero cumplen otro propósito. [Analytics Insights](https://support.google.com/analytics/answer/9443595).

## Alcance inicial de GA4

Reutilizar la propiedad y el flujo web vinculados a Firebase si son los correctos. Identificar propietario, permisos y Measurement ID sin crear propiedades o etiquetas duplicadas. Mantener una sola vía de envío mediante el SDK existente; Google Tag Manager no es requisito de este MVP.

Configurar la zona horaria `America/Lima`, registrar las dimensiones de evento necesarias y marcar `generate_lead` como evento clave. Proponer retención de 14 meses para datos de eventos y usuarios, explicando que no conserva indefinidamente toda la información y que no restaura datos ya eliminados. La retención no afecta de la misma forma a todos los informes agregados. [Retención en GA4](https://support.google.com/analytics/answer/7667196).

Los parámetros propios actuales deben poder analizarse como dimensiones de evento, no como atributos permanentes de una persona. Mantener los nombres existentes `origen_formulario`, `tipo_usuario` y `perfil_psicologo` cuando correspondan, y añadir solo los parámetros del contrato siguiente. Los valores de segmentación se limitan al catálogo del formulario; no se infieren diagnósticos. [Dimensiones personalizadas](https://support.google.com/analytics/answer/14240153).

### Contrato de eventos

| Evento | Disparo y deduplicación | Parámetros propios |
| --- | --- | --- |
| `page_view` | Una vez al entrar en el documento y cuando cambie una ruta real; un ancla no representa otra página | Ubicación saneada y título del sitio. |
| `section_view` | Sección visible al menos un segundo y con la mayor parte visible; una vez por sección y carga. Ajustar el criterio para secciones más altas que la pantalla | `section_id` del catálogo de secciones existentes. |
| `cta_click` | Activación real de un CTA por clic o teclado, una vez por activación | `cta_id`, `placement`, `target` con valores del catálogo. |
| `open_lead_form` | Apertura real del modal; conservar el evento existente y añadir procedencia | `tipo_usuario`, `placement`, `origen_formulario=modal`. |
| `lead_form_view` | Formulario inline visible o modal abierto; una vez por presentación, sin contar contenido oculto | `origen_formulario`. |
| `lead_form_start` | Primera interacción real con el formulario en esa presentación; no al montarlo ni preseleccionar un tipo | `origen_formulario`. |
| `select_user_type` | Selección del visitante; evitar emitir al pulsar de nuevo el tipo ya elegido | `tipo_usuario`, `origen_formulario`. |
| `lead_form_submit` | Validación local aprobada y comienzo de una solicitud real al backend | `origen_formulario`. |
| `lead_form_error` | Validación fallida, duplicado o fallo técnico clasificado; conservar `error_type=validation` existente | `error_type`, `error_code` de catálogo, `error_fields` solo con nombres permitidos y `origen_formulario`. |
| `generate_lead` | Solo después de `{status: created}` confirmado; nunca por clic, duplicado, timeout ni rechazo | Conservar `method`, `origen_formulario`, `tipo_usuario` y el perfil de catálogo cuando corresponda. |
| `contact_click` | Activación de un enlace de contacto o red social | `contact_type`, `placement`; sin teléfono, correo o URL completa del destino. |

`placement`, `cta_id`, `section_id`, `target`, códigos de error y tipos de contacto tendrán listas permitidas documentadas en el código. No crear nombres de evento dinámicos ni usar texto libre, nombre del visitante, dirección de correo, mensaje de error o identificador de lead como parámetro. Mantener el número de valores acotado para que los informes sean útiles.

Las excepciones de registro se agrupan en validación, duplicado, conectividad, permisos, límite y error interno. No registrar el mensaje completo del proveedor ni enviar datos del formulario para diagnosticar. Un fallo de Analytics nunca altera el resultado del registro ni habilita un segundo envío.

### Vistas y atribución

Mantener un único responsable de `page_view`. Si Vue Router lo envía manualmente, desactivar también los cambios de historial de Enhanced Measurement en el flujo web; `send_page_view: false` por sí solo no los desactiva. No contar desplazamiento por anclas como otra página. [Vistas manuales y cambios de historial](https://developers.google.com/analytics/devguides/collection/ga4/views).

Revisar Enhanced Measurement para que la medición automática de formularios no se interprete como una inscripción confirmada ni duplique la instrumentación propia. El evento clave es `generate_lead`, no `form_submit`. Las métricas de videos de fondo no deben interpretarse como intención comercial.

Saneamiento de URL: enviar la ruta canónica y únicamente parámetros de campaña permitidos, como `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` y `utm_term`, con longitud y formato acotados. Rechazar valores con correos u otros datos personales; no eliminar toda atribución por retirar indiscriminadamente las consultas. Revisar también `page_referrer`, enlaces y parámetros automáticos. Los nombres de campaña deberán seguir una convención sin datos personales. La redacción de datos de GA4 puede complementar el saneamiento, pero no sustituirlo. [Prevención de datos personales en Analytics](https://support.google.com/analytics/answer/6366371).

Separar las pruebas mediante DebugView y datos sintéticos; no habilitar recopilación en localhost ni staging por defecto. Los filtros de tráfico interno se prueban antes de activarse; un filtro activo puede excluir información permanentemente. No habilitar Google Signals, publicidad, remarketing ni exportaciones a BigQuery como efecto secundario de esta tarea. Respetar las preferencias de consentimiento que existan; cualquier nueva interfaz de consentimiento requiere definir su alcance y diseño, sin inventar textos legales.

### Informes para el fundador

Preparar en GA4 un resumen con usuarios, sesiones, fuentes y campañas, dispositivos, clics en CTA, vistas/inicios/intentos del formulario, inscripciones observadas y errores por clase. Añadir un embudo de sesión `lead_form_view → lead_form_start → lead_form_submit → generate_lead`, segmentado por formulario inline/modal. Documentar que cambiar de dispositivo o sesión modifica esa lectura.

La conversión de sesión será sesiones con una inscripción observada divididas entre sesiones, para el mismo período y segmento. El avance del formulario se calculará entre sesiones que alcanzaron cada paso, sin mezclar eventos totales con usuarios únicos. `generate_lead` permite contar altas por tipo; una persona puede registrarse en los dos tipos según el contrato actual. Mostrar aparte el conteo efectivo del backend si está disponible de forma administrativa, sin exponer Firestore al navegador.

La propiedad estará bajo control del fundador. Las exportaciones habituales de informes permiten análisis fuera de GA4; un almacén de eventos sin agregación a largo plazo sería una decisión posterior. No se promete seguimiento de todas las personas ni historial previo que nunca se recopiló.

## Monitoreo propuesto

Se recomienda UptimeRobot Free como monitor independiente. Al 23 de noviembre de 2026, su documentación permite uso comercial, incluye 50 monitores y comprobaciones cada cinco minutos. Se proponen uno o dos monitores, sin contratar un plan ni servicios adicionales en esta fase de arquitectura. [Plan gratuito y uso comercial](https://help.uptimerobot.com/en/articles/11604710-who-should-use-uptimerobot-s-free-plan), [precios](https://uptimerobot.com/pricing/).

| Monitor | Comprobación | Alcance |
| --- | --- | --- |
| `Lurems landing HTTPS` | `GET https://lurems.lat/`, TLS válido y respuesta final exitosa; comprobar el título estático de Lurems si se utiliza el monitor de palabra clave | Hosting, dominio y contenido HTML esperado. |
| `Lurems www HTTPS` opcional | `GET https://www.lurems.lat/`, tras comprobar primero su destino y configuración reales | Disponibilidad del alias público y sus redirecciones. No corregir DNS sin otro encargo. |

Los navegadores del monitor no deben enviar formularios, generar registros ni disparar correos. El control HTTP no ejecuta Vue. Una prueba sintética de navegador que compruebe renderizado y formulario será una segunda fase si el fundador la necesita; no se venderá el monitor básico como cobertura completa del flujo.

Las alertas se enviarán directamente desde el proveedor al correo privado confirmado por el fundador. No usar la propia Function de bienvenida, Microsoft Graph ni el sitio monitorizado como único camino de aviso. Así una caída de Firebase o del correo de bienvenida no impide que el monitor externo avise.

Configurar un aviso de caída confirmada y otro de recuperación, con el monitor, URL, hora y duración cuando estén disponibles. Usar las comprobaciones de confirmación del proveedor para reducir falsas alarmas y evitar avisos por cada chequeo. Con un intervalo de cinco minutos, la detección no es instantánea: depende de cuándo ocurra la caída, los reintentos y la entrega del aviso. No prometer detección en menos de un minuto ni descartar interrupciones más breves que el intervalo.

Configurar el contacto de alertas en la cuenta del proveedor y comprobar su verificación. Su dirección no se incorpora al bundle, eventos, logs ni documentación pública. Las cuentas y monitores deben quedar bajo control del fundador. La retención histórica de incidentes se limita a lo incluido por el plan vigente; exportar o ampliar retención es otra decisión.

## Costos y límites

| Parte | Costo incremental previsto y condición |
| --- | --- |
| GA4 estándar con Firebase Analytics | USD 0 por el servicio de analítica estándar. No se requiere Analytics 360. [Firebase Analytics](https://firebase.google.com/docs/analytics). |
| UptimeRobot Free | USD 0 para el monitoreo básico dentro de sus condiciones. No se incluyen llamadas, SMS ni funciones de pago. |
| Hosting | Los chequeos generan peticiones y transferencia del HTML. Un monitor cada cinco minutos realiza aproximadamente 8.640 comprobaciones en 30 días, antes de confirmaciones y reintentos; dos duplican esa base. Su consumo debe considerarse junto al tráfico normal. |
| Implementación | Trabajo de instrumentación, configuración y comprobaciones, sin importe de desarrollo estimado. No se contratan planes durante el diseño. |

El objetivo inicial es no añadir una suscripción mensual. No equivale a garantizar una factura global de Firebase igual a cero, ni a que futuras prestaciones sean gratuitas.

## Criterios de aceptación

1. La propiedad y flujo correctos están identificados y vinculados; no hay doble etiqueta ni una propiedad nueva innecesaria.
2. Una entrada genera una sola vista y cambiar de ancla no incrementa vistas de página. Se preserva atribución de una campaña sintética permitida sin transmitir consultas personales.
3. Cada evento del contrato tiene disparo reproducible, parámetros permitidos y evidencia de captura. El modal oculto no cuenta una vista ni un inicio.
4. `generate_lead` solo aparece tras creación confirmada. Duplicados y fallos se clasifican como errores sin alterar validación, deduplicación, correo ni UX.
5. El payload no contiene nombres, correos, teléfonos, datos de salud, valores escritos en el formulario, identificadores de lead ni mensajes completos de error, tampoco en URLs/referrers.
6. Se conservan las restricciones de producción/host y el formulario funciona con Analytics bloqueado. Las pruebas utilizan emuladores y datos sintéticos.
7. Dimensiones, evento clave, retención e informes quedan comprobados en la cuenta; no basta con editar código. Los cambios que requieren procesamiento se distinguen de las pruebas inmediatas en DebugView.
8. El monitor está activo bajo la cuenta del fundador y el destinatario de alertas está verificado. Un simulacro aislado prueba aviso y recuperación sin apagar ni modificar la web real. No afirmar recepción solo porque el proveedor diga que envió.
9. Se registra la fecha de activación del monitor y la cobertura efectiva. No se inventan incidentes previos, disponibilidad histórica, SLA ni protección completa del formulario.
10. Se conserva el trabajo local del correo Graph. La entrega separa código local, configuración de cuentas, publicación y validación en producción.

## Encargo y orden de ejecución

Desarrollo debe revisar el estado actual, conservar el trabajo ajeno y comprobar acceso a la propiedad existente y a la cuenta de monitoreo. Puede completar la instrumentación y sus pruebas sin credenciales administrativas. Después configurará las opciones de GA4 y los informes con acceso del propietario, y preparará los monitores y la prueba de alertas. Las necesidades de login o verificaciones del destinatario deben quedar explícitas; no pedir contraseñas ni tokens por chat.

La publicación requiere una decisión concreta del fundador sobre los archivos que se publicarán, dado que el checkout contiene trabajo ajeno. Preparar primero el resultado probado y el cambio revisable; no bloquear todo el desarrollo por el acceso a cuentas ni publicar el árbol completo por comodidad. No tocar reglas, Functions, datos o correo de bienvenida para medir la landing.

La especificación no implica crear ni contactar otro chat. Esta entrega solo añade documentación; no cambia componentes, estilos, tokens, recursos ni comportamiento visible. La comprobación de escritorio/móvil y del Brand System se exigirá si la implementación afecta estados o composición, sin usar esta tarea para rediseñar la web.
