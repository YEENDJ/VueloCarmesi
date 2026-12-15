'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/lib/i18n/navigation'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

interface Paso {
  /** Clave dentro de `nosotros.proceso`: título, texto y alt salen del catálogo. */
  clave: string
  imagen: string
  /* Las medidas reales del archivo: reservan la proporción antes de cargar. */
  ancho: number
  alto: number
  /** Qué parte conservar en el pequeño recorte: la franja abierta es 4:5 y
   *  las fotos van de 3:4 a 8:9. Una foto nueva debería ser vertical. */
  foco: string
}

const PROCESO: Paso[] = [
  { clave: 'recoleccion', imagen: '/images/experiencias/paso-1.jpg', ancho: 1035, alto: 1280, foco: '50% 60%' },
  { clave: 'despepitado', imagen: '/images/cacao/despepitado-visitantes.jpg', ancho: 1500, alto: 2000, foco: '50% 30%' },
  { clave: 'fermentacion', imagen: '/images/cacao/fermentacion-visitantes.jpg', ancho: 960, alto: 1082, foco: '65% 50%' },
  { clave: 'secado', imagen: '/images/experiencias/paso-3.jpg', ancho: 1043, alto: 1280, foco: '50% 35%' },
  { clave: 'tostion', imagen: '/images/experiencias/paso-4.jpg', ancho: 1026, alto: 1280, foco: '50% 100%' },
  { clave: 'descascarillado', imagen: '/images/cacao/descascarillado.jpg', ancho: 1200, alto: 1599, foco: '50% 60%' },
  { clave: 'molienda', imagen: '/images/cacao/molienda-molino.jpg', ancho: 960, alto: 1280, foco: '50% 50%' },
]

const numero = (i: number) => String(i + 1).padStart(2, '0')

/** Siete franjas de foto; una abierta a la vez. Los siete nombres se ven
 *  siempre, y el texto de cada paso está en el HTML aunque esté cerrado. */
export default function ProcesoLinea() {
  const t = useTranslations('nosotros.proceso')

  const [abierto, setAbierto] = useState(0)
  const listaRef = useRef<HTMLOListElement>(null)
  // Solo se mueve el foco cuando la persona abrió un paso, no al montar
  const porAccion = useRef(false)

  /* La entrada se arma desde aquí y no en el HTML: sin JavaScript, o si la
     sección ya está a la vista, las franjas simplemente se ven. */
  useEffect(() => {
    const lista = listaRef.current
    if (!lista || lista.getBoundingClientRect().top < window.innerHeight) return
    lista.dataset.entrada = 'espera'
    const observador = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        lista.dataset.entrada = 'vista'
        observador.disconnect()
      },
      { threshold: 0.15 },
    )
    observador.observe(lista)
    return () => observador.disconnect()
  }, [])

  useEffect(() => {
    if (!porAccion.current) return
    porAccion.current = false
    const franja = listaRef.current?.children[abierto] as HTMLElement | undefined
    if (!franja) return
    franja.querySelector<HTMLButtonElement>('.proceso-sigue')?.focus({ preventScroll: true })

    /* En columna, al cerrarse una franja de más arriba la recién abierta sube
       y puede quedar bajo la navbar: terminada la transición se trae a la vista. */
    const espera = window.setTimeout(() => {
      if (window.matchMedia('(min-width: 760px)').matches) return
      if (franja.getBoundingClientRect().top >= 80) return
      const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      franja.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' })
    }, 680)
    return () => window.clearTimeout(espera)
  }, [abierto])

  const abrir = (i: number) => {
    if (i === abierto) return
    porAccion.current = true
    setAbierto(i)
  }

  return (
    <>
      <ol className="proceso-franjas" ref={listaRef}>
        {PROCESO.map((p, i) => {
          const activa = i === abierto
          const siguiente = PROCESO[i + 1]
          return (
            <li
              key={p.clave}
              className="proceso-franja"
              data-abierta={activa || undefined}
              style={{ '--orden': i } as CSSProperties}
            >
              {/* Se sirve el JPEG de `public/` tal cual, sin pasar por el
                  optimizador del despliegue: recomprimido se notaba. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="proceso-foto"
                src={p.imagen}
                alt={t(`${p.clave}.alt`)}
                width={p.ancho}
                height={p.alto}
                loading="lazy"
                style={{ objectPosition: p.foco }}
              />
              <h3 className="proceso-encabezado">
                <button
                  type="button"
                  className="proceso-abrir"
                  aria-expanded={activa}
                  aria-controls={`proceso-${p.clave}`}
                  tabIndex={activa ? -1 : undefined}
                  onClick={() => abrir(i)}
                >
                  <span className="proceso-numero">{numero(i)}</span>
                  <span className="proceso-nombre">{t(`${p.clave}.titulo`)}</span>
                </button>
              </h3>
              <div className="proceso-detalle" id={`proceso-${p.clave}`}>
                {/* Repite el encabezado en grande; el lector ya lo leyó en el h3 */}
                <p className="proceso-titulo" aria-hidden="true">
                  <span>{numero(i)}</span> {t(`${p.clave}.titulo`)}
                </p>
                <p className="proceso-texto">{t(`${p.clave}.texto`)}</p>
                <button
                  type="button"
                  className="proceso-sigue"
                  onClick={() => abrir(siguiente ? i + 1 : 0)}
                >
                  <span className="proceso-sigue-texto">
                    {siguiente
                      ? t('sigue', { paso: t(`${siguiente.clave}.titulo`) })
                      : t('volver')}
                  </span>
                  {siguiente && <span className="proceso-flecha" aria-hidden="true">→</span>}
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      <div className="proceso-cierre">
        <p>{t('cierre')}</p>
        <Link href="/experiencias" className="proceso-cta">
          {t('cta')}
        </Link>
      </div>
    </>
  )
}
