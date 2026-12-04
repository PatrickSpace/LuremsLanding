# Procesos de trabajo · Lurems Landing

Alcance: la web pública `lurems.lat`. No aplicar estos procesos al frontend autenticado ni al CRM.

| Proceso | Cómo abordarlo | Qué entregar |
| --- | --- | --- |
| Incidencia | Confirma el comportamiento esperado, contrasta con reglas funcionales aprobadas y reproduce con datos de prueba. Corrige la causa con el menor cambio y verifica el flujo y la regresión. | Versión probada, evidencia, qué no se pudo validar y siguiente paso. |
| Mejora | Define objetivo y criterios. Para retoques acotados, desarrollo prueba el cambio. Para rehacer un bloque, revisa UX/SEO según el alcance y prueba el recorrido completo. Si afecta registro, datos, integraciones o varias secciones clave, pide decisión antes de implementar. | Propuesta y criterios; después, evidencia del recorrido y versión candidata. |
| Contenido, diseño y SEO | Usa el Brand System. Revisa claridad, accesibilidad, CTA, móvil y escritorio. No presentes como disponibles funciones que aún están en desarrollo. | Cambios o recomendaciones con ejemplos, sin prometer ranking ni indexación. |
| Análisis o QA | Acota la pregunta y verifica el candidato. Por defecto, trabaja en solo lectura. | Hallazgos, evidencia, impacto, límites y recomendaciones. |
| Tarea general | Resuelve directamente si el pedido es claro y respeta las reglas del proyecto. | Respuesta o entrega proporcional a la tarea. |

Para cambios de código, usa los scripts del repositorio (`npm test`, `npm run build`) y revisa `SISTEMA_DISENO.md` si el cambio tiene impacto visual. Si se autorizó una vista de prueba, distingue **lista para revisión**, **validada** y **publicada**. Para saber quién puede aprobar y qué canal o tablero usar, consulta la guía privada vigente; este archivo no concede permisos.

Cuando una incidencia llega por el canal de Slack aprobado, conserva el hilo como referencia: confirma recepción, comunica avances y bloqueos, comparte el candidato para validación y registra el cierre. La identidad del reportante autorizado, el canal y los detalles de seguimiento se consultan en la guía privada. No actives automatizaciones ni envíes avisos por el solo hecho de documentar este flujo.

## Ramas, revisión final y publicación

1. **Rama de trabajo.** Prepara y prueba el cambio en una rama separada. No incluyas avisos temporales ni datos de prueba en una versión que vaya a producción.
2. **`main`: revisión final.** Integra el candidato aquí cuando esté listo para la revisión final. Usa el enlace estable del proyecto Vercel para la Landing; anota el SHA que se está revisando. En Vercel, la etiqueta «Production» de ese despliegue interno no significa que el cambio se haya publicado en el dominio oficial de Lurems. Compartir el enlace no equivale a aprobar ni publicar.
3. **`producción`: versión aprobada para publicar.** Solo promociona aquí el SHA exacto validado y que tenga autorización explícita de publicación conforme a la guía privada. Si cambió el candidato, valida de nuevo. Si `main` acumuló cambios no aprobados, no lo promociones completo. Al crear la rama desde `main`, no se certifica que ese commit ya sea la versión servida por Firebase.
4. **Firebase Hosting:** publica desde `producción` únicamente lo que se aprobó, en `lurems.lat` (sitio `luremslanding`) y verifica el resultado. Crear o actualizar la rama no sustituye la autorización ni el despliegue. No publiques Functions, reglas, índices ni otros recursos sin su propia aprobación.

El frontend de Vercel no aísla los datos si apunta al Firebase real. Usa datos sintéticos para pruebas de rutina; solo usa cuentas y registros de QA autorizados cuando una validación requiera producción. Registra el SHA aprobado, el SHA publicado, la verificación en el dominio oficial y cualquier diferencia de configuración. No autorices dominios nuevos ni desactives protecciones de Firebase como parte de una prueba ordinaria.

## Enlaces para cada entorno

- [Revisión final en Vercel, rama `main`](https://lurems-landing.vercel.app/). Usa este enlace estable para la validación final. Antes de enviarlo, comprueba que corresponde al SHA candidato. Un preview con URL por commit puede servir para revisar un cambio aislado, pero no sustituye el enlace estable para la aceptación final.
- [Producción en Firebase Hosting](https://lurems.lat/). Verifícala solo después de publicar el SHA autorizado desde `producción`.
- GitHub: [`main`](https://github.com/PatrickSpace/LuremsLanding/tree/main) y [`producción`](https://github.com/PatrickSpace/LuremsLanding/tree/producci%C3%B3n).
- Para revisar la Landing, comprueba la portada y el formulario sin enviar datos por defecto. Las pruebas con un envío real requieren la autorización y los registros de QA descritos en la guía privada.

## Registro de prueba excepcional: 4 de diciembre de 2026

Patrick autorizó una prueba de principio a fin con un aviso visual. Primero se validó en el enlace estable de Vercel. Después se publicó solo el aviso «Prueba de incidencia · Landing» sobre la versión que ya servía Firebase Hosting en `lurems.lat`, sin promocionar `main` ni modificar la rama `producción`. Se conservaron los demás archivos y la configuración de Hosting. No hubo cambios de Functions, Firestore, permisos ni datos.

Tras la validación de Patrick, se restauró la versión estable anterior y se verificó que el dominio público ya no servía el aviso. **Prueba cerrada.** Esto documenta una excepción puntual, no una autorización reutilizable. El flujo normal sigue siendo validar en Vercel desde `main` y publicar en Firebase desde `producción` solo la versión exacta aprobada. No promociones los avisos de prueba como parte de una entrega real.

## Comprobación de rutas en Vercel

Abre `/para-psicologos` directamente y recarga la página en el enlace estable de Vercel. La ruta debe abrir sin 404 y mostrar la página para profesionales. El rewrite de `vercel.json` solo aplica a Vercel; Firebase Hosting usa su configuración propia. Si se actualizan `main` y `producción` al mismo SHA, verifica primero que el despliegue de `main` haya tomado el enlace estable antes de avanzar `producción`.
