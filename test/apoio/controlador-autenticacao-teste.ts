import type { INestApplication, LoggerService } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../src/compartilhado/configuracao/configuracao';
import { configurarAplicacao } from '../../src/compartilhado/configurar-aplicacao';
import {
  CONTADOR_REQUISICOES,
  TEMPO_LIMITE_CONTADOR_MS,
} from '../../src/compartilhado/limite-requisicoes/contador-requisicoes.porta';
import { CadastrarLojista } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/entrar.caso-de-uso';
import { TrocarSenha } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/trocar-senha.caso-de-uso';
import { SessaoAtiva } from '../../src/modulos/autenticacao/aplicacao/sessao-ativa';
import { AutenticacaoCompartilhadaModule } from '../../src/compartilhado/autenticacao/autenticacao-compartilhada.module';
import { SESSAO_ATIVA } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';
import { ConfiguracaoModule } from '../../src/compartilhado/configuracao/configuracao.module';
import { TempoModule } from '../../src/compartilhado/tempo/tempo.module';
import { RELOGIO } from '../../src/compartilhado/tempo/relogio.porta';
import { RedefinirSenha } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { RenovarSessao } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/sair.caso-de-uso';
import { SolicitarRecuperacaoSenha } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/solicitar-recuperacao-senha.caso-de-uso';
import { AutenticacaoControlador } from '../../src/modulos/autenticacao/infraestrutura/entrada/autenticacao.controlador';
import type { autenticacaoEmMemoria } from './autenticacao-em-memoria';
import { ContadorRequisicoesMemoria } from './contador-requisicoes.memoria';

/** Sobe só a camada HTTP do módulo autenticacao, com os casos de uso ligados a adaptadores em memória. */
export async function subirControladorAutenticacao(
  mundo: ReturnType<typeof autenticacaoEmMemoria>,
  configuracao: Configuracao,
  logger: LoggerService,
): Promise<INestApplication<App>> {
  const modulo = await Test.createTestingModule({
    imports: [ConfiguracaoModule, TempoModule, AutenticacaoCompartilhadaModule],
    controllers: [AutenticacaoControlador],
    providers: [
      { provide: CadastrarLojista, useValue: mundo.cadastrarLojista },
      { provide: Entrar, useValue: mundo.entrar },
      { provide: RenovarSessao, useValue: mundo.renovarSessao },
      { provide: Sair, useValue: mundo.sair },
      {
        provide: SolicitarRecuperacaoSenha,
        useValue: mundo.solicitarRecuperacaoSenha,
      },
      { provide: RedefinirSenha, useValue: mundo.redefinirSenha },
      { provide: TrocarSenha, useValue: mundo.trocarSenha },
      {
        provide: SESSAO_ATIVA,
        useValue: new SessaoAtiva(mundo.sessoes, mundo.relogio),
      },
      {
        provide: CONTADOR_REQUISICOES,
        useValue: new ContadorRequisicoesMemoria(),
      },
      { provide: TEMPO_LIMITE_CONTADOR_MS, useValue: 1000 },
    ],
  })
    .overrideProvider(CONFIGURACAO)
    .useValue(configuracao)
    .overrideProvider(RELOGIO)
    .useValue(mundo.relogio)
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>({ logger });
  configurarAplicacao(app, configuracao);
  await app.init();
  return app;
}
