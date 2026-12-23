# Inventario de archivos duplicados o fuera de lugar

Inventario de la issue #315. Revisa la raíz del repositorio, `public/` y `Docs/`, y propone qué hacer con cada archivo que parece copia o que está fuera de su carpeta. **Este documento no mueve ni borra nada**: los mantenedores deciden.

Revisado sobre `main` en el commit `884639f` (17 de diciembre de 2026).

## Cómo lo revisé

* **Archivos:** solo los que sigue git (`git ls-files`). `dist/`, `node_modules/` y `.idea/` no cuentan porque están en `.gitignore` o no están en el repositorio.
* **Tamaño:** en bytes, con `wc -c`.
* **¿Copia idéntica?** Calculé el SHA-256 de cada archivo con `sha256sum` y comparé archivos de texto con `cmp`. Mismo SHA-256 = mismos bytes. El tamaño igual solo es una pista; el SHA-256 lo confirma.
* **Dónde se enlaza:** busqué el nombre de cada archivo en todo el repositorio con `git grep -F "<nombre>"` (equivale a la búsqueda de GitHub con el nombre entre comillas). También busqué la forma con `%20` en los nombres con espacios. "Ninguno" quiere decir que no encontré ninguna referencia dentro del repositorio; puede haber enlaces desde issues, PRs o sitios externos.

## 1. Presentaciones (`.pptx` y `.docx`)

### ¿Las copias son idénticas?

Sí. Cada par `Raiz_` / `Yucu_` tiene exactamente el mismo SHA-256:

| Grupo | Archivos | Tamaño | SHA-256 (primeros 16) |
|---|---|---|---|
| Dossier econométrico | `Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx` (raíz), `public/Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx`, `public/Yucu_Protocol_Dossier_Econometrico_Mixteca.pptx` | 252 136 | `08ea1027ee293cb0` |
| Presentación en español | `public/Raiz_Protocol_Presentacion_Oficial.pptx`, `public/Yucu_Protocol_Presentacion_Oficial.pptx` | 385 015 | `25984e1a9ca2a92c` |
| Pitch deck en inglés | `public/Raiz_Protocol_Stellar_PitchDeck.pptx`, `public/Yucu_Protocol_Stellar_PitchDeck.pptx` | 385 941 | `7a2d25c4c16509fc` |
| Documento Word | `public/Raiz_Protocol_Stellar_PitchDeck.docx` (no tiene copia `Yucu_`) | 14 347 | `f4d80e7ffcdbee84` |

Las copias `Yucu_` son los archivos `Raiz_` con otro nombre (el proyecto se llamaba Raíz antes). Su contenido no cambió: si dentro dicen "Raíz", las dos versiones lo dicen.

### Tabla

| Archivo | Tamaño | Parece copia de | Enlazado desde | Propuesta |
|---|---|---|---|---|
| `Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx` (raíz) | 252 136 | `public/Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx` (idéntico) | Ninguno. `server.ts` (líneas 95 y 117) lo lee de `public/`, no de la raíz | **Eliminar.** Ningún enlace cambia |
| `public/Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx` | 252 136 | — (es el que se usa) | `server.ts` líneas 91, 95, 101, 117 y 121 (`/api/download/dossier-pptx-base64` y `/Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx`); `src/components/ResearchPresentationModal.tsx` línea 52 (nombre de descarga) | **Conservar** por ahora (ver pregunta 1) |
| `public/Yucu_Protocol_Dossier_Econometrico_Mixteca.pptx` | 252 136 | `public/Raiz_Protocol_Dossier_Econometrico_Mixteca.pptx` (idéntico) | Ninguno | **Eliminar**, o conservar este y eliminar el `Raiz_` si se decide usar el nombre nuevo. En ese caso hay que cambiar `server.ts` líneas 91, 95, 101, 117 y 121, y `ResearchPresentationModal.tsx` línea 52 |
| `public/Raiz_Protocol_Presentacion_Oficial.pptx` | 385 015 | — (es el que se usa) | `docs/README.md` línea 75; `docs/PRESENTACION_PITCH_DECK_ESTUDIANTES.md` línea 9; `docs/STUDENT_RESEARCH_PITCH_DECK.md` línea 10; lo genera `scripts/generate_pitch_deck_es.ts` línea 1949 | **Conservar** por ahora (ver pregunta 1) |
| `public/Yucu_Protocol_Presentacion_Oficial.pptx` | 385 015 | `public/Raiz_Protocol_Presentacion_Oficial.pptx` (idéntico) | Ninguno | **Eliminar**, o quedarse con este nombre. En ese caso hay que cambiar las tres ligas de `docs/` de la fila anterior y la ruta de salida de `scripts/generate_pitch_deck_es.ts` línea 1949 |
| `public/Raiz_Protocol_Stellar_PitchDeck.pptx` | 385 941 | — (es el que se usa) | `server.ts` líneas 133, 135 y 138 (`/api/download/pptx`); `docs/README.md` línea 74; `docs/PRESENTACION_PITCH_DECK_ESTUDIANTES.md` línea 10; `docs/STUDENT_RESEARCH_PITCH_DECK.md` línea 9; lo genera `scripts/generate_pitch_deck.ts` línea 1974 | **Conservar** por ahora (ver pregunta 1) |
| `public/Yucu_Protocol_Stellar_PitchDeck.pptx` | 385 941 | `public/Raiz_Protocol_Stellar_PitchDeck.pptx` (idéntico) | Ninguno como archivo. `src/components/ProtocolInfrastructureModal.tsx` línea 264 usa el nombre `Yucu_Protocol_Stellar_PitchDeck.pptx` solo como nombre de descarga (`download=`); el archivo que se baja lo sirve `/api/download/pptx`, que lee el `Raiz_` | **Eliminar**, o quedarse con este nombre. En ese caso hay que cambiar `server.ts` líneas 133, 135 y 138, las tres ligas de `docs/` de la fila anterior y `scripts/generate_pitch_deck.ts` línea 1974 |
| `public/Raiz_Protocol_Stellar_PitchDeck.docx` | 14 347 | No tiene copia | `server.ts` líneas 147, 149 y 152 (`/api/download/docx`); lo genera `scripts/generate_word_doc.ts` línea 419. `ProtocolInfrastructureModal.tsx` línea 255 lo descarga con el nombre `Yucu_Protocol_Stellar_PitchDeck.docx` | **Conservar** |

