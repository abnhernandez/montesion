# Monte Sion · Autenticación administrativa y WebAuthn

**Estado del 24 de diciembre de 2026.** El propietario informó que aplicó las siete migraciones. Una consulta posterior de solo lectura confirmó las funciones nuevas, los tres pares de usuario y UUID originales, las tres cuentas activas sin correo, dos cambios de contraseña pendientes y un titular activo de Administración General. Los resúmenes completos de conservación requieren comparar con la copia previa. No repetir las migraciones sobre esta instalación.

### Acceso y registro de miembros

`/login` valida el correo y la contraseña con Supabase Auth antes de pedir WebAuthn. `/login/admin` valida el nombre de usuario en `admin_users`. Un POST 200 de Next.js puede contener una respuesta de acceso denegado. Para diagnosticar el primer factor de un miembro, consultar solo el estado y el código de `[AUTH] member_login` en el servidor. Evitar copiar formularios, direcciones, tokens o códigos.

La consulta inicial a Auth mostró correo habilitado, registro cerrado y confirmación automática. El [ajuste de registro](https://supabase.com/docs/guides/auth/general-configuration) solo controla las cuentas nuevas. Para abrir el registro de miembros en [Authentication → Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers), activar **Confirm email** y **Allow new users to sign up** y mantener **Email** habilitado. Antes de abrir el registro, preparar las [plantillas de correo](https://supabase.com/docs/guides/auth/auth-email-templates) de confirmación, acceso por código y recuperación con `{{ .Token }}` y [SMTP para destinatarios externos](https://supabase.com/docs/guides/auth/auth-smtp). El SMTP de Supabase Auth es independiente de los avisos institucionales.

Al enviar el registro, el servidor comprueba la configuración pública antes de crear la cuenta. Si Auth devuelve una sesión automática tampoco se autoriza el alta de credenciales. El inicio de sesión y la recuperación de cuentas existentes no dependen de que esté abierto el registro.

### Si no llegan los códigos de correo

1. Busca `[AUTH] email_otp` en los registros del servidor. Para errores 5xx con referencia, los ocho caracteres que muestra la pantalla son el final de `requestId`. En [Auth Logs](https://supabase.com/dashboard/project/_/logs/auth-logs) busca un evento de nivel `error` con ese final en `request_id` y revisa `error`. El envío aparece en un POST a `/signup`, `/resend`, `/otp` o `/recover`. Un GET a `/user` con estado 200 solo indica que se consultó la cuenta. Evita compartir el registro completo, los correos y los códigos.
2. Si aparece `gomail` o un rechazo SMTP, revisa el remitente verificado, el host, el puerto y las credenciales en [SMTP Settings](https://supabase.com/dashboard/project/_/auth/smtp). Comprueba también los rechazos y las cuotas en el proveedor. Si aparece `email_address_not_authorized`, configura [SMTP personalizado](https://supabase.com/docs/guides/auth/auth-smtp) para los destinatarios externos. Si el estado es 429, espera a que se restablezca el límite de envío.
3. Si hay un error de plantilla, revisa [Email Templates](https://supabase.com/dashboard/project/_/auth/templates). Guarda una copia de la plantilla afectada y prueba el HTML mínimo que aparece abajo. [Supabase documenta varias causas de un error 500 de Auth](https://supabase.com/kb/troubleshooting/resolving-500-status-authentication-errors-7bU5U8). La respuesta pública por sí sola no identifica cuál ocurrió.

**Si Gmail devuelve `535 5.7.8 Username and Password not accepted`**, revisa la cuenta **remitente**. Activa la verificación en dos pasos y genera una [contraseña de aplicación](https://myaccount.google.com/apppasswords) para Supabase Auth. [Google revoca estas contraseñas cuando se cambia la contraseña de la cuenta](https://support.google.com/accounts/answer/185833?hl=es).

En [SMTP Settings](https://supabase.com/dashboard/project/_/auth/smtp) configura [`smtp.gmail.com` en el puerto `587` con STARTTLS](https://developers.google.com/workspace/gmail/imap/imap-smtp). Usa la dirección completa de la cuenta que generó la contraseña en **Username** y **Sender email**. Pega la contraseña de aplicación sin espacios en **Password** y guarda. Mantenla fuera del repositorio y de los registros. Las variables de avisos administrativos de Vercel no controlan este envío.

| Operación | Plantilla |
| --- | --- |
| Registro y reenvío | Confirm signup |
| Alta del primer dispositivo con sesión de contraseña | Magic Link |
| Recuperación de contraseña | Reset Password |

```html
<p>Tu código de Monte Sion es <strong>{{ .Token }}</strong>.</p>
<p>No lo compartas. Si no hiciste esta solicitud, ignora este correo.</p>
```

Después de corregir la configuración, solicita un único código desde la aplicación con una cuenta de prueba autorizada. Verifica que llegue el código numérico y se acepte en la misma pantalla. Una cuenta ya confirmada no recibe otro correo de registro. Para una cuenta pendiente, inicia sesión y pulsa **Reenviar código**.

### Claves de seguridad en producción

Para [el login de Monte Sion](https://montesion-kfcw.vercel.app/login), revisar estas variables de servidor en **Production** de Vercel. Si cambian, [hacer un nuevo despliegue](https://vercel.com/docs/environment-variables/managing-environment-variables).

```dotenv
WEBAUTHN_ORIGIN=https://montesion-kfcw.vercel.app
WEBAUTHN_RP_ID=montesion-kfcw.vercel.app
WEBAUTHN_RP_NAME=Monte Sion Atzompa
```

El servidor normaliza espacios externos, mayúsculas del dominio, puerto predeterminado y barra final. Si falta el origen o apunta a localhost, solo en producción de Vercel se toma el dominio de [`VERCEL_PROJECT_PRODUCTION_URL`](https://vercel.com/docs/environment-variables/system-environment-variables#vercel_project_production_url) cuando está disponible. El RP ID por defecto es el nombre del host. Mantener el [RP ID de las claves existentes](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialCreationOptions#rp) cuando se cambie de dominio.

En los registros de `/login`, `[BIOMETRIC] invalid_site_config` indica una configuración incompleta o incompatible y `origin_mismatch` indica que la dirección del navegador difiere de la configurada. Ambos se detectan antes de pedir la clave. Después de confirmar en el dispositivo, distinguir `registration_verification_failed` de `biometric_finalize_registration`. El primero indica un rechazo de WebAuthn y el segundo un error de guardado en Supabase. Para diagnosticar basta con el nombre de la etapa y el código de error. Evitar compartir la respuesta del dispositivo.

### Verificación al abrir una página

Con una clave registrada, el inicio de sesión de miembros y administradores abre el aviso del sistema después de validar la contraseña. El primer registro mantiene la comprobación por correo o código de activación. Si se cancela el aviso o el navegador impide abrirlo, aparece la opción de reintentar.

Al visitar `/camp/acceso` se verifica la identidad antes de activar la cámara. El servidor vuelve a comprobar el rol de administrador. En `/velada/asistencias` y `/camp/ticket/[ticketId]` se solicita directamente la firma de lectura correspondiente. El informe vuelve a bloquearse al ocultar la pestaña y a los cinco minutos. La precarga de enlaces no solicita firmas.

Registrar la entrada de una persona, cambiar datos y las demás operaciones de escritura mantienen la revisión y la autorización de cada acción.

### Perfil de miembro antes de las migraciones

Con el esquema original, PostgREST responde `404 PGRST202` al consultar `biometric_member_profile`. Solo en ese caso, después de validar la identidad y la verificación biométrica, `/perfil` muestra el nombre registrado en Auth, el correo y la fecha de alta. Informa que la edición y la consulta de inscripciones aún no están disponibles y permite cerrar sesión. Una cookie administrativa sin `admin_session_state` no concede acceso al panel.

Al instalar las funciones se recuperan las operaciones firmadas sin cambiar la configuración de la página. Una respuesta nula de la función instalada requiere iniciar sesión de nuevo. Si se deniega el acceso o la respuesta tiene un formato inesperado, la pantalla ofrece reintentar o salir sin mostrar datos. La prueba de Chrome cubre la ausencia de las funciones, una denegación, la falta de verificación y el regreso al perfil completo.

## Auditoría

La API del proyecto devolvió tres filas en `admin_users`. Las tres parejas de username y UUID coincidieron con las facilitadas. Las tres cuentas figuraban activas y con formato bcrypt de coste 12. Dos tenían `debe_cambiar_password` activado. Hay cinco áreas asociadas y cero filas de membresía para estos UUID. Se encontró un titular activo de `general`. La única credencial de `public.biometric_credentials` y las tres verificaciones existentes corresponden a otros UUID. Ninguna se asigna por similitud de nombre, correo o UUID. No se probaron contraseñas reales.

| Punto revisado | Hallazgo y decisión |
| --- | --- |
| `lib/loginAdmin.ts` | Ya existía bcrypt y `admin_login_throttle`. Tras la comparación se exigía otra identidad. Se valida el formato, se hace una comparación de coste similar si falta la cuenta y se verifica la versión del hash de nuevo al emitir sesión. |
| `lib/session.ts` | El borrador leía y escribía `biometric_session_id`, ausente de las diez filas de sesión descritas por el esquema remoto. Se usa `admin_sessions.id` y una relación privada uno a uno. |
| `lib/biometric/session.ts`, `lib/biometric.ts` | El flujo de miembro comprueba Auth, contraseña, correo confirmado y sesión verificada. Se conserva para miembros. El flujo administrativo ya no lo invoca. |
| `app/perfil/page.tsx` | La RPC histórica y la del borrador compartían firma y manejaban identidades distintas. Se reserva `biometric_member_profile` para miembros y el estado de sesión de servidor para el perfil administrativo. |
| Acciones y rutas | Sin proxy ni middleware de autorización. El callback `app/auth/callback/route.ts`, registro, OTP y recuperación de Supabase siguen separados. El panel, sus páginas con datos y las acciones consultan el servidor en cada solicitud. Los permisos se vuelven a evaluar al consumir cada firma. |
| Identidad en el catálogo | `admin_sessions.admin_user_id` referencia `admin_users.user_id`. Las credenciales de miembro apuntan a `auth.users` y las verificaciones a `auth.sessions`, `auth.users` y la credencial. `admin_users` carece de FK a Auth. Forzar el mismo identificador mezclaría titulares distintos. |
| RLS y funciones | Las cuatro tablas inspeccionadas tienen RLS activo y cuatro políticas restrictivas por tabla, sin permisivas. El propietario puede bloquear filas de Auth. La RPC histórica de perfil admite al rol autenticado y la migración 150250 le retira ese acceso. La comprobación de sesión está disponible también para `anon`. Revisar sus dependencias en políticas y su respuesta sin JWT en la copia. El indicador de `search_path` acredita que se configuró, pero no muestra su valor. |
| Operaciones | El catálogo encontró un CHECK que coincide con la migración y cero filas incompatibles. En `biometric_operation_start` hay indicios de una lista con dos de las trece operaciones actuales. La consulta no determina si se rechazan las demás. En la réplica local con esa restricción falló `profile.update` aun ampliando el CHECK. |

## Identidad y autorización

1. En `/login/admin`, se normaliza el username a minúsculas y se admite el mismo patrón de 3 a 40 caracteres que al crear la cuenta. El correo es opcional y nunca identifica la sesión. Las claves nuevas se validan antes de aplicar bcrypt de coste 12 con [límite de 72 bytes](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#bcrypt).
2. Tras comprobar la contraseña se abre una sesión provisional de diez minutos. La cookie `montesion_admin_session` contiene 32 bytes aleatorios codificados en hexadecimal y usa HttpOnly, SameSite Lax, ruta raíz y Secure en producción. La tabla solo conserva SHA-256 del token. Next.js comprueba los POST de Server Actions y el servidor administrativo exige además el Origin configurado.
3. La primera alta exige un código de 15 minutos de un solo uso entregado tras comprobar la identidad por separado. Solo se conserva su resumen. Registrar el dispositivo requiere además una firma de acceso para entrar. En cada acceso correcto se [rota el token al elevar privilegios](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html#renew-the-session-id-after-any-privilege-level-change) y la sesión dura ocho horas. Una cuenta con cambio pendiente solo puede cambiar su contraseña o salir. El cambio cierra todas sus sesiones.
4. `bio_tx.admin_credentials` referencia exclusivamente `admin_users.user_id`. `bio_tx.admin_security` controla altas y límites. `bio_tx.admin_flow` referencia la sesión y la credencial, y conserva como máximo una prueba pendiente. Se comprueban titularidad, verificación del usuario, RP ID, origen, firma, [contador WebAuthn](https://simplewebauthn.dev/docs/packages/server#regarding-counter), sesión, cuenta, caducidad y revocación. Se admite contador cero constante. El servidor no accede a huellas físicas.
5. El desafío de una operación enlaza tipo, identificador aleatorio, usuario, sesión, nonce, contenido y revisión del resumen. Caduca a los 90 segundos. Se admiten doce inicios por minuto y tres fallos bloquean las verificaciones durante un minuto. El consumo de la prueba, el contador y la escritura se coordinan en una transacción. En las fotos se comprueba el contenido antes de enviarlo a Storage. Un corte de red puede dejar un archivo huérfano.
6. En `/perfil` tiene prioridad la sesión administrativa. Una sesión provisional conduce al paso pendiente. Con la sesión habilitada se muestran nombre, username, correo opcional, fecha, verificación y dispositivos. Desde **Agregar dispositivo** se firma la autorización y se dispone de dos minutos para pulsar la huella y registrar otra clave. [Cambiar factores requiere volver a autenticarse](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html#changing-mfa-factors). Revocar una credencial conserva la fila y cierra las sesiones asociadas. Sin dispositivos se necesita otro código.
7. Los miembros conservan su perfil, confirmación de datos, inscripciones y cierre de sesión propios. Si ambas sesiones están abiertas, cerrar la administrativa no cierra la de miembro. El vínculo opcional aprobado por Administración General es informativo y no concede permisos, sesiones ni credenciales compartidas.
8. El propietario de Administración General gestiona altas y restablecimientos firmados. La contraseña temporal se deriva de una semilla aleatoria y un secreto de servidor. Solo se muestra al consumir la operación. Compartir contraseña y código de activación por canales independientes. Para recuperar un dispositivo perdido, verificar identidad y usar la revocación de dispositivos y sesiones antes de autorizar otro código. Si el único titular pierde todos sus factores, se requiere una intervención del propietario de la base con identidad comprobada. No hay recuperación automática por correo individual ni de soporte.

## Ensayo en una copia de Supabase

El siguiente paso requiere una copia aislada y restaurable de la base con sus funciones, restricciones y roles. El [generador de ensayo](../supabase/checks/ensayo.mjs) lee los siete archivos del repositorio y la consulta de conservación. Al ejecutar `node supabase/checks/ensayo.mjs` desde la raíz imprime la ruta de un SQL temporal. El generador no se conecta a Supabase.

Solo en la copia, ejecutar el archivo generado **completo** como propietario, incluido el [ROLLBACK final](https://www.postgresql.org/docs/current/sql-rollback.html). Hace cambios de esquema dentro de la transacción, toma bloqueos y puede afectar a secuencias. No usar en producción. Compara cuentas, áreas, permisos, transferencias, credenciales y políticas. Las seis filas deben indicar «sin cambios». La prueba de restricciones debe contar 13 tipos compatibles. Si el editor oculta los resultados al terminar, comprobar que no hubo errores y que `bio_tx` sigue ausente. Ante un error, revertir cualquier transacción abierta en esa conexión y revisar el primer fallo.

El ensayo usa una tabla temporal para comprobar la inserción y caducidad de desafíos. No prueba los cuerpos históricos, sus permisos efectivos ni sus disparadores en tiempo de ejecución. En la copia, revisar los controles originales de bloqueo, máximo de inicios, caducidad y cancelación. Si hay una exigencia más estricta, incorporarla a las operaciones nuevas antes del despliegue. Aplicar allí los siete archivos, probar un inicio real de prueba y las operaciones firmadas, y comparar de nuevo los resúmenes. Reservar producción hasta aprobar el resultado y el plan.

## Despliegue inicial en bases sin migrar

Si el editor solo muestra el último resultado, [compatibilidad.sql](../supabase/checks/compatibilidad.sql) reúne las señales principales en una tabla de solo lectura. Las filas 05 y 06 contrastan el CHECK de operaciones con la primera migración. Las filas 07 a 09 buscan indicios de una lista en `biometric_operation_start`. Las coincidencias de texto pueden incluir comentarios y omitir comprobaciones dinámicas. Si hay una lista, revisar en privado la condición y ensayar los tipos admitidos en una copia. El SQL de la primera migración amplía la restricción de la tabla y conserva el cuerpo de esa función. El acceso administrativo usa `admin_start_proof` por separado.

1. Guardar una copia recuperable con roles, esquema, funciones, políticas y datos. Ensayar la restauración en una instancia de pruebas. Confirmar que el árbol incluye también los archivos sin seguimiento. Evitar que sigan atendiendo solicitudes servidores de una versión anterior.
2. Ejecutar desde el SQL Editor como propietario [admin_preflight.sql](../supabase/checks/admin_preflight.sql) y [biometric_preflight.sql](../supabase/checks/biometric_preflight.sql). Ambos son de solo lectura. Revisar cada resultado por separado si el editor solo muestra el último. Guardar los seis resúmenes en privado para compararlos antes de generar códigos o aceptar accesos. No compartir las definiciones completas de funciones.
3. Confirmar la cuenta propietaria, las tres parejas originales, la ausencia de colisiones de username y de token, los tipos y valores por defecto de las columnas, las FK, y el CHECK anterior de operaciones. Revisar en particular las funciones `admin_login_throttle` (check, failure y success), `admin_gestionar_cuenta`, `admin_aceptar_transferencia`, `biometric_session_is_verified`, `biometric_operation_*`, el CHECK de `admin_audit_logs.accion` y las políticas de Storage. Verificar los permisos del propietario para Auth, funciones y bloqueos. Si existen `bio_tx`, RPC nuevas o columnas del borrador, detenerse y conciliar el historial. Estos archivos parten de la versión original sin el borrador instalado.
4. Configurar en el servidor las claves existentes de Supabase, `BIOMETRIC_RECOVERY_SECRET`, `ADMIN_SESSION_SECRET` de al menos 32 caracteres, `WEBAUTHN_RP_NAME`, `WEBAUTHN_RP_ID` con el dominio y `WEBAUTHN_ORIGIN` con el origen HTTPS exacto sin barra final. La configuración local HTTP solo sirve para localhost en desarrollo. La clave de servicio debe permanecer en el servidor. Excluir `bio_tx` de los esquemas expuestos por PostgREST.
5. Configurar `MONTE_SION_SUPPORT_EMAIL` antes de compilar para mostrar el contacto en soporte y recuperación. Si se omite, no se publica una dirección. Para avisos opcionales al buzón institucional configurar `MONTE_SION_SMTP_HOST`, `MONTE_SION_SMTP_USER`, `MONTE_SION_SMTP_PASSWORD` y `MONTE_SION_SMTP_PORT`. Se usa [SMTP cifrado](https://nodemailer.com/smtp) en 465 o STARTTLS obligatorio en 587. El proveedor debe permitir al buzón ser remitente. Los avisos se envían tras responder, sin secretos ni datos de formularios. Los errores se registran sin reintentos automáticos. Los correos personales son datos de contacto sin verificación de titularidad.
6. Preparar la aplicación con `npm ci`, `node node_modules/typescript/bin/tsc --noEmit --incremental false`, `npm run lint` y `npm run build`. En la copia de pruebas y luego en la ventana aprobada ejecutar por orden **solo** los siguientes archivos. Cada uno contiene su propia transacción.

| Orden | Archivo y efecto |
| --- | --- |
| 1 | [150000 · foundation](../supabase/migrations/20261224150000_biometric_foundation.sql) crea el esquema privado, el perfil de miembro y los vínculos opcionales. |
| 2 | [150100 · operations](../supabase/migrations/20261224150100_biometric_operations.sql) conserva el procesamiento de solicitudes de miembros. |
| 3 | [150150 · admin_sessions](../supabase/migrations/20261224150150_biometric_admin_sessions.sql) añade email nullable, las tres tablas privadas y las RPC de sesión. Crea un índice único de token solo si falta. |
| 4 | [150200 · admin](../supabase/migrations/20261224150200_biometric_admin.sql) autoriza por tipo de acción, propietario y destinatario. |
| 5 | [150250 · admin_proofs](../supabase/migrations/20261224150250_biometric_admin_proofs.sql) implementa pruebas de acceso y operaciones administrativas. |
| 6 | [150300 · protocol](../supabase/migrations/20261224150300_biometric_protocol.sql) crea `biometric_business_start` y el resto del protocolo de miembros. |
| 7 | [150400 · permissions](../supabase/migrations/20261224150400_biometric_permissions.sql) restringe accesos directos y verifica permisos efectivos. |

7. Repetir ambos controles de catálogo y comparar los seis resúmenes. Esperar todas las cuentas, hashes, estados, áreas, permisos, transferencias, credenciales históricas y políticas `monte_bio_*` intactos. Ningún vínculo se inicializa automáticamente. Las sesiones anteriores carecen de una prueba administrativa y requieren nuevo inicio de sesión. La aplicación no utiliza `biometric_session_id`.
8. Arrancar el artefacto probado con `npm run start` o el proveedor del proyecto. Comprobar el dominio desde un dispositivo real. Para iniciar el alta del propietario, el titular de la base debe comprobar primero quién es y ejecutar en privado en el SQL Editor la siguiente consulta, que **sí genera un código**. No incluirla en la migración ni en el diagnóstico. El código expira en 15 minutos. Una segunda emisión invalida la anterior.

```sql
select bio_tx.issue_admin_enrollment(b.username)
from public.admin_users b join public.admin_areas g on g.propietario_user_id=b.user_id
where g.codigo='general' and g.activo and b.activo and b.estado_cuenta='activo';
```

9. El propietario inicia en `/login/admin`, registra su dispositivo, firma y atiende el cambio de contraseña si aparece. Después puede autorizar a los demás en **Configuración → Usuarios → Dispositivos y vinculación opcional**. No enviar códigos a una cuenta de miembro por coincidencia de nombre. Probar con y sin correo, un intento denegado, una revocación, cierre y perfil de miembro. Validar recepción SMTP en pruebas antes de habilitar avisos en producción.
10. Si falta `pg_cron`, programar cada minuto como propietario `select bio_tx.admin_cleanup();` y `delete from bio_tx.attachments where expires_at <= clock_timestamp();`. Las pruebas vencidas siempre se rechazan incluso sin limpieza. Revisar también la retención del protocolo histórico de miembros.

**Recuperación ante fallo.** Si falla una transacción se revierte ese archivo. No continuar con otros ni reejecutar a ciegas los ya confirmados. Mantener cerradas las escrituras, identificar el último archivo confirmado y corregir hacia adelante o restaurar en una instancia separada la copia previa junto a la versión de aplicación compatible. Comparar los resúmenes antes de redirigir el tráfico. Si ya hubo escrituras legítimas, conciliarlas antes de conmutar. No borrar tablas, cuentas ni dispositivos para revertir.

## RPC, RLS y permisos

- Solo el servidor usa `admin_open_session`, `admin_session_state`, `admin_close_session`, `admin_review`, `admin_start_proof`, `admin_pending_proof`, `admin_discard_proof` y `admin_finish_proof`. El servidor verifica las firmas. Las funciones públicas de este protocolo tienen `SECURITY DEFINER`, referencias calificadas y [search_path controlado](https://www.postgresql.org/docs/current/sql-createfunction.html#SQL-CREATEFUNCTION-SECURITY). Las auxiliares privadas y la emisión manual de códigos no se exponen.
- La RPC histórica `biometric_profile(uuid,uuid)` se conserva, con EXECUTE retirado a los clientes. `biometric_member_profile` comprueba al miembro y su verificación. Se conservan `biometric_session_is_verified()` y las comprobaciones de Auth para los módulos de miembros. El servidor mantiene los flujos previos de escuela, campamento, rutas, velada y asistencia.
- `lib/biometric/operations.ts` usa `biometric_business_start` desde el servidor. Comprueba sesión, titular, revisión y tipo de operación. El límite de doce inicios en sesenta segundos se comparte entre las sesiones del miembro. Para `profile.confirm` y `course.enroll` delega en la función anterior y respeta cualquier rechazo. Para los once tipos nuevos crea el desafío de 90 segundos tras comprobar permisos y datos de nuevo. `attendance.confirm` se conserva como dato histórico. El consumo sigue siendo privado y la aplicación verifica WebAuthn antes de solicitarlo.
- Se habilita RLS en las tablas nuevas y se mantienen las políticas existentes. Las [políticas restrictivas de PostgreSQL](https://www.postgresql.org/docs/current/sql-createpolicy.html) se combinan mediante AND y necesitan una concesión permisiva aplicable. No se añaden concesiones abiertas. Las políticas nuevas de Storage restringen INSERT, UPDATE y DELETE de archivos de campamento y avatares. Los grants sobre tablas, columnas y funciones se comprueban por separado. Probar en la copia todos los consumidores de las tablas incluidas en el archivo de permisos, incluidos los externos.
- El cliente privilegiado de `lib/supabase/admin.ts` permanece marcado como `server-only`. Dado que la [clave de servicio de Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security#bypassing-row-level-security) puede omitir RLS, los permisos se verifican en el servidor y de nuevo en la transacción. Se retira el acceso directo de servicio a `admin_sessions`.

## Archivos principales

| Área | Archivos |
| --- | --- |
| Acceso y correo | `lib/session.ts`, `lib/loginAdmin.ts`, `lib/admin-email.ts`, `lib/admin-notifications.ts`, `lib/usuariosAdmin.ts`, `lib/perfilAdmin.ts`, `package.json` y lockfile |
| WebAuthn | `lib/biometric/{admin-actions,admin-proofs,operation-binding,operation-types,operations,session}.ts` |
| Interfaz | `app/{login/admin,admin/configuracion,perfil,soporte}/page.tsx`, `components/{AdminShell,loginAdmin,gestionUsuarios,configuracionAdmin,perfilAdmin,personal-operations,fingerprint,admin-confirm-button,admin-device,biometric-confirm-button}.tsx` |
| Verificación | `tests/biometric/{run,admin,auth,browser}.mjs`, `tests/biometric/fixture.sql`, `supabase/checks/ensayo.mjs`, los controles y migraciones enlazados arriba. Se estabilizó la hidratación de `components/event/{event-countdown,route-selector}.tsx` para poder repetir la prueba pública. |

## Pruebas reproducibles

La prueba de integración usa PostgreSQL y PostgREST locales, bcrypt y firmas ES256 con SimpleWebAuthn. Se comparan los resúmenes de tres cuentas sintéticas antes y después del SQL. Chrome usa un autenticador virtual en Next.js. Supabase Auth, SMTP, Storage y las funciones históricas ausentes del repositorio usan dobles de prueba. No se envían correos ni se prueban claves reales. Se necesita verificar las definiciones reales en una copia de la instancia, las llaves físicas y la entrega de correo.

Usa un clúster **desechable** en `127.0.0.1` con permisos de crear bases y roles. En Windows incluye la carpeta de DLL de PostgreSQL en PATH. El ejecutor crea una base aleatoria, carga la estructura mínima de pruebas, aplica las migraciones, inicia PostgREST y descarta su propia base al finalizar. Los roles de prueba, si se crean, quedan en el clúster. Nunca uses la base de producción o un túnel hacia ella. Configura `PGUSER`, `PGPASSWORD`, `PGPORT` y `POSTGREST_BIN` en el entorno. Las dependencias auxiliares se pueden instalar fuera del repositorio.

```powershell
$deps = Join-Path $env:TEMP 'monte-sion-test-deps'
npm.cmd install --prefix $deps pg@8 playwright-core@1.57.0
$env:NODE_PATH = Join-Path $deps 'node_modules'
$env:PGHOST = '127.0.0.1'
$env:MONTE_SION_TEST_CLUSTER = 'disposable'
$env:MONTE_SION_CHROME = $null
node tests/biometric/run.mjs

# Con Chrome instalado y el servidor de desarrollo detenido
$env:MONTE_SION_CHROME = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
node tests/biometric/run.mjs
$env:MONTE_SION_CHROME = $null
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm.cmd run lint
npm.cmd run build
```

Los casos incluyen usuario inexistente, contraseña incorrecta, suspensión, bloqueo, cuenta desactivada, cambio obligatorio, registro, verificación, revocación, caducidad, rotación, repetición concurrente, autorización del propietario, perfil con y sin correo, recuperación de miembro, acciones de gestión y cierre. Ejecutar la prueba de Chrome en una copia aislada si ya hay un servidor de desarrollo en uso.
