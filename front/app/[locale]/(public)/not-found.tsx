import { useTranslations } from 'next-intl'
import AvisoPagina, { ACCION_AVISO } from '@/components/ui/AvisoPagina'
import Button from '@/components/ui/Button'

/**
 * Una ficha que no existe, en el idioma del visitante y con el menú a mano. Las
 * rutas que no casan con ninguna página siguen yendo a `app/not-found.tsx`.
 */
export default function FichaNoEncontrada() {
  const t = useTranslations('noEncontrado')
  return (
    <AvisoPagina titulo={t('titulo')} texto={t('texto')}>
      <Button href="/" style={ACCION_AVISO}>{t('volver')}</Button>
    </AvisoPagina>
  )
}
