import { Module } from '@nestjs/common';

import {
  ASSINATURAS_PARA_ADMINISTRACAO,
  type AssinaturasParaAdministracao,
} from '../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import { AssinaturasModule } from '../assinaturas/assinaturas.module';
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
import { ListarLojasAdmin } from './aplicacao/casos-de-uso/listar-lojas-admin.caso-de-uso';
import { LojasAdminControlador } from './infraestrutura/entrada/lojas-admin.controlador';

/**
 * Lojas na visão do Super Admin (B49, RF14, RF15). Sem coleção própria: lê pelas portas de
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
  ],
})
export class AdministracaoModule {}
