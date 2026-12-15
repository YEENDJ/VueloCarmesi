import { Body, Controller, Get, Patch, Query, UseGuards } from '@nestjs/common'
import { AdminGuard } from '../common/guards/admin.guard'
import { CambiaCatalogo, CatalogoPublico } from '../common/cache-catalogo'
import { SiteConfigService } from './site-config.service'
import { idiomaValido } from '../traduccion/campos'

@Controller('site-config')
export class SiteConfigController {
  constructor(private readonly service: SiteConfigService) {}

  @Get()
  @CatalogoPublico()
  getAll(@Query('idioma') idioma?: string) {
    return this.service.getAll(idiomaValido(idioma))
  }

  /** Todo, con las claves privadas. Es lo que lee el panel. */
  @Get('admin')
  @UseGuards(AdminGuard)
  getAdmin() {
    return this.service.getAll(undefined, true)
  }

  @Patch()
  @UseGuards(AdminGuard)
  @CambiaCatalogo()
  patch(@Body() data: Record<string, string>) {
    return this.service.patch(data)
  }
}
