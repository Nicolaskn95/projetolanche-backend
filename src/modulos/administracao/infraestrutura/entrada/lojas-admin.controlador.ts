import { Controller } from '@nestjs/common';

import {
  rotaListarLojasAdmin,
  type ListaLojasAdmin,
  type PaginaEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ListarLojasAdmin } from '../../aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';

/** Lista de lojas do Super Admin (RF14, RF15). O Super Admin não tem tenant: a rota exige o papel. */
@Controller()
export class LojasAdminControlador {
  constructor(private readonly listar: ListarLojasAdmin) {}

  @Rota(rotaListarLojasAdmin)
  listarLojas(
    @Entrada(rotaListarLojasAdmin, 'consulta') pagina: PaginaEntrada,
  ): Promise<ListaLojasAdmin> {
    return this.listar.executar(pagina);
  }
}
