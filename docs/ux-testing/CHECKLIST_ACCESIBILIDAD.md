# Lista de accesibilidad para pantallas de Yucu

Antes de abrir un PR de pantallas, prueba el flujo que cambiaste: chat, registro, pagos o confirmación. Usa el modo dispositivo de Chrome o Firefox, el teclado y, cuando haga falta, NVDA (Windows) o VoiceOver (macOS). Usa solo datos de ejemplo. Cada casilla es una comprobación rápida, de menos de cinco minutos por pantalla. Marca «No aplica» si ese elemento no existe y explica por qué.

Esta lista reúne criterios de nivel A y AA necesarios para el nivel AA de WCAG 2.2. No sustituye una evaluación completa.

## Lectura y pantallas pequeñas

- [ ] **[1.3.1 Información y relaciones](https://www.w3.org/TR/WCAG22/#info-and-relationships).** Quien usa un lector de pantalla necesita saber qué etiqueta corresponde a cada campo del registro. **Prueba:** en el panel Accesibilidad del navegador, selecciona un campo y comprueba que su nombre coincide con la etiqueta visible; revisa que los títulos de sección aparezcan como encabezados.
- [ ] **[1.4.1 Uso del color](https://www.w3.org/TR/WCAG22/#use-of-color).** Un punto rojo o verde se puede confundir bajo el sol o con daltonismo. **Prueba:** activa escala de grises en DevTools (panel Rendering) y comprueba que cada estado siga identificado por texto, por ejemplo «Pendiente» o «Listo».
- [ ] **[1.4.3 Contraste (mínimo)](https://www.w3.org/TR/WCAG22/#contrast-minimum).** El texto gris claro se pierde con el reflejo del sol. **Prueba:** usa el comprobador de contraste de DevTools en mensajes, etiquetas y botones; busca al menos 4.5:1 en texto normal y 3:1 en texto grande. En Yucu, aplica la meta más estricta de 7:1 para el texto.
- [ ] **[1.4.4 Cambio de tamaño del texto](https://www.w3.org/TR/WCAG22/#resize-text).** Aumentar la letra no debe ocultar «Escuchar» ni «Cancelar». **Prueba:** sube el zoom del navegador al 200 % y recorre el paso principal; el texto debe seguir visible y los controles, utilizables.
- [ ] **[1.4.10 Reajuste del contenido](https://www.w3.org/TR/WCAG22/#reflow).** En un teléfono angosto, desplazarse a los lados dificulta leer el chat. **Prueba:** pon el modo dispositivo a 320 px CSS de ancho. Comprueba que el flujo se lee y se usa con desplazamiento vertical, salvo elementos que realmente requieren dos dimensiones.
- [ ] **[1.4.11 Contraste no textual](https://www.w3.org/TR/WCAG22/#non-text-contrast).** Distinguir el borde de un campo o el estado activo ayuda a saber dónde tocar. **Prueba:** mide con DevTools los bordes, indicadores y gráficos necesarios para entender o usar el control. Deben contrastar al menos 3:1 con los colores adyacentes.

## Teclado, toque y voz

- [ ] **[2.1.1 Teclado](https://www.w3.org/TR/WCAG22/#keyboard).** Si no se puede usar el micrófono o tocar la pantalla, el menú y la entrada por texto deben seguir disponibles. **Prueba:** sin ratón, usa Tab, Mayús+Tab, Intro y Espacio para completar y cancelar el flujo con datos de ejemplo.
- [ ] **[2.4.7 Foco visible](https://www.w3.org/TR/WCAG22/#focus-visible).** Quien navega con teclado necesita ver qué botón activará. **Prueba:** pulsa Tab por el chat y por un diálogo; cada control enfocado debe mostrar un indicador visible.
- [ ] **[2.4.11 Foco no oculto (mínimo)](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum).** La barra fija del chat podría tapar un control al recibir el foco. **Prueba:** a 360 px, recorre el flujo con Tab; ninguna barra fija ni capa de la página debe ocultar por completo el control enfocado.
- [ ] **[2.5.3 Etiqueta en el nombre](https://www.w3.org/TR/WCAG22/#label-in-name).** Quien usa control por voz necesita poder decir el texto que ve, como «Escuchar». **Prueba:** inspecciona el nombre accesible de dos botones con texto; cada nombre debe incluir el texto visible, idealmente al inicio.
- [ ] **[2.5.8 Tamaño del objetivo (mínimo)](https://www.w3.org/TR/WCAG22/#target-size-minimum).** Si «Sí» y «No» están juntos, es fácil tocar el equivocado. **Prueba:** mide el área interactiva, no el ícono, con el inspector. WCAG pide 24 × 24 px CSS o una excepción válida, como separación suficiente. Para los botones de Yucu, usa el mínimo de 56 × 56 px.

## Formularios, confirmación y falta de señal

- [ ] **[3.3.1 Identificación de errores](https://www.w3.org/TR/WCAG22/#error-identification).** Si falta un dato del lote, la persona necesita saber cuál sin adivinar por el color. **Prueba:** intenta continuar con un campo obligatorio vacío; el aviso debe identificar el campo y explicar el problema en texto.
- [ ] **[4.1.2 Nombre, función, valor](https://www.w3.org/TR/WCAG22/#name-role-value).** El lector de pantalla debe distinguir un botón de grabación y conocer su estado cuando corresponda. **Prueba:** revisa en el panel Accesibilidad el nombre, el rol y el estado de un control interactivo, por ejemplo un interruptor o botón desplegable, antes y después de activarlo.
- [ ] **[4.1.3 Mensajes de estado](https://www.w3.org/TR/WCAG22/#status-messages).** La persona necesita distinguir un borrador guardado de un envío terminado, aun sin ver la pantalla. **Prueba:** tras cargar la app, activa «Offline» en la pestaña Red, guarda un borrador de ejemplo y comprueba con el lector de pantalla que el aviso se anuncia sin sacar el foco del control actual.

## Reglas propias de Yucu

- [ ] **Letra en `rem`.** Revisa que los tamaños nuevos usen `rem` o clases que lo usen. A 360 px, prueba Normal y Muy grande: no se corta ni se encima nada y no aparece desplazamiento horizontal.
- [ ] **Botones de al menos 56 × 56 px.** Mide la zona que responde al toque y verifica que esté separada de la siguiente. Si trabajas en Modo Abuelo, consulta las medidas de la guía de PWA sin conexión.
- [ ] **Lectura en voz alta.** En el chat, comprueba que cada respuesta tenga «Escuchar» y que la confirmación lea el resumen antes del PIN. Si el teléfono no tiene voz en español, comprueba que se muestre el texto en Muy grande. La voz nunca es la única forma de usar el flujo.
- [ ] **Nada depende solo del color.** Pide texto para cada ícono y cada estado, incluido «Guardado en tu teléfono». Verifica al menos 7:1 de contraste en el texto.

Fuentes: [Guía del front end](../arquitectura/FRONTEND.md), [Guía de PWA sin conexión](../../skills/student-offline-pwa/SKILL.md) y [referencia rápida WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/).
