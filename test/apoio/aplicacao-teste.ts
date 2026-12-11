import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';

import { AppModule } from '../../src/app.module';
import { SESSAO_ATIVA } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';
import { SessaoAtiva } from '../../src/modulos/autenticacao/aplicacao/sessao-ativa';
import {
  REPOSITORIO_SESSOES,
  type RepositorioSessoes,
} from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import { comSessaoFixaDeTeste } from './sessao-ativa-de-teste';
import {
  CONFIGURACAO,
  lerConfiguracao,
  type Configuracao,
} from '../../src/compartilhado/configuracao/configuracao';
import { configurarAplicacao } from '../../src/compartilhado/configurar-aplicacao';
import {
  RELOGIO,
  type Relogio,
} from '../../src/compartilhado/tempo/relogio.porta';

/**
 * Sobe a aplicação inteira, como o main.ts, contra os serviços de teste do docker-compose.
 * `ajustes` troca partes da configuração (ex: um Redis inalcançável); `relogio`, quando
 * informado, substitui o relógio do sistema, para o teste fazer o tempo passar; `substituicoes`
 * troca outros provedores (ex: um adaptador com tempo limite curto).
 */
export async function subirAplicacao(
  ajustes: Partial<Configuracao> = {},
  relogio?: Relogio,
  substituicoes: readonly (readonly [symbol, unknown])[] = [],
): Promise<INestApplication<App>> {
  // Os serviços de CEP reserva nunca chegam à rede real nos testes: a porta 9 recusa a conexão.
  const configuracao = {
    ...lerConfiguracao(process.env),
    brasilapiUrl: 'http://127.0.0.1:9/brasilapi',
    opencepUrl: 'http://127.0.0.1:9/opencep',
    ...ajustes,
  };
  const construtor = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACAO)
    .useValue(configuracao)
    .overrideProvider(SESSAO_ATIVA)
    .useFactory({
      inject: [REPOSITORIO_SESSOES, RELOGIO],
      factory: (sessoes: RepositorioSessoes, relogioApp: Relogio) =>
        comSessaoFixaDeTeste(new SessaoAtiva(sessoes, relogioApp)),
    });
  if (relogio !== undefined) {
    construtor.overrideProvider(RELOGIO).useValue(relogio);
  }
  for (const [token, valor] of substituicoes) {
    construtor.overrideProvider(token).useValue(valor);
  }
  const modulo = await construtor.compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    logger: ['error'],
    rawBody: true,
  });
  configurarAplicacao(app, configuracao);
  await app.init();
  return app;
}
