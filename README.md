# DbView

> Aplicación de escritorio para Windows (open source, licencia MIT) para visualizar y explorar la estructura de bases de datos SQL sin cuentas, sin suscripciones, sin telemetría y 100% offline.  
> *(`DbView` es el nombre técnico/provisorio del proyecto; el nombre comercial definitivo se definirá antes de la v1.0.)*

---

## Estado actual

- **Fase actual:** Fase 3 — Identidad visual, Temas, Niveles de detalle y Constelación (implementada en `feat/phase-3-themes-constellation`, en verificación final antes de cierre):
  - **5 temas locales en `OKLCH`:** Claro, Oscuro, Plano técnico (grilla ortogonal dual), Alto contraste (`WCAG AAA`, bordes `2px`/`3px` sin sombras) y Daltonismo (paleta Okabe-Ito), con selector visual (*swatches* de 2 colores) y persistencia local entre sesiones.
  - **Tipografía `IBM Plex` 100% offline:** `IBM Plex Sans` e `IBM Plex Mono` empaquetadas localmente (`.woff2` servidos desde `https://app.local`, cero peticiones a CDN).
  - **Cápsula flotante combinable y atajos:** permite combinar libremente el modo de visualización (**`ER`** | **`Constelación`**) con el nivel de detalle (**`Nombres`** | **`Claves`** | **`Todo`**) mediante clic o atajos rápidos (`1`, `2`, `3` y `M`), conservando el objeto seleccionado al cambiar de vista.
  - **Modo Constelación:** vista topológica desacoplada del Diagrama ER con agrupamiento determinista en comunidades y halos, nodos circulares escalados por conectividad (hubs destacados y vistas diferenciadas), aristas curvas recortadas al perímetro y tarjeta de vista previa rápida en nivel `Todo`.
  - **Base de Fase 2 integrada en `main`:** lectura estricta de solo lectura para SQLite (diálogo nativo y *drag & drop*), historial reciente no sensible en `%AppData%\DbView`, Diagrama ER con `@xyflow/react` + `elkjs` en Web Worker, y cobertura con xUnit, Vitest y Playwright E2E.
- **Próximo hito:** Fase 4 — Exploración avanzada (búsqueda instantánea `Ctrl+K`, modo foco de 1 o 2 saltos y panel lateral de detalle).

---

## Promesa y diferenciales

Abrir la aplicación, conectar una base SQL y entender su esquema en segundos:

1. **Diseño visual excelente:** herramienta moderna de precisión, clara y agradable de navegar.
2. **Personalización combinable:** elegí libremente modo de visualización, tema y nivel de detalle.
3. **Acceso inmediato:** cero fricción entre abrir la app y explorar tablas, vistas y relaciones.

---

## Alcance planificado (v1.0)

- **Objetos soportados:** solo estructura/metadatos (**Tablas y Vistas**: columnas, tipos, nulabilidad, claves primarias/foráneas, índices, relaciones y definición SQL de vistas). *(Las muestras de datos opt-in, procedimientos almacenados y triggers quedan fuera de v1.0.)*
- **Modos de visualización v1.0:**
  - **Diagrama ER** *(disponible)*: layout automático con `ELK.js` en Web Worker sobre `@xyflow/react`, con 3 niveles de detalle (`Nombres`, `Claves` y `Todo`).
  - **Constelación** *(disponible)*: vista topológica determinista con comunidades/halos, nodos escalados por conectividad, aristas curvas y tarjeta de vista previa rápida.
  - *Post-v1:* Radial, Matriz y Catálogo.
