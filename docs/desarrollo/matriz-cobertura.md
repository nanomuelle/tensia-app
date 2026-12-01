# Matriz de verificación funcional

Los casos automatizados usan datos sintéticos. El porcentaje de código y la matriz son controles distintos: el primero se calcula con `npm run test:coverage`, mientras que la segunda identifica qué se verifica y dónde.

| Flujo | Comportamientos verificados | Evidencia automatizada |
| --- | --- | --- |
| Mediciones e historial | Valores iniciales; rangos; franjas; distintivo; crear, editar y borrar previa confirmación; notas y fechas; orden local y vistas móvil/escritorio; persistencia y avisos. | [Reglas](../../tests/readings-rules.test.ts), [mediciones](../../tests/e2e/readings.spec.ts), [componentes](../../tests/e2e/components.spec.ts) |
| Copias JSON | Descarga desde ambos accesos; exclusión de ajustes; análisis previo, cancelación, deduplicación, normalización, errores de archivo, fusión y restauración en otro contexto; error visible y reversión de la transacción. | [Copias](../../tests/e2e/backup.spec.ts), [IndexedDB](../../tests/e2e/readings-db.spec.ts) |
| Foto con Gemini | Alta, prueba y borrado de la clave; errores de persistencia; consentimiento vigente, cancelación y recarga; JPEG y redimensionado; errores de imagen y de respuesta; edición manual sin sobrescribir una toma anterior; no se guarda sin confirmar. | [Servicio](../../tests/gemini.test.ts), [foto](../../tests/e2e/photo.spec.ts), [R1](../../tests/e2e/evolution-r1.spec.ts), [R2](../../tests/e2e/evolution-r2.spec.ts) |
| PDF general y AMPA | Fechas locales y cambio de hora, sesiones, medias, franjas, perfil común, intervalo no válido, ausencia de datos, fallos de lectura y escritura, descarga, revocación de URL y paginación. | [Cálculos y PDF](../../tests/ampa.test.ts), [formularios](../../tests/e2e/ampa.spec.ts), [errores](../../tests/e2e/reports-errors.spec.ts), [componentes](../../tests/e2e/components.spec.ts) |
| Compartir | Dos accesos; contenido, límite de cinco y ausencia de adjuntos; alternativa `mailto:` iniciada; cancelación o error de Web Share sin alternativa automática. | [Servicio](../../tests/share.test.ts), [navegador](../../tests/e2e/share.spec.ts) |
| Almacenamiento y PWA | Migración v1→v2, consulta y solicitud de persistencia, descarte, recursos de instalación, service worker y recarga sin red con alta, backup, importación y PDF locales. | [Migración](../../tests/e2e/readings-db.spec.ts), [persistencia](../../tests/e2e/storage.spec.ts), [preview PWA](../../tests/pwa/offline.spec.ts) |

## Comprobaciones en dispositivo pendientes

La automatización no sustituye al hardware ni al sistema operativo. Registrar para cada fila dispositivo, SO, navegador y versión, fecha, resultado y evidencia sin datos personales. No usar fotos de pacientes ni claves reales. Para cámara y galería, abrir primero la app, configurar una clave sintética y desconectar el dispositivo antes de elegir la imagen: en esa comprobación se espera que el sistema permita elegirla, no que Gemini responda.

| Comprobación | Criterio | Resultado |
| --- | --- | --- |
| Cámara y galería nativas | El sistema permite cancelar y seleccionar una imagen sintética desde cada origen. Que Chromium simule un selector no valida ni los permisos ni los controles del dispositivo. | Pendiente |
| Compartir nativo y correo | El sistema ofrece los destinos esperados; confirmar visualmente el resumen sintético y cancelar sin enviar. | Pendiente |
| Instalación PWA | El navegador ofrece instalación, muestra el icono correcto y abre la app instalada en modo independiente. | Pendiente |

Los escenarios de **Foto sin conexión** se conservan [aparte](../../tests/future/evolution-r3.spec.ts): no se incluyen en el alcance del producto implementado.
