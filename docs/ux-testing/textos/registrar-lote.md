# Revisión de textos: registrar lote

Revisé la pantalla de registro de lote en `src/components/RegisterCoffeeLotScreen.tsx` (rama `main`). La revisión se hizo **solo desde el código**, sin abrir la demo, porque no tuve acceso a `https://yucu-protocol.vercel.app`; usé un ancho de 360 px como referencia para medir cuánto ocupa cada texto. Fecha: 16 de diciembre de 2026.

En la tabla, `L…` enlaza a la línea real del archivo en `main`. Los problemas usan solo las cinco categorías pedidas: `larga`, `palabra técnica`, `inglés`, `afirmación sin pruebas` y `acción poco clara`.

| Line | Current text | Problem | Proposal |
|---|---|---|---|
| [L163](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L163) | `Dictamen de calidad emitido por el Instituto Tecnológico de Tlaxiaco para …` | afirmación sin pruebas | `Resultado de la revisión de tu producto.` |
| [L215](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L215) | `¡Nota de voz grabada y procesada con éxito!` | palabra técnica | `Nota de voz guardada.` |
| [L898](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L898) | `🏕️ Modo Parcela Sin Internet` | acción poco clara | `Sin internet` |
| [L901](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L901) | `Puedes tomar fotos, notas de voz y registrar tu cosecha. Se guardará de forma segura en este teléfono hasta tener señal en el pueblo.` | larga | `Puedes guardar fotos y notas. Se guardan en tu teléfono hasta que haya señal.` |
| [L914](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L914) | `Cambiar de producto o volver al catálogo` (title) | larga | `Volver al catálogo` |
| [L935](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L935) | `Activar o desactivar modo simplificado para personas mayores` (title) | larga | `Activar o quitar el modo fácil` |
| [L938](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L938) | `Modo Fácil Activo` / `Activar Modo Fácil` | acción poco clara | `Modo fácil: sí` / `Activar modo fácil` |
| [L950](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L950) | `Guía Asistida para Personas Mayores` | palabra técnica | `Ayuda para personas mayores` |
| [L967](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L967) | `Hoy 10:42 AM` | inglés | `Hoy, 10:42` |
| [L992](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L992) | `Muestras de Cosecha` | acción poco clara | `Fotos de tu cosecha` |
| [L996](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L996) | `{photoCount} de 2 capturadas` | palabra técnica | `{photoCount} de 2 fotos` |
| [L1006](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1006) | `Muestra de producto` (alt) | acción poco clara | `Foto de tu producto` |
| [L1040](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1040) | `Tomar Foto Real` | acción poco clara | `Tomar foto` |
| [L1053](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1053) | `Más opciones...` | acción poco clara | `Otras opciones` |
| [L1102](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1102) | `Evaluación de Calidad con IA` | palabra técnica | `Revisión con la computadora` |
| [L1137](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1137) | `Resultado del Dictamen` | palabra técnica | `Resultado` |
| [L1150](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1150) | `Muestra Distinta` | acción poco clara | `La foto es de otro producto` |
| [L1163](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1163) | `Muestra Detectada: {aiDiagnosis.detectedItem}` | palabra técnica | `Producto en la foto: {aiDiagnosis.detectedItem}` |
| [L1164](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1164) | `La computadora verificó que esta fotografía no corresponde a … Por favor seleccione o tome foto a su muestra de … para continuar el registro.` | larga | `La foto no es de tu producto. Toma otra foto.` |
| [L1224](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1224) | `Reevaluar` | palabra técnica | `Revisar otra vez` |
| [L1252](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1252) | `TOCAR AQUÍ PARA EVALUAR CON IA (Un solo toque)` | larga | `Revisar la foto` |
| [L1258](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1258) | `La IA del TecNM Tlaxiaco calcula humedad y sanidad de la foto arriba sin costo.` | palabra técnica | `La computadora revisa tu foto. No cuesta nada.` |
| [L1290](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1290) | `Indica los datos de tu cosecha o grábalo en una nota de voz. Hemos prellenado los datos de tu parcela registrada:` | larga | `Di o escribe los datos de tu cosecha. Ya llenamos algunos.` |
| [L1422](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1422) | `🗣️ Habla en tu lengua materna` | palabra técnica | `Habla en tu idioma` |
| [L1429](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1429) | `Graba en tu variante (Mixteco, Zapoteco o Español). No necesitas escribir.` | larga | `Puedes hablar en mixteco, zapoteco o español. No necesitas escribir.` |
| [L1529](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1529) | `Audio verificado` | afirmación sin pruebas | `Audio guardado` |
| [L1544](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1544) | `Nivel de Visibilidad y Consentimiento` | palabra técnica | `Quién ve tu nombre` |
| [L1547](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1547) | `Autodeterminación comunitaria · Ley de Salvaguarda 2022` | palabra técnica | `Tú eliges qué se muestra` |
| [L1557](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1557) | `La ley protege que tú decidas libremente qué datos se publican para vender. Elige cómo deseas que aparezca tu autoría en la vitrina digital:` | larga | `Tú eliges qué se muestra cuando vendes. ¿Cómo quieres aparecer?` |
| [L1584](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1584) | `Para consolidar tu marca o firma artesanal personal ante compradores directos.` | palabra técnica | `Para que los compradores vean tu nombre.` |
| [L1616](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1616) | `2. Mostrar solo mi nombre de pila y mi comunidad` | palabra técnica | `2. Mostrar mi nombre y mi comunidad` |
| [L1619](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1619) | `Protege tu privacidad personal manteniendo el orgullo de tu identidad y pueblo (ej. "…").` | larga | `No muestras tus apellidos. Se ve tu nombre y tu pueblo.` |
| [L1624](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1624) | `Nombre de pila` (label) | palabra técnica | `Nombre` |
| [L1669](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1669) | `Resguardo colectivo absoluto: tu nombre individual no aparece públicamente.` | palabra técnica | `No aparece tu nombre. Solo el de tu grupo.` |
| [L1689](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1689) | `Consentimiento en Voz` | palabra técnica | `Permiso para usar tu foto` |
| [L1717](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1717) | `Otorgo mi consentimiento libre para que la fotografía y datos seleccionados de mi pieza se muestren para venta en Yucu, conservando mi derecho a retirarlos o pausarlos cuando lo decida.` | larga | `Doy permiso de mostrar mi foto y datos en Yucu. Puedo quitarlos cuando quiera.` |
| [L1735](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1735) | `Consentimiento Otorgado` / `No Otorgado` | palabra técnica | `Permiso dado` / `Sin permiso` |
| [L1744](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1744) | `Garantía Técnica: Zero-PII en Blockchain Stellar` | inglés | `Cómo cuidamos tus datos` |
| [L1747](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1747) | `En Stellar solo va la huella digital criptográfica (hash SHA-256), nunca tu nombre ni tu foto.` | palabra técnica | `En Stellar solo va un código de tu foto. No va tu nombre ni tu cara.` |
| [L1767](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1767) | `Validando Lote...` | palabra técnica | `Guardando tu lote...` |
| [L1771](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1771) | `Enviar lote a validación` | palabra técnica | `Guardar mi lote` |
| [L1790](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1790) | `Paso 4 de 4 · Certificación Normativa` | palabra técnica | `Paso 4 de 4 · Guardando` |
| [L1798](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1798) | `Auditoría de Calidad y Sellado Stellar` | afirmación sin pruebas | `Guardando tu lote en Stellar` |
| [L1843](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1843) | `2. Conforme a NMX-F-083 (Humedad 11.4% y <2% defectos)` | palabra técnica | `2. Revisamos la humedad y los defectos` |
| [L1853](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1853) | `3. Sellado inalterable de autenticidad comunal (Red Stellar)` | palabra técnica | `3. Tus datos quedan guardados en Stellar` |
| [L1859](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1859) | `Generando Pasaporte Digital y folio inmutable...` | palabra técnica | `Creando tu pasaporte del lote...` |
| [L1918](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1918) | `Tomar Foto Real - Muestra #{targetSlot}` | acción poco clara | `Tomar foto` |
| [L1969](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1969) | `Disparar Foto` | acción poco clara | `Tomar foto` |
| [L1995](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L1995) | `Captura la foto directamente con la cámara de tu dispositivo` | palabra técnica | `Toma la foto con tu teléfono` |
| [L2007](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L2007) | `Visor en Pantalla` | palabra técnica | `Cámara en la pantalla` |
| [L2008](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L2008) | `Webcam en vivo` | inglés | `Ver antes de la foto` |
| [L2017](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L2017) | `Subir de Galería` | palabra técnica | `Elegir foto guardada` |
| [L2042](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx#L2042) | `O selecciona una muestra para probar la IA:` | palabra técnica | `O prueba con una foto de ejemplo:` |

## Textos que prometen de más

- `Dictamen de calidad emitido por el Instituto Tecnológico de Tlaxiaco` (L163): presenta un resultado de IA como dictamen de una institución. La IA no certifica (regla 9).
- `La computadora verificó que esta fotografía no corresponde a …` (L1164): afirma una verificación que la IA no puede garantizar.
- `La IA del TecNM Tlaxiaco calcula humedad y sanidad de la foto arriba sin costo.` (L1258): dice que una IA mide humedad y sanidad. En el prototipo el resultado es simulado.
- `Audio verificado` (L1529): no hay una verificación real del audio.
- `Garantía Técnica: Zero-PII en Blockchain Stellar` (L1744): promete una garantía técnica de privacidad.
- `En Stellar solo va la huella digital criptográfica (hash SHA-256), nunca tu nombre ni tu foto.` (L1747): afirma qué guarda la cadena sin pruebas en esta pantalla.
- `Paso 4 de 4 · Certificación Normativa` (L1790): dice que el lote recibe una certificación normativa.
- `Auditoría de Calidad y Sellado Stellar` (L1798): presenta el envío como una auditoría de calidad.
- `2. Conforme a NMX-F-083 (Humedad 11.4% y <2% defectos)` (L1843): afirma cumplimiento de una norma con cifras sin evidencia.
- `3. Sellado inalterable de autenticidad comunal (Red Stellar)` (L1853): promete un sellado inalterable de autenticidad.
- `Se guardará de forma segura en este teléfono` (L901): afirma seguridad sin explicar cómo se protege.

## Fuentes

- [`AGENTS.md`](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/AGENTS.md), regla 8 y sección «Estilo».
- [`docs/arquitectura/FRONTEND.md`](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/docs/arquitectura/FRONTEND.md).
- [`skills/student-offline-pwa/SKILL.md`](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/skills/student-offline-pwa/SKILL.md).
- [`src/components/RegisterCoffeeLotScreen.tsx`](https://github.com/Open-Hub-Tec/yucu-protocol/blob/main/src/components/RegisterCoffeeLotScreen.tsx), en `main`.
