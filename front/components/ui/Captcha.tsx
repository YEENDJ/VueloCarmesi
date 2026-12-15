'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useLocale } from 'next-intl'

/**
 * Captcha de los formularios públicos: Cloudflare Turnstile.
 *
 * Casi nadie lo ve: solo aparece una casilla cuando Cloudflare duda. Sin
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` no carga nada y el envío sale sin token; si
 * hace falta o no lo decide el backend (back/src/common/captcha.ts).
 *
 *     const captcha = useCaptcha('pedido')
 *     <Captcha {...captcha.props} />
 *     headers: { ...(await captcha.cabecera()) }
 */

const CLAVE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

/** Cuánto espera un envío a que el captcha resuelva, incluida la casilla si sale. */
const ESPERA_MS = 20_000

/** Ancho mínimo de la casilla normal; por debajo va la compacta, de 150px. */
const ANCHO_NORMAL = 300

interface Turnstile {
  render(caja: HTMLElement, opciones: Record<string, unknown>): string | undefined
  reset(id: string): void
  remove(id: string): void
}

/** El ancho que le queda a un hijo: `clientWidth` cuenta también el relleno. */
function anchoUtil(el: HTMLElement | null): number {
  if (!el) return 0
  const e = getComputedStyle(el)
  return el.clientWidth - parseFloat(e.paddingLeft) - parseFloat(e.paddingRight)
}

let carga: Promise<Turnstile> | null = null

function cargar(): Promise<Turnstile> {
  carga ??= new Promise<Turnstile>((resolver, fallar) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    script.onload = () => {
      const api = (window as unknown as { turnstile?: Turnstile }).turnstile
      if (api) resolver(api)
      else fallar(new Error('Turnstile no quedó disponible'))
    }
    script.onerror = () => fallar(new Error('Turnstile no cargó'))
    document.head.appendChild(script)
  }).catch(err => {
    // Un bloqueador o una red caída: la próxima visita al formulario reintenta.
    carga = null
    throw err
  })
  return carga
}

export function useCaptcha(accion: string) {
  const idioma = useLocale()
  const caja = useRef<HTMLDivElement>(null)
  const api = useRef<Turnstile | null>(null)
  const widget = useRef<string | undefined>(undefined)
  const token = useRef<string | null>(null)
  const usado = useRef(false)
  const fallido = useRef(false)
  const alResolver = useRef<((token: string | null) => void) | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!CLAVE) return
    let vivo = true
    const terminar = (valor: string | null) => {
      token.current = valor
      fallido.current = valor === null
      alResolver.current?.(valor)
      alResolver.current = null
    }
    cargar().then(turnstile => {
      if (!vivo || !caja.current) return
      api.current = turnstile
      widget.current = turnstile.render(caja.current, {
        sitekey: CLAVE,
        action: accion,
        language: idioma,
        theme: 'light',
        size: anchoUtil(caja.current.parentElement) >= ANCHO_NORMAL ? 'flexible' : 'compact',
        appearance: 'interaction-only',
        callback: (valor: string) => terminar(valor),
        'expired-callback': () => { token.current = null },
        // `true` = ya lo atendimos: sin eso Turnstile lo lanza a la consola.
        'error-callback': () => { terminar(null); return true },
        'before-interactive-callback': () => setVisible(true),
        'after-interactive-callback': () => setVisible(false),
      })
    }).catch(() => { if (vivo) terminar(null) })
    return () => {
      vivo = false
      if (widget.current) api.current?.remove(widget.current)
      widget.current = undefined
      token.current = null
      usado.current = false
      fallido.current = false
    }
  }, [accion, idioma])

  /** El token para un envío. Cada uno sirve una vez: el segundo envío pide otro. */
  const pedirToken = useCallback(async (): Promise<string | null> => {
    if (!CLAVE) return null
    if ((usado.current || fallido.current) && !token.current && widget.current) {
      fallido.current = false
      api.current?.reset(widget.current)
    }
    let valor = token.current
    if (!valor && !fallido.current) {
      valor = await new Promise<string | null>(resolver => {
        const reloj = setTimeout(() => { alResolver.current = null; resolver(null) }, ESPERA_MS)
        alResolver.current = v => { clearTimeout(reloj); resolver(v) }
      })
    }
    token.current = null
    usado.current = true
    return valor
  }, [])

  /**
   * Va en una cabecera y no en el cuerpo: un backend que todavía no conoce el
   * captcha rechazaría el campo de más y nadie podría comprar.
   */
  const cabecera = useCallback(async (): Promise<Record<string, string>> => {
    const valor = await pedirToken()
    return valor ? { 'x-captcha': valor } : {}
  }, [pedirToken])

  return { cabecera, props: { caja, visible } }
}

export default function Captcha({ caja, visible }: { caja: RefObject<HTMLDivElement | null>; visible: boolean }) {
  if (!CLAVE) return null
  // Fuera del flujo mientras no pide nada: si no, la caja vacía sumaría el
  // `gap` del formulario como un hueco sin explicación.
  return <div ref={caja} style={visible ? { width: '100%', minWidth: 0 } : { position: 'absolute' }} />
}
