# Monitoreo y caídas

## Una URL dice si todo funciona

`https://www.vuelocarmesi.com/api/estado` responde **200** si funcionan el front,
el backend y la base, y **503** si falla el backend o la base. Si ni siquiera
responde, el caído es el front. También da 503 si la base está vacía: ya pasó al
migrar a Supabase, y el sitio se veía sin catálogo sin dar ningún error.

Para saber cuál falló:

| Prueba | Qué revisa |
|---|---|
| `https://vuelocarmesi.onrender.com/salud` | Solo el backend |
| `https://vuelocarmesi.onrender.com/salud/base` | Backend, base y que haya experiencias |

## Activar los avisos (cron-job.org)

Se usa la cuenta que ya dispara los pagos. No sirve el temporizador de GitHub:
en diciembre de 2026 corría cada 16-29 horas.

**Primero publica el backend y el front**, o dará falsas alarmas.

1. cron-job.org → *Create cronjob*. Título `Estado del sitio`, URL
   `https://www.vuelocarmesi.com/api/estado`, cada **10 minutos**. Sin cabeceras.
2. En las notificaciones, activa el aviso cuando la ejecución **falle** y cuando
   **vuelva a funcionar**. Si deja elegir, avisa a partir de **2 fallas
   seguidas**: una sola puede ser un despliegue.
3. Activa también el aviso de **tarea desactivada**: cron-job.org apaga las que
   fallan muchas veces seguidas. Tras una caída larga, revisa que esta y la de
   pagos sigan encendidas.
4. Activa esos mismos avisos en la tarea de pagos.
5. Ejecútala una vez a mano: debe dar 200.

Cada 10 minutos mantiene despierto el backend en Render, que deja de tardar un
minuto en arrancar. Eso gasta unas 744 horas al mes de las 750 del plan gratis:
alcanza para **un solo** servicio. Si hay otro en la misma cuenta, súbelo a 30.

**Si se pasa a la reserva en Neon**, súbelo a 30 minutos: cada consulta la
despierta, y así se agotaron sus horas en octubre de 2026.

## Qué ve el cliente

| Qué falla | Qué pasa |
|---|---|
| Backend o base | La tienda y las experiencias siguen mostrando lo último que cargaron. No se puede comprar ni reservar |
| Lo mismo, sin copia guardada | «No pudimos cargar el catálogo», con botones de reintentar y WhatsApp |
| Una ficha sin copia | «No pudimos cargar esta página», con los mismos botones |
| Resend o Telegram | El aviso se reintenta durante unos 11 minutos. Un correo que no sale se avisa por Telegram; un Telegram que no sale queda en los logs de Render |

Los reintentos viven en memoria: si Render reinicia en esos minutos, se pierden.
El pedido, la reserva o el mensaje siempre quedan guardados en el panel.

**No publiques el front con el backend caído**: las fichas quedarían dando error
500 hasta publicar otra vez.
