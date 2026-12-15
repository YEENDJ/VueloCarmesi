import { getTranslations } from 'next-intl/server'
import { IDENTIDAD_LEGAL } from '@/lib/contacto'

/**
 * La línea «Responsable legal: …, NIT …» de las políticas. No pinta nada
 * mientras `IDENTIDAD_LEGAL` no tenga los datos del RUT.
 */
export default async function IdentidadLegal() {
  if (!IDENTIDAD_LEGAL) return null
  const t = await getTranslations('politicas')
  return <p>{t('identidad', IDENTIDAD_LEGAL)}</p>
}
