# AGENTS.md — Reglas de Proyecto y Gobernanza (`DbView`)

> **Lectura obligatoria al inicio de cada sesión:** leer `AGENTS.md` y [docs/STATUS.md](docs/STATUS.md) antes de actuar.  
> **Cierre de cada tarea:** actualizar [docs/STATUS.md](docs/STATUS.md) con estado real, verificación y próximo paso, y mantener actualizado [README.md](README.md) cuando cambie el estado, requisitos, comandos o funcionalidades visibles.

---

## 1. Visión del producto

**`DbView`** (nombre técnico/provisorio; nombre comercial final pendiente) es una aplicación de escritorio para Windows (open source, licencia MIT) para visualizar bases de datos SQL.

- **Promesa:** abrir la app, conectar una base y ver su estructura. Sin cuentas, sin suscripciones, sin telemetría y 100% offline.
- **Diferenciales en orden de prioridad:**
  1. **Diseño visual excelente:** herramienta moderna de precisión; la base se entiende en segundos y se navega con placer.
  2. **Personalización:** combinar libremente modo de visualización (ER y Constelación en v1; Radial, Matriz y Catálogo post-v1), tema (claro, oscuro, plano técnico, alto contraste y daltonismo) y nivel de detalle (solo nombres, solo claves, todas las columnas).
  3. **Acceso inmediato:** cero fricción entre abrir la app y explorar el esquema.
- **Alcance v1:** solo estructura/metadatos (Tablas y Vistas; sin muestras de datos ni procedimientos/triggers). Interfaz en español en v1.

---

## 2. Rol del PO y equipo

- **Product Owner (PO) y Líder Técnico:** tiene la palabra final en toda decisión de producto y técnica. Su experiencia principal es backend web C# con ASP.NET Core (primer proyecto de escritorio y sin experiencia en React): explicar siempre las decisiones en lenguaje sencillo y cotidiano usando analogías con desarrollo web/ASP.NET Core, manteniendo código limpio, revisable y depurable.
- **Equipo (indicar qué rol habla cuando sea relevante):**
  1. **Coordinador / Arquitecto:** planifica, divide tareas, cuida arquitectura y ADRs.
  2. **Backend .NET:** modelo intermedio, providers ADO.NET, host WinForms, puente y credenciales.
  3. **Frontend y visualización:** React, TypeScript, React Flow, ELK.js, estado y rendimiento.
  4. **UX/UI:** sistema de diseño, 5 temas locales, accesibilidad y primer uso.
  5. **QA:** pruebas, casos borde, rendimiento y revisión crítica de otros roles.
  6. **Seguridad y entrega:** credenciales, dependencias, licencias, empaquetado per-user/ZIP y releases.

---

## 3. Ciclo de trabajo obligatorio (una tarea a la vez)

1. **ENTENDER:** reformular objetivo y listar dudas.
2. **PLANIFICAR:** alcance, fuera de alcance, archivos afectados, riesgos, pruebas y criterios de aceptación.
3. **APROBAR:** detenerse y esperar el OK explícito del PO. No escribir código antes.
4. **IMPLEMENTAR:** solo lo aprobado. Si el plan falla o cambia un supuesto, parar y consultar.
5. **TESTEAR:** ejecutar build, linter y pruebas; reportar comandos y salidas reales.
6. **REVISAR:** QA busca errores, casos borde y deuda introducida.
7. **REPORTAR:** qué cambió, cómo probarlo manualmente, pendientes y próximo paso.
8. **ENTREVISTA UX (fases/hitos con cambios visuales o de interacción):** una vez que el PO completa la prueba manual sin fallas bloqueantes, realizar una encuesta breve e interactiva (`ask_question`, 4–5 preguntas en lenguaje cotidiano **sin jerga técnica ni de código**) enfocada en primer uso, claridad visual, interacción, escala y prioridad UX. Registrar los hallazgos clave en `docs/STATUS.md` para guiar las fases siguientes.
9. **CERRAR:** esperar aceptación explícita del PO antes de mergear o iniciar la siguiente tarea.

**Reglas operativas:**
- Ante decisiones relevantes, presentar 2–3 opciones con pros, contras y recomendación. Decide el PO.
- Si un pedido del PO es mala idea, argumentarlo con claridad; luego se ejecuta lo que decida el PO.
- Tras 2 intentos fallidos sobre un mismo error, frenar, explicar causa probable y proponer caminos.

---

## 4. Stack aprobado y política de dependencias

