# Propuesta de tres correos de bienvenida — Lurems

Estado: propuesta histórica. El envío automático aún no está activado. La implementación final reutiliza las plantillas del repositorio y añade la variante neutra; no adopta literalmente todo este copy. Prevalecen el remitente/Reply-To aprobado `contacto@lurems.lat` y [la arquitectura Graph](./ARQUITECTURA_CORREO_MICROSOFT365.md).

## Contexto del proyecto

La landing registra nombre, email, tipo de usuario y, para el tipo `Psicólogo`, un perfil en la colección `leads` de Firestore. El registro es una **lista de acceso temprano**: la aplicación todavía no ofrece acceso inmediato. El correo debe confirmar la inscripción y explicar qué ocurrirá después.

## Diseño común

- Lienzo de 600 px como máximo, adaptable a móvil; fondo verde muy claro `#F4F9F8` y tarjeta blanca.
- Logotipo de Lurems arriba, con texto alternativo; una línea de acento verde `#45A99A` para pacientes, violeta `#7B6FD0` para psicólogos y una combinación de ambos para personas interesadas que no son psicólogas. El texto debe funcionar aunque las imágenes estén bloqueadas.
- Jerarquía: etiqueta «Acceso temprano», titular breve, saludo personalizado, dos párrafos, recuadro «Tu registro está confirmado», un botón hacia la página informativa y pie discreto.
- Tipografía segura para correo (Arial/sans-serif), contraste alto, HTML basado en tablas y versión de texto plano. Evitar imágenes de personas o frases que revelen información de salud mental en el asunto o en la vista previa.
- Remitente propuesto: `Lurems <hola@lurems.lat>`, con `Reply-To` atendido. El dominio del sitio y los metadatos son `lurems.lat`; hay que confirmar que el buzón existe y autenticar el dominio antes de enviar.
- Pie: «Recibiste este correo porque te registraste en la lista de acceso temprano de Lurems. Si no fuiste tú, responde a este mensaje». Para novedades posteriores, añadir un enlace funcional de baja, coherente con el texto actual del formulario: «Sin spam. Cancela cuando quieras».

### Paciente

**Asunto:** Gracias por unirte a Lurems, `{{nombre}}`

**Vista previa:** Tu interés en el acceso temprano quedó registrado.

