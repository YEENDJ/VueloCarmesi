import Button, { type Href } from '@/components/ui/Button'
import HeroCollage from '@/components/layout/HeroCollage'
import type { FotoPortada } from '@/lib/fotos-portada'

interface HeroProps {
  /** Nombre completo de la finca: es como la buscan en Google. */
  nombre: string
  titulo: string
  subtitulo: string
  ctaTexto: string
  ctaHref: Href
  fotos: FotoPortada[]
}

export default function Hero({ nombre, titulo, subtitulo, ctaTexto, ctaHref, fotos }: HeroProps) {
  return (
    <section className="hero">
      <div className="contenido hero-rejilla">
        <div className="hero-texto">
          {/* El nombre va dentro del h1 para que cuente como título de la
              página. El espacio entre los dos no se ve, pero sin él un lector
              de pantalla o un buscador leería «CarmesíExperiencias». */}
          <h1 className="hero-titulo">
            <span className="hero-nombre">{nombre}</span>{' '}
            {/* Los saltos de línea del eslogan vienen en el texto: el lugar va
                en su propio renglón porque es lo que busca quien llega de Google. */}
            <span className="hero-eslogan">{titulo}</span>
          </h1>
          <p className="hero-subtitulo">{subtitulo}</p>
          {/* Más alto que el botón común (46px): es la acción de la página */}
          <Button
            href={ctaHref}
            style={{ padding: '0.75rem 1.9rem', borderRadius: '8px', fontSize: '1.125rem' }}
          >
            {ctaTexto}
          </Button>
        </div>
        <HeroCollage fotos={fotos} />
      </div>
    </section>
  )
}
