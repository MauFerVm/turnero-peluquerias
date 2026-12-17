# Plan Maestro de Desarrollo — Turnero SaaS para Peluquerías

Este documento guía el desarrollo incremental del proyecto utilizando **Antigravity**. Primero establece las reglas innegociables de arquitectura, seguridad y control de cambios (**Sección 0**), y luego divide el trabajo en sub-pasos atómicos ordenados por prioridad, cada uno con su criterio de verificación.

---

## Mapa de Prioridades

| Etapa | Pasos | Objetivo | Cuándo ejecutarla |
| :--- | :--- | :--- | :--- |
| **Base (Obligatoria)** | **Sección 0** | Reglas globales, arquitectura, seguridad y protocolo para Antigravity | Antes de escribir la primera línea de código |
| **Etapa 1 — MVP Operativo (Costo $0)** | **Pasos 1 al 10** | Sistema multi-tenant completo listo para operar en producción con Peluquería Demo (`demo.turnero.local` / `peluqueria-demo`) y sumar primeros clientes | Prioridad inmediata |
| **Etapa 2 — Plataforma SaaS** | **Pasos 11 al 13** | Panel de Super Admin, cobranzas con PDF, Cron Jobs de mora, backups de 7 días y purga segura | Tras validar el MVP 1–2 meses en uso real |

---

## Sección 0 — Reglas Globales, Seguridad y Control de Cambios (Contrato para Antigravity)

Estas reglas aplican a **todos los sub-pasos** sin excepción:

### 1. Stack Tecnológico y Restricción Costo $0
* **Frontend:** React + Vite + TypeScript + Tailwind CSS (diseño *mobile-first*).
* **Backend Serverless:** Cloudflare Pages Functions con **Hono** (TypeScript), fácilmente portable a Node.js + Docker en el futuro.
* **Base de Datos y Archivos:** Supabase PostgreSQL (**las 14 tablas ya están creadas** en São Paulo; prohibido inventar, renombrar o eliminar tablas/columnas sin aprobación explícita) accedido únicamente desde el backend mediante `@supabase/supabase-js` (sin Prisma) + Supabase Storage para la galería.
* **Validación, Correos y Anti-bots:** **Zod** (esquemas compartidos front/back) + **Resend** + **Cloudflare Turnstile**.

### 2. Estructura de Carpetas Obligatoria
El frontend **nunca** consulta Supabase directamente; todo pasa por `/api/...`. En el backend, `routes/` solo valida con Zod y responde HTTP; `services/` contiene la lógica de negocio; `repositories/` es la única capa que importa `@supabase/supabase-js`.

```text
turnero_code/
├── docs/
│   └── PLAN_PROYECTO.md         # Este documento
├── public/                      # Logos estáticos por cliente y favicons
├── src/                         # FRONTEND (React + Vite + TS + Tailwind)
│   ├── config/siteConfig.ts     # Identidad visual por dominio (0 ms, sin FOUC)
│   ├── components/              # UI reutilizable (modal, carrusel, lightbox, botones)
│   ├── features/
│   │   ├── public-booking/      # Landing, galería y flujo de reserva
│   │   ├── self-service/        # Autogestión /turno/:token
│   │   ├── auth/                # Login oculto /acceso y rutas protegidas
│   │   ├── admin-panel/         # Panel interno del local
│   │   └── super-admin/         # Reservado para Etapa 2
│   ├── lib/                     # Cliente fetch tipado, fechas (Córdoba), moneda, compresión imagen
│   └── types/                   # Tipos TS del frontend
├── functions/                   # BACKEND SERVERLESS (Cloudflare Pages Functions + Hono)
│   └── api/
│       ├── [[route]].ts         # Entrada principal Hono
│       ├── middlewares/         # tenantResolver, authGuard, rbacGuard, turnstileVerify
│       ├── routes/              # Endpoints HTTP finos
│       ├── services/            # Lógica pura (disponibilidad, clientes, caja, pagos)
│       ├── repositories/        # Único lugar que importa @supabase/supabase-js
│       └── utils/               # Hashing, JWT (jose), normalización AR, Resend, zona horaria
└── shared/
    └── schemas/                 # Esquemas Zod y tipos compartidos entre front y back
```

