import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';

import { AppModule } from '../../src/app.module';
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
 * informado, substitui o relógio do sistema, para o teste fazer o tempo passar.
 */
export async function subirAplicacao(
  ajustes: Partial<Configuracao> = {},
  relogio?: Relogio,
): Promise<INestApplication<App>> {
  const configuracao = { ...lerConfiguracao(process.env), ...ajustes };
  const construtor = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACAO)
    .useValue(configuracao);
  if (relogio !== undefined) {
    construtor.overrideProvider(RELOGIO).useValue(relogio);
  }
  const modulo = await construtor.compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    logger: ['error'],
  });
  configurarAplicacao(app, configuracao);
  await app.init();
  return app;
}
