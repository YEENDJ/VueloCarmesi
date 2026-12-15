import { getTranslations } from 'next-intl/server'
import { IDENTIDAD_LEGAL } from '@/lib/contacto'

/**
 * La línea «Responsable legal: …, NIT …» de las políticas.
 */
export default async function IdentidadLegal() {
  const t = await getTranslations('politicas')
  return <p>{t('identidad', IDENTIDAD_LEGAL)}</p>
}
