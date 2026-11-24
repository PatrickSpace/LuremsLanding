# Verificación local de correo Microsoft Graph

Fecha: 21 de noviembre de 2026.

**Actualización del 22 de noviembre de 2026:** despliegue autorizado y tres pruebas reales completadas en `luremslanding`. Paciente, psicólogo e interesado no psicólogo: registro creado, Graph aceptado en un intento, recepción confirmada en tres buzones mail.tm, From/Reply-To correctos, HTML/TXT y SPF/DKIM/DMARC aprobados; repetición del registro rechazada sin correo duplicado. Otra bienvenida dirigida a `contacto@lurems.lat` fue aceptada por Microsoft; su recepción requiere comprobación del usuario. RBAC limitado a un buzón confirmado y pertenencia administrativa temporal retirada. Véase [el registro operativo](./deployments/graph-welcome-2026-11-21.json). La evidencia local siguiente conserva su contexto previo al despliegue.

Autocomprobación local inicial del rol desarrollo, sin auditoría independiente; en esa etapa no hubo despliegue, migración real, cambio de DNS, permisos externos ni correo real. Proyecto de pruebas exclusivo: `demo-luremslanding`.

## Base y conservación de cambios

- Fetch y fast-forward de `866f6cf` a `7800ccfef1aea3dffd4124327ea1d5de0ae03741`, base reciente de `origin/main`.
- Se conservaron los tres documentos locales. Copias previas a su actualización en `output/pre-graph-docs/` (ignoradas por Git).
- `index.html` previo queda en el stash `preserve-user-index-before-graph`. El fundador resolvió el conflicto: descripciones recientes conservadas y `contactPoint` con `contacto@lurems.lat`.
- Sin cambios en `src/`, `public/`, reglas o lockfiles respecto a la base reciente. La única diferencia de `index.html` es el metadato aprobado; JSON-LD parseado correctamente.

## Entorno

Node 22.23.5 obtenido en caché npm y Firebase CLI 15.15.0, Java 21 de la instalación Homebrew existente. Se antepusieron Node 22 y Java 21 al PATH para build/tests/emuladores, sin cambiar el Node global del usuario. `npm ci` usa los dos lockfiles existentes; no se añadieron dependencias. Nodemailer se conserva para composición MIME, sin SMTP.

La comprobación administrativa de solo lectura encontró el proyecto `luremslanding` y billing habilitado usando los módulos de Firebase CLI. No se consultaron datos reales. No había sesión Microsoft administrativa disponible; no se comprobó todavía el tipo del buzón ni RBAC real.

## Pruebas ejecutadas

| Comando / comprobación | Resultado |
| --- | --- |
| `npm test` | 9/9: validación, errores, selección/escape de plantilla y coincidencia de los tres entregables HTML/TXT. |
| `npm --prefix functions run test:unit` | 5/5: tokens, MIME, códigos HTTP, timeouts y política de activación. |
| `npm run test:integration` | 26/26 en Functions/Firestore demo, incluidos los cinco tests de Graph con fetch simulado. |
| `npm run build` | Correcto, Vite 7.3.6. |
| `node scripts/check-email-boundaries.mjs` | 22 archivos frontend/build sin parámetros/credenciales Graph ni endpoints Microsoft; cinco llamadas logger sin payloads/excepciones del proveedor. |
| `scripts/check-early-access-emails.js` en Chromium | 24/24: tres variantes × cuatro anchuras × recursos externos disponibles/bloqueados. |
| `git diff --check`, sintaxis de scripts privados, JSON-LD y diff de frontend | Correctos. |

La instalación inicial se hizo con el Node global 25 y mostró advertencia de engine; se repitió `npm ci` con Node 22 para ambos lockfiles. Build y todas las pruebas usan Node 22. La instalación informó avisos de dependencias del lockfile existente (frontend: 2 moderate/11 high; Functions: 6 moderate), sin aplicar actualizaciones ni `audit fix` fuera del alcance. Esos avisos no equivalen a una evaluación de explotabilidad de esta integración.

La primera ejecución de emuladores se detuvo porque faltaban parámetros sintéticos y el CLI intentó solicitarlos. Se completó la configuración demo. La primera suite completa tuvo 22/23 por un mock que no implementaba `snapshot.data()` tras añadir la lectura del control de migración; se corrigió el mock. Las siguientes ejecuciones fueron correctas; la matriz final se amplió a 26 pruebas. No se interpretó un intento fallido como aprobación.

## Cobertura funcional

