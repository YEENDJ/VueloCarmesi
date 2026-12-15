'use client'
import { Link } from '@/lib/i18n/navigation'
import { useTranslations } from 'next-intl'
import { ShoppingCart } from 'lucide-react'
import { useCart } from '@/lib/cart/store'

/** `replace`: ver el mismo parámetro en SelectorIdioma. */
export default function CartBadge({ replace = false }: { replace?: boolean }) {
  const tg = useTranslations('galeria')

  const { cartCount } = useCart()
  if (cartCount < 1) return null
  return (
    <Link
      href="/carrito"
      replace={replace}
      className="cart-badge"
      aria-label={tg('carrito', { n: cartCount })}
    >
      <ShoppingCart size={22} />
      <span className="cart-badge-n">
        {cartCount}
      </span>
    </Link>
  )
}
