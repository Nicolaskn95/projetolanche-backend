import { Controller } from '@nestjs/common';

import {
  rotaCriarContaLojista,
  rotaListarLojasAdmin,
  type ConteudoTokenAcesso,
  type CriarContaLojistaEntrada,
  type ListaLojasAdmin,
  type LojaAdmin,
  type PaginaEntrada,
} from '../../../../contratos';
import { SessaoAtual } from '../../../../compartilhado/autenticacao/sessao-atual';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { CriarContaLojista } from '../../aplicacao/casos-de-uso/criar-conta-lojista.caso-de-uso';
import { ListarLojasAdmin } from '../../aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';

/** Lista e criação de contas de lojistas do Super Admin (RF14, RF15). O Super Admin não tem tenant: a rota exige o papel. */
@Controller()
export class LojasAdminControlador {
  constructor(
    private readonly listar: ListarLojasAdmin,
    private readonly criarConta: CriarContaLojista,
  ) {}

  @Rota(rotaListarLojasAdmin)
  listarLojas(
    @Entrada(rotaListarLojasAdmin, 'consulta') pagina: PaginaEntrada,
  ): Promise<ListaLojasAdmin> {
    return this.listar.executar(pagina);
  }

  @Rota(rotaCriarContaLojista)
  criarContaLojista(
    @Entrada(rotaCriarContaLojista, 'corpo') entrada: CriarContaLojistaEntrada,
    @SessaoAtual() sessao: ConteudoTokenAcesso,
  ): Promise<LojaAdmin> {
    return this.criarConta.executar(entrada, sessao.sub);
  }
}
