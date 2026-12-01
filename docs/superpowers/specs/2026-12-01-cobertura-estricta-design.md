# Diseño: cobertura estricta de Tensia

**Rama:** `test/evolucion-foto`, en el worktree ya existente. Este diseño no autoriza ejecutar la implementación antes de revisar el plan.

## Objetivo y aceptación

- Exigir el 100 % exacto de líneas, sentencias, funciones y ramas de todo el código ejecutable propio en `src/`, combinando Node, Playwright E2E y Playwright PWA. No se exige que cada suite alcance el 100 % por separado.
- Inventariar todos los `.ts` y `.tsx` de `src/`, incluidos los no cargados. Ningún código ejecutable se excluye por no tener consumidores o por ser difícil de alcanzar. Los tipos, el CSS y el código generado no tienen contadores ejecutables en esta medición; sus efectos visibles se verifican según las fichas funcionales.
- Verificar por separado los flujos y errores implementados descritos en el [índice funcional](../../README.md). Cada fila de la matriz debe enlazar a una aserción automatizada o, cuando dependa del sistema operativo o hardware, a una comprobación manual realizada y registrada. No presentar el porcentaje de código como porcentaje de funcionalidad.
- Usar Node 24, Chromium/Playwright y datos sintéticos. No añadir otro runner de pruebas, no enviar fotos o claves reales y no compartir datos de prueba con terceros. Los informes de cobertura generados se ignoran en Git.

## Enfoque

Se eligió el umbral estricto frente a aceptar huecos documentados. Se conservan los runners existentes; se añade instrumentación común para medir su unión de forma reproducible. Se añaden aserciones observables con los helpers actuales. Para código sin consumidores, primero se comprueba su uso: si tiene un contrato que preservar, se prueba directamente; si no lo tiene, su retirada requiere una revisión explícita y una prueba de que el flujo público no cambia. No vale excluirlo de cobertura ni reactivarlo para conseguir un contador verde.

Las regresiones confirmadas se corrigen por separado, con la prueba fallando antes del cambio. Los casos R3 de «Foto sin conexión» se preservan como especificación de una función futura, fuera de la suite del producto implementado hasta que se apruebe esa función. Los iconos de instalación son un fallo conocido de una capacidad ya distribuida, no una excepción de cierre. No se cambia el contrato clínico, el formato de copias ni el cálculo de informes para aumentar la cobertura.
