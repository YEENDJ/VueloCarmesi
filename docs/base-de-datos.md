# Base de datos: producción, reserva y respaldos

## Cómo está armado

| Pieza | Dónde | Para qué |
|---|---|---|
| **Producción** | Supabase (plan free), región `us-west-2` (Oregon, igual que Render) | La base que usa el sitio. `DATABASE_URL` de Render y de `back/.env` |
| **Reserva** | Neon (plan free) | Copia idéntica de producción, refrescada **cada 6 horas**. Nadie la usa: está lista para reemplazar a producción si cae |
| **Respaldos** | Backblaze B2, bucket privado | Una copia cifrada cada 6 horas, **30 días** de historia |

Las dos copias cubren problemas distintos:

| Problema | Se resuelve con | Tiempo | Se pierde |
|---|---|---|---|
| Supabase cae o pausa el proyecto | **Reserva** (Neon) | ~5 min | hasta 6 h de datos |
| Alguien borró o dañó datos | **Respaldo** (B2) | ~15 min | lo posterior al respaldo elegido |

La reserva solo guarda **la última** copia: un borrado que nadie note antes del
siguiente refresco pasa a la reserva también. Para eso está la historia de B2.

Todo lo hace el workflow [`respaldo-bd.yml`](../.github/workflows/respaldo-bd.yml)
con los scripts de [`scripts/bd/`](../scripts/bd/):

| Script | Hace |
|---|---|
| `respaldar.sh URL archivo.sql` | Copia el esquema `public` de una base |
| `restaurar.sh URL archivo.sql` | **Borra** `public` del destino y carga la copia, en una sola transacción |
| `verificar.sh URL archivo.sql` | Comprueba que cada tabla del destino tenga las mismas filas que la copia |
| `simulacro.sh archivo.sql.gpg` | Descifra un respaldo, lo restaura en un Postgres desechable y dice cuánto tardó |

### Quién lo lanza y quién avisa

| Pieza | Hace |
|---|---|
| **cron-job.org** | Disparador principal: cada 6 h llama a la API de GitHub y lanza el workflow |
| [`respaldo-bd-programado.yml`](../.github/workflows/respaldo-bd-programado.yml) | Repuesto: el temporizador de GitHub, por si falla el anterior |
| **Healthchecks.io** | Avisa si un respaldo falla **o si pasan más de 7 h sin ninguno** |

**Nada de esto pasa por Vercel**, a propósito: el disparador llama a GitHub y no
a una ruta del sitio. Así un respaldo no gasta escrituras ISR ni funciones, y
sigue corriendo aunque el sitio esté caído.

El temporizador de GitHub no es puntual y descarta ejecuciones sin marcar
error. Con el mismo horario de «cada 6 h», lo medido fue:

| Periodo | Tiempo entre copias |
|---|---|
| 24 de octubre – 1 de noviembre de 2026 | 4 a 12 h |
| Noviembre | 4 a 16 h, normalmente 10 a 13 |
| Diciembre, hasta el 15 | 11 a 29 h |

### Por qué se eligió así (octubre 2026)

- **Neon free** cobra el cómputo por horas: 100 CU-h al mes y, al agotarlas, la
  base **se suspende hasta el mes siguiente**. El cron de pagos (cada 15 min) la
  mantenía despierta ~8 h al día y se agotó. Como reserva casi no gasta: solo
  despierta unos minutos cada 6 h.
- **Supabase free** no cuenta horas: está siempre encendida. A cambio **no trae
  respaldos** (por eso B2) y **pausa el proyecto tras 7 días sin conexiones**. Lo
  evitan dos fuentes independientes: el cron de pagos (cada 15 min, vía Vercel y
  Render) y este workflow (cada 6 h, directo desde GitHub).
- En repos públicos, GitHub **desactiva los workflows programados tras 60 días
  sin commits**. Por eso el temporizador está en un archivo aparte: si GitHub lo
  desactiva, solo se pierde el repuesto. Se vuelve a habilitar en *Actions*.

---

## Puesta en marcha (una sola vez)

### 1. Supabase

1. Crear el proyecto **cerca de Render, que está en Oregon (US West)**: elegir
   región específica *West US (Oregon)* o, si no aparece, *West US (North
   California)*. Si solo ofrece regiones generales, *Americas*. Cada consulta
   del backend viaja hasta la base: una región lejana suma ese viaje a todas.
   (Neon está en `us-east-1`, al otro lado del país.)
