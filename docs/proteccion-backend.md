# Protección del backend: límite por IP, captcha y Cloudflare

Qué frena un ataque hoy, qué hay que activar en los paneles y en qué orden.
Los pasos están ordenados para que el sitio pueda vender en todo momento:
**no cambies el orden**.

## Qué hace el código

| Protección | Dónde | Estado |
|---|---|---|
| Límite de envíos por IP real (5 por minuto, 20 por hora) | `back/src/common/limite-formularios.ts`, `ip-cliente.ts` | Activo al desplegar |
| Límite de consultas de pago (90 por minuto por IP; a Wompi, una cada 2 s por pago) | `pagos.controller.ts`, `pagos.service.ts` | Activo al desplegar |
| Espera máxima a Wompi (10 s) | `proveedor-wompi.ts` | Activo al desplegar |
| Máximo 10 unidades por producto y 2 pedidos sin pagar por cliente (correo o teléfono) | `create-pedido.dto.ts`, `pedidos.service.ts` | Activo al desplegar |
| Máximo 10 intentos de pago por pedido o reserva | `pagos/config.ts` | Activo al desplegar |
| Tope de correos: 20 mensajes de contacto y grupos cada 24 h; los demás, solo por Telegram | `notificaciones.service.ts` | Activo al desplegar |
| Catálogo en memoria 30 s; se vacía al guardar en el panel o al crear un pedido | `back/src/common/cache-catalogo.ts` | Activo al desplegar |
| Límite del catálogo (120 por minuto por IP) | `limite-formularios.ts`, `front/lib/api/clave-front.ts` | **Apagado** hasta la parte 3 |
| Captcha en pedidos, reservas, contacto y grupos | `back/src/common/captcha.ts`, `front/components/ui/Captcha.tsx` | **Apagado** hasta la parte 1 |
| Cloudflare delante del backend | Paneles de Render y Cloudflare | **Pendiente**, parte 2 |

La IP sale de `CF-Connecting-IP`, que en Render la escribe Cloudflare y el
cliente no puede falsificar. `X-Forwarded-For` sí se podía: el 2026-12-14, con
una IP inventada por petición, el límite de producción no frenaba nada. **Si el
backend sale de Render, hay que revisar `ip-cliente.ts`.**

### Comprobar el límite tras desplegar

Desde Git Bash. El cuerpo vacío se rechaza, así que no guarda ni envía nada:

```bash
for i in 1 2 3 4 5 6 7; do curl -s -o /dev/null -w "%{http_code} " \
  -H "X-Forwarded-For: 198.51.100.$i" -H 'Content-Type: application/json' \
  -d '{}' https://vuelocarmesi.onrender.com/contacto; done
```

Bien: `400 400 400 400 400 429 429`. Mal: siete veces `400`.

## Parte 1: activar el captcha (Turnstile, gratis)

1. Despliega este código, front y backend. El captcha sigue apagado.
2. Cloudflare → **Turnstile** → *Add widget*. Dominio `vuelocarmesi.com` (cubre
   `www`), modo **Managed**. Entrega una *Site Key* y una *Secret Key*.
3. **Vercel**: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = Site Key. Redespliega: va
   incrustada en el JavaScript y sin desplegar no existe.
4. Abre el checkout, una reserva, `/contacto` y `/grupos`. Todo debe verse igual; la casilla solo sale
   cuando Cloudflare duda.
5. **Render**: `TURNSTILE_SECRET_KEY` = Secret Key. Desde aquí se exige.
6. Haz un pedido y una reserva de prueba y cancélalos en el panel. Manda también
   un mensaje de contacto y una solicitud de grupo.

El paso 5 antes del 3 dejaría el sitio sin poder vender ni recibir mensajes. Para apagarlo, borra
`TURNSTILE_SECRET_KEY` en Render.

Si Cloudflare no responde o la clave está mal, el backend deja pasar el envío y
escribe `Captcha sin verificar` como ERROR: si aparece en los logs de Render, el
captcha no está protegiendo.

## Parte 2: Cloudflare delante del backend

Render ya filtra los ataques masivos de red. Pasar por nuestra propia cuenta
añade una regla de límite y un interruptor de emergencia que controlamos.

