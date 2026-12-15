import { useTranslations } from 'next-intl'
import type { Producto } from '@/lib/types'
import Button from '@/components/ui/Button'
import ProductoCard from '@/components/shop/ProductoCard'

/**
 * La vitrina de la tienda en la portada.
 *
 * Va después de las experiencias, que son la tarea principal, y lejos de los
 * sellos: la marca está registrada para servicios turísticos, y ponerlos junto
 * a los productos daría a entender un registro que no tienen.
 *
 * Sin productos disponibles no se pinta: un título sobre una rejilla vacía solo
 * cuenta que algo falló.
 */
export default function ProductosPortada({ productos }: { productos: Producto[] }) {
  const t = useTranslations('portada')
  if (productos.length === 0) return null

  return (
    <section style={{ backgroundColor: '#FFF6E4', paddingBlock: 'clamp(3rem, 8vw, 5rem)' }}>
      <div className="contenido">
        <h2 style={{ textAlign: 'center', fontSize: 'var(--fs-h2)', marginBottom: 'clamp(1.75rem, 5vw, 3rem)', color: 'var(--color-brown)' }}>
          {t('productos')}
        </h2>
        <div className="tienda-grid tienda-grid--portada" style={{ marginBottom: '2rem' }}>
          {productos.map(p => (
            <ProductoCard key={p.id} producto={p} mostrarBadgeDestacado={false} />
          ))}
        </div>
        <div style={{ textAlign: 'center' }}>
          <Button
            href="/tienda"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: '44px' }}
          >
            {t('verTienda')}
          </Button>
        </div>
      </div>
    </section>
  )
}
