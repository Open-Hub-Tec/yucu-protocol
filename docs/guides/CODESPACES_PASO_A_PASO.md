# Guía paso a paso: tu primer Pull Request desde GitHub Codespaces

Esta guía explica cómo abrir **Yucu Protocol** en **GitHub Codespaces**, correr las pruebas, ver la aplicación en el navegador y enviar tu primer Pull Request (PR) sin instalar Node.js ni herramientas en tu computadora.

Está pensada para estudiantes que nunca han usado Codespaces o que trabajan en una computadora sin permisos de administrador.

---

## Qué necesitas antes de empezar

- Una cuenta de GitHub con sesión iniciada en tu navegador (Chrome, Edge o Firefox).
- Conexión a internet.
- Tener clara la issue que vas a resolver (lee primero sus criterios de aceptación y [`AGENTS.md`](../../AGENTS.md)).

No necesitas instalar Git, Node.js ni VS Code en tu computadora: todo corre en el navegador.

---

## Paso 1: Crear el codespace

1. Abre el repositorio en GitHub: `https://github.com/Open-Hub-Tec/yucu-protocol`.
2. Haz clic en el botón verde **`<> Code`** (arriba a la derecha de la lista de archivos).
3. En el menú que se abre, haz clic en la pestaña **`Codespaces`**.
4. Haz clic en el botón verde **`Create codespace on main`**.

> **Nota si vas a trabajar en `contracts/` (Rust / Soroban):** en lugar de hacer clic directo en `Create codespace on main`, haz clic en los tres puntos **`...`** junto a `Codespaces` → **`New with options...`** y en **Dev container configuration** elige **`Yucu (contratos Soroban)`**. Para pantallas, servidor o documentación, la configuración por defecto **`Yucu (app y servidor)`** ya trae Node 22 y es la que necesitas.

Se abrirá una pestaña nueva con el mensaje **"Setting up your codespace..."**. Espera entre 1 y 3 minutos mientras GitHub prepara el entorno. Al terminar verás el editor (VS Code en el navegador) con los archivos del repositorio a la izquierda.

Durante la creación, Codespaces lee `.devcontainer/devcontainer.json` y ejecuta automáticamente `npm ci` para instalar las dependencias del proyecto.

---

## Paso 2: Abrir la terminal y comprobar el entorno

Si la terminal no aparece abierta en la parte inferior de la pantalla:

1. Haz clic en el menú superior izquierdo (el ícono de tres líneas **`☰`**) → **`Terminal`** → **`New Terminal`**.
2. También puedes abrirla con el atajo `Ctrl + ~` (en teclado en español suele ser `Ctrl + ñ`).

Para confirmar que el entorno quedó listo, corre en la terminal:

```bash
node -v
```

Debe mostrar una versión `v22.x.x`.

Si el comando automático `npm ci` todavía no terminó o quieres asegurarte de que las dependencias están instaladas, ejecuta:

```bash
npm ci
```

---

## Paso 3: Correr las pruebas y revisiones de `AGENTS.md`

Antes de cambiar cualquier archivo, comprueba que el proyecto funciona correctamente con los comandos indicados en [`AGENTS.md`](../../AGENTS.md):

```bash
npm run lint
npm test
npm run build
```

- `npm run lint` revisa errores de TypeScript y de ESLint. Debe terminar sin errores.
- `npm test` ejecuta todas las pruebas de `src/tests/**/*.test.ts`. Al final verás el resumen de pruebas que pasaron.
- `npm run build` genera la compilación de la app y del servidor.