- Altas válidas y ocho solicitudes concurrentes del mismo tipo; dos tipos concurrentes conservan perfil e índices. Trabajo v2 y fechas del servidor presentes en el alta confirmada. Histórico no normalizado reconocido y duplicados sin nuevo registro.
- Cola y controles privados inaccesibles al cliente público. La pausa de migración devuelve indisponibilidad; errores de almacenamiento no se confunden con disponibilidad.
- Token compartido entre llamadas concurrentes, reutilización vigente, renovación antes de vencer y nueva adquisición al expirar según `expires_in`. Sin refresh token ni peticiones reales a Microsoft.
- MIME con texto/HTML, From y Reply-To aprobados, Message-ID estable y timeout/redirect policy. Aceptación 202, 401 con invalidación del token, 403 definitivo, 429 con Retry-After numérico/fecha, 408/5xx y desconexión inciertos.
- Cinco intentos seguros como máximo; fechas de backoff respetadas. Reserva concurrente/replay, preparación vencida, exclusión del worker antiguo, envío vencido y fallo del commit posterior a 202 sin reenvío automático.
- Control de ritmo compartido: doce trabajos en carrera, un primer inicio, diez en una ventana de 60 segundos, dos diferidos sin consumir intentos.
- Interruptor apagado conserva trabajos. Recuperación del mismo handler programado procesa pendientes seguros v2 desde el corte y excluye histórico v1, registros anteriores y terminales.
- Migración privada paginada, checkpoint, pausa, unión de tipos, prueba de cobertura ausente, verificación final y alta nueva sin ejecutar el fallback después del corte. Sin crear trabajos retroactivos.
- Revisión privada exige confirmación de no aceptación antes de reintentar un incierto. La selección de las tres variantes también se prueba a través del worker leyendo el lead.

Las llamadas HTTP de Graph son mocks explícitos. Los workers de emulador capturan localmente; el trigger se comprueba en modo apagado. La recuperación se invoca directamente contra Firestore demo: el emulador no ejecuta el reloj real de Cloud Scheduler. El despliegue futuro debe comprobar el índice compuesto, IAM y la programación reales.

## Revisión del sistema de diseño

Se revisó `SISTEMA_DISENO.md` y las pestañas oficiales **03 — Variables** y **12 — Components** del Brand System en Chromium. La variante neutra reutiliza la estructura existente, logo oficial sin alteraciones, Poppins/Arial, teal `#45A99A`, texto `#1A3A38`, fondo claro, radios de 12/20 px y espaciado de la escala. No se cambió la UI de la landing.

Chromium 141.0.7390.37: 375/390/1280/1440 px, tres variantes, con/sin imágenes y fuentes externas, movimiento reducido. Comprobados textos, ausencia de overflow, token del título, enlaces, hover, foco y navegación con Tab. Revisadas visualmente capturas de la nueva variante móvil y escritorio con fallback. El contenido sigue legible con imágenes bloqueadas; el logo muestra su texto alternativo. No hay nuevos estados de formulario ni animaciones.

Evidencia local ignorada por Git: `output/playwright/graph-emails-qa.json`, capturas `email-*.png`, `brand-03.png`, `brand-12.png`; suite servidor en `output/graph-integration.log`.

Límites: navegador Chromium, sin cliente Outlook/Gmail real, modo oscuro nativo, lector de pantalla, dispositivo físico ni prueba de recepción. No se afirma conformidad global de toda la landing ni aprobación independiente.

## Plan original de activación (referencia histórica)

1. Identificar tenant, aplicación y buzón/UPN/Object ID reales; determinar si contacto es buzón, compartido o alias.
2. Configurar y comprobar `Application Mail.Send` de Exchange RBAC limitado a ese buzón, sin concesión amplia paralela en Entra ni lectura del buzón.
3. Crear el secreto y registrar su vencimiento real; guardarlo con el prompt seguro de Firebase CLI.
4. Acordar corte de activación, configurar parámetros, desplegar índice y las tres Functions primero con envío apagado.
5. Autorizar y ejecutar la migración del índice con pausa y verificación para eliminar el costo creciente del fallback.
6. Activar los dos workers y verificar después con destinatarios autorizados; revisar autenticación del dominio, recepción, consumo y primera factura.

La [guía de activación](./ACTIVACION_CORREO_GRAPH.md) contiene comandos, rotación y revisión de inciertos. El adaptador administrativo que reutiliza el login de Firebase CLI está preparado con comprobación de versión; no se probó contra Firestore real. La estimación de consumo es un modelo del código, no una factura ni garantía de US$0–2/mes.