2. Guardar la contraseña de la base en el gestor de contraseñas.
3. **Desactivar la Data API**: *Integrations → Data API → Overview → Enable
   Data API: off*. En la pestaña *Settings* debe decir «Data API is disabled».
   Si queda encendida, las tablas que crea Prisma (sin RLS) quedan expuestas
   por la API REST de Supabase a quien tenga la *anon key*.

   Como segundo seguro, quitar los permisos que Supabase da por defecto a los
   roles públicos (*SQL Editor*; hecho en producción el 2026-12-15). No afecta
   al backend, que entra como `postgres`, y cubre también las tablas que Prisma
   cree después. En un proyecto nuevo hay que repetirlo: los respaldos no
   llevan permisos.
   ```sql
   REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
   REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON TABLES FROM anon, authenticated;
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON SEQUENCES FROM anon, authenticated;
   ```
4. *Connect → Connection string → **Session pooler***. Copiar esa URL, con la
   contraseña puesta. **No usar la conexión directa**: es solo IPv6 y ni Render
   ni GitHub Actions salen por IPv6.

### 2. Backblaze B2

(Se eligió B2 y no Cloudflare R2 porque R2 pide tarjeta de crédito aun en el
plan gratis. B2 da 10 GB sin tarjeta; los respaldos ocupan ~10 MB.)

1. *Buckets → Create a Bucket* → `vuelocarmesi-respaldos` (si el nombre está
   tomado, con un sufijo). **Private**, Object Lock **Disable**.
2. En el bucket: *Lifecycle Settings → Use custom lifecycle rules*: prefijo
   vacío, *Days till hide* **30**, *Days till delete* **1**.
3. Anotar el **Endpoint** que muestra el bucket (`s3.<región>.backblazeb2.com`).
4. *Application Keys → Add a New Application Key*: acceso **solo a ese bucket**,
   tipo **Write Only**. Anotar el *keyID* y la *applicationKey* (solo se
   muestra una vez). Con ella no se pueden **leer** los respaldos, pero ojo: el
   tipo *Write Only* de Backblaze incluye `deleteFiles`, así que quien la tenga
   **sí puede borrarlos**. Para descargarlos se entra a la web de Backblaze con
   la cuenta.
5. `B2_BUCKET` en GitHub tiene que ser exactamente el nombre del bucket. El
   23-oct-2026 quedó otro valor y la subida terminaba sin error pero el
   archivo no aparecía; desde entonces el workflow compara el nombre y falla
   si no coincide.

### 3. Clave de cifrado

Generar una clave larga:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Guardarla en el **gestor de contraseñas, fuera de GitHub**. GitHub no deja leer
un secret después de guardarlo: sin una copia aparte, los respaldos no se pueden
abrir nunca.

### 4. GitHub

*Settings → Secrets and variables → Actions*.

**Secrets:**

| Nombre | Valor |
|---|---|
| `PROD_DATABASE_URL` | URL del *Session pooler* de Supabase |
| `RESERVA_DATABASE_URL` | URL **directa** de Neon: la de `back/.env` sin `-pooler` en el host. La restauración va en una sola transacción larga y es más segura sin el pooler de por medio |
| `RESPALDO_CLAVE` | La clave del paso 3 |
| `B2_ENDPOINT` | El endpoint del bucket, p. ej. `https://s3.us-west-004.backblazeb2.com` |
| `B2_BUCKET` | El nombre del bucket |
| `B2_KEY_ID` | El *keyID* de la llave |
| `B2_APPLICATION_KEY` | La *applicationKey* |
| `LATIDO_URL` | La *ping URL* de Healthchecks (paso 5) |

**Variables** (pestaña *Variables*): se crean **el día de la migración**, en el
último paso, no antes.

| Nombre | Valor |
|---|---|
| `RESPALDO_ACTIVO` | `true` |
| `RESERVA_ACTIVA` | `true` |

### 5. Healthchecks.io (la alerta)

Va antes que el disparador, para que la primera ejecución ya quede vigilada.