Si alguno falla antes de hacer cambios, revisa la sección [Si algo falla](#si-algo-falla) más abajo.

---

## Paso 4: Abrir la aplicación en el puerto reenviado

1. En la terminal, inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

2. Espera unos segundos hasta que la terminal indique que el servidor está escuchando en el puerto `3000`.
3. En la esquina inferior derecha aparecerá una notificación con el botón **`Open in Browser`**. Haz clic en ese botón para abrir la app en una pestaña nueva.
4. Si la notificación desapareció antes de que hicieras clic:
   - En el panel inferior (donde está la terminal), haz clic en la pestaña **`Ports`**.
   - Busca la fila del puerto **`3000`** con la etiqueta **`Yucu (npm run dev)`**.
   - Pasa el cursor sobre la columna **`Forwarded Address`** y haz clic en el ícono de globo (**`Open in Browser`**).

Cuando termines de probar la app, vuelve a la pestaña **`Terminal`** y presiona `Ctrl + C` para detener el servidor.

---

## Paso 5: Crear una rama nueva

Nunca trabajes directamente en `main`. Crea una rama con el número de tu issue y un nombre corto del tema:

```bash
git checkout -b feat/issue-<numero>-<tema>
```

Si estás corrigiendo un error, usa `fix/` en lugar de `feat/`. Por ejemplo:

```bash
git checkout -b feat/issue-160-guia-codespaces
```

Verifica que ya estás en tu nueva rama:

```bash
git branch
```

Tu rama debe aparecer marcada con un asterisco `*`.

---

## Paso 6: Hacer tus cambios y verificarlos

1. Edita o crea los archivos necesarios desde el panel **`Explorer`** (ícono de hojas en la barra izquierda).
2. Guarda con `Ctrl + S` (en Codespaces el autoguardado suele venir activo, pero conviene confirmar que no quede un punto blanco en la pestaña del archivo).
3. Antes de hacer commit, corre de nuevo las verificaciones de [`AGENTS.md`](../../AGENTS.md):

   ```bash
   npm run lint
   npm test
   npm run build
   ```

4. Revisa qué archivos modificaste para asegurarte de no subir cambios ajenos a tu issue:

   ```bash
   git status
   ```

---

## Paso 7: Hacer commit y subir tu rama (push)

1. Agrega solo los archivos de tu issue:

   ```bash
   git add ruta/del/archivo
   ```

2. Crea el commit con un mensaje claro en español o inglés:

   ```bash
   git commit -m "docs: agrega guia paso a paso de GitHub Codespaces"
   ```

3. Sube tu rama a GitHub:

   ```bash
   git push -u origin feat/issue-<numero>-<tema>
   ```

> **Si no tienes permiso de escritura directo en `Open-Hub-Tec/yucu-protocol`:** al ejecutar `git push`, Codespaces te avisará y te ofrecerá crear un **fork** en tu cuenta automáticamente. Acepta la opción para crear el fork y vuelve a correr `git push -u origin <tu-rama>`.

---

## Paso 8: Abrir el Pull Request (PR)

Tienes dos formas de abrir el PR:

### Opción A: Desde la página del repositorio en GitHub (recomendada)

1. Abre `https://github.com/Open-Hub-Tec/yucu-protocol` (o tu fork si hiciste push a tu fork).
2. Verás un recuadro amarillo en la parte superior con el nombre de tu rama y el botón verde **`Compare & pull request`**. Haz clic ahí.
3. Comprueba que la rama base sea **`Open-Hub-Tec/yucu-protocol`** (`main`) y la rama a comparar sea tu rama.
4. Escribe un título claro.
5. En la descripción, incluye **`Resolves #<numero>`** (reemplazando `<numero>` por el número real de la issue) y explica brevemente qué hiciste y cómo lo probaste.
6. Haz clic en el botón verde **`Create pull request`**.

### Opción B: Desde la barra lateral de Codespaces

1. En la barra izquierda de Codespaces, haz clic en el ícono de **Source Control** (ramas) o de **GitHub Pull Requests**.
2. Haz clic en **`Create Pull Request`**.
3. Elige el título, escribe **`Resolves #<numero>`** en la descripción y confirma con **`Create`**.

---

## Horas gratuitas de Codespaces y cómo detenerlo para no desperdiciarlas

GitHub incluye una cuota mensual gratuita de Codespaces en cuentas personales. Según la [documentación oficial de facturación de GitHub Codespaces](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-codespaces/about-billing-for-github-codespaces):

- **Cuenta personal gratuita (GitHub Free):** hasta **120 horas de núcleo (core-hours)** al mes y **15 GB-mes** de almacenamiento. Con una máquina de 2 núcleos, 120 horas de núcleo equivalen a **60 horas de uso** al mes.
- **GitHub Education (Student Developer Pack):** si verificas tu correo institucional del TecNM en GitHub Education, tu cuota mensual sube (consulta el detalle vigente en la página oficial de facturación).

Para más detalles sobre límites, uso y configuración, consulta la [documentación oficial de GitHub Codespaces](https://docs.github.com/en/codespaces).

### Cómo detener tu codespace al terminar de trabajar

Cerrar la pestaña del navegador **no** detiene el codespace de inmediato (sigue consumiendo minutos hasta que pasa el tiempo de inactividad, por defecto 30 minutos). Para detenerlo al instante:

- **Desde el editor de Codespaces:**
  1. Haz clic en el recuadro azul/verde **`Codespaces`** en la esquina inferior izquierda.
  2. En el menú superior que aparece, elige **`Stop Current Codespace`**.

- **Desde GitHub:**
  1. Ve a `https://github.com/codespaces`.
  2. Busca tu codespace en la lista y haz clic en los tres puntos **`...`** a la derecha.
  3. Haz clic en **`Stop codespace`**.

### Cómo borrar un codespace viejo

Los codespaces detenidos no consumen horas de cómputo, pero sí consumen espacio de almacenamiento (los 15 GB-mes gratuitos). Cuando tu PR ya haya sido aceptado (`merged`) y no necesites ese entorno:

1. Ve a `https://github.com/codespaces`.
2. Haz clic en los tres puntos **`...`** junto al codespace.
3. Haz clic en **`Delete`** y confirma.

---

## Si algo falla

### `npm ci` no terminó o marca que faltan paquetes al correr `npm test`
El comando automático `postCreateCommand` pudo interrumpirse al crear el codespace. Corre `npm ci` manualmente en la terminal y espera a que termine sin errores antes de ejecutar `npm test` o `npm run dev`.

### Al abrir el puerto `3000` aparece pantalla en blanco o error `502 Bad Gateway`
Comprueba en la pestaña **`Terminal`** que `npm run dev` sigue ejecutándose (si lo cerraste o dio un error, el puerto deja de responder). Si acabas de arrancar `npm run dev`, espera 5 a 10 segundos y recarga la pestaña del navegador.

### No aparece el puerto `3000` en la pestaña `Ports`
Asegúrate de haber corrido `npm run dev`. Si el servidor está corriendo y el puerto no se listó solo, en la pestaña **`Ports`** haz clic en **`Add Port`**, escribe `3000` y presiona `Enter`.

### `git push` marca `Permission denied` o `403`
No tienes permiso de escritura directa sobre `Open-Hub-Tec/yucu-protocol`. Acepta la opción de Codespaces para crear un **fork** en tu cuenta personal (o haz clic en **`Fork`** arriba a la derecha en la página del repositorio en GitHub) y sube tu rama a tu fork.

### `npm test` dice `Could not find 'src/tests/**/*.test.ts'`
Ese error ocurre con versiones antiguas de Node.js. Verifica con `node -v` que estés en Node 22. Si por alguna razón el contenedor no cargó la configuración de `.devcontainer/devcontainer.json`, haz clic en **`Codespaces`** (esquina inferior izquierda) → **`Rebuild Container`**.

### El chat con IA dice que no está disponible al probar la app
Es el comportamiento esperado si no configuraste `GEMINI_API_KEY` en un archivo `.env`. La aplicación funciona en modo de demostración sin llave de API. Si llegas a usar una llave propia en `.env`, **nunca** la subas en un commit (regla 6 de [`AGENTS.md`](../../AGENTS.md)).

### El codespace se desconectó o se durmió mientras descansabas
Si pasas más de 30 minutos sin actividad, Codespaces se detiene automáticamente para ahorrar horas. Haz clic en **`Restart codespace`** o recarga la pestaña: tus archivos guardados dentro del codespace no se pierden.

### Te quedaste sin horas gratuitas este mes
Detén cualquier codespace activo en `https://github.com/codespaces` y borra los que ya no uses. Si solo necesitas editar documentación (como un archivo `.md`), también puedes hacerlo directo en GitHub con el ícono del lápiz (**`Edit this file`**) o **`Add file`** → **`Create new file`**, sin gastar horas de Codespaces.
