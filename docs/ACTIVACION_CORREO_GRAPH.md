# Activación posterior y mantenimiento de las bienvenidas

Actualización del 22 de noviembre de 2026: índice y tres Functions desplegados en `luremslanding`, secreto versión 1 configurado y permiso Exchange RBAC limitado al buzón compartido `contacto@lurems.lat`. Tres pruebas reales recibidas (paciente, psicólogo e interesado no psicólogo), con HTML/TXT, From/Reply-To y SPF/DKIM/DMARC correctos. La pertenencia administrativa temporal fue retirada. Un cuarto envío a contacto fue aceptado; recepción pendiente de comprobación por el usuario. La migración de datos reales no se ejecutó. Proyecto exclusivo: `luremslanding`; nunca la app clínica. Estado efectivo de activación: [registro operativo](./deployments/graph-welcome-2026-11-21.json).

## 1. Identificar el buzón y configurar Microsoft

Con una sesión de administrador de Exchange Online, consultar (lectura):

```powershell
Connect-ExchangeOnline
Get-EXOMailbox -Identity contacto@lurems.lat -Properties EmailAddresses,UserPrincipalName,ExternalDirectoryObjectId |
  Format-List RecipientTypeDetails,PrimarySmtpAddress,UserPrincipalName,ExternalDirectoryObjectId,EmailAddresses
```

Determinar si es `UserMailbox`, `SharedMailbox` o un alias de otro buzón. Usar su `ExternalDirectoryObjectId` o UPN real en `EARLY_ACCESS_MAILBOX_ID`. Si `contacto@lurems.lat` es solo un alias, detener la activación hasta verificar administrativamente la capacidad de enviar con ese From; no asumir que el alias identifica `/users/{id}` ni cambiar el remitente silenciosamente. No se crea ni convierte un buzón en esta guía. [Consulta de buzones](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/get-exomailbox?view=exchange-ps).

En Microsoft Entra registrar una aplicación de un solo tenant, sin redirect URI de navegador. Anotar Directory/tenant ID, Application/client ID y el Object ID del **service principal de Enterprise applications**, distinto del Object ID de App registrations. Crear un client secret; su **valor**, no su ID, se introduce después en el prompt seguro de Firebase. Registrar fecha real de vencimiento y responsable de rotación fuera del repositorio. El tenant puede restringir la vigencia; no asumir 24 meses ni duración indefinida.

En Exchange, registrar el service principal y conceder **solo `Application Mail.Send`**, con un scope que seleccione exclusivamente el buzón confirmado. Ejemplo que debe adaptar y revisar el administrador antes de ejecutar:

```powershell
New-ServicePrincipal -AppId <APPLICATION_CLIENT_ID> -ObjectId <ENTERPRISE_SERVICE_PRINCIPAL_OBJECT_ID> -DisplayName "LuremsLanding bienvenida"
New-ManagementScope -Name "LuremsLandingWelcomeMailbox" -RecipientRestrictionFilter "PrimarySmtpAddress -eq 'contacto@lurems.lat'"
New-ManagementRoleAssignment -Name "LuremsLandingWelcomeSend" -App <ENTERPRISE_SERVICE_PRINCIPAL_OBJECT_ID> -Role "Application Mail.Send" -CustomResourceScope "LuremsLandingWelcomeMailbox"
Test-ServicePrincipalAuthorization -Identity <ENTERPRISE_SERVICE_PRINCIPAL_OBJECT_ID> -Resource <UPN_REAL_AUTORIZADO>
Test-ServicePrincipalAuthorization -Identity <ENTERPRISE_SERVICE_PRINCIPAL_OBJECT_ID> -Resource <UPN_BUZON_EXCLUIDO>
```

