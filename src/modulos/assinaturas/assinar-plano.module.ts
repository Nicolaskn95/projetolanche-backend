import { Logger, Module } from '@nestjs/common';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { RELOGIO, type Relogio } from '../../compartilhado/tempo/relogio.porta';
import { CAMINHO_RETORNO_ASSINATURA } from '../../contratos';
import {
  LOJISTAS_DA_LOJA,
  type LojistasDaLojaConsulta,
} from '../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import { AutenticacaoModule } from '../autenticacao/autenticacao.module';
import {
  SITUACAO_LOJA,
  type ConsultaSituacaoLoja,
} from '../lojas/aplicacao/portas/situacao-loja.porta';
import { LojasModule } from '../lojas/lojas.module';
import { AssinaturasModule } from './assinaturas.module';
import { IniciarAssinatura } from './aplicacao/casos-de-uso/iniciar-assinatura.caso-de-uso';
import {
  COBRANCA_ASSINATURA,
  type CobrancaAssinatura,
} from './aplicacao/portas/cobranca-assinatura.porta';
import {
  EMAIL_LOJISTA,
  type EmailLojista,
} from './aplicacao/portas/email-lojista.porta';
import {
  REPOSITORIO_ASSINATURAS,
  type RepositorioAssinaturas,
} from './aplicacao/portas/repositorio-assinaturas.porta';
import {
  REPOSITORIO_PLANOS,
  type RepositorioPlanos,
} from './aplicacao/portas/repositorio-planos.porta';
import { IniciarAssinaturaControlador } from './infraestrutura/entrada/iniciar-assinatura.controlador';
import { EmailLojistaPorLojistasDaLoja } from './infraestrutura/saida/email-lojista.lojistas-da-loja';

/**
 * `rotaIniciarAssinatura` (B47, RF32). Separado de AssinaturasModule porque o pagador é o lojista e
 * o e-mail dele está no módulo autenticacao, que já importa AssinaturasModule (cadastro): assim não
 * há ciclo nem `forwardRef` (ARQUITETURA-BACKEND.md, seção 2.10).
 */
@Module({
  imports: [AssinaturasModule, AutenticacaoModule, LojasModule],
  controllers: [IniciarAssinaturaControlador],
  providers: [
    {
      provide: EMAIL_LOJISTA,
      inject: [LOJISTAS_DA_LOJA],
      useFactory: (lojistas: LojistasDaLojaConsulta) =>
        new EmailLojistaPorLojistasDaLoja(lojistas),
    },
    {
      provide: IniciarAssinatura,
      inject: [
        REPOSITORIO_PLANOS,
        SITUACAO_LOJA,
        REPOSITORIO_ASSINATURAS,
        EMAIL_LOJISTA,
        COBRANCA_ASSINATURA,
        RELOGIO,
        CONFIGURACAO,
      ],
      useFactory: (
        planos: RepositorioPlanos,
        lojas: ConsultaSituacaoLoja,
        assinaturas: RepositorioAssinaturas,
        emails: EmailLojista,
        cobranca: CobrancaAssinatura,
        relogio: Relogio,
        configuracao: Configuracao,
      ) =>
        new IniciarAssinatura(
          planos,
          lojas,
          assinaturas,
          emails,
          cobranca,
          relogio,
          new Logger('IniciarAssinatura'),
          configuracao.urlFrontend + CAMINHO_RETORNO_ASSINATURA,
        ),
    },
  ],
})
export class AssinarPlanoModule {}
