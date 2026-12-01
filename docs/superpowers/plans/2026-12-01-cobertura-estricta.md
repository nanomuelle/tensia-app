# Plan de implementación: cobertura estricta de Tensia

> **Para agentes:** usar `superpowers:subagent-driven-development` si está disponible o `superpowers:executing-plans` para ejecutar en la misma sesión. Las casillas se marcan al verificar cada paso.

**Objetivo:** cubrir todo el código ejecutable propio y verificar cada flujo implementado sin dejar fallos conocidos en la suite de entrega.

**Arquitectura:** `node:test` para reglas y servicios; Playwright contra Vite para la UI, fallos del navegador e IndexedDB; Playwright contra preview para PWA. Un único mapa de instrumentación de TS/TSX original permite combinar las tres suites sin sumar porcentajes.

**Stack:** Node 24, TypeScript, Playwright/Chromium, Vite, Dexie e Istanbul para instrumentación y reporte.

**Especificación:** [diseño de cobertura estricta](../specs/2026-12-01-cobertura-estricta-design.md), [fichas funcionales vigentes](../../README.md) y casos existentes `evolution-r1.spec.ts` / `evolution-r2.spec.ts` para las regresiones de foto.

## Restricciones globales

- Ejecutar en `test/evolucion-foto` y el worktree actual. Preservar los cuatro archivos de pruebas de evolución que ya están en el árbol de trabajo; no tocar `develop`.
- 100 % exacto de líneas, sentencias, funciones y ramas de los contadores ejecutables en `src/`. Inventariar todos los `.ts` y `.tsx`, aun si no se cargan. Sin pragmas de exclusión, exclusiones de archivos de producción ni redondeo del resultado.
- Node 24, Playwright/Chromium, datos sintéticos, cero llamadas reales a Gemini; no añadir otro runner. Informes generados fuera de Git.
- El CSS, los tipos sin emisión y el SW generado no son parte del denominador JS. Sus efectos se verifican en E2E, PWA y, si dependen del dispositivo, mediante comprobaciones manuales con evidencia.
- Para comportamientos correctos, las pruebas de caracterización deben pasar desde el principio. Para fallos reales, comprobar el fallo esperado antes de corregir. No alterar reglas clínicas, cálculo de informes ni formato de copias para subir la métrica.
- Los cambios de producto necesarios para poner en verde una regresión van en commits separados de la ampliación de cobertura. Ninguna prueba del producto implementado queda en `skip`, `fixme` o fallo esperado para cerrar el trabajo.

## Foco de revisión

| Situación | Prueba que la bloquea |
| --- | --- |
| Cuota agotada tras añadir una fila del backup: no debe sobrevivir ninguna y el aviso es visible. | Tarea 2, importación fallida desde la UI. |
| Consentimiento antiguo: no autoriza el aviso ni el envío actual. | Tarea 3, R1 existente. |
| Error de Gemini tras cancelar una edición: el guardado siguiente no puede sobrescribir la toma original. | Tarea 3, R2 existente. |
| Fallo al cargar el historial del informe: no debe generar un PDF incompleto. | Tarea 4, fallo de lectura del historial. |
| Icono inválido servido con HTTP 200: no debe pasar como imagen de instalación. | Tarea 5, firma PNG y dimensiones reales. |

## Estado de ejecución

