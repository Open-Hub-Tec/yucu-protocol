# Accesibilidad de la pantalla de chat

El 19 de diciembre de 2026 revisé la pantalla de chat (pestaña «Chat» de la barra de navegación inferior) en español y con letra Normal. Usé Chrome 158.0.8127.123 con un teléfono emulado de 412 × 823 píxeles CSS (perfil móvil de Lighthouse, Moto G Power 2022). La dirección pública `https://yucu-protocol.vercel.app/` no cargó desde el navegador de prueba, por lo que ejecuté la revisión sobre la compilación local de producción de la rama `main` servida en `http://localhost:4173/`, abriendo la pestaña «Chat» antes de medir.

## Lighthouse móvil

**87/100** en accesibilidad con Lighthouse 13.9.1 en modo móvil, con la pantalla de chat ya abierta.

| Comprobación | Elemento | Qué ocurre | Criterio WCAG |
| --- | --- | --- | --- |
| `color-contrast` | Aviso «Modo Parcela Activo: Sin conexión a internet…» (`div.min-h-screen > div.w-full > div.flex > span` y su `strong`) | Texto casi blanco (`#fefefc`) sobre fondo terracota (`#bb664c`) con contraste de 4,06:1, por debajo del mínimo de 4,5:1 para texto de 12 px. | 1.4.3 Contraste (mínimo) |
| `color-contrast` | Insignia «OFFLINE» (`div#root > div.min-h-screen > div.w-full > span.text-[10px]`) | Texto de 10 px con contraste de 2,94:1 (`#fefefc` sobre `#c9856f`), muy por debajo del mínimo de 4,5:1. | 1.4.3 Contraste (mínimo) |
| `color-contrast` | Hora «Ahora» del mensaje de bienvenida (`div.flex-1 > div.bg-white > div.flex > span.text-[10px]`) | Texto gris de 10 px (`#727973` sobre `#ffffff`) con contraste de 4,46:1, justo por debajo del mínimo de 4,5:1. | 1.4.3 Contraste (mínimo) |
| `meta-viewport` | `head > meta[name="viewport"]` | Tiene `maximum-scale=1.0` y `user-scalable=no`, lo que impide ampliar la pantalla con el gesto de pellizco en navegadores móviles que respetan esa regla. | 1.4.4 Cambio de tamaño del texto |
| `label-content-name-mismatch` | Botón «Español» (`div.min-h-screen > header.sticky > div.flex > button.px-2.5`) | Su `aria-label` («Cambiar idioma a Tu'un Savi Mixteco») no incluye el texto visible «Español», lo que dificulta activarlo por voz. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón «Normal» (`div.min-h-screen > header.sticky > div.flex > button.px-2.5`) | Su `aria-label` («Alternar Modo Letra Grande») no incluye el texto visible «Normal» (ni «Grande» al activarlo). | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón `local_mall` (`div.min-h-screen > header.sticky > div.flex > button.relative`) | Su `aria-label` («Ver bolsa de productos») no incluye el texto del icono `local_mall` que queda en el DOM. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón `mic` (`div.fixed > form.bg-white > div.flex > button.w-14`) | Su `aria-label` («Tócalo para hablar o mantenlo presionado») no incluye el texto del icono `mic` que queda en el DOM. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Pestaña «Menú» (`div#root > div.min-h-screen > nav.fixed > button.flex`) | Su `aria-label` («Menú Principal») no incluye el texto del icono `menu_book` que queda en el DOM. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Pestaña «Chat» (`div#root > div.min-h-screen > nav.fixed > button.flex`) | Su `aria-label` («Compañero TecNM») no incluye el texto visible «Chat». | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Pestaña «Comprar» (`div#root > div.min-h-screen > nav.fixed > button.flex`) | Su `aria-label` («Comprar Artesanías») no incluye el texto visible «Comprar» ni el del icono `shopping_bag`. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Pestaña «Protocolo» (`div#root > div.min-h-screen > nav.fixed > button.flex`) | Su `aria-label` («Ver página del protocolo») no incluye el texto visible «Protocolo» ni el del icono `public`. | 2.5.3 Etiqueta en el nombre |

## Comprobaciones manuales

| Prueba | Resultado | Explicación |
| --- | --- | --- |
| Texto al 200 % | No pasa | El `meta[name="viewport"]` bloquea el zoom con pellizco y varios textos del chat usan tamaños fijos en píxeles que no escalan (pestañas «Guía Yucu»/«Mi Padrón» a 12 px, «Escuchar» a 11 px, «OFFLINE» y «Ahora» a 10 px); además, incluso al 100 % en 412 × 823 px la página se desborda hasta 519 px de ancho y recorta «Normal» y `local_mall`, y al duplicar el tamaño raíz el ancho llega a 693 px. |
| Contraste | No pasa | Los botones principales superan el mínimo de 4,5:1 («Regresar», «Guía Yucu» activa y `mic` en 16,4:1, las opciones 1–4 en 17,09:1), pero el aviso «Modo Parcela Activo» queda en 4,06:1, la insignia «OFFLINE» en 2,94:1 y la hora «Ahora» en 4,46:1; la pestaña activa «Chat» (`#6c1900` sobre `#fe7952`, 4,54:1) también queda por debajo del objetivo de 7:1 de `docs/arquitectura/FRONTEND.md`. |
| Botones de 56 × 56 px | No pasa | «Regresar» (`235 × 56 px`), las opciones 1–4 (`323 × 67–84 px`), `mic` (`56 × 56 px`) y las 4 pestañas inferiores (56 px de alto) cumplen, pero «Guía Yucu» y «Mi Padrón» (`120 × 30 px`), «Preguntar al Tec» (`120 × 48 px`), «Escuchar» (`202 × 34 px`), `add` y `photo_camera` (`32 × 32 px`), el campo «Escribe tu mensaje o usa el micrófono...» (29 px de alto) y los botones del encabezado (`40 × 40`, `88 × 32`, `84 × 34` y `36 × 36 px`) no alcanzan 56 × 56 px. |
| Tab y foco visible | No pasa | Los 21 elementos interactivos se alcanzan en orden con `Tab` y casi todos muestran el contorno automático del navegador, pero el campo «Escribe tu mensaje o usa el micrófono...» no muestra contorno (`outline: none`), el centro de las opciones 2 y 3 queda tapado por el compositor fijo inferior al enfocarlas, y el desbordamiento horizontal desplaza la pantalla al llegar a «Normal» y `local_mall`. |

## Tres problemas que corregiría primero

1. **Subir el contraste del aviso «Modo Parcela Activo», la insignia «OFFLINE» y la hora «Ahora», y reforzar la pestaña activa «Chat».** Es el aviso que explica que todo se guarda sin conexión: hoy se lee a 4,06:1 y su insignia a 2,94:1, justo el texto que una persona al aire libre y con sol necesita entender, y la pestaña activa queda en 4,54:1 frente al objetivo de 7:1 de `docs/arquitectura/FRONTEND.md`.
2. **Permitir el zoom, pasar las tipografías fijas a `rem` y corregir el desbordamiento horizontal (`head > meta[name="viewport"]` y `header.sticky`).** Sin zoom ni unidades relativas, las personas con vista cansada no pueden agrandar las pestañas del chat ni «Escuchar», y hoy la página ya mide 519 px en una pantalla de 412 px, recortando «Normal» y `local_mall` incluso al 100 %.
3. **Aumentar a 56 × 56 px las pestañas «Guía Yucu»/«Mi Padrón», «Escuchar», `add` y `photo_camera`, dar contorno de foco al campo de mensaje y alinear los `aria-label` con el texto visible.** Son los controles que se tocan para adjuntar foto y escribir o dictar el mensaje: a 30–34 px de alto (y 32 × 32 px los iconos) es fácil tocar el equivocado, sin contorno no se ve dónde está el foco al escribir, y los `aria-label` de «Español», «Normal», `mic` y las pestañas inferiores no coinciden con lo que se ve, lo que rompe el control por voz (WCAG 2.5.3).