1. Crear una cuenta en [healthchecks.io](https://healthchecks.io) (plan gratis).
2. *Add Check*: nombre `Respaldo Vuelo Carmesí`, *Simple*, **Period 6 hours**,
   **Grace Time 1 hour**.
3. *Integrations*: dejar el correo y, si se quiere, agregar Telegram.
4. Copiar la *ping URL* (`https://hc-ping.com/…`), **sin barra al final**, en el
   secret `LATIDO_URL` de GitHub. Quien la tenga puede fingir que un respaldo
   salió bien: no va en el repo, que es público.

Apagar `RESPALDO_ACTIVO` también hace saltar la alerta a las 7 h. Es a
propósito: recuerda volver a encenderlo.

### 6. cron-job.org (el disparador)

1. **Token de GitHub:** *Settings (de la cuenta) → Developer settings →
   Personal access tokens → Fine-grained tokens → Generate new token*.
   - *Repository access*: **Only select repositories** → `VueloCarmesi`
   - *Permissions → Repository permissions*: **Actions: Read and write**, y
     nada más

   Con ese permiso se pueden lanzar, cancelar y desactivar workflows, pero no
   leer los secrets ni cambiar el código. Anotar cuándo vence: ese día dejan de
   salir los respaldos puntuales y llega la alerta.
2. **cron-job.org → Create cronjob:**

   | Campo | Valor |
   |---|---|
   | URL | `https://api.github.com/repos/YEENDJ/VueloCarmesi/actions/workflows/respaldo-bd.yml/dispatches` |
   | Horario | a las 0:05, 6:05, 12:05 y 18:05 |
   | Método | `POST` |
   | Cabecera `Authorization` | `Bearer <el token>` |
   | Cabecera `Accept` | `application/vnd.github+json` |
   | Cabecera `X-GitHub-Api-Version` | `2022-11-28` |
   | Cabecera `Content-Type` | `application/json` |
   | Cuerpo | `{"ref":"main"}` |

   Activar también el aviso por fallo del propio cron-job.org.
3. Probarlo con *Test run*: tiene que responder **204**. Con 401 o 403 el token
   está mal copiado o le falta el permiso; con 404, no alcanza este repositorio.
4. Comprobar que:
   - [ ] en *Actions* aparece una ejecución nueva y termina en verde
   - [ ] el resumen de la ejecución dice *«Simulacro correcto en … s»*
   - [ ] Healthchecks marca el check como *up*

---

## Día de la migración (Neon → Supabase)

**Hecha el 23 de octubre de 2026.** Queda como referencia y para volver de
Neon a Supabase después de una emergencia (sección A).

A una hora de poco tráfico. Unos 30 minutos.

Los pasos 2 a 4 necesitan Postgres 17 y bash. Si no están instalados, con
Docker sirve el mismo contenedor de la prueba:

```bash
docker run --rm -it -v "$PWD":/repo -w /repo postgres:17 bash
```

1. **cron-job.org:** pausar el cron de pagos. Sin él no entra ningún vencimiento
   a mitad de la copia.
2. Copiar Neon:
   ```bash
   bash scripts/bd/respaldar.sh "$NEON_URL" migracion.sql
   ```
3. Cargar en Supabase y verificar:
   ```bash
   bash scripts/bd/restaurar.sh "$SUPABASE_URL" migracion.sql
   bash scripts/bd/verificar.sh "$SUPABASE_URL" migracion.sql
   ```
   `verificar` tiene que terminar en *«Verificado: 15 tablas…»* (o las que haya).
4. Comprobar que Prisma ve todas las migraciones aplicadas:
   ```bash
   cd back && DATABASE_URL="$SUPABASE_URL" npx prisma migrate status
   ```
   Tiene que decir *Database schema is up to date*.
5. **Render:** cambiar `DATABASE_URL` a la de Supabase → se redespliega solo.
   Esperar a que el deploy quede *Live*.

   **Borrar el valor entero antes de pegar.** La URL de Supabase termina en
   `/postgres` y la de Neon en `/neondb?sslmode=require&channel_binding=require`:
   el 23-oct-2026 quedó pegado `…/postgressslmode=require&channel_binding=require`,
   Postgres lo tomó como nombre de base y, al desplegar, Prisma **creó una base
   nueva vacía** con ese nombre. El sitio respondió 200 con listas vacías, sin
   ningún error. Si tras el cambio no aparecen experiencias ni productos, mirar
   eso primero.
6. Comprobar en el sitio:
   - [ ] `/experiencias` y `/tienda` cargan
   - [ ] El panel entra y guarda un cambio
   - [ ] El formulario de contacto llega a Telegram
7. **cron-job.org:** reactivar el cron. Que la siguiente ejecución salga bien.
8. **`back/.env` local:** cambiar `DATABASE_URL` a la de Supabase.
9. **GitHub:** crear las variables `RESPALDO_ACTIVO=true` y `RESERVA_ACTIVA=true`.
   *Actions → Respaldo de la base → Run workflow* y comprobar que:
   - [ ] todos los pasos salen en verde
   - [ ] el archivo aparece en el bucket de B2
10. Borrar `migracion.sql` del equipo: tiene datos de clientes sin cifrar.

Después, en el código: política de privacidad (es/en) y README dicen «Neon»;
pasan a decir Supabase.

### Volver atrás

Si algo falla antes del paso 9, Neon sigue intacta: en Render, devolver
`DATABASE_URL` a la de Neon. Lo que se haya escrito en Supabase mientras tanto
no pasa solo a Neon.

---

## Emergencias

### A. Supabase cayó o pausó el proyecto → pasar a la reserva

1. **Primero, GitHub:** variable `RESERVA_ACTIVA` → `false`. **Si no se apaga, el
   próximo respaldo pisa la reserva**, que ahora es producción, con la copia
   vieja de Supabase en cuanto Supabase vuelva.
2. **Render:** `DATABASE_URL` → la URL de Neon. Esperar el deploy.
3. Comprobar lo mismo que en el paso 6 de la migración.

Se pierden los pedidos y reservas posteriores a la última copia (hasta 6 h si
los respaldos van al día; la hora exacta está en *Actions*). Wompi los
tiene: revisar en su panel los pagos posteriores al último respaldo.

Mientras Neon sea producción vuelve a gastar cómputo como antes (las 100 CU-h).
Sirve para días, no para meses.

**Si solo se pausó:** se reactiva desde el panel de Supabase en unos minutos.
Muchas veces es más rápido que cambiar a la reserva.

**Volver a Supabase:** copiar Neon → Supabase con los pasos 1 a 7 de la
migración y luego volver a poner `RESERVA_ACTIVA=true`.

### B. Se borraron o dañaron datos → recuperar de B2

1. **GitHub:** `RESPALDO_ACTIVO` → `false`, para que no siga respaldando el
   daño y empujando los respaldos buenos hacia los 30 días.
2. Descargar de B2 el archivo anterior al problema (web de Backblaze →
   bucket → *Browse Files* → archivo → *Download*). Se llaman `vuelocarmesi-AAAA-MM-DD-HHMM`,
   en hora UTC (Colombia + 5 h).
3. Descifrar:
   ```bash
   gpg --decrypt vuelocarmesi-AAAA-MM-DD-HHMM.sql.gpg > recuperado.sql
   ```
   Pide la clave del gestor de contraseñas.
4. **Si solo faltan unos registros:** no restaurar entero. Buscar en
   `recuperado.sql` lo que falta y volver a crearlo.
5. **Si hay que restaurar entero** (se pierde todo lo posterior al respaldo):
   pausar en cron-job.org el cron de pagos y luego
   ```bash
   bash scripts/bd/restaurar.sh "$SUPABASE_URL" recuperado.sql
   bash scripts/bd/verificar.sh "$SUPABASE_URL" recuperado.sql
   ```
   Reactivar el cron.
6. Volver a poner `RESPALDO_ACTIVO=true` y borrar `recuperado.sql`.

### Probar que los respaldos sirven

Un respaldo que nunca se restauró no es un respaldo.

**Automático, en cada respaldo:** el workflow descifra la copia que acaba de
subir, la restaura en un Postgres desechable y deja el tiempo en el resumen de
la ejecución. Si falla, Healthchecks avisa.

**A mano, una vez al trimestre:** lo anterior no prueba que se pueda entrar a
Backblaze ni que la clave del gestor de contraseñas sea la correcta. Con Docker
abierto y **cronómetro en mano desde antes de entrar a Backblaze**:

1. Descargar el último respaldo de B2 (Emergencias, B, paso 2).
2. ```bash
   bash scripts/bd/simulacro.sh vuelocarmesi-AAAA-MM-DD-HHMM.sql.gpg
   ```
   Pide la clave. No toca producción ni la reserva, y no deja la copia
   descifrada en el disco.
3. Anotar el resultado:

| Fecha | Respaldo probado | Total, con la descarga | Solo el script |
|---|---|---|---|
| _pendiente_ | | | |
