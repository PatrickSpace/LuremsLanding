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
