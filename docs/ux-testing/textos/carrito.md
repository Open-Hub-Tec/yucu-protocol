# Revisión de textos: bolsa de compra y comprobante

Revisé la pantalla de la bolsa de compra y el comprobante (`src/components/CartModal.tsx`, rama `main`). Abrí la página principal de la demo, pero no pude llegar a la bolsa ni al comprobante desde ahí, así que la revisión se hizo **solo desde el código**; el ancho de 360 px se tomó como referencia para juzgar la extensión de cada texto. Fecha: 16 de diciembre de 2026.

En la tabla, `L50` enlaza a la línea 50 real del archivo en `main`. Los problemas usan solo las cinco categorías pedidas: `larga`, `palabra técnica`, `inglés`, `afirmación sin pruebas` y `acción poco clara`. La pantalla habla de tú, así que las propuestas también hablan de tú.

| Line | Current text | Problem | Proposal |
|---|---|---|---|
| [L50](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L50) | `¡Hola! Me pongo en contacto desde Yucu Protocol para pactar la compra directa del siguiente pedido:` | larga | `¡Hola! Quiero acordar la compra de este pedido.` |
| [L50](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L50) | `Total Comercio Justo: … (100% directo a artesanas)` | afirmación sin pruebas | `Total del pedido:` |
| [L56](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L56) | `SPEI Directo a Artesano (sin comisión)` | palabra técnica | `Transferencia al artesano` |
| [L58](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L58) | `Efectivo Contra Entrega (En Mano)` | acción poco clara | `Pagas en efectivo al recibir` |
| [L60](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L60) | `Custodia Escrow Stellar (Protegido)` | inglés | `Dinero guardado hasta la entrega` |
| [L117](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L117) | `COMPROBANTE DE DEMOSTRACIÓN DE COMPRA DIRECTA · PROTOCOLO RAÍZ` | larga | `Comprobante de tu compra` |
| [L123](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L123) | `Estatus: ✅ PAGO CONFIRMADO (100% Directo a Artesanas - sin comisiones)` | afirmación sin pruebas | `Tu pedido quedó registrado.` |
| [L125](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L125) | `Hash Blockchain: …` | inglés | `Clave del registro:` |
| [L126](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L126) | `Paso siguiente: Coordinación de entrega en taller o paquetería comercial.` | larga | `Siguiente paso: acuerda la entrega.` |
| [L153](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L153) | `Comprobante de Demostración de Compra` | larga | `Comprobante de tu compra` |
| [L166](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L166) | `Cerrar modal` | palabra técnica | `Cerrar` |
| [L186](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L186) | `¡Pago y Pedido Registrados con Éxito!` | afirmación sin pruebas | `¡Tu pedido quedó registrado!` |
| [L189](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L189) | `Último evento del flujo completado: el taller de la artesana ha sido notificado para preparar tus piezas.` | larga | `Avisamos al taller para preparar tus piezas.` |
| [L192](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L192) | `Folio de Demostración #…` | palabra técnica | `Número de tu pedido: …` |
| [L218](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L218) | `Artículos Adquiridos:` | palabra técnica | `Lo que compraste:` |
| [L232](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L232) | `Total de Comercio Justo:` | acción poco clara | `Total a pagar:` |
| [L244](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L244) | `Datos para Transferencia SPEI (sin comisiones):` | palabra técnica | `Datos para tu transferencia:` |
| [L257](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L257) | `Stellar Ledger #…` | inglés | `Número de registro: …` |
| [L259](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L259) | `Hash: … ✓` | inglés | `Clave: …` |
| [L273](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L273) | `Descubre café de altura, artesanías de palma, barro y textiles directos de la Mixteca.` | larga | `Mira productos de la Mixteca.` |
| [L285](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L285) | `Explorar Vitrina de Productos` | acción poco clara | `Ver productos` |
| [L352](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L352) | `Elige tu Método de Pago Directo:` | acción poco clara | `¿Cómo quieres pagar?` |
| [L369](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L369) | `Transferencia Directa SPEI` | palabra técnica | `Transferencia de banco a banco` |
| [L371](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L371) | `sin comisiones bancarias · Directo a cuenta Bienestar/BBVA` | afirmación sin pruebas | `Directo a la cuenta del artesano` |
| [L398](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L398) | `Pagas en mano al retirar en taller o punto en la Mixteca` | larga | `Pagas al recibir tu compra.` |
| [L423](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L423) | `Custodia Segura Stellar (Escrow)` | inglés | `Dinero guardado hasta la entrega` |
| [L425](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L425) | `Fondos liberados cuando confirmas recepción de la pieza` | palabra técnica | `El dinero se entrega cuando recibes tu pieza.` |
| [L444](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L444) | `100% Directo a Artesanas: Al pagar, obtienes tu Comprobante de Demostración y te enlazamos por Chat o WhatsApp para acordar la entrega libremente.` | larga | `Al pagar recibes tu comprobante. Luego acuerdas la entrega.` |
| [L464](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L464) | `Coordinar Entrega en Chat con la Artesana` | larga | `Acordar la entrega con la artesana` |
| [L476](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L476) | `Guardar Comprobante` | acción poco clara | `Copiar comprobante` |
| [L513](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L513) | `Emitiendo Comprobante de Demostración...` | palabra técnica | `Preparando tu comprobante...` |
| [L537](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/CartModal.tsx#L537) | `O pactar directamente por WhatsApp (30 seg)` | afirmación sin pruebas | `O acuerda la compra por WhatsApp` |

## Textos que prometen de más

- `100% directo a artesanas` y `100% Directo a Artesanas` (líneas 50, 123 y 444): promete una proporción sin mostrar pruebas en la pantalla.
- `sin comisión`, `sin comisiones` y `sin comisiones bancarias` (líneas 56, 123, 244 y 371): promete que no hay cobros, sin que la pantalla lo compruebe.
- `PAGO CONFIRMADO` y `¡Pago y Pedido Registrados con Éxito!` (líneas 123 y 186): el comprobante es de demostración, pero el texto suena a pago ya hecho.
- `Custodia Escrow Stellar (Protegido)` (línea 60): promete protección sin explicar quién guarda el dinero.
- `Hash: … ✓` (línea 259): la marca sugiere que algo ya se comprobó, sin decir qué.
- `O pactar directamente por WhatsApp (30 seg)` (línea 537): promete un tiempo que no depende de la pantalla.
