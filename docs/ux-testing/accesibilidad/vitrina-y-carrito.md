# Accesibilidad de la vitrina de productos, detalle de pieza y carrito

El 26 de diciembre de 2026 revisé la pestaña de productos («Comprar», vitrina comunitaria), la vista de detalle de una pieza y la bolsa de compra directa (carrito) en español y con letra Normal. Usé Chrome 131.0.6778.204 en modo móvil emulado (412 × 823 píxeles CSS, perfil Moto G Power de Lighthouse) sobre la dirección pública `https://yucu-protocol.vercel.app`.

## Lighthouse móvil

**86/100** en accesibilidad con Lighthouse en modo móvil, evaluando la vitrina de productos (`main`), el modal de detalle de pieza y el modal de la bolsa de compra directa.

| Comprobación | Elemento | Qué ocurre | Criterio WCAG |
| --- | --- | --- | --- |
| `meta-viewport` | `head > meta[name="viewport"]` | Incluye `maximum-scale=1.0` y `user-scalable=no`, lo que impide ampliar la pantalla con el gesto de pellizco en navegadores móviles. | 1.4.4 Cambio de tamaño del texto |
| `color-contrast` | Aviso «Modo Parcela Activo» (`div.min-h-screen > div.w-full > div.flex > span`) e insignia «OFFLINE» (`span.text-[10px]`) | El texto `#fefefc` sobre `#bb664c` queda en 4,06:1 y la insignia sobre `#c9856f` en 2,94:1, ambos por debajo del mínimo de 4,5:1 para texto pequeño. | 1.4.3 Contraste (mínimo) |
| `color-contrast` | Subtítulos de métodos de pago en el carrito (`div[role="dialog"] button p.text-[10.5px]`) y texto de bolsa vacía (`p.text-[13px].text-[#727973]`) | El gris `#727973` sobre blanco (`#ffffff`, 4,46:1) y sobre verde claro (`#ecfdf5`, 4,21:1) no alcanza el contraste mínimo de 4,5:1. | 1.4.3 Contraste (mínimo) |
| `color-contrast` | Texto de ayuda del buscador (`main input[type="search"]`, `placeholder:text-[#424843]/60`) | El marcador de posición semitransparente sobre fondo blanco cae alrededor de 3,2:1, difícil de leer bajo el sol. | 1.4.3 Contraste (mínimo) |
| `label` | Campo de búsqueda «Buscar pieza o decir 'Quiero comprar café'...» (`main input[type="search"]`) | Solo tiene atributo `placeholder`, sin `<label>` asociado ni `aria-label`, por lo que los lectores de pantalla no anuncian un nombre accesible claro. | 1.3.1 Información y relaciones / 4.1.2 Nombre, función, valor |
| `label-content-name-mismatch` | Botones de la barra superior («Español», «Normal», `local_mall`) y barra inferior («Menú», «Chat», «Comprar», «Protocolo») | Sus `aria-label` no incluyen el texto visible o el texto del icono de Material Symbols que permanece en el DOM, lo que rompe la activación por voz. | 2.5.3 Etiqueta en el nombre |
| `label-content-name-mismatch` | Botón cerrar en detalle de producto (`button[aria-label="Cerrar detalle"]`) y en carrito (`button[aria-label="Cerrar modal"]`) | El `aria-label` no coincide con el texto visible del icono `close` en el DOM (`span.material-symbols-outlined` sin `aria-hidden="true"`). | 2.5.3 Etiqueta en el nombre |
| `aria-dialog-name` | Modal del carrito (`div[role="dialog"][aria-modal="true"]`) y modal de detalle de pieza (`div.fixed.inset-0.z-50`) | El carrito no tiene `aria-labelledby` apuntando al encabezado «Bolsa de Compra Directa», y el detalle de producto carece de `role="dialog"` y `aria-modal="true"`. | 4.1.2 Nombre, función, valor |

## Comprobaciones manuales

| Prueba | Resultado | Explicación |
| --- | --- | --- |
| Texto al 200 % | No pasa | `meta[name="viewport"]` bloquea el zoom por pellizco y la vitrina, el detalle y el carrito usan tamaños fijos en píxeles (`text-[10.5px]`, `text-[11px]`, `text-[12px]`, `text-[13px]`, `text-[14px]`) que no escalan con el tamaño raíz, mientras que el encabezado se desborda en pantallas de 412 px. |
| Contraste | No pasa | Los botones principales («Explorar Vitrina de Productos», «Comprar por Voz» y «Ver Pasaporte Digital») superan 4,5:1, pero fallan el aviso «Modo Parcela Activo» (4,06:1), la insignia «OFFLINE» (2,94:1), los subtítulos `#727973` del carrito (4,21–4,46:1) y el `placeholder` del buscador (~3,2:1). |
| Botones de 56 × 56 px | No pasa | Ninguno de los controles secundarios alcanza 56 × 56 px: pastillas de categoría (`h-9`, 36 px), buscador y botón «Comprar por Voz» (`h-12`, 48 px), botones cerrar de detalle y carrito (`w-9 h-9`, 36 × 36 px), y los controles `-` / `+` de cantidad (`w-7 h-7`, 28 × 28 px en detalle y ~20 × 24 px en carrito). |
| Tab y foco visible | No pasa | «Ver todos (N)» en la vitrina es un `<span onClick>` inaccesible con `Tab`, el buscador usa `outline-none` dejando un anillo muy fino de 1 px, y al abrir el detalle de producto el foco puede escapar a los elementos detrás del modal. |

## Tres problemas que corregiría primero

1. **Habilitar el zoom en `meta[name="viewport"]` y migrar las tipografías fijas (`text-[...px]`) a `rem`.** Las personas mayores o con baja visión necesitan ampliar la vitrina y los precios sin perder texto ni quedar bloqueadas por `user-scalable=no`.
2. **Aumentar el área táctil a 56 × 56 px en los controles de cantidad (`-` / `+`), botones de cerrar modales y pastillas de categoría, y convertir «Ver todos» en un `<button>`.** En celulares económicos y con dedos menos precisos, los botones de 20–36 px provocan toques accidentales (por ejemplo, borrar un producto del carrito al intentar bajar la cantidad), y un `<span>` con `onClick` excluye a quienes navegan con teclado.
3. **Subir el contraste de los textos secundarios (`#727973` en el carrito, `placeholder` del buscador y aviso «Modo Parcela Activo») y corregir los nombres accesibles (`aria-label` y `aria-hidden="true"` en iconos).** Bajo la luz del sol en la Mixteca los textos grises de 10,5–12 px resultan ilegibles, y ocultar los nombres de iconos (`close`, `local_mall`, `mic`) con `aria-hidden="true"` junto con etiquetas claras para el buscador y los botones `-` / `+` resuelve de una vez la navegación por voz y lector de pantalla.
