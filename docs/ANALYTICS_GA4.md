# Analytics de la landing Lurems

Implementación de desarrollo del 24 de noviembre de 2026, limitada a Analytics. No modifica Functions, reglas, deduplicación, correo, textos, estilos ni recursos. Publicado el 24 de noviembre de 2026, únicamente en Hosting, tras autorización explícita. Se conserva el trabajo local previo de Microsoft Graph. La configuración de cuenta y las pruebas se detallan al final; preparar informes no acredita que los nuevos eventos ya lleguen a GA4.

## Identidad y configuración

- Cuenta existente: Lurems (`400191536`). Propiedad existente: luremslanding (`548214540`).
- Vínculo Firebase verificado en GA4: `luremslanding`, vinculado desde el 2 de agosto de 2026.
- Flujo de la landing: `lurems`, ID `15368146819`, Measurement ID `G-QMZX3LCBKM`. Coincidencia con proyecto/Measurement ID de la configuración de build comprobada en memoria, sin copiar archivos de entorno. URL del flujo completada como `https://lurems.lat`.
- La propiedad contiene además un flujo «Lurems CRM». No se modificó ese flujo ni se actuó sobre la app clínica. Zona horaria, retención, dimensiones y eventos clave son ajustes de propiedad, compartidos entre sus flujos; los informes deben filtrar el ID de flujo de la landing.
- Zona horaria: Perú, hora de Perú (America/Lima), guardada. Datos de empresa requeridos por GA4 para guardar: Salud, 1–10 empleados (confirmado por el fundador), Generar oportunidades de venta.
- Retención de eventos: cambiada de 2 a 14 meses. Usuario: ya estaba en 14 meses; opción de renovación con actividad conservada. No restaura datos eliminados; no equivale a la retención de todos los informes agregados. [Google: retención](https://support.google.com/analytics/answer/7667196).
- Enhanced Measurement del flujo de la landing: **ya desactivado**, comprobado sin habilitarlo. Esto excluye medición automática de historial, formularios y enlaces. Mantenerlo así para no duplicar `page_view` ni enviar destinos/contactos o parámetros de formularios automáticamente. `send_page_view:false` controla la vista inicial del SDK; no sustituye este ajuste. [Google: vistas manuales](https://developers.google.com/analytics/devguides/collection/ga4/views).
- Se conserva el SDK Firebase, sin otra etiqueta, GTM, propiedad, Signals, remarketing, BigQuery ni servicios nuevos. El código no concede consentimiento ni cambia preferencias: no se encontró un gestor de consentimiento existente en el frontend inspeccionado. Configura `allow_google_signals:false` y `allow_ad_personalization_signals:false`.

## Contrato implementado

Todos los eventos llevan `page_location`, `page_path=/`, título constante y referrer saneados. Solo se aceptan nombres/parámetros conocidos; parámetros adicionales o valores libres se descartan en `analytics-contract.js`.

| Evento | Disparador / frecuencia | Parámetros específicos |
| --- | --- | --- |
| page_view | Primera ruta confirmada y cambio real de path; fragmentos y consultas no añaden vistas | Contexto saneado |
| section_view | 1 s continuo, pestaña visible, al menos 60% de la menor dimensión entre sección/viewport; una vez por sección/documento | section_id |
| cta_click | Click nativo, incluido el generado por teclado, sobre CTA catalogado | cta_id, placement, target |
| open_lead_form | Cambio real cerrado→abierto del modal; procedencia del CTA capturada | tipo_usuario, placement, origen_formulario=modal |
| lead_form_view | Formulario realmente visible; una vez inline y una por instancia/presentación del modal | origen_formulario |
| lead_form_start | Primera entrada/cambio/clic/tecla real de esa presentación; Tab y preselección no inician | origen_formulario |
| select_user_type | El visitante cambia a un tipo distinto; repetir el seleccionado no emite | tipo_usuario, origen_formulario |
| lead_form_submit | Validación aprobada, módulo de registro disponible e inicio de petición | origen_formulario |
| lead_form_error | Validación fallida, duplicado o excepción clasificada | error_type, error_code, error_fields (solo nombres), tipo_usuario, origen_formulario |
| generate_lead | Únicamente después de que submitLead valide `status:created` | method, origen_formulario, tipo_usuario, perfil_psicologo si procede |
| contact_click | Activación nativa de contacto/red | contact_type, placement |

La exposición descuenta los 68 px del encabezado y funciona con secciones más altas que el viewport. Se cancela el tiempo si se oculta la pestaña o un modal cubre la landing. Una interacción real con un campo también confirma su exposición antes de emitir el inicio. No se envían nombres, emails, teléfonos, identificadores de lead, texto introducido, mensajes del proveedor ni URLs de contacto. No se observa el contenido de inputs para medir inicio.

## Catálogos

Fuente ejecutable: `src/services/analytics-contract.js`.

- `origen_formulario`/`method`: `home-inline`, `modal`, `waitlist` (valor predeterminado existente, sin instancia adicional en Home).
- `tipo_usuario`: `Paciente`, `Psicólogo`. `perfil_psicologo`: exclusivamente las cuatro opciones existentes del formulario, incluido el interesado no psicólogo. No se infiere salud o diagnóstico.
- `section_id`: `hero`, `audiences`, `patient_proposal`, `how_it_works`, `continuity`, `psychologists`, `development`, `faq`, `brand`, `waitlist`, `footer`.
- `placement`: `navbar`, `navbar_desktop`, `navbar_mobile`, `hero`, `audiences`, `continuity`, `psychologists`, `development`, `footer`, `floating` (botón de WhatsApp publicado el 26 de noviembre de 2026; contrato comprobado localmente, sin envío de clics sintéticos a GA4), `unspecified` (apertura sin CTA capturado).
- `contact_type`: `email`, `whatsapp`, `linkedin`, `instagram`, `twitter`.
- Campos de error: `nombre`, `email`, `tipoUsuario`, `perfilPsicologo`; combinación ordenada y sin valores.

| cta_id | placement | target |
| --- | --- | --- |
| brand_home | navbar | home |
| nav_how / nav_psychologists / nav_faq | navbar_desktop, navbar_mobile | how_it_works / psychologists / faq |
| nav_access | navbar_desktop, navbar_mobile | modal |
| hero_access | hero | waitlist |
| hero_how / hero_discover | hero | how_it_works |
| audience_patient / audience_psychologist | audiences | waitlist / psychologists |
| continuity_access | continuity | waitlist |
| professional_access | psychologists | modal |
| development_access | development | modal |
| footer_patient / footer_psychologist | footer | modal |
| footer_how / footer_professional / footer_faq / footer_access | footer | how_it_works / psychologists / faq / waitlist |

| error_type | error_code |
| --- | --- |
| validation | invalid_fields (local), invalid_argument (backend) |
| duplicate | already_exists |
| connectivity | unavailable, deadline_exceeded |
| permissions | permission_denied |
| limit | resource_exhausted |
| internal | internal (incluye código desconocido, importación fallida o respuesta inesperada) |

## URL, campañas y referrer

Solo rutas canónicas conocidas (actualmente `/`) y hosts de producción previamente permitidos. Sin fragmentos, credenciales, puertos, parámetros arbitrarios ni segmentos de ruta introducidos por visitantes. Las campañas se validan por catálogo, no basta con que el texto parezca un slug. No se transmiten click IDs publicitarios.

| Parámetro | Valores permitidos |
| --- | --- |
| utm_source | google, bing, linkedin, instagram, facebook, newsletter, qa |
| utm_medium | organic, cpc, social, email, referral, qa |
| utm_campaign | early_access, lanzamiento, qa_analytics |
| utm_content | hero, navbar, footer, patient, psychologist, qa |
| utm_term | lurems, brand, qa |

Antes de lanzar otra campaña, añadir sus etiquetas no personales al catálogo y comprobarlas con mocks. Valores desconocidos o repetidos se descartan; no se promete atribución de campañas no catalogadas. Referrer: solo origen HTTPS de hosts de búsqueda/redes/propios enumerados en el módulo; se eliminan path, consulta y hash. Fuentes no enumeradas se omiten por privacidad. No cambia la URL del navegador ni los datos enviados al backend.

Ejemplo local sintético: `/?utm_source=qa&utm_medium=qa&utm_campaign=qa_analytics`. La captura conserva esos tres parámetros. No visitar producción con campañas de QA para simular conversiones.

## Dimensiones

Creadas en la propiedad existente, alcance **Evento**, sin propiedades de usuario: `origen_formulario`, `tipo_usuario`, `perfil_psicologo`, `section_id`, `cta_id`, `placement`, `target`, `error_type`, `error_code`, `error_fields`, `contact_type`. Nombres visibles: Origen del formulario, Tipo de usuario, Perfil profesional, Sección, CTA, Ubicación, Destino del CTA, Clase de error, Código de error, Campos inválidos, Tipo de contacto. `method` se conserva en payload pero no duplica la dimensión Origen. La disponibilidad en informes requiere procesamiento; no es retroactiva. [Google: dimensiones](https://support.google.com/analytics/answer/14240153).

## Lectura correcta de métricas

Firestore continúa como fuente de verdad de inscripciones. GA4 observa solo eventos recibidos: consentimiento, bloqueadores, cierres y fallos de red pueden producir diferencias. Una persona puede registrarse como paciente y como psicólogo. No sumar usuarios, sesiones y eventos como si fueran registros efectivos. `generate_lead` cuenta altas observadas; sesiones con generate_lead cuenta sesiones convertidas, aunque una sesión produzca dos altas.

El embudo gráfico nativo de GA4 utiliza usuarios activos; filtrar por sesión no lo convierte en un conteo de sesiones. Los informes preparados separan ese gráfico del avance por sesiones para evitar etiquetar usuarios como sesiones. [Esquema oficial de métricas de embudos](https://developers.google.com/analytics/devguides/reporting/data/v1/exploration-api-schema).

## Informes preparados en la cuenta

Abrir [Lurems · tráfico y conversión](https://analytics.google.com/analytics/web/#/analysis/a400191536p548214540/edit/_BqUCJpwR-OIozSfZ5rzvw), desde **Explorar** en la propiedad `luremslanding`. Exploración creada y persistencia comprobada al recargar; nueve pestañas guardadas. Todos los informes tienen el filtro **ID del flujo coincide exactamente con 15368146819**, para excluir CRM. Período inicial: últimos 28 días; elegir el mismo período al comparar resultados.

| Pestaña | Filas / columnas | Métricas / filtro adicional |
| --- | --- | --- |
| Eventos por dispositivo | Nombre del evento / Categoría de dispositivo | Usuarios activos, Número de eventos, Sesiones |
| Fuentes y campañas | Fuente/medio de la sesión / Campaña de la sesión | Usuarios activos, Número de eventos, Sesiones |
| Campañas convertidas | Fuente/medio de la sesión / Campaña de la sesión | Número de eventos, Sesiones; event_name=generate_lead |
| CTA y ubicación | CTA / Ubicación | Número de eventos, Sesiones; event_name=cta_click |
| Errores por formulario | Clase de error, Código de error / Origen del formulario | Número de eventos, Sesiones; event_name=lead_form_error |
| Embudo por sesiones · etapas | Origen del formulario / Nombre del evento | **Sesiones**; regex de los cuatro eventos del formulario |
| Registros observados | Tipo de usuario / Origen del formulario | Número de eventos, Sesiones; event_name=generate_lead |
| Secciones vistas | Sección | Número de eventos, Sesiones; event_name=section_view |
| Contacto y redes | Tipo de contacto / Ubicación | Número de eventos, Sesiones; event_name=contact_click |

El evento clave `generate_lead` se creó con la opción **Crear con código** y se marcó como clave, una vez por evento, **sin valor monetario predeterminado**. No se creó una regla derivada de page_view, clic ni form_submit; no se enviaron eventos sintéticos a Google para poblarlo. Se conservaron los eventos clave preexistentes de la propiedad.

### Avance por sesiones, inline y modal

La pestaña «Embudo por sesiones · etapas» usa una tabla de formato libre, no el gráfico nativo basado en usuarios. La columna de eventos se filtra por `^(lead_form_view|lead_form_start|lead_form_submit|generate_lead)$`. Las filas separan `home-inline` y `modal`; el único valor mostrado es **Sesiones**. Orden lógico de lectura: visto → iniciado → enviado → confirmado, aunque GA4 ordene las columnas de otra manera.

Cada celda cuenta sesiones que contienen ese evento y ese origen. Los reintentos dentro de una sesión no multiplican esa métrica. Son etapas observadas de un embudo abierto: **no es una cohorte cerrada ni una prueba de secuencia completa en una misma presentación**. Una sesión puede usar ambos formularios y aparecer en ambas filas. Eventos perdidos o un período que corta una sesión pueden impedir que las etapas sean estrictamente decrecientes. No interpretar los totales sumados de columnas/filas como sesiones únicas de toda la landing.

Para cada origen y período, exportar CSV y calcular inicio/vista, envío/inicio y confirmación/envío usando esas celdas de Sesiones; indicar denominador cero como «sin datos». No dividir Número de eventos entre Usuarios activos ni usar las tasas de abandono del gráfico de usuarios como si fueran tasas por sesión. Para el porcentaje de sesiones convertidas de toda la landing, dividir Sesiones de `generate_lead` (sin desglosar origen) entre todas las Sesiones del mismo flujo y período. El total de inscripciones observadas se consulta aparte como Número de eventos de `generate_lead`, no como sesiones.

Si se necesita un embudo cerrado con intersecciones por sesión o secuencia exacta, no sustituirlo silenciosamente por este resumen: requerirá especificar ese análisis adicional. Los once eventos y sus orígenes ya permiten revisar la pérdida observada sin introducir identificadores privados ni un almacén adicional.

### Consultar adquisición y conversión de campañas

«Fuentes y campañas» cuenta tráfico de sesión, no Primer medio del usuario. Para comparar campañas convertidas, usar la pestaña ya preparada «Campañas convertidas», con `Nombre del evento coincide exactamente con generate_lead`: **Sesiones** será sesiones convertidas y **Número de eventos** serán altas observadas por campaña. Comparar con las sesiones totales de la pestaña original, en el mismo período y flujo. No sumar sesiones convertidas por múltiples tipos u orígenes para obtener el total único.

La exploración está guardada en la cuenta usada por el fundador. No se amplió acceso ni se cambió la compartición. Se conservan las dimensiones importadas para ajustar otros desgloses; por ejemplo, Perfil profesional en Registros observados, Campos inválidos en Errores o Destino del CTA en CTA.

## Pruebas y límites

- `npm test`: **16/16**, incluidas siete pruebas nuevas de contrato, saneamiento, errores, una sola vista, guardas de entorno/bloqueo, exposición y rechazo de respuestas de registro sin `status:created`. No se actualizó el lockfile ni se añadieron dependencias.
- Build de workspace y build aislado: correctos con Node 22. El artefacto aislado parte de `7800ccf` y añade solo los catorce archivos de frontend de Analytics; excluye el metadato contactPoint pendiente y todos los cambios Graph. Los parámetros públicos Firebase se cargaron en memoria para construirlo, sin copiar archivos de entorno.
- Navegador: cuatro recorridos completos a **375/390/1280/1440 px**, Functions/Firestore reales locales en `demo-luremslanding`, SDK de Analytics simulado y eventos capturados tras pasar por el contrato real. Cero leads reales, correos o conversiones de prueba enviadas a GA4.
- En cada anchura: entrada única, modal oculto sin exposición/inicio, procedencia correcta, repetición del tipo sin select_user_type, validación sin petición, creación confirmada, segundo registro duplicado sin nueva conversión, ancla sin page_view adicional, exposición y alta inline profesional, ausencia de nombre/correo en payloads y de desbordamiento horizontal.
- Adicionales: fallo técnico sintético `unavailable` sin conversión; inicialización de Analytics bloqueada con registro confirmado en emulador; cinco canales de contacto sin destinos privados; preselección profesional sin select_user_type. Se verificó atribución de campaña QA catalogada mediante mocks.
- La primera automatización móvil intentó volver a abrir un menú que seguía abierto; se corrigió el recorrido de prueba. Otra esperaba exposición cuando solo parte del formulario quedaba visible tras el ancla; se ajustó el scroll del test para exponerlo. Estas ejecuciones incompletas no se contaron como aprobadas. La comprobación manual inicial de éxito consultó el panel después de que el modal se cerrase automáticamente; el evento confirmado y el emulador acreditaron el resultado, y la automatización final espera el evento en vez de ese panel transitorio.
- La primera preparación del artefacto falló por incompatibilidad de la versión local de Python y una ruta de ejecución; se corrigió y se reconstruyó con configuración Firebase válida antes de preparar la entrega. No hubo publicación en esos intentos.
- Conservación de UI: comparación estructural de nueve componentes afectados: textos, clases, estilos y tokens sin cambios. Capturas de móvil/escritorio revisadas. Se conservaron los estados, validación, mensajes y recursos del Brand System existente, sin migraciones ni nuevas excepciones. Autocomprobación de desarrollo, sin auditoría independiente ni certificación de accesibilidad completa.

Evidencia local ignorada: `output/analytics/browser-results.json`, `resilience.json`, `unit-tests.log`, `build.log`, `isolated-build.log`, `ui-comparison.json`, capturas `.jpg`, `analytics-only.patch` y `release-manifest.json`. El patch y el manifiesto permiten revisar el alcance de frontend separado del trabajo previo. Código de QA reproducible: `scripts/serve-analytics-qa.mjs` (requiere `--capture-only` y emuladores demo) y `scripts/check-analytics-browser.mjs` (se ejecuta con un tab de la habilidad de navegador y su capacidad viewport).

## Activación y pendientes

**Publicado y verificado:** Hosting `luremslanding`, versión `f13b4556961e3608`, liberada `2026-11-24T15:24:33.516Z` (24 de noviembre, 10:24 en Lima). El fundador autorizó expresamente el artefacto aislado. Los **37 archivos** servidos desde `https://lurems.lat/` coinciden byte a byte con sus hashes locales. No se desplegaron Functions, reglas ni el metadato contactPoint pendiente; no se modificó el correo.

Google Tag Assistant, como diagnóstico temporal oficial de GA4, detectó **una sola etiqueta** `G-QMZX3LCBKM`. No se instaló extensión ni se añadió GTM, otra etiqueta o proveedor de medición. DebugView recibió los ocho eventos no conversores comprobados: `page_view`, `section_view`, `cta_click`, `open_lead_form`, `lead_form_view`, `lead_form_start`, `lead_form_error`, `select_user_type`. La primera entrada mantuvo **una page_view** después de cambios de ancla. Se comprobó exposición inline con `origen_formulario=home-inline`, validación con `error_type=validation`, `error_code=invalid_fields` y solo nombres de campos, y ubicación saneada conservando la campaña QA sin la señal de depuración. No se introdujo información personal ni se envió un formulario válido. Al terminar se detuvo la sesión temporal y se verificó que Tag Assistant no depura ningún dominio.

La revisión responsive publicada se hizo en una pestaña controlada a anchuras **efectivas** de 375/390/1280/1440 px, verificadas desde el DOM; modal y formulario dentro del viewport y sin desbordamiento horizontal. Se probó validación vacía móvil, sin petición de registro. La ventana emergente original de depuración tenía 1200 px y no obedecía el cambio de viewport; esas capturas iniciales no se cuentan como cuatro tamaños. Se conservan únicamente como diagnóstico; las capturas `published-verified-*.jpg` y `published-layouts.json` acreditan las dimensiones correctas.

Pendientes y límites:

1. `lead_form_submit` y `generate_lead` siguen verificados con creación confirmada en **emuladores**, sin provocar una inscripción ni correo real. No se enviaron conversiones sintéticas a la propiedad. No se afirma haber probado una conversión de producción.
2. Los informes guardados necesitan procesamiento de GA4 y tráfico real para reflejar los nuevos parámetros; DebugView no equivale a su aparición inmediata en las nueve pestañas. El avance por sesiones continúa siendo una tabla de etapas abiertas, sin afirmar una cohorte cerrada.
3. Comparar posteriormente altas observadas con Firestore por una vía administrativa y ampliar catálogos antes de nuevas campañas. No se expusieron datos de leads al navegador ni a Analytics.
4. No se instaló ni configuró UptimeRobot.

Evidencia posterior: `output/analytics/hosting-deploy.log`, `production-artifacts.json`, `published-debug-summary.json`, `published-layouts.json`, `debugview-published.jpg`, `published-verified-*.jpg` y `published-validation-375.jpg`. Resumen durable: [verificación](./analytics/verification-2026-11-24.json).


## Archivos de esta implementación

- Servicio y contrato: `src/services/analytics.js`, `src/services/analytics-contract.js`, `src/services/analytics-exposure.js`, `src/composables/useLandingAnalytics.js`.
- Integración: `src/App.vue`, `src/router.js`, `src/pages/Home.vue`.
- Atributos y eventos de componentes: `src/components/Navbar.vue`, `Footer.vue`, `HeroVideo.vue`, `PsychologistsSection.vue`, `DevelopmentStatusSection.vue`, `WaitlistForm.vue`, `WaitlistModal.vue`.
- Verificación: `tests/analytics.test.js`, `scripts/serve-analytics-qa.mjs`, `scripts/check-analytics-browser.mjs`.
- Documentación: este archivo, `docs/analytics/verification-2026-11-24.json`, README, CONTEXTO_PROYECTO, SISTEMA_DISENO y `.ai/contexto-web.md`.

Los catorce archivos de frontend son el único delta del artefacto de Hosting preparado. Scripts, pruebas y documentación no forman parte del bundle. Sin cambios de dependencias, Firebase config, Functions, reglas, validación o servicio de registro; sus hashes se contrastaron con el inventario tomado antes del trabajo.