Notas sobre presentaciones:

* `scripts/generate_word_doc_es.ts` línea 343 escribe `public/Raiz_Protocol_Presentacion_Oficial.docx`, pero ese archivo no está en el repositorio.
* `src/components/ResearchPresentationModal.tsx` líneas 54, 103, 568 y 707 enlazan el dossier en `https://github.com/Open-Hub-Tec/yucu/…/.investigacion_privada/…`, otro repositorio y una carpeta privada. No lo pude comprobar.
* `AGENTS.md` y `docs/arquitectura/SERVIDOR.md` (sección 2) dicen que `/api/dossier` y `/api/download/*` no son parte de la arquitectura. Por eso esta propuesta no toca las rutas: solo quita copias que nadie usa.

## 2. Otros archivos de la raíz

| Archivo | Tamaño | Parece copia de | Enlazado desde | Propuesta |
|---|---|---|---|---|
| `clases-billeteras.md` | 5 011 | `docs/uml/clases-billeteras.md` (idéntico con `cmp`) | Ninguno | **Eliminar.** El commit `f0d1b6c` ya lo había movido a `docs/uml/`; la copia de la raíz quedó. Ningún enlace cambia |
| `estado-navegacion-pantallas.md` | 5 376 | `docs/uml/estado-navegacion-pantallas (1).md` (idéntico con `cmp`) | Ninguno | **Eliminar.** Ningún enlace cambia. Ver también la fila de `docs/uml/estado-navegacion-pantallas (1).md` en la sección 4 |
| `diagrama de secuencia issue263.png` | 46 362 | No tiene copia. Es un diagrama de secuencia "Register a Lot by Voice" | Ninguno | **Mover a `docs/uml/img/`** con un nombre sin espacios (por ejemplo, `seq-registro-por-voz.png`). Ningún enlace cambia porque nada lo enlaza; falta un `.md` que lo explique (ver pregunta 5) |
| `carta.md` | 8 018 | No es copia. Es la carta de entendimiento del Equipo 7 (Módulo #116), PR #384 | Ninguno. `.github/scripts/validar-entregas.mjs` (línea 132) solo revisa cartas dentro de `docs/gestion/equipo-N/` | **Mover a `docs/gestion/equipo-7/carta.md`**. Ningún enlace cambia |
| `gestion/equipo-6/propuesta.md` | 5 092 | No es copia. Propuesta del Equipo 6, PR #380 | Ninguno | **Mover a `docs/gestion/equipo-6/propuesta.md`**, donde lo busca `validar-entregas.mjs`. Ningún enlace cambia |
| `entrevista compradores.md` | 13 156 | Parecido en tema a `docs/ux-testing/` (investigación de compradores), pero no idéntico a ningún archivo | Ninguno | **Mover a `docs/ux-testing/`** con un nombre sin espacios, después de revisar que cumple `docs/research/PRIVACIDAD.md`. Ningún enlace cambia. Su commit se llama "documento de prueba" (ver pregunta 3) |
| `ISSUE_BUYER_RESEARCH_AND_USABILITY.md` | 10 520 | Plantilla de issue. Parecida a `docs/ux-testing/GUIA_Y_PLANTILLA_ISSUE_ENTREVISTA_COMPRADORES.md`, pero no idéntica | Ninguno | **Mover a `.github/ISSUE_TEMPLATE/`** si se quiere como plantilla, o a `docs/ux-testing/`; o **eliminar** si ya la reemplazó la guía de `docs/ux-testing/`. Ningún enlace cambia |
| `solicitud-drips-wave.md` | 3 983 | No es copia. Borrador de solicitud de una persona para una issue de Drips | Ninguno | **Eliminar** (es un borrador personal, no documentación del proyecto), o mover a `docs/drips/`. Ningún enlace cambia |
| `mcp.json` | 123 | `.mcp.json` y `.cursor/mcp.json` (los tres idénticos) | `docs/drips/DRIPS_ISSUES_ROADMAP.md` línea 193; `scripts/sync_github_issues_v120.py` línea 26; `skills/stellar-soroban-rwa/SKILL.md` línea 183; `src/components/ProtocolInfrastructureModal.tsx` línea 1083. `README.md` línea 287 enlaza `.mcp.json`, no este | **Eliminar**, y en las cuatro referencias cambiar `mcp.json` por `.mcp.json`. Claude Code lee `.mcp.json` y Cursor lee `.cursor/mcp.json`; ver pregunta 4 |
| `metadata.json` | 295 | No es copia. Metadatos de Google AI Studio (nombre "Raíz", permisos de cámara y micrófono) | Ninguno en el repositorio; lo lee AI Studio por su nombre | **Conservar** en la raíz. Ver pregunta 6 sobre el nombre "Raíz" |

## 3. Carpeta `Docs/` (con mayúscula)

`Docs/` existe junto a `docs/`. En Windows y macOS las dos se ven como una sola carpeta, lo que puede mezclar archivos al clonar. La propuesta es dejar todo en `docs/`.

| Archivo | Tamaño | Parece copia de | Enlazado desde | Propuesta |
|---|---|---|---|---|
| `Docs/ADR-007-MOTOR-DE-ATESTACIONES-POR-VOZ.md` | 10 985 | `docs/adr/ADR-007-MOTOR-DE-ATESTACIONES-POR-VOZ.md` (idéntico con `cmp`) | Ninguno. Todas las ligas a ADR-007 (`README.md`, `docs/ARCHITECTURE.md`, `docs/adr/ADR-006…`, `docs/arquitectura/FRONTEND.md` y otras) apuntan a `docs/adr/` | **Eliminar.** Ningún enlace cambia |
| `Docs/Validacion Compradores.md` | 17 109 | Parecido en tema a `docs/Validación de Investigación de Consumidores … Ocotepec.md` y a `docs/ux-testing/HITO_1.3_VALIDACION_COMPRADORES.md`, pero no idéntico. Es una plantilla con huecos (`[lugar: …]`, `Refs #[__]`) | Ninguno | **Mover a `docs/ux-testing/`** con un nombre sin espacios, o **eliminar** si es un borrador viejo. Ningún enlace cambia |
| `Docs/buyer-catalog-and-purchase-user-stories.md` | 13 501 | No es copia. Historias de usuario del comprador, PR #289 | Ninguno | **Mover a `docs/`** (por ejemplo, `docs/historias/`, ver pregunta 2). Sus ligas (`../../AGENTS.md`, `../../src/components/…` y `../adr/…`) están escritas como si viviera en una subcarpeta de `docs/`, así que desde `Docs/` hoy no funcionan. Al moverlo a `docs/historias/` funcionan sin cambiarlas |
| `Docs/historias-registro-por-voz.md` | 10 964 | No es copia. Historias de usuario del registro por voz, issue #288 | Ninguno | **Mover a `docs/`**, junto al anterior. Menciona rutas como texto (no como liga), así que ningún enlace cambia |
| `Docs/seq-firma-con-tarjeta-qr.md` | 6 150 | No es copia | Ninguno | **Mover a `docs/uml/`**, donde están los demás diagramas `seq-*`. Su imagen se enlaza como `img/seq-firma-con-tarjeta-qr.png`, que hoy no existe (la imagen está en `Docs/`, no en `Docs/img/`). Al moverlo junto con la imagen a `docs/uml/img/`, la liga empieza a funcionar sin cambiarla |
| `Docs/seq-firma-con-tarjeta-qr.png` | 258 581 | No es copia | `Docs/seq-firma-con-tarjeta-qr.md` línea 8 (con la ruta `img/…`, que hoy está rota) | **Mover a `docs/uml/img/seq-firma-con-tarjeta-qr.png`** |
| `Docs/Gestion/Equipo-6/carta-entendimiento.md` | 9 349 | No es copia. Carta del Equipo 6, PR #394 | Ninguno | **Mover a `docs/gestion/equipo-6/carta.md`** (el nombre que espera `validar-entregas.mjs`, línea 13). Ningún enlace cambia |
| `Docs/Gestion/Equipo-6/plan-de-informe.md` | 3 977 | No es copia | Ninguno | **Mover a `docs/gestion/equipo-6/plan-de-informe.md`** |
| `Docs/Gestion/Equipo-6/informe-semana-1.md` | 2 672 | No es copia | Ninguno | **Mover a `docs/gestion/equipo-6/informe-semana-1.md`** |
| `Docs/Gestion/Equipo-6/minutas/plantilla.md` | 2 175 | Parecida a las `minutas/plantilla.md` de los otros equipos | Ninguno | **Mover a `docs/gestion/equipo-6/minutas/plantilla.md`** |

## 4. Relacionados que están en `docs/` o `public/`

No son de la raíz ni de `Docs/`, pero salieron en la revisión:

| Archivo | Tamaño | Parece copia de | Enlazado desde | Propuesta |
|---|---|---|---|---|
| `docs/uml/estado-navegacion-pantallas (1).md` | 5 376 | `estado-navegacion-pantallas.md` de la raíz (idéntico) | Ninguno | **Renombrar** a `docs/uml/estado-navegacion-pantallas.md` (sin " (1)", que viene de una descarga del navegador). Ningún enlace cambia. Su imagen `img/estado-navegacion-pantallas.png` sí existe |
| `docs/uml/img/clase_billetera.png` | 169 101 | Es la imagen de `docs/uml/clases-billeteras.md` | Ninguno con este nombre. `docs/uml/clases-billeteras.md` línea 8 enlaza `img/clases-billeteras.png`, que no existe | **Renombrar** a `docs/uml/img/clases-billeteras.png` para que la liga funcione, o cambiar la línea 8 de `docs/uml/clases-billeteras.md` a `img/clase_billetera.png` |
| `public/apple-touch-icon.png`, `public/pwa-192x192.png`, `public/pwa-512x512.png`, `public/pwa-maskable-512x512.png` | 70 cada uno | Los cuatro son idénticos (mismo SHA-256, `6b7fa434f92a8b80`): una imagen PNG de 1 × 1 píxel | `index.html` línea 33; `vite.config.ts` líneas 14, 27, 33 y 39 | **Conservar** (los pide la PWA), pero son marcadores de lugar: hay que cambiarlos por íconos reales en otra issue (ver pregunta 7) |

## 5. Preguntas para los mantenedores

1. **¿`Raiz_` o `Yucu_`?** Las dos versiones de cada presentación son idénticas. Si el nombre del proyecto ahora es Yucu, ¿se quedan los `Yucu_` y se cambian las ligas y los scripts de la sección 1? ¿O se eliminan los `Yucu_` hasta que alguien regenere las presentaciones con el contenido nuevo? Además, `docs/PRESENTACION_PITCH_DECK_ESTUDIANTES.md` y `docs/STUDENT_RESEARCH_PITCH_DECK.md` ya dicen que son históricas: ¿conviene seguir sirviéndolas desde la app?
2. **¿Dónde van las historias de usuario?** No hay una carpeta para ellas en `docs/`. Propongo `docs/historias/`, pero también podrían ir en `docs/arquitectura/` o en `docs/uml/`.
3. **`entrevista compradores.md` y `Docs/Validacion Compradores.md`:** ¿son entregas que se deben conservar o borradores de prueba? El primero entró con el mensaje "documento de prueba". Antes de moverlos, alguien debe revisar que no traen datos de personas (`docs/research/PRIVACIDAD.md`).
4. **`mcp.json`:** ¿alguna herramienta lee `mcp.json` sin punto en la raíz? Si no, sobra; si sí, ¿cuál?
5. **`diagrama de secuencia issue263.png`:** ¿es la entrega de la issue #263? Si sí, le falta su `.md` con la explicación, como los demás diagramas de `docs/uml/`. ¿Lo completa el mismo equipo?
6. **`metadata.json`:** todavía dice "Raíz". ¿Se cambia a "Yucu" o AI Studio lo usa con ese nombre?
7. **Íconos de la PWA:** son imágenes de 1 × 1 píxel. ¿Se abre una issue para hacer íconos reales?
8. **Carpetas de equipo:** los Equipos 6 y 7 dejaron sus entregas fuera de `docs/gestion/`. ¿Las mueven los mismos equipos (para que su historial quede a su nombre) o un mantenedor?
9. **Mover y cambiar ligas en el mismo PR:** ¿se hace un PR por grupo (presentaciones, `Docs/`, raíz) para que la revisión sea más fácil?
