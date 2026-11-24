# Bienvenidas de acceso temprano

Actualizado el 21 de noviembre de 2026. **Graph implementado localmente; sin desplegar, sin envío real ni activación.** Sustituye la configuración Gmail/SMTP anterior.

- Fuente: `functions/src/emails/early-access.js`.
- Tres variantes: paciente, psicólogo y persona interesada no psicóloga, elegidas con `tipoUsuario` y `perfilPsicologo`.
- HTML y texto plano en MIME multipart; From y Reply-To `contacto@lurems.lat`.
- Reutiliza logo oficial, Poppins con fallback Arial/Helvetica, tablas y estilos de marca. Variante neutra teal; no atribuye profesión al destinatario.
- Confirma la lista de acceso temprano y un aviso futuro. No crea cuenta, reserva sesión, garantiza cupo ni anuncia acceso inmediato.

Regenerar entregables:

```bash
node scripts/render-early-access-emails.mjs
npm test
```

Los archivos `registro-anticipado-{paciente,psicologo,interesado}.{html,txt}` coinciden con el renderer. Los `.preview.html` usan recursos locales y fuente externa solo para la vista previa; el correo conserva sus fallbacks.

El registro persiste lead/índice/trabajo en una transacción y responde sin esperar al correo. La cola privada v2 usa `pending`, `preparing`, `sending`, `accepted`, `failed` y `needs_review`. Un 202 significa aceptación del proveedor, no entrega garantizada. Un timeout posterior al POST o un fallo al guardar aceptación queda para revisión, sin reenvío automático. La recuperación programada respeta interruptor, corte explícito del histórico, fecha de reintento, reserva y control global de ritmo.

Los secretos se configuran exclusivamente mediante el prompt seguro de Firebase CLI. No hay credenciales Microsoft en el frontend. El worker está apagado por defecto y exige un corte válido. Los emuladores siempre capturan localmente y solo permiten el proyecto `demo-luremslanding`.

- [Arquitectura final, estados, ritmo y consumo](../ARQUITECTURA_CORREO_MICROSOFT365.md).
- [Guía de Microsoft, Firebase, despliegue, rotación y revisión](../ACTIVACION_CORREO_GRAPH.md).
- [Pruebas y limitaciones de la verificación local](../VERIFICACION_CORREO_GRAPH.md).

Las comprobaciones de navegador no equivalen a recepción en Outlook/Gmail ni a una auditoría independiente. Esa prueba requiere activación y destinatarios autorizados posteriormente.
