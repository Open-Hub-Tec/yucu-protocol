# Revisión en lenguaje sencillo: pantalla de chat

Pantalla revisada: chat de Yucu (`src/components/ChatScreen.tsx`, rama `main`). Revisión hecha solo desde el código (no se abrió la demo en un teléfono). Se supone un teléfono de 360 px de ancho.
Fecha: 17 de diciembre de 2026. Las propuestas usan el mismo "tú" o "usted" que tiene cada texto. Las cifras entre llaves, como `{porcentaje}`, vienen del código y no se cambian.

## Tabla de textos

| Línea | Texto actual | Problema | Propuesta |
|---|---|---|---|
| 131 | Soy tu compañero del Instituto Tecnológico de Tlaxiaco. Estoy aquí para acompañarte paso a paso con tus cosechas y artesanías de la Mixteca. | largo | Soy tu compañero del Tec de Tlaxiaco. Te ayudo con tu cosecha o tu artesanía. |
| 137 | 📜 Ver Dictamen de Demostración Stellar | palabra técnica | 📜 Ver un ejemplo de certificado |
| 137 | Certificado sellado en blockchain | palabra técnica / afirmación sin evidencia | Ejemplo de cómo se ve un certificado |
| 148 | Para vincular sus cosechas y activar su Credencial Digital, comenzaremos con una pregunta sencilla: | palabra técnica | Para anotar sus cosechas, le haré una pregunta sencilla: |
| 188 | Tu pago está registrado al 100% (cero coyotes). | afirmación sin evidencia | Tu pago quedó anotado. |
| 188 | ¿En qué punto te gustaría que acordemos la entrega (en nuestro taller en Tlaxiaco/Oaxaca o prefieres que lo enviemos por paquetería comercial)? | largo | ¿Dónde quieres recibir tu pedido? ¿En el taller o por paquetería? |
| 250 | ¡Pedido recibido con éxito! Tu orden directa ha sido confirmada. La artesana ha recibido el aviso y comenzará a preparar tus piezas. | afirmación sin evidencia | ¡Gracias por tu pedido! Se lo vamos a avisar a la artesana. |
| 353 | ⛓️ Certificación Notarial Stellar | palabra técnica / afirmación sin evidencia | ⛓️ Certificado de ejemplo |
| 356 | 🤝 Trato Directo (Sin Logística) | palabra técnica | 🤝 Trato directo |
| 903 | Permiso denegado. Puedes habilitar la cámara en el candado del navegador o subir una foto desde tu galería. | palabra técnica / largo | No hay permiso para usar la cámara. Puedes subir una foto de tu galería. |
| 904 | No se pudo iniciar la cámara web. Puedes subir una foto de tu archivo o usar las muestras de campo. | palabra técnica / largo | No se pudo abrir la cámara. Puedes subir una foto de tu galería. |
| 950 | 📸 Muestra de campo recibida con éxito: • Parámetros físicos: Coloración uniforme y consistencia apta para acopio en el Tec. | palabra técnica / afirmación sin evidencia | 📸 Recibimos tu foto. Por ahora es solo un ejemplo. |
| 950 | Estado fitosanitario: 0% broca aparente, humedad estimada en rango de 11.4%. | palabra técnica / afirmación sin evidencia | Es un ejemplo: no es una revisión de verdad. |
| 950 | Dictamen: Aprobado para emisión de Pasaporte Digital en Stellar. | palabra técnica / afirmación sin evidencia | Esta respuesta es de prueba y no vale como certificado. |
| 1107 | El navegador no pudo acceder al micrófono. Por favor verifica que tenga permisos habilitados o escribe tu consulta abajo. | palabra técnica / largo | No se pudo usar el micrófono. Revisa el permiso o escribe abajo. |
| 1734 | Municipio registrado: …. 2. ¿A qué cooperativa, unión de ejidos o grupo pertenece? Seleccione una opción o escriba la suya: | largo | Anotamos su municipio. ¿A qué grupo o cooperativa pertenece? Elija una opción o escriba. |
| 1751 | ¡Felicidades paisano! Su registro en el Padrón Regional ha concluido con éxito. Su Credencial Digital ID #HUB-MIX-2026 está activa en el sistema. | palabra técnica / afirmación sin evidencia | ¡Felicidades! Terminó su registro. Es un ejemplo de prueba. |
| 1912 | Escuchar mensaje en voz alta (Lectura para adultos mayores) | largo | Escuchar este mensaje |
| 2015 | Cámara de Campo & Análisis IA | inglés / palabra técnica | Cámara para tu muestra |
| 2050 | En vivo • Apunta al grano o planta | palabra técnica | Apunta al grano o a la planta |
| 2055 | Área de enfoque | palabra técnica | Pon aquí tu muestra |
| 2059 | Tec de Tlaxiaco • Visión Agroecológica | palabra técnica | Tec de Tlaxiaco |
| 2068 | Cambiar cámara frontal/trasera | palabra técnica | Cambiar de cámara |
| 2111 | Captura la foto directamente con la cámara de tu dispositivo | palabra técnica | Toma la foto con la cámara de tu teléfono |
| 2123 | Visor en Pantalla | palabra técnica | Ver en pantalla |
| 2124 | Webcam en vivo | inglés / palabra técnica | Cámara de la computadora |
| 2160 | Abrir cámara directa | acción poco clara | Abrir la cámara del teléfono |
| 2170 | Muestras de campo para prueba con IA: | palabra técnica | Fotos de ejemplo para probar: |
| 2220 | Muestra de Pulque tradicional para avalar que la IA no lo confunde con café | afirmación sin evidencia / largo | Foto de ejemplo: pulque |
| 2240 | Muestra de Miel para comprobar que no la confunde con café | afirmación sin evidencia / largo | Foto de ejemplo: miel |
| 2282 | Desplegar Card de Módulo | inglés / palabra técnica | Elige qué quieres ver |
| 2299 | Dictamen Stellar | palabra técnica | Certificado de ejemplo |
| 2315 | Lote Cosecha | palabra técnica / acción poco clara | Mi cosecha |
| 2331 | Pasaporte Digital | palabra técnica | Mi tarjeta digital |
| 2339 | Trato Directo Sin Intermediarios | afirmación sin evidencia | Trato directo |
| 2347 | {porcentaje}% Regalías Soroban | palabra técnica | {porcentaje}% para la artesana en cada reventa |
| 2355 | Multiagente | palabra técnica | Ayudantes |
| 2366 | Base Notion | inglés / palabra técnica | Consejos y guías |
| 2400 | Calibrar Mic | palabra técnica | Probar el micrófono |
| 2416 | Abrir menú de opciones y módulos | palabra técnica | Abrir el menú |

## Textos que prometen de más

- Línea 188: "Tu pago está registrado al 100% (cero coyotes)".
- Línea 137: "Certificado sellado en blockchain".
- Línea 250: "Tu orden directa ha sido confirmada" y "La artesana ha recibido el aviso".
- Línea 353: "Certificación Notarial Stellar".
- Línea 950: "0% broca aparente", "humedad estimada en rango de 11.4%" y "Dictamen: Aprobado".
- Línea 1751: "Su Credencial Digital ID #HUB-MIX-2026 está activa en el sistema".
- Líneas 2220 y 2240: "para avalar que la IA no lo confunde con café" y "para comprobar que no la confunde con café".
- Línea 2339: "Trato Directo Sin Intermediarios".
