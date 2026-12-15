import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards } from '@nestjs/common'
import { AdminGuard } from '../common/guards/admin.guard'
import { CambiaCatalogo, CatalogoPublico } from '../common/cache-catalogo'
import { ProductosService } from './productos.service'
import { CreateProductoDto } from './dto/create-producto.dto'
import { UpdateProductoDto } from './dto/update-producto.dto'
import { idiomaValido } from '../traduccion/campos'

@Controller('productos')
export class ProductosController {
  constructor(private readonly service: ProductosService) {}

  // Las lecturas son la tienda pública. Crear, editar y borrar es del panel.
  @CatalogoPublico() @Get()             findAll(@Query('idioma') idioma?: string)                                   { return this.service.findAll(idiomaValido(idioma)) }
  @CatalogoPublico() @Get('slug/:slug') findBySlug(@Param('slug') slug: string, @Query('idioma') idioma?: string)   { return this.service.findBySlug(slug, idiomaValido(idioma)) }
  @CatalogoPublico() @Get(':id')        findOne(@Param('id') id: string)                                            { return this.service.findById(id) }
  @UseGuards(AdminGuard) @Get(':id/bloqueo-borrado') bloqueoBorrado(@Param('id') id: string)                { return this.service.bloqueoBorrado(id) }
  @UseGuards(AdminGuard) @CambiaCatalogo() @Post()            create(@Body() dto: CreateProductoDto)                                      { return this.service.create(dto) }
  @UseGuards(AdminGuard) @CambiaCatalogo() @Patch(':id')      update(@Param('id') id: string, @Body() dto: UpdateProductoDto)             { return this.service.update(id, dto) }
  @UseGuards(AdminGuard) @CambiaCatalogo() @Delete(':id')     remove(@Param('id') id: string)                                             { return this.service.remove(id) }
}
