import { Controller } from '@nestjs/common';

import {
  rotaAlterarBloqueioLoja,
  rotaCriarContaLojista,
  rotaListarLojasAdmin,
  type AlterarBloqueioLojaEntrada,
  type ConteudoTokenAcesso,
  type CriarContaLojistaEntrada,
  type ListaLojasAdmin,
  type LojaAdmin,
  type PaginaEntrada,
  type ParametrosLojaAdmin,
} from '../../../../contratos';
import { tenantIdDe } from '../../../../compartilhado/tenant/tenant-id';
import { SessaoAtual } from '../../../../compartilhado/autenticacao/sessao-atual';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { AlterarBloqueioLoja } from '../../aplicacao/casos-de-uso/alterar-bloqueio-loja.caso-de-uso';
import { CriarContaLojista } from '../../aplicacao/casos-de-uso/criar-conta-lojista.caso-de-uso';
import { ListarLojasAdmin } from '../../aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';

/** Lista, criação e bloqueio de contas de lojistas do Super Admin (RF14, RF15). O Super Admin não tem tenant: a rota exige o papel. */
@Controller()
export class LojasAdminControlador {
  constructor(
    private readonly listar: ListarLojasAdmin,
    private readonly criarConta: CriarContaLojista,
    private readonly alterarBloqueio: AlterarBloqueioLoja,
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

  @Rota(rotaAlterarBloqueioLoja)
  alterarBloqueioDaLoja(
    @Entrada(rotaAlterarBloqueioLoja, 'parametros')
    { lojaId }: ParametrosLojaAdmin,
    @Entrada(rotaAlterarBloqueioLoja, 'corpo')
    { bloqueada }: AlterarBloqueioLojaEntrada,
    @SessaoAtual() sessao: ConteudoTokenAcesso,
  ): Promise<LojaAdmin> {
    return this.alterarBloqueio.executar(
      tenantIdDe(lojaId),
      bloqueada,
      sessao.sub,
    );
  }
}
