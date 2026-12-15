'use client'
import { useCallback, useEffect, useRef, useState, type FocusEvent, type MouseEvent } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { CalendarCheck, Package } from 'lucide-react'
import { Link, usePathname } from '@/lib/i18n/navigation'
import CartBadge from '@/components/shop/CartBadge'
import SelectorIdioma from '@/components/layout/SelectorIdioma'
import { claveMensaje } from '@/components/layout/WhatsappFlotante'
import IconoWhatsapp from '@/components/ui/IconoWhatsapp'
import { whatsappCon } from '@/lib/contacto'

/**
 * Las pestañas, como par (clave de traducción, ruta interna).
 *
 * La ruta es siempre la española —la que coincide con las carpetas de
 * app/[locale]—; el Link de next-intl la reescribe al idioma activo, así que
 * '/tienda' sale como /tienda en español y como /en/shop en inglés sin que este
 * componente sepa nada de ese mapeo.
 */
// `as const` no es cosmetico: next-intl tipa las rutas como union literal de
// las declaradas en routing.ts, y sin el las cadenas se ensanchan a `string` y
// el Link deja de compilar. A cambio, una ruta mal escrita la caza el compilador
// en vez de aparecer como 404 en produccion.
const LINKS = [
  ['inicio', '/'],
  ['experiencias', '/experiencias'],
  // Grupos y Aviturismo NO van acá, por la misma razón: son puertas de entrada
  // de públicos que llegan buscando, no pestañas del sitio. Viven en el pie,
  // que es donde se enlazan desde todas las páginas, y a quien ya está dentro
  // lo recogen los avisos de /contacto, /experiencias y el formulario de
  // reserva —que es justo donde ese visitante se estaba perdiendo—.
  ['tienda', '/tienda'],
  ['nosotros', '/sobre-nosotros'],
  ['contacto', '/contacto'],
] as const

/**
 * Lo que busca quien ya compró o reservó. Van en el menú móvil, en segundo
 * nivel, y no en LINKS: en escritorio están en el pie.
 */
const GESTIONES = [
  ['miReserva', '/mi-reserva', CalendarCheck],
  ['miPedido', '/mi-pedido', Package],
] as const

/** Marca del paso de historial que agrega el menú al abrirse. */
const PASO_MENU = 'menuNavbar'

