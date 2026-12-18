/**
 * Las cuatro fotos de la primera sección de la portada.
 *
 * Cada una trae la foto con la que se publicó y se puede cambiar desde el panel
 * (Configuración → Fotos de la portada). La del panel gana; si está vacía, se
 * ve la de aquí. El rótulo («El cacao», «Las aves»…) es fijo y vive en
 * `portada.collage` de messages/*.json: el panel cambia la foto, no el tema.
 */
export const FOTOS_PORTADA = [
  { clave: 'cacao', rotulo: 'El cacao', imagen: '/images/cacao/mazorca-abierta.jpg', foco: '46% 45%' },
  { clave: 'aves', rotulo: 'Las aves', imagen: '/images/aves/carpintero.jpg', foco: '58% 50%' },
  { clave: 'proceso', rotulo: 'El proceso', imagen: '/images/cacao/molienda-molino.jpg', foco: '50% 30%' },
  { clave: 'chocolate', rotulo: 'El chocolate', imagen: '/images/experiencias/paso-5.jpg', foco: '50% 60%' },
] as const

export type ClaveFoto = (typeof FOTOS_PORTADA)[number]['clave']

/** Las claves de SiteConfig. La de la descripción se traduce en el backend:
 *  está en CLAVES_TRADUCIBLES de site-config.service.ts. */
export const claveImagen = (clave: ClaveFoto) => `portada_foto_${clave}`
export const claveDescripcion = (clave: ClaveFoto) => `portada_foto_${clave}_alt`

export interface FotoPortada {
  clave: ClaveFoto
  imagen: string
  foco: string
  /** Solo con foto del panel: la descripción del catálogo habla de otra foto.
   *  Vacía si nadie la escribió. */
  descripcion?: string
}

export function fotosDePortada(config: Record<string, string>): FotoPortada[] {
  return FOTOS_PORTADA.map(({ clave, imagen, foco }) => {
    const propia = config[claveImagen(clave)]?.trim()
    if (!propia) return { clave, imagen, foco }
    // El recorte ya lo decidió quien la subió: se muestra desde el centro.
    return {
      clave,
      imagen: propia,
      foco: '50% 50%',
      descripcion: config[claveDescripcion(clave)]?.trim() ?? '',
    }
  })
}