## Verificación adicional durante despliegue (etapa inicial)

Se añadió `EARLY_ACCESS_TEST_RECIPIENTS` para permitir únicamente las direcciones autorizadas durante las pruebas reales; el resto queda pendiente sin consumir intentos. La suite ampliada terminó con **27/27 aprobadas** y el build fue correcto. Una ejecución intermedia detectó una suposición inestable del test de ritmo: un worker concurrente puede observar la reserva de 126 s antes de su liberación. El test se ajustó para comprobar la cota de diez inicios en toda ventana de 60 s, respetando esa espera conservadora. Otra ejecución tuvo un error del emulador «Transaction is invalid or closed» en una petición concurrente; la repetición completa pasó sin modificar el contrato de registro. Se conservan logs sintéticos locales en `output/graph-integration.log`.

Las tres Functions se verificaron ACTIVE mediante Firebase CLI; trigger y recuperación están apagados y enlazados con el secreto versión 1. El primer despliegue del trigger falló por propagación de permisos de Eventarc; el reintento fue correcto. Solo se usó metadato del secreto, sin leer o imprimir su valor. No se publicó Hosting, no se cambió DNS y no se ejecutó la migración de datos reales.

Microsoft autenticó la sesión de Exchange con el tenant explícito y verificación del usuario. Se habilitó la personalización exigida por Exchange y se creó el ámbito para un único buzón. La asignación de envío fue rechazada porque el operador no pertenece directamente a Organization Management, aunque el grupo sí tiene la delegación de Application Mail.Send. Se solicitó autorización para añadir esa pertenencia temporalmente y retirarla después; no se añadieron permisos amplios en Entra. Los tres buzones temporales están preparados. **Las pruebas reales siguen pendientes; no hay evidencia de recepción ni mensajes enviados.**


## Pruebas reales y cierre — 22 de noviembre de 2026

Las tres Functions y el índice están desplegados; secreto versión 1 configurado sin leer/imprimir su valor. `Application Mail.Send` se asignó mediante Exchange RBAC al ámbito que contiene exactamente `contacto@lurems.lat`; el test administrativo dio InScope=true para contacto y false para otro buzón. La pertenencia directa temporal del operador a Organization Management fue retirada y se verificó su ausencia. No se concedió Mail.Send amplio en Entra ni lectura de correo. No se ejecutó un envío Graph negativo desde el buzón excluido.

| Caso real | Registro / Graph | Recepción / contenido | Duplicado |
| --- | --- | --- | --- |
| Paciente | creado / accepted, 1 intento | recibido; HTML/TXT, remitente y Reply-To correctos | ALREADY_EXISTS |
| Psicólogo | creado / accepted, 1 intento | recibido; variante profesional correcta | ALREADY_EXISTS |
| Interesado no psicólogo | creado / accepted, 1 intento | recibido; variante neutra correcta | ALREADY_EXISTS |
| contacto@lurems.lat | creado / accepted, 1 intento | no se leyó el buzón; comprobar por el usuario | no se forzó reenvío |

Los tres mensajes externos presentaron SPF=pass, DKIM=pass y DMARC=pass en la fuente recibida, además de multipart/alternative y escape del nombre sintético. Esto acredita esos mensajes concretos, no una auditoría DNS global ni recepción garantizada en otros proveedores. No hubo pruebas visuales dentro de Outlook/Gmail. Las cuentas temporales son sintéticas; sus credenciales permanecen en un archivo privado ignorado. Evidencia sanitizada: `output/real-email-test-report.json`; resumen duradero en el registro operativo.

Se usó el login de Firebase CLI en memoria para consultar únicamente los leads/trabajos sintéticos y agregados, sin exportar credenciales. Sin cambios de DNS, Hosting, reglas ni datos históricos. La migración paginada queda preparada y sin ejecutar; continúa el fallback de deduplicación histórica. Pendiente operativo: registrar vencimiento exacto/responsable del secreto y revisar consumo real.

Activación general confirmada en las revisiones desplegadas de ambos workers: ACTIVE, envío habilitado, filtro de prueba vacío, secreto versión 1 y corte UTC `2026-11-22T01:34:04Z`. Se habilitan las bienvenidas de nuevos registros conforme al despliegue autorizado; histórico v1 y anterior al corte excluidos. Agregado final de trabajos v2: 4 accepted, 0 pending, 0 failed y 0 needs_review. Sesión administrativa de Exchange desconectada al terminar.