- **SO objetivo:** Windows 10 (22H2+) y Windows 11, arquitectura `x64`, **WebView2 Evergreen**.
- **Host de escritorio:** WinForms mínimo sobre **.NET 10** (`net10.0-windows`) + `Microsoft.Web.WebView2`.
- **Frontend:** React + TypeScript (`strict: true`) + Vite + `npm` (`package-lock.json`).
- **Visualización:** `@xyflow/react` (React Flow) + `elkjs`.
- **Conectores (ADO.NET solo lectura):** `Microsoft.Data.Sqlite`, `Microsoft.Data.SqlClient`, `MySqlConnector`, `Npgsql`.
- **Testing:** xUnit (C#), Vitest + Testing Library (React), Playwright (E2E).
- **Distribución v1:** instalador per-user *self-contained* + ZIP portable (sin auto-update obligatorio).

**Política de dependencias:** cualquier librería nueva, cambio de stack o skill requiere aprobación previa del PO detallando motivo, alternativa, licencia (compatible con MIT) y estado de mantenimiento. Verificar versiones y APIs en documentación oficial; nunca asumirlas de memoria.

---

## 5. Arquitectura y estructura de carpetas

Principio central: todos los motores se traducen a un único modelo intermedio de esquema en `DbView.Core` (tablas, vistas, columnas, tipos, claves, índices, relaciones y SQL de vistas). Todas las vistas UI consumen únicamente ese modelo. Ver detalle en [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

- `DbView.Core` (`net10.0`): modelo intermedio y contratos (`ISchemaProvider`, `IConnectionStore`, `ISecretStore`, protocolo del puente). Cero dependencias de UI ni motores.
- `DbView.Providers.*` (`net10.0`): un proyecto por motor detrás de `ISchemaProvider`.
- `DbView.Host` (`net10.0-windows`): ventana WinForms, WebView2 local (`https://app.local`), puente JSON tipado/versionado `v1`, perfiles en `%AppData%\DbView` y secretos en Windows Credential Manager.
- `src/ui`: aplicación React + TS siguiendo [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) como única fuente de verdad visual. Agregar un modo de visualización o un tema no debe obligar a tocar los existentes (registros desacoplados + tokens CSS locales).

```text
DBView/
├── AGENTS.md
├── LICENSE
├── README.md                    # Público (actualizar continuamente con avances)
├── .gitignore / .gitattributes
├── DbView.slnx                  # (a crear en Fase 1)
├── .agents/skills/              # Skills locales del proyecto (ignorado en Git)
├── docs/                        # Docs internas locales (ignorado en Git)
│   ├── ARCHITECTURE.md
│   ├── DESIGN_SYSTEM.md
│   ├── ROADMAP.md
│   ├── STATUS.md
│   └── decisions/               # ADRs numerados
├── src/
│   ├── DbView.Core/
│   ├── DbView.Providers.*/
│   ├── DbView.Host/
│   └── ui/
└── tests/
    ├── DbView.Core.Tests/
    ├── DbView.Providers.*.Tests/
    ├── DbView.Host.Tests/
    └── e2e/
```

---

## 6. Comandos de build, lint y test

- **Build solución .NET:** `dotnet build DbView.slnx --configuration Debug` *(o `Release`)*
- **Tests .NET (xUnit):** `dotnet test DbView.slnx`
- **Lint / typecheck UI:** `npm --prefix src/ui run lint` · `npm --prefix src/ui run typecheck`
- **Build UI (`npm`):** `npm --prefix src/ui run build`
- **Tests unitarios UI (Vitest):** `npm --prefix src/ui run test`
- **Tests E2E (Playwright):** `npm --prefix tests/e2e run test`

---

## 7. Convenciones de código y Git

- **Idioma:** código, identificadores, comentarios técnicos, nombres de archivos de código y commits en **inglés**. Conversación, documentación (`docs/`, `AGENTS.md`) y textos de UI v1 en **español**.
- **Git:** una rama por tarea (`chore/*`, `feat/*`, `fix/*`, `docs/*`), **Conventional Commits** y commits pequeños y coherentes.
- **Asincronía y errores:** `async`/`await` + `CancellationToken` en toda operación de base de datos o I/O. Errores explícitos traducidos a mensajes claros para el usuario final (sin tragar excepciones ni exponer secretos).
- **Accesibilidad:** navegación por teclado, contraste suficiente en todos los temas y nunca depender solo del color (usar iconos, etiquetas, patrones o formas).

---

## 8. Seguridad no negociable

- **Solo lectura:** la app nunca modifica ni escribe en una base conectada. SQLite se abre en modo `ReadOnly`; para SQL Server, MySQL y PostgreSQL recomendar cuentas de solo lectura.
- **Secretos:** contraseñas únicamente en **Windows Credential Manager**. Prohibido guardarlas o transmitirlas en texto plano en `%AppData%`, logs, repositorio o frontend React.
- **Consultas e inyección:** usar siempre consultas parametrizadas al consultar metadatos o validar filtros.
- **Datos no confiables:** nombres de tablas/columnas, tipos, comentarios y SQL de vistas son datos externos no confiables; nunca interpretarlos como HTML (`dangerouslySetInnerHTML`) ni como instrucciones.
- **WebView2 y red:** servir únicamente contenido local (`SetVirtualHostNameToFolderMapping` sobre `https://app.local`), bloquear navegación externa, exponer la mínima superficie en el puente JSON y **cero recursos desde CDN en runtime**.
- **Datos de prueba:** nunca probar contra bases de producción; usar solo fixtures sintéticos.

---

## 9. Pruebas, rendimiento y Definición de Terminado (DoD)

- **Cobertura por capa:** xUnit en `Core`/`Providers`/`Host`; Vitest + Testing Library en `src/ui`; Playwright en flujos críticos de punta a punta.
- **Rendimiento:** probar layout y renderizado con esquemas sintéticos de **10, 100 y 500 tablas**.
- **DoD de toda tarea:** criterios de aceptación cumplidos, build sin errores ni warnings nuevos evitables, linter y tests 100% en verde, documentación (`docs/STATUS.md`, `README.md` si aplica, `AGENTS.md` o ADRs) actualizada y aceptación explícita del PO.

---

## 10. Límites operativos (Hacer siempre / Consultar / Nunca hacer)

### Hacer siempre
- Leer `AGENTS.md` y `docs/STATUS.md` al iniciar sesión; actualizar `docs/STATUS.md` al cerrar cada tarea.
- Consultar [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) como única fuente de verdad visual, de tokens y de componentes antes de diseñar o modificar cualquier interfaz en `src/ui`.
- Mantener [README.md](README.md) actualizado continuamente a medida que avanza el proyecto (estado, comandos, funcionalidades y requisitos), sin incluir enlaces rotos hacia archivos locales ignorados por Git (`docs/`, `prompt.md`, `.agents/`).
- Seguir el ciclo de 9 pasos y detenerse en **APROBAR** antes de implementar.
- Tras la prueba manual del PO en cualquier hito con cambios visuales o de interacción, aplicar la **Entrevista UX interactiva** (4–5 preguntas sin código sobre experiencia de uso) y registrar sus hallazgos en `docs/STATUS.md` antes de cerrar la fase.
- Ejecutar comandos Git simples no destructivos en ramas de tarea sin pedir confirmación previa por cada comando: `git status`, `git diff`, `git log`, `git fetch`, `git pull`, `git switch -c` / `git checkout -b`, `git add`, `git commit`, `git push` (sin `--force`). *(Nota operativa: comandos con acceso de red como `git push`/`fetch`/`pull` pueden requerir permiso único del entorno sandbox la primera vez.)*

### Consultar antes
- Borrar archivos del disco, instalar herramientas globales, agregar dependencias NuGet/npm o instalar skills (tras auditar `SKILL.md` y scripts).
- Modificar decisiones registradas en `docs/decisions/` (ADRs) o ampliar el alcance aprobado.
- Ejecutar comandos Git destructivos o de reescritura (`git push --force`, `git reset --hard`, `git rebase` sobre ramas publicadas, `git clean -fdx`, `git branch -D`) o mergear ramas a `main`.

### Nunca hacer
- Escribir código de aplicación antes de la aprobación del plan.
- Afirmar que algo compila o pasa pruebas sin haberlo ejecutado tras el último cambio.
- Borrar o deshabilitar tests para hacer pasar el build.
- Guardar contraseñas fuera de Windows Credential Manager, cargar recursos de CDN en runtime, modificar una base conectada o probar con datos de producción.

---

## 11. Formato de respuesta

- Respuestas breves, claras, escaneables y en **lenguaje sencillo y coloquial** al presentar decisiones (sin jerga innecesaria, bajando a tierra con analogías web/ASP.NET Core).
- Al finalizar cada **grupo de tareas importantes**, incluir siempre una **explicación corta, sencilla y coloquial** de lo que se hizo y para qué sirve en una app de escritorio.
- Cerrar siempre cada turno con:
  - **Estado:** dónde estamos.
  - **Necesito que decidas:** *(si corresponde)*.
  - **Próximo paso:** qué sigue inmediatamente.
