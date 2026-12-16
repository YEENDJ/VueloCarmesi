'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

/** Lo que cada foto queda abierta antes de pasar a la siguiente. */
const ESPERA_MS = 3500

const FOTOS = [
  { clave: 'cacao', imagen: '/images/cacao/mazorca-abierta.jpg', ancho: 1080, alto: 1201, foco: '46% 45%' },
  { clave: 'aves', imagen: '/images/aves/carpintero.jpg', ancho: 1152, alto: 864, foco: '58% 50%' },
  { clave: 'proceso', imagen: '/images/cacao/molienda-molino.jpg', ancho: 960, alto: 1280, foco: '50% 30%' },
  { clave: 'chocolate', imagen: '/images/experiencias/paso-5.jpg', ancho: 1040, alto: 1280, foco: '50% 60%' },
] as const

/** Cuatro franjas de foto, una abierta a la vez, con el movimiento de
 *  ProcesoLinea. Circulan solas y se detienen con el puntero encima, que abre
 *  la foto que señala; en pantallas táctiles se abren al tocarlas. */
export default function HeroCollage() {
  const t = useTranslations('portada.collage')

  const [abierta, setAbierta] = useState(0)
  // Puntero encima o foco de teclado dentro: la persona está mirando una foto
  const [retenida, setRetenida] = useState(false)
  const [pausada, setPausada] = useState(false)
  const [aLaVista, setALaVista] = useState(true)
  const listaRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const lista = listaRef.current
    if (!lista) return
    const observador = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting))
    observador.observe(lista)
    return () => observador.disconnect()
  }, [])

  // Depende de `abierta` para que tocar una foto le dé su tiempo completo
  useEffect(() => {
    if (retenida || pausada || !aLaVista) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const reloj = window.setTimeout(() => setAbierta((abierta + 1) % FOTOS.length), ESPERA_MS)
    return () => window.clearTimeout(reloj)
  }, [abierta, retenida, pausada, aLaVista])

  return (
    <div className="hero-collage">
      <ul
        className="hero-franjas"
        ref={listaRef}
        onPointerLeave={() => setRetenida(false)}
        onFocus={e => {
          if (e.target.matches(':focus-visible')) setRetenida(true)
        }}
        onBlur={() => setRetenida(false)}
      >
        {FOTOS.map((f, i) => (
          <li key={f.clave} className="hero-franja" data-abierta={i === abierta || undefined}>
            {/* El JPEG de `public/` tal cual, como en ProcesoLinea: recomprimido
                se notaba. La primera es la que se ve al entrar. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="hero-foto"
              src={f.imagen}
              alt={t(`${f.clave}.alt`)}
              width={f.ancho}
              height={f.alto}
              fetchPriority={i === 0 ? 'high' : 'low'}
              decoding="async"
              style={{ objectPosition: f.foco }}
            />
            <button
              type="button"
              className="hero-abrir"
              aria-expanded={i === abierta}
              onPointerEnter={e => {
                if (e.pointerType !== 'mouse') return
                setRetenida(true)
                setAbierta(i)
              }}
              onClick={() => setAbierta(i)}
            >
              <span>{t(`${f.clave}.titulo`)}</span>
            </button>
          </li>
        ))}
      </ul>
      {/* Un movimiento que no termina solo necesita cómo detenerlo sin ratón
          (WCAG 2.2.2): el puntero encima no sirve en un celular. */}
      <button type="button" className="hero-pausa" onClick={() => setPausada(p => !p)}>
        {pausada ? t('reanudar') : t('pausar')}
      </button>
    </div>
  )
}