El filtro del ejemplo presupone que contacto es la dirección primaria del buzón confirmado. Si no lo es, el administrador debe definir un filtro inequívoco para el buzón real. Verificar que el scope contiene exactamente un buzón. Las dos pruebas deben mostrar autorizado/excluido respectivamente. No añadir simultáneamente `Mail.Send` amplio en Entra: los permisos se suman y podrían anular la restricción. Revisar y retirar concesiones amplias previas de esta aplicación si existen; no modificar otras aplicaciones. No conceder `Mail.Read`, `Mail.ReadWrite`, SMTP, Full Access ni permisos delegados para este flujo. [Application RBAC](https://learn.microsoft.com/en-us/exchange/permissions-exo/application-rbac).

Si `Get-OrganizationConfig` devuelve `IsDehydrated=true` y Exchange exige personalización para crear el scope, ejecutar una sola vez `Enable-OrganizationCustomization`, sin cambiar políticas de seguridad. [Requisito de Exchange](https://learn.microsoft.com/en-us/powershell/module/exchangepowershell/enable-organizationcustomization?view=exchange-ps).

Antes de permitir envíos reales: revisar cuotas del tenant, remitente, buzón atendido, SPF/DKIM/DMARC existentes y DNS autoritativo. No modificar DNS como parte de una prueba; una corrección requiere su encargo. La implementación no depende de leer el buzón con Graph.

## 2. Configurar Firebase sin exponer el secreto

Usar Node 22, Firebase CLI y los lockfiles. `firebase projects:list` debe incluir `luremslanding`. La comprobación de esta implementación encontró billing habilitado; volver a comprobar Blaze en Firebase Console → uso/facturación si cambió el proyecto o el plan. No hace falta entrar a Google Cloud Console.

Copiar únicamente los parámetros no secretos de `functions/.env.example` a `functions/.env.luremslanding` (ignorado). Completar tenant/client ID y mailbox ID verificados. Mantener:

```dotenv
EARLY_ACCESS_EMAIL_ENABLED=false
EARLY_ACCESS_ACTIVATION_TIME=<INSTANTE_T0_ISO_8601_UTC_CON_Z>
```

Elegir y registrar `T0` para excluir el histórico. Si se desea recuperar registros nuevos acumulados durante la pausa, fijarlo al preparar el primer despliegue v2 y conservarlo en la activación. No usar un valor de ejemplo ni la fecha de las pruebas.

Guardar el client secret **solo mediante el prompt seguro**:

```bash
firebase functions:secrets:set EARLY_ACCESS_CLIENT_SECRET --project luremslanding
```

No escribir el valor en un comando, variable `VITE_*`, archivo dotenv, issue, documentación o chat. No usar `functions:secrets:access` para imprimirlo. Firebase enlaza el secreto explícitamente con trigger y función programada; la callable no lo consume. [Secretos Firebase](https://firebase.google.com/docs/functions/config-env).

## 3. Desplegar primero con envío apagado

Una vez autorizado y con el secreto real configurado:

```bash
firebase deploy --only firestore:indexes --project luremslanding
firebase deploy --only functions:landing:submitLead,functions:landing:sendEarlyAccessEmail,functions:landing:recoverEarlyAccessEmails --project luremslanding
firebase functions:list --project luremslanding
```

Esperar que el índice compuesto esté listo en Firebase Console → Firestore → índices. Conservar las reglas privadas existentes; no publicar Hosting ni reglas como efecto secundario. Firebase CLI crea el trigger, la función de recuperación y su Scheduler. No crear manualmente un segundo Scheduler ni exponer un endpoint de mantenimiento.

Confirmar que ambos workers usan parámetros correctos y que la pausa mantiene nuevos trabajos `pending` sin enviar. `functions:list` confirma presencia, no el valor efectivo de todos los parámetros: revisar el archivo local utilizado y el resultado del despliegue. No probar creando leads reales sin autorización.

## 4. Migración del índice antes del corte de costo

No ejecutar hasta autorizar mantenimiento. Publicar primero la callable que consulta `leadSystem/indexMigration` y retirar cualquier escritor antiguo que ignore la pausa. La pausa devuelve indisponibilidad al formulario conservando sus datos; coordinar una ventana breve. El worker puede permanecer apagado.

Los scripts privados usan el login de Firebase CLI en memoria. No exportan tokens ni crean claves de cuenta de servicio. El adaptador local lee la instalación **15.x** de `firebase-tools`; si cambia esa API interna, falla cerrado y requiere revisión. La instalación comprobada fue 15.15.0. El usuario autenticado debe tener permisos de datos Firestore; un login no concede permisos por sí solo. El adaptador se usó para verificar únicamente registros y trabajos sintéticos autorizados y agregados en producción; no se ejecutó la migración real.

```bash
firebase login
npm root -g
```

Usar la ruta de `firebase-tools` bajo la salida de `npm root -g` como `<FIREBASE_TOOLS_ROOT>`. No usar `firebase login:ci` ni copiar tokens. Cada comando siguiente procesa **una página de hasta 100 documentos**, con checkpoint transaccional; ejecutar las páginas secuencialmente:

```bash
node functions/scripts/migrate-index.mjs --project luremslanding --action pause --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
node functions/scripts/migrate-index.mjs --project luremslanding --action backfill --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
# Repetir backfill hasta phase=verify.
node functions/scripts/migrate-index.mjs --project luremslanding --action verify --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
# Repetir verify hasta phase=covered.
node functions/scripts/migrate-index.mjs --project luremslanding --action complete --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
```

Un fallo no avanza el checkpoint de la página ni reabre las altas. No hay registros personales en la salida. Revisar privadamente datos históricos inválidos o índices inconsistentes. Para repetir todo manteniendo la pausa, usar `--action restart`, luego backfill y verify. `complete` exige cobertura y recuentos coincidentes; elimina el escaneo de las futuras altas reabriendo el registro. No borrar leads, índices ni trabajos, ni poner `mode=complete` manualmente sin verificación.

Si se debe cancelar antes de completar, un administrador puede restaurar privadamente `leadSystem/indexMigration.mode` a `legacy` en Firebase Console → Firestore. Esto reabre altas **con el fallback histórico**, sin declarar cobertura ni crear correos; los índices ya fusionados siguen siendo válidos. Para un nuevo intento, empezar otra pausa y volver a recorrer todo. Después de `complete`, restaurar `legacy` también restaura el escaneo para índices ausentes, pero no sustituye una revisión de integridad.

## 5. Activar y verificar después

Para pruebas limitadas, `EARLY_ACCESS_TEST_RECIPIENTS` contiene exclusivamente los destinatarios autorizados (lista privada separada por comas). Los demás trabajos elegibles se conservan pendientes, sin consumir intentos, y se difieren diez minutos. Vaciar ese parámetro habilita todos los registros elegibles ; debe hacerse dentro de un despliegue general autorizado.

Con RBAC y buzón comprobados, índice listo y corte acordado, cambiar `EARLY_ACCESS_EMAIL_ENABLED=true`, conservando el corte elegido. Volver a desplegar **ambos workers**:

```bash
firebase deploy --only functions:landing:sendEarlyAccessEmail,functions:landing:recoverEarlyAccessEmails --project luremslanding
```

Desde entonces los registros elegibles generan su bienvenida automáticamente. La recuperación procesa trabajos v2 pendientes seguros desde el corte, incluidos los creados durante la pausa. No procesa v1 ni crea correos para leads históricos. Si no se autoriza esa recuperación, avanzar el corte antes de activar.

La prueba real posterior necesita destinatarios y envío expresamente autorizados. Comprobar From, Reply-To, HTML/TXT, logo, autenticación del dominio, Outlook/Gmail y recepción; comprobar también la exclusión RBAC de otro buzón sin conceder permisos extra. HTTP 202 y `accepted` solo prueban aceptación. No afirmar recepción por una prueba simulada.

Para pausar, cambiar a `false` y redesplegar ambos workers; el cambio surte efecto en las nuevas revisiones y no cancela un POST ya iniciado. Mantener el corte permite recuperar pendientes seguros al reactivar. No eliminar funciones ni manipular reservas para detener un envío ya iniciado.

## 6. Rotar antes del vencimiento

1. Registrar un aviso operativo con margen respecto al vencimiento real del tenant; esta implementación no crea recordatorios externos.
2. Crear el nuevo secreto en la misma aplicación, manteniendo válido el anterior durante el cambio.
3. Ejecutar nuevamente el prompt seguro `firebase functions:secrets:set EARLY_ACCESS_CLIENT_SECRET --project luremslanding`.
4. Redesplegar `sendEarlyAccessEmail` y `recoverEarlyAccessEmails` con el comando anterior. Actualizar un secreto sin redesplegar no actualiza las revisiones existentes.
5. Verificar autenticación en la nueva revisión y un envío únicamente cuando esté autorizado. Si falla, pausar y corregir antes de retirar el anterior.
6. Retirar el secreto anterior en Entra tras comprobar la transición; revisar versiones antiguas de Firebase con `firebase functions:secrets:prune --project luremslanding`, verificando referencias activas antes de confirmar.

Los tokens se renuevan automáticamente; el secreto no. No se requieren refresh tokens ni renovación manual por registro.

## 7. Fallos y resultados inciertos

```bash
firebase functions:log --only sendEarlyAccessEmail,recoverEarlyAccessEmails --project luremslanding
```

En Firebase Console → Firestore revisar privadamente estados y códigos de `leadEmails`, sin exportar destinatarios ni mensajes. `pending` con fecha futura espera; `preparing` vencido es recuperable; `sending` vencido pasa a `needs_review`. `failed` requiere corregir configuración/rechazo o revisar el límite de intentos. Los errores de consulta se registran con `EMAIL_RECOVERY_QUERY`: revisar el índice y el estado del Scheduler. No se instala una alerta externa en este encargo.

Para un resultado incierto, un administrador revisa Message-ID estable, hora y trazabilidad de Exchange. No dar permiso de lectura a la aplicación para investigar. Si el resultado sigue desconocido, **mantener `needs_review`**. Un Message-ID estable no elimina duplicados.

Tras una decisión documentada privadamente, usar el script de un solo trabajo con el mismo login Firebase. `<JOB_ID>` es el identificador privado, nunca un correo:

```bash
node functions/scripts/review-email.mjs --project luremslanding --job <JOB_ID> --decision accepted --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
# O --decision failed para cerrar sin reenvío.
```

Solo si se comprobó **no aceptación** y se autorizó reintentar:

```bash
node functions/scripts/review-email.mjs --project luremslanding --job <JOB_ID> --decision retry-safe --confirm-non-acceptance --apply --confirm-production-maintenance --firebase-cli-root <FIREBASE_TOOLS_ROOT>
```

La transacción exige estado `failed`/`needs_review`, conserva lead/fecha/versión, reinicia intentos y programa recuperación. El corte y la pausa siguen aplicando. No recrear un trabajo, borrar la reserva ni resetear un resultado incierto a ciegas. No automatizar esta decisión.
