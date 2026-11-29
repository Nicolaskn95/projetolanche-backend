import { Logger, Module } from '@nestjs/common';

import {
  ASSINATURAS_PARA_ADMINISTRACAO,
  type AssinaturasParaAdministracao,
} from '../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import { AssinaturasModule } from '../assinaturas/assinaturas.module';
import {
  CONTAS_LOJISTA_PARA_ADMINISTRACAO,
  type ContasLojistaParaAdministracao,
} from '../autenticacao/aplicacao/portas/contas-lojista-para-administracao.porta';
import {
  LOJISTAS_DA_LOJA,
  type LojistasDaLojaConsulta,
} from '../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import { AutenticacaoModule } from '../autenticacao/autenticacao.module';
import {
  LOJAS_PARA_ADMINISTRACAO,
  type LojasParaAdministracao,
} from '../lojas/aplicacao/portas/lojas-para-administracao.porta';
import { LojasModule } from '../lojas/lojas.module';
import { CriarContaLojista } from './aplicacao/casos-de-uso/criar-conta-lojista.caso-de-uso';
import { ListarLojasAdmin } from './aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';
import { LojasAdminControlador } from './infraestrutura/entrada/lojas-admin.controlador';

/**
 * Lojas na visão do Super Admin (B49, B51, RF14, RF15). Sem coleção própria: lê pelas portas de
 * `lojas`, `autenticacao` e `assinaturas`.
 */
@Module({
  imports: [LojasModule, AutenticacaoModule, AssinaturasModule],
  controllers: [LojasAdminControlador],
  providers: [
    {
      provide: ListarLojasAdmin,
      inject: [
        LOJAS_PARA_ADMINISTRACAO,
        LOJISTAS_DA_LOJA,
        ASSINATURAS_PARA_ADMINISTRACAO,
      ],
      useFactory: (
        lojas: LojasParaAdministracao,
        lojistas: LojistasDaLojaConsulta,
        assinaturas: AssinaturasParaAdministracao,
      ) => new ListarLojasAdmin(lojas, lojistas, assinaturas),
    },
    {
      provide: CriarContaLojista,
      inject: [
        CONTAS_LOJISTA_PARA_ADMINISTRACAO,
        LOJAS_PARA_ADMINISTRACAO,
        LOJISTAS_DA_LOJA,
        ASSINATURAS_PARA_ADMINISTRACAO,
      ],
      useFactory: (
        contas: ContasLojistaParaAdministracao,
        lojas: LojasParaAdministracao,
        lojistas: LojistasDaLojaConsulta,
        assinaturas: AssinaturasParaAdministracao,
      ) =>
        new CriarContaLojista(
          contas,
          lojas,
          lojistas,
          assinaturas,
          new Logger('CriarContaLojista'),
        ),
    },
  ],
})
export class AdministracaoModule {}
