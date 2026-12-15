import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { TELEFONO_REGEX } from '../../reservas/dto/create-reserva.dto'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

/**
 * Tope por producto. Un pedido más grande es venta al por mayor y va por
 * WhatsApp. Bajo a propósito: cada pedido aparta stock sin haber pagado. Gemelo
 * de `MAX_POR_PRODUCTO` en front/lib/cart/store.ts: si cambias uno, cambia el otro.
 */
export const MAX_CANTIDAD_POR_PRODUCTO = 10

/** Tope de líneas. El catálogo entero cabe de sobra. */
export const MAX_ITEMS_PEDIDO = 50

export class ItemPedidoDto {
  @IsString()
  @IsNotEmpty()
  productoId: string

  // Entero y al menos 1. Con el antiguo @IsNumber() pasaban -100 y 0.5: una
  // cantidad negativa esquivaba el control de stock, dejaba el total negativo
  // y al «descontar» le SUMABA unidades al inventario.
  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad mínima es 1' })
  @Max(MAX_CANTIDAD_POR_PRODUCTO, {
    message: `La cantidad máxima por producto es ${MAX_CANTIDAD_POR_PRODUCTO}`,
  })
  cantidad: number
}

export class CreatePedidoDto {
  @Transform(trim)
  @IsString()
  @Length(2, 100, { message: 'El nombre debe tener entre 2 y 100 caracteres' })
  nombre: string

  @Transform(trim)
  @IsEmail({}, { message: 'El email no es válido' })
  @MaxLength(255, { message: 'El email no puede superar 255 caracteres' })
  email: string

  @Transform(trim)
  @Matches(TELEFONO_REGEX, { message: 'El teléfono debe tener entre 7 y 15 dígitos' })
  telefono: string

  @Transform(trim)
  @IsString()
  @Length(5, 200, { message: 'La dirección debe tener entre 5 y 200 caracteres' })
  direccion: string

  @Transform(trim)
  @IsString()
  @Length(2, 100, { message: 'La ciudad debe tener entre 2 y 100 caracteres' })
  ciudad: string

  // El checkout ya no lo pide. Sigue aceptándose para no rechazar los pedidos
  // de un front viejo mientras Vercel y Render se ponen al día.
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20, { message: 'El código postal no puede tener más de 20 caracteres' })
  codigoPostal?: string

  @IsArray()
  @ArrayMinSize(1, { message: 'El pedido no tiene productos' })
  @ArrayMaxSize(MAX_ITEMS_PEDIDO, {
    message: `El pedido no puede tener más de ${MAX_ITEMS_PEDIDO} productos`,
  })
  @ValidateNested({ each: true })
  @Type(() => ItemPedidoDto)
  items: ItemPedidoDto[]

  // Honeypot anti-bots: los humanos nunca llenan este campo. Mismo patrón que
  // `create-reserva.dto.ts`.
  @IsOptional()
  @IsString()
  website?: string
}