export default function Navbar() {
  const t = useTranslations('nav')
  const tw = useTranslations('whatsapp')
  const twf = useTranslations('whatsappFlotante')
  const botonMenu = useRef<HTMLButtonElement>(null)
  const [abierto, setAbierto] = useState(false)
  const pathname = usePathname()
  const [pathAnterior, setPathAnterior] = useState(pathname)

  // Al navegar el panel se cierra solo (ajuste de estado en render:
  // cubre también los botones atrás/adelante del navegador)
  if (pathAnterior !== pathname) {
    setPathAnterior(pathname)
    setAbierto(false)
  }

  // Abrir agrega un paso al historial para que «atrás» —el gesto de iPhone o el
  // botón de Android— cierre el menú en vez de sacar al visitante de la página.
  function abrir() {
    window.history.pushState({ [PASO_MENU]: true }, '')
    setAbierto(true)
  }

  // Cerrar sin navegar devuelve ese paso. Si se navega, los enlaces usan
  // `replace` y ocupan su lugar, así que no queda una página repetida.
  const cerrar = useCallback(() => {
    setAbierto(false)
    if (window.history.state?.[PASO_MENU]) window.history.back()
  }, [])

  useEffect(() => {
    if (!abierto) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      cerrar()
      // Sin esto el foco se queda en un enlace que ya no se ve.
      botonMenu.current?.focus()
    }
    const onPopState = () => setAbierto(false)
    // Girar la tablet puede pasar a la barra de escritorio, que no tiene panel.
    // En sincronía con el 899px de globals.css.
    const escritorio = window.matchMedia('(min-width: 900px)')
    const onAncho = () => { if (escritorio.matches) cerrar() }
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('popstate', onPopState)
    escritorio.addEventListener('change', onAncho)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('popstate', onPopState)
      escritorio.removeEventListener('change', onAncho)
    }
  }, [abierto, cerrar])

  // Si el foco sale del navbar con Tab, el menú se cierra: si no, quedaría
  // tapando justo lo que se acaba de enfocar.
  function alPerderFoco(e: FocusEvent<HTMLElement>) {
    const destino = e.relatedTarget as Node | null
    if (abierto && destino && !e.currentTarget.contains(destino)) cerrar()
  }

  // Cubre el enlace a la página actual, donde la ruta no cambia y el panel se
  // quedaba abierto. Con Ctrl o ⌘ se abre otra pestaña y aquí no cambia nada.
  function alElegir(e: MouseEvent) {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) setAbierto(false)
  }

  // Una pestaña queda activa si estamos en su ruta o en cualquier página que
  // cuelgue de ella (/experiencias/kayak enciende «Experiencias»). Inicio es la
  // excepción: sólo en la raíz, si no estaría siempre encendida.
  //
  // `usePathname` de next-intl devuelve la ruta interna, así que esta
  // comparación sigue hecha contra las rutas españolas y funciona igual en
  // inglés sin tener que duplicar la lista.
  const esActiva = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)

  return (
    <>
    <nav className="navbar" aria-label={t('principal')} onBlur={alPerderFoco}>
      {/* .contenido alinea el logo y los enlaces con el resto de la página;
          la franja crimson de .navbar sigue llegando a los bordes. */}
      <div className="navbar-inner contenido">
      <Link
        href="/"
        replace={abierto}
        onClick={alElegir}
        className="navbar-logo"
        aria-label={t('irAlInicio')}
      >
        <Image
          src="/images/marca/logo-crema.png"
          alt="Vuelo Carmesí"
          width={220}
          height={35}
          // El ancho real lo fija .navbar-logo, que baja a 42vw en pantallas
          // angostas; sizes se lo dice al optimizador para que no sirva de mas.
          sizes="(max-width: 523px) 42vw, 220px"
          priority
        />
      </Link>

      {/* Navegación de escritorio */}
      <ul className="navbar-links">
        {LINKS.map(([clave, href]) => (
          <li key={href}>
            <Link
              href={href}
              className={`navbar-link${esActiva(href) ? ' activo' : ''}`}
              aria-current={esActiva(href) ? 'page' : undefined}
            >
              {t(clave)}
            </Link>
          </li>
        ))}
        <li><SelectorIdioma /></li>
        <li><CartBadge /></li>
      </ul>

      {/* Navegación móvil */}
      {/* El idioma va en la barra y no dentro del panel: así sigue a mano,
          junto a la hamburguesa, esté el menú abierto o cerrado. */}
      <div className="navbar-mobile-actions">
        <CartBadge replace={abierto} />
        <SelectorIdioma replace={abierto} />
        <button
          ref={botonMenu}
          type="button"
          className="navbar-toggle"
          aria-expanded={abierto}
          aria-controls="navbar-panel"
          aria-label={abierto ? t('cerrarMenu') : t('abrirMenu')}
          onClick={abierto ? cerrar : abrir}
        >
          {/* Tres barras y no dos iconos: así la hamburguesa se transforma en X
              en lugar de saltar de un dibujo al otro. */}
          <span className="navbar-barras" aria-hidden="true">
            <span /><span /><span />
          </span>
        </button>
      </div>

      </div>

      <div id="navbar-panel" className={`navbar-panel${abierto ? ' open' : ''}`}>
        <div className="navbar-panel-inner contenido">
          <ul className="navbar-filas">
            {LINKS.map(([clave, href]) => (
              <li key={href}>
                <Link
                  href={href}
                  replace
                  onClick={alElegir}
                  className="navbar-fila"
                  aria-current={esActiva(href) ? 'page' : undefined}
                >
                  {t(clave)}
                </Link>
              </li>
            ))}
          </ul>
          <div className="navbar-apoyo">
            <ul className="navbar-gestiones">
              {GESTIONES.map(([clave, href, Icono]) => (
                <li key={href}>
                  <Link
                    href={href}
                    replace
                    // Los abre poca gente: precargarlos en cada menú abierto
                    // sería una petición al servidor casi siempre perdida.
                    prefetch={false}
                    onClick={alElegir}
                    className="navbar-gestion"
                    aria-current={esActiva(href) ? 'page' : undefined}
                  >
                    <Icono size={20} aria-hidden="true" />
                    <span>{t(clave)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {/* El velo tapa el botón flotante de WhatsApp mientras el menú está
                abierto, así que el contacto se ofrece aquí. */}
            <a
              href={whatsappCon(tw(claveMensaje(pathname)))}
              target="_blank"
              rel="noopener noreferrer"
              className="navbar-whatsapp"
            >
              <IconoWhatsapp size={22} />
              <span>{twf('aria')}</span>
            </a>
          </div>
        </div>
      </div>
    </nav>
    {/* Fuera del nav para que no tiña la barra. Es un atajo para el dedo; con
        teclado se cierra con Escape o con el botón. */}
    <div
      className={`navbar-velo${abierto ? ' open' : ''}`}
      onClick={cerrar}
      aria-hidden="true"
    />
    </>
  )
}