### 3. Reglas Innegociables de Seguridad
* **Secretos 100 % en servidor:** `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `RESEND_API_KEY` y `TURNSTILE_SECRET_KEY` jamás llevan prefijo `VITE_` ni se exponen al navegador.
* **Aislamiento Multi-Tenant y RBAC en servidor:**
  * En rutas públicas, `negocio_id` se resuelve únicamente leyendo el header `Host` contra `negocios.dominio_personalizado` o `negocios.subdominio_prueba`.
  * En rutas privadas, `negocio_id` y `rol` se extraen únicamente del JWT verificado almacenado en cookie `HttpOnly`, `Secure`, `SameSite=Strict`. Nunca confiar en un `negocio_id` enviado desde el navegador.
  * Toda ruta privada valida permisos en servidor (`super_admin`, `admin`, `peluquero`) además de ocultar elementos en la UI.
* **Hashing y Anti-IDOR:** Contraseñas hasheadas con sal única por usuario (compatible con Web Crypto / Cloudflare Workers; nunca texto plano). La autogestión usa únicamente `token_autogestion` (UUID v4).
* **Soft Delete y Concurrencia:** Todas las consultas filtran `eliminado_el IS NULL` (excepto `negocios`, que usa `estado_suscripcion = 'baja'` + `fecha_baja`). Al crear o reprogramar turnos, capturar el error PostgreSQL `23P01` (`exclusion_violation` de la restricción GIST) y responder `409 Conflict`.
* **Zona horaria y normalización AR:** Todo cálculo de agenda y asistencia usa `America/Argentina/Cordoba` (`UTC-3`). Correos normalizados con `trim().toLowerCase()`; celulares normalizados a solo dígitos eliminando espacios, guiones, `+54`, `9`, `0` y `15`.

### 4. Protocolo Obligatorio para Antigravity en cada Turno
1. Ejecutar **únicamente el sub-paso solicitado** (ej. *"Ejecutá solo el sub-paso 1.1"*). Prohibido adelantarse al siguiente.
2. Mantener cambios acotados (idealmente **2 a 5 archivos** por sub-paso, evitando reescribir archivos fuera de alcance).
3. Antes de finalizar, verificar que `tsc --noEmit` compile sin errores.
4. Al cerrar cada sub-paso, entregar siempre:
   * Lista exacta de archivos creados o modificados y resumen breve de cada cambio.
   * Guía paso a paso (comandos, URLs o clics) para probar y validar el sub-paso antes de aprobar el avance.

---

## ETAPA 1 — MVP Operativo a Costo $0 (Prioridad Inmediata)

### Paso 1: Base del Proyecto, Tema Instantáneo y Multi-Dominio
* **1.1 — Esqueleto Vite + React + Tailwind + Hono + Cliente Supabase:** Inicializar proyecto en `turnero_code`, estructura de carpetas, `.env.example`, cliente `@supabase/supabase-js` en `functions/api/repositories/supabaseClient.ts` y endpoint `GET /api/health` que consulte `configuracion_plataforma`.
  * *Verificación:* Levantar el entorno local y abrir `/api/health` confirmando respuesta OK con los valores base de `configuracion_plataforma`.
* **1.2 — `siteConfig.ts` sin parpadeo (FOUC) y `tenantResolver`:** Crear `src/config/siteConfig.ts` mapeando `localhost` y subdominios (`demo.turnero.local` / `peluqueria-demo`) a variables CSS (inyectadas antes del primer render), logo y eslogan. Implementar middleware `tenantResolver` en Hono + endpoint `GET /api/public/negocio` + script SQL seed de desarrollo (Peluquería Demo + 1 usuario `admin` mixto con `es_peluquero = true`).
  * *Verificación:* Ejecutar el seed en Supabase, abrir la web local y confirmar que carga colores/logo sin destello y que `/api/public/negocio` devuelve los datos de Peluquería Demo.
* **1.3 — Pantalla neutra por estado `pausado` / `baja`:** Implementar en backend y frontend el bloqueo automático cuando `estado_suscripcion` es `pausado` o `baja`: mostrar *"Sitio temporalmente suspendido"* (sin mencionar deuda) y bloquear reservas nuevas y login, dejando pasar solo consulta y cancelación de `/api/public/turnos/:token`.
  * *Verificación:* Cambiar manualmente `estado_suscripcion` a `pausado` en Supabase, recargar la web para ver la pantalla neutra y luego volverlo a `activo`.

---

### Paso 2: Autenticación Oculta (`/acceso`), Sesiones y Roles (RBAC)
* **2.1 — Hashing, JWT en Cookies y Turnstile:** Crear `utils/password.ts`, `utils/jwt.ts` (`jose` con cookie `HttpOnly; Secure; SameSite=Strict`), `middlewares/turnstileVerify.ts` (con clave de test de Cloudflare en desarrollo) y endpoints `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`. Validar `usuario.negocio_id === tenant.id` y rechazar `super_admin`.
  * *Verificación:* Probar login válido e inválido por cliente HTTP verificando cookie seteada y rechazo de usuarios inactivos o de otro negocio.
* **2.2 — Middlewares `authGuard` / `rbacGuard` y Pantalla `/acceso`:** Implementar middlewares de protección por rol en Hono y la vista oculta `/acceso` en React (sin enlaces visibles desde el sitio público, con widget Turnstile).
  * *Verificación:* Iniciar sesión desde `/acceso`, recargar y comprobar que `/api/auth/me` mantiene la sesión; cerrar sesión y verificar que se borra la cookie.
* **2.3 — Layout del Panel Interno y Rutas Protegidas:** Crear `ProtectedRoute` (redirige a `/acceso` si no hay sesión) y el cascarón del panel (`/panel`) con menú diferenciado: `Admin` ve todas las secciones (más "Mi agenda" si `es_peluquero = true`); `Peluquero` solo ve agenda, sus horarios y sus excepciones.
  * *Verificación:* Intentar abrir `/panel` sin sesión (redirige a `/acceso`); loguearse como `admin` y confirmar menú completo.

---

### Paso 3: Servicios, Equipo y Datos del Local (Panel Admin)
* **3.1 — CRUD de Servicios (Backend + Frontend):** Esquema Zod (`duracion_minutos >= 15` y múltiplo de 15, `precio_actual >= 0`), endpoints `/api/admin/servicios` (crear, editar, pausar `activo`, soft delete `eliminado_el`) y vista de gestión. Si hay 1 solo peluquero activo en el local, vincularlo automáticamente en `peluquero_servicios`.
  * *Verificación:* Crear servicios de 30, 45 y 60 min; intentar crear uno de 25 min (debe fallar); pausar y borrar uno revisando `eliminado_el` en Supabase.
* **3.2 — Gestión de Equipo y Especialidades (`peluquero_servicios`):** Endpoints `/api/admin/equipo` (alta de `peluquero` con contraseña hasheada, edición, activar/desactivar, soft delete, prohibición de crear otro `admin`) y asignación de servicios por profesional, junto con su pantalla.
  * *Verificación:* Crear un 2.º peluquero de prueba, asignarle solo un subconjunto de servicios, loguearse con ese usuario y comprobar que solo ve vistas de `peluquero` y recibe `403` en `/api/admin/servicios`.
* **3.3 — Edición de Datos de Contacto y Reglas del Local:** Endpoint `PATCH /api/admin/negocio` + formulario para editar `direccion`, `url_google_maps`, `whatsapp`, `instagram`, `facebook`, `correo_contacto` y `margen_cancelacion_horas`.
  * *Verificación:* Actualizar WhatsApp, dirección y margen de cancelación, recargar y confirmar que impacta en `/api/public/negocio`.

---

### Paso 4: Jerarquía de Horarios, Excepciones y Turnos Comprometidos
* **4.1 — Horarios del Local (`horarios_negocio`) y UX de Peluquero Único:** Endpoints y vista para cargar múltiples franjas por día (`dia_semana` 0–6, soportando horario cortado y corrido, validando no-solapamiento y `hora_fin > hora_inicio`). Si el local tiene 1 solo peluquero activo, mostrar una única vista *"Horarios de atención"* que guarda y sincroniza `horarios_peluquero` automáticamente.
  * *Verificación:* Cargar martes a viernes cortado y sábado de corrido con 1 peluquero y confirmar en Supabase que `horarios_negocio` y `horarios_peluquero` quedan sincronizadas.
* **4.2 — Horarios Individuales (`horarios_peluquero`) y Recorte en Cascada:** Habilitar vista por peluquero cuando hay 2 o más profesionales, botón *"Copiar horario del local"*, validación estricta en backend de contención dentro de `horarios_negocio` y recorte automático de franjas de peluqueros si el `Admin` achica el horario del local.
  * *Verificación:* Intentar guardar una franja individual en horario cerrado del local (debe rechazar); achicar la apertura del local y comprobar que se recorta la del peluquero.
* **4.3 — Excepciones (`excepciones_agenda`) y Protocolo de Turnos Comprometidos:** Endpoints y pantalla para crear cierres globales (`peluquero_id = NULL`, solo `Admin`) e individuales (día completo, rango de fechas o recorte horario) y levantar excepciones (`eliminado_el`). Antes de aplicar recortes o excepciones, consultar turnos `confirmado` futuros impactados: si hay, frenar y mostrar listado con enlace directo a WhatsApp y confirmación explícita para pasarlos a `cancelado_por_peluquero`.
  * *Verificación:* Cargar un feriado global y una salida temprana sobre un turno de prueba y verificar que exige confirmación mostrando el cliente afectado.

---

### Paso 5: Motor de Disponibilidad Inteligente (Lógica Pura + Tests)
* **5.1 — Cálculo Base de Slots (Paso de 15 min y Resta de Bloqueos):** Implementar función pura `calcularDisponibilidad` en `functions/api/services/disponibilidad.ts`: día en `America/Argentina/Cordoba`, descarte de horarios pasados, lectura de `horarios_peluquero` habilitados para el servicio, resta de `excepciones_agenda` (globales + individuales) y `turnos` confirmados, generando candidatos cada 15 min donde entre `duracion_minutos`.
  * *Verificación:* Suite de tests unitarios (Vitest) pasando en verde para horario cortado, días cerrados, feriados y turnos ocupados.
* **5.2 — Filtro de Adyacencia y Asignación *"Cualquiera disponible"*:** Agregar la regla anti-huecos muertos (priorizar horarios pegados a turnos existentes y ocultar candidatos que dejen un espacio intermedio menor a la duración del servicio activo más corto del local) y la función `asignarPeluqueroOptimo` (1.º adyacencia, 2.º menor carga del día), más `GET /api/public/disponibilidad`.
  * *Verificación:* Tests unitarios comprobando el caso `10:00–10:45` ofreciendo `10:45` sin huecos muertos, más prueba HTTP directa del endpoint con 1 y 2 peluqueros.

---

### Paso 6: Sitio Público, Galería Visual y Flujo de Reserva en 5 Pasos
* **6.1 — Landing Pública y Carrusel de Galería:** Página principal (`/`) con identidad desde `siteConfig`, botón *"Sacar turno"*, horarios visibles, enlace/mapa de Google Maps, botones de WhatsApp/redes y carrusel de galería (una sola imagen con `object-cover` + `loading="lazy"` y modal *lightbox* con `object-contain`).
  * *Verificación:* Abrir en navegador y vista móvil (DevTools), verificar diseño responsive, carga rápida y zoom de fotos.
* **6.2 — Backend de Reservas (`POST /api/public/turnos`), Clientes y Concurrencia:** Implementar creación de reserva: validar Turnstile y estado del negocio, normalizar correo/celular, validar tope `max_turnos_activos_cliente` buscando por `correo OR celular`, aplicar la regla de `clientes` (reutiliza si coincide correo+nombre o celular+nombre; crea nuevo en los demás casos sin pisar datos ajenos), asignar peluquero óptimo si eligió "Cualquiera", congelar `precio_historico`/`duracion_minutos_historica`, generar `token_autogestion` y atrapar error `23P01` como `409 Conflict`.
  * *Verificación:* Probar por cliente HTTP los 5 escenarios de `clientes`, el bloqueo al superar el tope y 2 peticiones simultáneas al mismo horario (una `201`, otra `409`).
* **6.3 — Flujo Interactivo de Reserva en 5 Pasos (Frontend):** Conectar el turnero móvil: 1) Servicio, 2) Peluquero (se omite si únicamente 1 peluquero activo hace ese servicio), 3) Calendario + horarios del Paso 5, 4) Formulario de datos + Turnstile, 5) Confirmación final (y recarga amigable de slots ante un `409`).
  * *Verificación:* Completar todo el flujo desde el navegador en modo celular y confirmar el registro en Supabase.

---

### Paso 7: Correos con Resend y Autogestión por Token (`/turno/:token`)
* **7.1 — Servicio de Correos con Resend:** Crear `utils/email.ts` con plantillas HTML limpias para: a) confirmación/reprogramación con enlace a `/turno/{token}` y b) cancelación por cambio de horario del peluquero. Conectar ambos disparos en el Paso 6.2 y en el Paso 4.3.
  * *Verificación:* Reservar un turno con correo propio y comprobar recepción del mail de Resend con el enlace de autogestión.
* **7.2 — Backend de Autogestión (`/api/public/turnos/:token`):** Implementar `GET` (consulta validando token activo), `POST /cancelar` (valida `margen_cancelacion_horas`, marca `cancelado_por_cliente` e invalida token) y `POST /reprogramar` (bloqueado si el negocio está `pausado`/`baja`, valida disponibilidad, actualiza fecha, suma `cantidad_reprogramaciones`, rota `token_autogestion` a un nuevo UUID v4 y reenvía correo).
  * *Verificación:* Probar consulta, reprogramación y cancelación; confirmar que el token viejo deja de responder tras reprogramar o cancelar.
* **7.3 — Vista Pública `/turno/:token`:** Pantalla clara para el cliente con detalle de cita, botón cancelar, selector de reprogramación (reutilizando calendario del Paso 6.3) y avisos claros cuando el enlace expiró o pasó el margen de cancelación (con enlace a WhatsApp del local).
  * *Verificación:* Abrir el link desde el correo, reprogramar, comprobar que el link anterior muestra "Enlace expirado", poner el negocio en `pausado` y verificar que permite cancelar pero no reprogramar.

---

### Paso 8: Agenda Operativa, Asistencia Asumida, Clientes de Pasada y Caja
* **8.1 — Agenda Diaria/Semanal, Asistencia Asumida y Alerta de Ausencias:** Endpoint y vista `/panel/agenda` (`Peluquero` ve sus citas; `Admin` ve todo el equipo con filtro). Helper unificado de asistencia asumida (turnos `confirmado` con `fecha_hora_fin` pasada cuentan como `completado`), botón directo a WhatsApp e insignia de alerta si ese correo o celular tiene turnos previos en estado `ausente`.
  * *Verificación:* Comprobar en agenda un turno futuro y uno pasado (figura completado automáticamente) y la insignia de ausencias previas.
* **8.2 — Acciones Rápidas (Ausente / Cancelar) y Clientes de Pasada:** Botones sobre cada turno (*Marcar Ausente*, *Cancelar por peluquero* con motivo y mail) + modal rápido de 2 clics para clientes de pasada (`es_sin_reserva = true`, `cliente_id = NULL`, `token_autogestion = NULL`, `precio_historico` congelado).
  * *Verificación:* Cargar un cliente de pasada en 2 clics y marcar un turno existente como `ausente`, revisando estados en Supabase.
* **8.3 — Estadísticas y Caja (`/panel/estadisticas`):** Endpoint y vista con totales diarios y mensuales sobre `precio_historico` (reservas completadas + clientes de pasada, excluyendo ausentes y cancelados), desglosados por peluquero y conteo de ausencias/cancelaciones.
  * *Verificación:* Cambiar `precio_actual` en catálogo y confirmar que la caja histórica no se altera; marcar un turno como `ausente` y ver el descuento al instante.

---

### Paso 9: Galería de Imágenes (Compresión JPG/WebP + Supabase Storage)
* **9.1 — Compresión en Navegador (JPG/WebP) y Backend de Subida:** Configurar bucket `galeria-negocios` en Supabase Storage. En frontend crear helper de redimensionado (máx. 1280–1600 px) y compresión a **JPG o WebP** (configurable en el helper para elegir el formato final) antes de subir. En backend implementar `POST /api/admin/galeria` validando tipo MIME permitido (`image/jpeg`, `image/webp`, `image/png`), tamaño $\le 2\text{ MB}$ y cupo `max_fotos_galeria`.
  * *Verificación:* Subir una foto de celular de 3000+ px (~4–5 MB) y verificar en Supabase Storage que quedó redimensionada y liviana (< 300 KB); comprobar rechazo al superar el tope.
* **9.2 — Administración de Galería (`/panel/galeria`) y Conexión Pública:** Pantalla para ver fotos cargadas, editar `descripcion`, reordenar (`orden`) y eliminar (soft delete en `galeria_imagenes` + borrado físico en Storage usando `ruta_storage`), conectando el carrusel real del Paso 6.1.
  * *Verificación:* Reordenar fotos, eliminar una (confirmar borrado físico en Storage) y ver el cambio reflejado en el carrusel público.

---

### Paso 10: Endurecimiento y Despliegue en Producción (Costo $0)
* **10.1 — Configuración de Cloudflare Pages, Secretos y Rate Limiting:** Conectar el repo de GitHub a Cloudflare Pages, cargar las variables secretas en Cloudflare, configurar reglas de Rate Limiting sobre `POST /api/public/turnos` y `POST /api/auth/login`, y verificar dominio/remitente en Resend (SPF/DKIM).
  * *Verificación:* Deploy en verde con HTTPS activo y respuesta `429 Too Many Requests` al superar el límite configurado.
* **10.2 — Checklist Integral de Puesta en Marcha (Peluquería Demo):** Vincular subdominio de prueba (`demo.turnero.local` / `peluqueria-demo`) y/o dominio personalizado, ejecutar prueba punta a punta en celular real (landing, galería, reserva, correo en bandeja principal, autogestión, panel interno y cliente de pasada) y exportar respaldo manual inicial.
  * *Verificación:* Peluquería Demo operando sin errores en consola ni en logs de Cloudflare Functions a costo $0.

---

## ETAPA 2 — Plataforma SaaS, Super Admin y Automatizaciones (Prioridad Posterior)

### Paso 11: Portal Separado de Super Admin y Gestión de Negocios
* **11.1 — Host Exclusivo (`master`) y APIs de Super Admin:** Acceso aislado (`/acceso-master` aceptando solo `rol = 'super_admin'`) y endpoints para listar negocios, dar de alta nuevos locales (`prueba` de 15 días o `activo` directo + `admin` único), editar cupos/tarifa pactada, editar `configuracion_plataforma` y suspender/reactivar manualmente.
  * *Verificación:* Loguearse como `super_admin` únicamente desde el host `master` (rechazado en dominios de peluquerías) y crear un local de prueba por API.
* **11.2 — Panel Visual Minimalista de Super Admin:** Pantallas de listado de clientes con badges de estado (`prueba`/`activo`/`moroso`/`pausado`/`baja`), formulario de alta rápida, edición de cupos y configuración global.
  * *Verificación:* Dar de alta un local nuevo, subirle `max_fotos_galeria` a 20 y pausarlo/reactivarlo en un clic.

---

### Paso 12: Cobranzas, Prorrateo, Recargos y Comprobantes PDF
* **12.1 — Motor de Cálculo de Cobros y API de `pagos_suscripcion`:** Cálculo automático de prorrateo (con unificación si faltan $\le 5$ días para fin de mes) y recargos de Tramo 1 (días 6–10) y Tramo 2 (día 11+), más endpoint para registrar pagos en un clic, pasar el local a `activo` y disparar confirmación por Resend (guardando `correo_confirmacion_enviado_el`).
  * *Verificación:* Tests unitarios del prorrateo y recargos + registro de un pago verificando el cambio automático de `moroso` a `activo`.
* **12.2 — Pantalla de Cobranzas y Generador de Recibo PDF:** Vista de historial de pagos en el panel de Super Admin con descarga de comprobante PDF (generado en navegador con `numero_comprobante`, período, fecha y monto) listo para enviar por WhatsApp.
  * *Verificación:* Registrar un pago desde el panel, recibir el correo de confirmación y descargar el PDF verificando que los datos coincidan.

---

### Paso 13: Automatizaciones Diarias (Mora, Respaldos 7 días y Purga 90 días)
* **13.1 — Cron Diario de Mora/Pruebas y Cron de Respaldos (7 días):** Configurar Cloudflare Cron Triggers: a) revisión diaria de suscripciones registrando hitos en `avisos_cobro` (día 5 aviso, día 6 `moroso`, día 11 `pausado`, fin de mes `baja`, día 16 fin de prueba) sin duplicados; b) exportación diaria a JSON por negocio en Storage privado/R2 con registro en `respaldos_negocio` y rotación automática al día 8.
  * *Verificación:* Disparar ambos crons manualmente dos veces seguidas en pruebas y confirmar que `avisos_cobro` bloquea duplicados y que se genera el JSON de respaldo.
* **13.2 — Restauración Quirúrgica y Purga Manual Segura (90 días):** En el panel de Super Admin: a) restauración transaccional de un negocio puntual desde un archivo listado en `respaldos_negocio`; b) pantalla de purga para negocios en `baja` con más de 90 días que exige escribir el `nombre_comercial` exacto, borra primero los archivos físicos en Storage/R2 y luego invoca `supabase.rpc('purgar_negocio_definitivo', ...)`.
  * *Verificación:* Restaurar un negocio de test sin alterar Peluquería Demo, e intentar purgar un local con menos de 90 días o con nombre incorrecto (debe ser rechazado por PostgreSQL).