- **Temas locales (5, disponibles):** Claro, Oscuro, Plano técnico, Alto contraste y Daltonismo (paleta Okabe-Ito), con tipografías `IBM Plex Sans` e `IBM Plex Mono` 100% offline.
- **Niveles de detalle (3, disponibles):** `Nombres`, `Claves` (PK/FK/UK) y `Todo` (todas las columnas), combinables con el modo de visualización desde la cápsula flotante o mediante los atajos `1`, `2`, `3` y `M`.
- **Exploración:** búsqueda instantánea, modo foco (1 o 2 saltos), panel de detalle, búsqueda de rutas entre dos tablas con generación de `JOIN` SQL y exportación a imagen (`PNG` / `SVG`).
- **Motores e importación objetivo:**
  - SQLite (`Microsoft.Data.Sqlite`, apertura en modo solo lectura por diálogo o arrastrar y soltar)
  - SQL Server (`Microsoft.Data.SqlClient`, SQL Auth y Windows Integrated Auth)
  - MySQL (`MySqlConnector`)
  - PostgreSQL (`Npgsql`)
  - Importación offline de scripts `.sql` (un dialecto por vez)
- **Idioma de la interfaz v1.0:** Español.

---

## Seguridad y privacidad por diseño

- **Solo lectura estricta:** la aplicación nunca modifica ni escribe en las bases conectadas (SQLite se abre en modo `ReadOnly`; para servidores se recomienda cuenta de solo lectura).
- **Resguardo de secretos:** los perfiles e historial reciente se guardan sin datos sensibles en `%AppData%\DbView`, y las contraseñas opcionales se almacenan **únicamente en el Administrador de credenciales de Windows**.
- **100% local y sin telemetría:** WebView2 sirve únicamente recursos empaquetados localmente (`https://app.local`), bloquea navegaciones y peticiones externas (`403 Blocked`), valida orígenes y comandos por allowlist en el puente `v1` y **no carga ningún recurso desde CDN** en tiempo de ejecución.
- **Protección frente a metadatos no confiables:** consultas parametrizadas al catálogo y renderizado seguro sin interpretar nombres, comentarios ni SQL de vistas como HTML.

---

## Stack tecnológico

- **Plataforma:** Windows 10 (22H2+) y Windows 11 (`x64`), WebView2 Evergreen.
- **Backend y Host:** C# sobre **.NET 10** (`net10.0` / `net10.0-windows`) + WinForms mínimo + `Microsoft.Web.WebView2`.
- **Frontend:** React + TypeScript (`strict: true`) + Vite + `npm` + CSS Modules + Design Tokens `OKLCH` + tipografías offline `@fontsource/ibm-plex-sans` e `@fontsource/ibm-plex-mono`.
- **Visualización:** `@xyflow/react` + `elkjs` (en Web Worker para Diagrama ER) + motor determinista propio en TypeScript (para Constelación).
- **Testing:** xUnit (C#), Vitest + Testing Library (React), Playwright (E2E en `tests/e2e/`).
- **Distribución v1.0:** instalador per-user *self-contained* + ZIP portable.

---

## Requisitos y comandos de desarrollo

Prerrequisitos locales verificados para contribuir:

- **.NET 10 SDK** (`10.0.404`+)
- **Node.js 22+** (`v22.12.0`+) y **npm** (`10.x`+)
- **Git** para Windows
- **Microsoft Edge WebView2 Runtime** (Evergreen)

### Compilar, verificar y ejecutar

1. **Instalar dependencias del frontend (una vez):**
   ```powershell
   cd src/ui
   npm install
   cd ../..
   ```
2. **Validar y compilar la interfaz React (`src/ui`):**
   ```powershell
   npm --prefix src/ui run lint
   npm --prefix src/ui run typecheck
   npm --prefix src/ui run test
   npm --prefix src/ui run build
   ```
3. **Compilar y testear la solución `.NET 10`:**
   ```powershell
   dotnet build DbView.slnx --configuration Debug
   dotnet build DbView.slnx --configuration Release
   dotnet test DbView.slnx
   ```
4. **Ejecutar pruebas E2E (Playwright, `tests/e2e`):**
   ```powershell
   npm --prefix tests/e2e install
   npx --prefix tests/e2e playwright install chromium
   npm --prefix tests/e2e run test
   ```
5. **Abrir la aplicación de escritorio en Windows:**
   ```powershell
   dotnet run --project src/DbView.Host/DbView.Host.csproj
   ```

---

## Licencia

Distribuido bajo licencia **MIT**. Ver [LICENSE](LICENSE).