> **Un primer paso con más claridad**
>
> Hola, `{{nombre}}`:
>
> Gracias por registrarte. Ya estás en la lista de acceso temprano de Lurems.
>
> Sabemos que buscar apoyo puede traer muchas preguntas. Estamos preparando una experiencia para ayudarte a entender qué necesitas y explorar tus opciones con más confianza, a tu ritmo.
>
> **Tu registro está confirmado.** Te escribiremos cuando abramos cupos para pacientes. Por ahora, no necesitas hacer nada más.
>
> **[Conoce cómo funciona Lurems](https://lurems.lat/#como-funciona)**
>
> Gracias por dar este primer paso.\
> El equipo de Lurems

### Psicólogo

**Asunto:** Gracias por sumarte a Lurems, `{{nombre}}`

**Vista previa:** Registramos tu interés en el acceso temprano para psicólogos.

> **Más tiempo para acompañar**
>
> Hola, `{{nombre}}`:
>
> Gracias por sumarte a la lista de acceso temprano de Lurems.
>
> Estamos creando herramientas para que los psicólogos puedan conectar con personas que buscan apoyo y organizar mejor su trabajo, con más espacio para centrarse en sus pacientes.
>
> **Tu registro está confirmado.** Cuando abramos cupos para psicólogos, te escribiremos para contarte los siguientes pasos. Aún no necesitas completar un perfil ni realizar ninguna acción.
>
> **[Conoce Lurems para psicólogos](https://lurems.lat/#para-psicologos)**
>
> Gracias por acompañarnos desde el inicio.\
> El equipo de Lurems

### Persona interesada que no es psicóloga

Esta plantilla se usa cuando `tipoUsuario == 'Psicólogo'` y `perfilPsicologo == 'No soy psicólogo pero me interesa el proyecto'`. Habla de los beneficios **para psicólogos** sin atribuirle una profesión al destinatario. Su acento combina el verde y el violeta de Lurems, y el cuerpo presenta cinco funcionalidades en bloques breves.

**Asunto:** Conoce lo que Lurems está creando para psicólogos, `{{nombre}}`

**Vista previa:** Una mirada a las herramientas y beneficios que estamos preparando.

> **Una mejor experiencia para el trabajo del psicólogo**
>
> Hola, `{{nombre}}`:
>
> Gracias por interesarte en Lurems. Tu registro en la lista de acceso temprano quedó confirmado.
>
> Además de orientar a quienes buscan apoyo, estamos creando una app web que ayude a los psicólogos a dedicar menos tiempo a tareas operativas y más a acompañar a sus pacientes. Esta es la propuesta que estamos desarrollando:
>
> **Conexiones más relevantes.** Facilitar el contacto con personas cuyas necesidades se ajusten a la práctica del profesional.
>
> **Agenda en un solo lugar.** Organizar citas, recordatorios y próximos pasos sin dispersar la información.
>
> **Más contexto para cada sesión.** Reunir información previa, herramientas compartidas y seguimiento para dar continuidad al proceso.
>
> **Menos carga administrativa.** Simplificar cobranzas y ofrecer resúmenes que ayuden a gestionar la práctica.
>
> **Apoyo con IA.** Explorar formas de ordenar resúmenes e información de seguimiento como apoyo al criterio del profesional.
>
> **[Explora la propuesta para psicólogos](https://lurems.lat/#para-psicologos)**
>
> Cuando tengamos novedades sobre el proyecto, te las compartiremos por este medio.\
> El equipo de Lurems

La opción «No soy psicólogo pero me interesa el proyecto» sigue guardándose bajo el tipo `Psicólogo`; la función debe usar **ambos campos** para elegir esta tercera plantilla. En una futura mejora del formulario, conviene mostrar esa opción como una tercera categoría de interés, sin exigirle al visitante declararse psicólogo.

## Sistema de envío propuesto

```text
Formulario Vue → leads/{leadId} en Firestore
              → Cloud Function v2 onDocumentCreated
              → selección de 1 de 3 plantillas y deduplicación por email normalizado + plantilla
              → mail/{claveEstable} (solo escritura del servidor)
              → extensión Firebase Trigger Email
              → proveedor SMTP → destinatario
```

1. Mantener el envío fuera del navegador. Una Cloud Function observa nuevas altas en `leads`, elige `paciente`, `psicologo` o `interesado_no_psicologo` según **ambos** campos, escapa el nombre y crea el documento de salida. Las reglas actuales ya impiden que el cliente escriba libremente en otras colecciones.
2. Usar un identificador estable derivado del email normalizado y la plantilla para que los reintentos del evento y registros duplicados no creen más de una bienvenida por dirección y plantilla. Registrar el `leadId` de origen y la versión del contenido. Si una misma persona se apunta en categorías distintas, recibe el correo correspondiente a cada una.
3. Configurar la extensión oficial **Trigger Email** con una colección `mail` y un proveedor SMTP autenticado. La extensión puede usar plantillas Handlebars y mantener el asunto, HTML y texto plano. Firebase por sí solo no es un servicio de entrega de correo: necesita ese proveedor.
4. Revisar `delivery.state` (`SUCCESS`/`ERROR`) y los errores del proveedor. `SUCCESS` indica aceptación por el servidor de correo, no garantiza que llegue a la bandeja de entrada. Reintentar errores recuperables con un procedimiento controlado.
5. Antes de activar el trigger en producción: autenticar `lurems.lat` como dominio remitente (SPF, DKIM y DMARC según el proveedor), probar las tres plantillas, implementar la baja de novedades y limitar el abuso del formulario público. Hoy cualquier visitante puede crear leads válidos y cada envío sería susceptible de uso indebido. La confirmación visible del formulario debe seguir indicando que el acceso aún no está abierto.

Para desplegar Cloud Functions y la extensión, el proyecto Firebase debe estar en el plan Blaze. Hay que comprobar el plan y configurar el proveedor SMTP antes de la activación. La propuesta no requiere cambiar el flujo actual de registro mientras se revisan los textos y el diseño.