El control automático de cobertura aprobó en `test/evolucion-foto`: 886/886 líneas, 970/970 sentencias, 243/243 funciones y 462/462 ramas, con 31 pruebas de Node, 60 E2E y 3 PWA correctas. También pasaron las 3 pruebas del verificador. El cierre funcional sigue pendiente de las [comprobaciones en dispositivo real](../../desarrollo/matriz-cobertura.md#comprobaciones-en-dispositivo-pendientes).

## Línea base y reparto

Auditoría del worktree: 844/893 líneas, 918/978 sentencias, 222/242 funciones y 420/488 ramas. Node: 27/27. E2E: 30 casos anteriores correctos; de la evolución de foto, un caso correcto, dos regresiones reproducidas y dos casos de una función futura. PWA: 2 pruebas correctas y fallo conocido de iconos. Es una referencia, no un número a fijar en el código. Las tareas 2–5 son bloques revisables por separado; comparten únicamente la medición de la tarea 1 y las pruebas de los flujos que ya existen.

### Task 1: hacer reproducible la cobertura

**Archivos:** crear `scripts/coverage/{instrument.cjs,run.cjs,report.cjs}` y `tests/coverage/` para las configuraciones y fixture de recogida. Modificar `package.json`, `package-lock.json`, `.gitignore` y `docs/desarrollo/entorno-y-pruebas.md`.

**Interfaces:** produce `npm run test:coverage`, reporte de texto y `coverage/coverage-final.json`, y `npm run test:coverage -- --report-only` para diagnosticar el avance. El modo normal exige suites verdes y cobertura completa; el modo diagnóstico muestra ambos estados sin presentarse como verificación de entrega.

- [ ] **Prueba del verificador.** En `tests/coverage/report.test.cjs`, comprobar que `covered === total` en las cuatro métricas acepta el fixture completo y que 9999/10000 se rechaza, aunque se redondee a 100 %. Una fuente ejecutable nunca cargada debe sumar contadores en cero, un mapa incompatible debe producir error y un resultado de suite no verde debe impedir la aprobación aun con contadores completos.
- [ ] **Instrumentación común.** Instrumentar TS/TSX antes de la transformación de React/Vite y antes de eliminar tipos en Node. Normalizar rutas relativas a la raíz y comprobar la igualdad de los mapas de sentencias, funciones y ramas antes de mezclarlos. Instrumentar también el build de preview en un directorio de salida separado. Hacer que los specs E2E y PWA importen `test` de una fixture compartida en `tests/coverage/fixture.ts` que, sin la opción de cobertura, delega en Playwright sin instrumentar. Con la opción activa, capturar todos los contextos antes de una recarga, cierre y al terminar el caso, incluidos los contextos extra del backup. Generar un mapa inicial a cero por fuente. Limpiar los datos de cada ejecución para que una corrida anterior no pueda ocultar un hueco. No depender de `node_modules/.coverage-audit` ni copiar las pruebas para la solución permanente.
- [ ] **Verificación.** `node --test tests/coverage/report.test.cjs` pasa; `npm run test:coverage -- --report-only` enumera las tres suites y muestra los faltantes; `npm run test:coverage` sale con código distinto de cero en la línea base. Comprobar que aparecen los archivos no cargados y que los fallos R1/R2 no desaparecen con la instrumentación. Commit: `test: medir cobertura combinada`.

### Task 2: copias y mediciones

**Archivos:** `tests/e2e/{backup,readings,readings-db}.spec.ts`, `tests/readings-rules.test.ts`, y fichas de copias y mediciones. Código bajo prueba: `src/App.tsx`, `ReadingModal.tsx`, `ReadingsHistory.tsx`, `ReadingCategoryBadge.tsx`, `UtilitiesMenu.tsx`, `useBackupImport.ts` y `readingsService.ts`.

**Interfaces:** reutilizar `seedReadings(page, items)` y `readStoredReadings(page)` de `tests/e2e/helpers/indexedDb.ts`; consumir el reporte de la tarea 1. No añadir una API de producción para inyectar fallos.

- [ ] **`al fallar la segunda escritura de una importación avisa y conserva la toma original`.** Sembrar una toma, subir dos candidatas válidas e inyectar `QuotaExceededError` en el segundo `add`, restaurando el método en `finally`. Confirmar desde la UI. Afirmar aviso visible sin abrir el formulario de mediciones; después de recargar, `expect(await readStoredReadings(page)).toEqual(originales)`. El primer rojo esperado es el aviso ausente, no la reversión. En un cambio separado, presentar desde el flujo de importación el error de guardado y verificar el mismo caso.
- [ ] **`exporta el backup desde el menú`.** Capturar `download` tras elegir **Más opciones → Backup (Exportar JSON)**; comprobar nombre `Tensia-Backup.json`, el contenido de la toma sintética y el cierre del menú. Probar análisis de `[null, 42]` con `totalInFile: 2`, `invalidCount: 2` y cero candidatas; comprobar que `persistImportedRecords([])` retorna `0` y no escribe y que actualizar solo la nota conserva la franja. Mantener el test visible que comprueba la deduplicación y la restauración.
- [ ] **`edita las tres cifras desde las variantes móvil y escritorio`.** Probar ambos tamaños usados en `readings.spec.ts`: `390×844` y `1280×800`. Introducir `132/81/64`, comprobar que conserva el ID tras recargar, que guarda una nota vacía como ausente y que borrar desde cada variante actualiza el historial. Con reloj controlado, verificar que desaparecen los avisos transitorios tras sus temporizadores. En casos de componente, verificar una categoría explícita y que no se muestra distintivo si faltan cifras; cubrir la validación de aplicación sin depender del bloqueo nativo de `required`/rangos.
- [ ] **Código legado.** Verificar consumidores de `importDatabaseFromJson` y del barril `src/db.ts` con `rg` y revisión del flujo. Preferir un caso directo con IndexedDB aislada si el método es un contrato conservado: raíz `{}` no modifica datos; un array válido reemplaza solo las tomas de ese contexto y no conserva los IDs de entrada. Si no es un contrato, retirar el importador solo con revisión expresa y con las pruebas de fusión, reversión y datos preservados en verde. Para guardas de UI sin camino normal, probar el contrato del componente/hook directamente o retirar la guarda redundante demostrando la invariante; nunca ignorar la línea.
- [ ] **Verificación.** `npm test` y `npm run test:e2e -- tests/e2e/backup.spec.ts tests/e2e/readings.spec.ts tests/e2e/readings-db.spec.ts` pasan. Verificar los contadores pendientes de estos archivos en el reporte. Commits separados de caracterización y arreglo del aviso.

### Task 3: foto, consentimiento y clave

**Archivos:** `tests/gemini.test.ts`, `tests/e2e/photo.spec.ts`, `tests/e2e/evolution-r{1,2,3}.spec.ts`, `tests/e2e/helpers/photo-evolution.ts`, ficha de foto. Código bajo prueba: `useApiKey.ts`, `useGeminiAI.ts`, `geminiService.ts`, `settingsService.ts`, `ApiKeyModal.tsx`, `PhotoCaptureModal.tsx` y `App.tsx`.

**Interfaces:** reutilizar `isolatePhotoRequests`, claves sintéticas y los casos R1/R2. Consumir el reporte de la tarea 1.

- [ ] **`un error de almacenamiento no guarda ni borra la clave`.** Inyectar fallos de lectura, escritura y borrado en `settings` por separado. Sin clave recuperable, comprobar que no sale una petición de análisis y se ofrece configuración. Al fallar el guardado, comprobar `Error al guardar.` y ausencia de la clave tras recargar; al fallar el borrado, comprobar que la clave anterior sigue disponible. Comprobar prueba de clave vacía sin red y que cerrar cámara o selector sin archivo no envía nada.
- [ ] **`los fallos de compresión no envían la foto`.** Probar `compressImage(fileOrBlob)` con un `Blob` PNG sintético en Chromium y fallos controlados: `getContext('2d')` devuelve `null`, `toBlob` entrega `null`, error al leer el archivo de entrada y error al leer el JPEG generado. Afirmar rechazo y que el flujo no envía el POST. Cubrir también imagen pequeña sin redimensionar y comprobar dimensiones/JPEG; usar stubs solo en la frontera del navegador y restaurarlos.
- [ ] **Separar regresiones y función futura.** Ejecutar R1 y R2 por separado antes de cambiar producción: R1 debe fallar al no aparecer el aviso con consentimiento antiguo; R2 debe fallar porque el encabezado es `Editar`. Para R1, guardar la aceptación vigente con una versión distinta y no migrar el `true` anterior como aceptación; verificar cancelación sin selector ni peticiones y recarga tras aceptar. Para R2, al procesar un error de análisis limpiar el estado de edición y abrir un formulario nuevo sin cifras, con fecha/hora local inicializadas; comprobar al guardar `132/81/64` que la fila previamente editada sigue intacta. Mantener los dos casos R3 sin cambiar sus aserciones en un conjunto explícito fuera de `testDir` del producto, con un comando/documentación para volver a ejecutarlos. No implementar «Foto sin conexión» como parte de este plan.
- [ ] **Verificación.** `npm test` y `npm run test:e2e -- tests/e2e/photo.spec.ts tests/e2e/evolution-r1.spec.ts tests/e2e/evolution-r2.spec.ts` pasan. El conjunto R3 no aparece en `npm run test:e2e -- --list`; sigue disponible mediante su configuración dedicada. Commits separados para R1, R2, casos de caracterización y traslado de los casos futuros.

### Task 4: informes, compartir y persistencia

**Archivos:** `tests/ampa.test.ts`, `tests/share.test.ts`, `tests/e2e/{ampa,reports-errors,share,storage}.spec.ts` y fichas correspondientes. Código bajo prueba: `ampaReport.ts`, `ampaPdfService.ts`, `pdfService.ts`, `AmpaReportModal.tsx`, `useStoragePersistence.ts`, `StorageBanner.tsx` y `App.tsx`.

**Interfaces:** reutilizar los fixtures de informes, las pruebas de `shareReadings` y el reporte de la tarea 1.

- [ ] **Informes.** Con dos lecturas del mismo instante, probar orden por ID y el desempate sin ID en `localReadings` y en la salida de AMPA cuando aplique. Cubrir semana vacía (`closestAmpaWeek([], hoy) === ''`), sesión fuera de la semana y un informe solo de tarde (resumen mañana/noche sin promedio). En E2E, fechas `2026-11-25` y `2026-11-24`: aviso de intervalo inválido, sin descarga. Forzar fallo de lectura del historial del informe: comprobar alerta, generación deshabilitada y cero descargas. Con el reloj de Playwright, comprobar la liberación de la URL temporal después de 30 s.
- [ ] **Compartir y persistencia.** Sin `navigator.share`, verificar que el callback de la app llega a la frontera del navegador con `mailto:`, sin abrir el cliente nativo; mantener las pruebas unitarias del asunto y cuerpo. Si `persisted()` rechaza, comprobar que el banner no bloquea el registro y que una toma sintética sobrevive a la recarga. Verificar el aviso sin `persist()` y sus efectos visibles, no solo el contador ejecutado.
- [ ] **Cerrar ramas defensivas.** Para valores por defecto de helpers PDF que todos los consumidores pasan explícitamente, retirar el valor redundante si no forma parte de la interfaz y verificar el mismo PDF (texto, páginas, fechas y tabla). Para guardas de AMPA que el botón impide alcanzar, probar entradas representables en la unidad correspondiente o simplificar el duplicado conservando el aviso observable. Cubrir carreras de lectura/guardado al cerrar el diálogo mediante promesas controladas. Usar el reporte para localizar cada rama restante, no introducir mutaciones de estado inaccesibles desde el contrato.
- [ ] **Verificación.** `npm test` y `npm run test:e2e -- tests/e2e/ampa.spec.ts tests/e2e/reports-errors.spec.ts tests/e2e/share.spec.ts tests/e2e/storage.spec.ts` pasan. Commit: `test: completar informes y persistencia`.

### Task 5: PWA y verificación en dispositivo

**Archivos:** `tests/pwa/offline.spec.ts`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, ficha PWA y matriz funcional. Reutiliza el comando `npm run test:pwa` existente.

- [ ] **Iconos:** convertir el caso conocido en una aserción normal. Antes del cambio, `npm run test:pwa` debe fallar porque se sirve HTML. Después de añadir iconos reales, verificar `200`, `image/png`, la firma binaria y las dimensiones declaradas `192×192` y `512×512`. El flujo offline existente debe seguir verificando alta, recarga, copia, restauración y PDF en preview de producción.
- [ ] **Comprobación manual:** en un móvil que permita instalación PWA, registrar dispositivo, SO, navegador y versión; instalar y abrir la app, probar cámara y galería con datos sintéticos, y abrir/cancelar Compartir sin enviar. Verificar también el destino `mailto:` en un entorno compatible sin enviar. Añadir a la matriz resultado y evidencia sin datos personales. Si no hay dispositivo disponible, dejar el criterio funcional **pendiente**, no declararlo verificado. Commit: `test: verificar instalación de la PWA`.

### Task 6: cierre del requisito estricto

**Archivos:** `docs/desarrollo/entorno-y-pruebas.md`, `docs/desarrollo/matriz-cobertura.md` y únicamente las pruebas/cambios necesarios que identifique el reporte. Consume todas las tareas anteriores.

- [ ] Construir la matriz por comportamiento a partir del [índice funcional](../../README.md), con condición, resultado y enlace a prueba o evidencia manual. Conciliar toda entrada de contadores a cero: añadir una aserción con un caso representable o, si no hay contrato público y es código realmente redundante, tramitar su retirada con evidencia. No cerrar con líneas, ramas, sentencias o funciones omitidas o con pruebas redactadas solo para provocar una ejecución.
- [ ] Ejecutar desde instalación limpia: `npm ci`, `npx playwright install chromium`, `npm test`, `npm run test:e2e`, `npm run test:pwa` y `npm run test:coverage`. **Esperado:** cero fallos, cero casos del producto omitidos, 100 % exacto en las cuatro métricas y matriz sin casos implementados pendientes. Conservar evidencia del reporte por archivo y del dispositivo; si cualquier condición falla, el plan no está completado. Commit: `docs: registrar verificación de cobertura estricta`.
