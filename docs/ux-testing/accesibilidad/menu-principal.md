# Accesibilidad del menú principal y la barra de navegación inferior

El 17 de diciembre de 2026 revisé la pantalla inicial (menú principal y barra de navegación inferior) en español y con letra Normal. Usé Chrome 159.0.8154.58 con un teléfono emulado de 412 × 823 píxeles CSS (perfil móvil de Lighthouse 12.8.2, Moto G Power 2022). La dirección pública `https://yucu-protocol.vercel.app/` dio tiempo de espera agotado desde la red de prueba, por lo que ejecuté la auditoría sobre la compilación local de producción de la rama `main` servida en `http://localhost:4173/`.

## Lighthouse móvil

**91/100** en accesibilidad con Lighthouse 12.8.2 en modo móvil.

| Comprobación | Elemento | Qué ocurre | Criterio WCAG |
| --- | --- | --- | --- |
| `meta-viewport` | `head > meta[name="viewport"]` | Tiene `maximum-scale=1.0` y `user-scalable=no`, lo que impide ampliar la pantalla con el gesto de pellizco en navegadores móviles que respetan esa regla. | 1.4.4 Cambio de tamaño del texto |
| `label-content-name-mismatch` | Botón «Español» (`div.min-h-screen > header.sticky > div.flex > button.px-2.5`) | Su `aria-label` («Cambiar idioma a Tu'un Savi Mixteco») no incluye el texto visible «Español», lo que dificulta activarlo por voz. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón «Normal» (`div.min-h-screen > header.sticky > div.flex > button.px-2.5`) | Su `aria-label` («Alternar Modo Letra Grande») no incluye el texto visible «Normal» (ni «Grande» al activarlo). | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón «Chat» (`div#root > div.min-h-screen > nav.fixed > button.flex`) | Su `aria-label` («Compañero TecNM») no incluye el texto visible «Chat». | 2.5.3 Etiqueta en el nombre |

## Comprobaciones manuales

| Prueba | Resultado | Explicación |
| --- | --- | --- |
| Texto al 200 % | No pasa | Las fuentes del encabezado, el menú y la barra inferior usan tamaños fijos en píxeles (`text-[10px]` a `text-[22px]`), por lo que no escalan al 200 % del navegador; además, incluso al 100 % en 412 × 823 px el encabezado se desborda hasta 492 px y recorta el botón «Normal» y el botón de bolsa (`local_mall`). |
| Contraste | Pasa | Todos los textos y botones principales superan el mínimo de 4,5:1 de WCAG 2.2 AA (aunque la pestaña activa «Menú» con `#6c1900` sobre `#fe7952` queda al límite en 4,54:1, y tanto esa pestaña como «Ver Mapa & Clima de Acopio» en 5,85:1 y las insignias `1`–`4` en 6,48:1 quedan por debajo del objetivo de 7:1 de `docs/arquitectura/FRONTEND.md`). |
| Botones de 56 × 56 px | No pasa | Las 4 tarjetas del menú (`365 × 78–121 px`), «Hablar opción» (`124 × 59 px`) y las 4 pestañas inferiores (`64–74 × 56 px`) cumplen, pero los 4 botones del encabezado (`signal_cellular_alt` `40 × 40 px`, «Español» `89 × 32 px`, «Normal» `86 × 33 px`, `local_mall` `36 × 36 px`) y el botón de ubicación («Magdalena Peñasco, Oax.» `210 × 38 px`) no alcanzan 56 × 56 px. |
| Tab y foco visible | No pasa | Los 14 botones se alcanzan en orden con `Tab` y muestran el contorno automático del navegador, pero al llegar a «Hablar opción» (`main button[aria-label="Hablar opción del menú"]`) el botón y su foco quedan tapados por la barra inferior fija (`nav.fixed`), y al enfocar «Normal» y `local_mall` la pantalla se desplaza horizontalmente. |

## Tres problemas que corregiría primero

1. **Permitir el zoom, pasar las tipografías a `rem` y corregir el desbordamiento del encabezado (`head > meta[name="viewport"]` y `header.sticky`).** Sin zoom ni unidades relativas, las personas con vista cansada no pueden agrandar los textos del encabezado y la barra inferior; además, hoy «Normal» y `local_mall` se salen de la pantalla de 412 px incluso al 100 %.
2. **Alinear los `aria-label` con el texto visible y evitar que `nav.fixed` tape «Hablar opción» al navegar con `Tab`.** Corregir los `aria-label` de «Español», «Normal» y «Chat» elimina los fallos de WCAG 2.5.3 para control por voz, y agregar margen de desplazamiento inferior (`scroll-margin-bottom`) asegura que el foco siempre sea visible.
3. **Aumentar las áreas táctiles del encabezado y del botón de ubicación a 56 × 56 px y reforzar el contraste de la pestaña activa «Menú».** En teléfonos económicos y bajo el sol, botones de 32–40 px de alto son fáciles de tocar por error y un contraste de 4,54:1 (`#6c1900` sobre `#fe7952`) resulta difícil de distinguir al aire libre.