1. **Render** → el servicio → *Settings* → *Custom Domains* → agrega
   `api.vuelocarmesi.com`.
2. **Cloudflare** → DNS → `CNAME`, nombre `api`, destino
   `vuelocarmesi.onrender.com`, **DNS only (nube gris)**. No toques `www` ni la raíz.
3. Espera a que Render marque el dominio verificado y con certificado. Prueba
   `https://api.vuelocarmesi.com/salud`: debe dar `{"ok":true}`.
4. Cloudflare → SSL/TLS: el modo debe ser **Full**. Es de toda la zona; si no lo
   está, revisa antes qué otros registros tienen la nube naranja.
5. Pasa el registro `api` a **Proxied (nube naranja)** y repite la prueba.
6. **Comprueba que cuenta a cada cliente aparte.** Con dos Cloudflare en
   cadena, la documentación no aclara qué IP llega. Corre el comando de arriba
   contra `https://api.vuelocarmesi.com/contacto` hasta ver `429`, y enseguida
   otra vez **desde otra red** (datos del celular). La segunda red debe empezar
   en `400`. Si empieza en `429`, todos cuentan como uno: vuelve a la nube gris
   y no sigas.
7. Cloudflare → Security → WAF → *Rate limiting rules*. El plan gratis da una
   regla, por IP y de 10 segundos. Expresión, y **20 peticiones en 10 s → Block**:

   ```
   starts_with(http.request.uri.path, "/pedidos") or starts_with(http.request.uri.path, "/reservas") or starts_with(http.request.uri.path, "/contacto") or starts_with(http.request.uri.path, "/solicitudes-grupo") or starts_with(http.request.uri.path, "/pagos/estado")
   ```

   Deja fuera el catálogo, que lo pide el servidor de Vercel desde pocas IP, y
   `/pagos/webhook`, que es de Wompi. El panel también llega por Vercel a
   `/pedidos` y `/reservas`; 20 en 10 s le sobran.
8. **No actives *Bot Fight Mode* ni *Under Attack* de forma permanente**: ponen
   retos que Vercel, Wompi y el cron no pueden resolver.
9. Cambia las direcciones del backend:
   - **Vercel**: `NEXT_PUBLIC_API_URL=https://api.vuelocarmesi.com` y redespliega.
   - **Wompi**: URL de eventos `https://api.vuelocarmesi.com/pagos/webhook`, en
     sandbox y en producción.
10. Comprueba la tienda, el panel, un pago de sandbox y una pasada del cron.
11. Al cabo de unos días sin problemas, Render → *Custom Domains* → **Render
    Subdomain: Disabled**. Hasta entonces se puede esquivar Cloudflare entrando
    por `onrender.com`. Después, esa dirección responde 404: confirma antes que
    Wompi ya usa la nueva, o **se pierden los avisos de pago**.

**Volver atrás:** reactiva el subdominio de Render, pon `NEXT_PUBLIC_API_URL` y
la URL de Wompi como estaban y redespliega Vercel.

## Parte 3: activar el límite del catálogo

El servidor de Vercel pide el catálogo por todos los visitantes desde pocas IP.
Se identifica con una clave para que el límite no lo cuente como una persona.

1. Inventa una clave larga, por ejemplo con `openssl rand -hex 32`.
2. **Vercel**: `FRONT_API_KEY` = la clave. Redespliega y abre la tienda.
3. **Render**: `FRONT_API_KEY` = la misma clave. Desde aquí se limita.

El 3 antes del 2, o con claves distintas, limitaría al propio sitio y la tienda
podría salir vacía. Para apagarlo, bórrala en Render. Al hacer el paso 2 cada
lectura del catálogo se guarda de nuevo una vez en la caché de Vercel; después el
gasto es el de siempre.

### Si hay un ataque en curso

1. Cloudflare → Security → WAF → *Custom rules*: bloquea o reta por país o red
   de origen, sin incluir `/pagos/webhook`.
2. Si apartan stock en masa, confirma que el captcha está encendido.
3. Último recurso: suspender el servicio en Render. La tienda deja de vender,
   pero no se pierden datos. Concilia después con el panel de Wompi.
