'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { whatsappCon } from '@/lib/contacto'
import AvisoPagina, { ACCION_AVISO } from './AvisoPagina'
import Button from './Button'

/**
 * Algo no cargó por una falla nuestra: se puede reintentar o escribir por
 * WhatsApp, que es por donde se vende si el sitio está caído.
 *
 * Sin `onReintentar` vuelve a pedir la página al servidor.
 */
export default function AvisoFalla({ catalogo = false, onReintentar }: {
  /** El catálogo no cargó, pero el resto de la página sí. */
  catalogo?: boolean
  onReintentar?: () => void
}) {
  const t = useTranslations('falla')
  const tw = useTranslations('whatsapp')
  const router = useRouter()
  const [cargando, iniciar] = useTransition()

  return (
    <AvisoPagina
      titulo={t(catalogo ? 'catalogoTitulo' : 'titulo')}
      texto={t('texto')}
      nivel={catalogo ? 'h2' : 'h1'}
    >
      <Button
        style={ACCION_AVISO}
        disabled={cargando}
        onClick={() => iniciar(() => (onReintentar ?? router.refresh)())}
      >
        {t(cargando ? 'cargando' : 'reintentar')}
      </Button>
      <a
        href={whatsappCon(tw('general'))}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          ...ACCION_AVISO,
          padding: '0.5rem 1.5rem',
          borderRadius: 4,
          border: '2px solid var(--color-crimson)',
          color: 'var(--color-crimson)',
          fontWeight: 700,
          textDecoration: 'none',
        }}
      >
        {t('whatsapp')}
      </a>
    </AvisoPagina>
  )
}
