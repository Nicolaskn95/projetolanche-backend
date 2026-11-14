import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';

import { AppModule } from '../../src/app.module';
import {
  CONFIGURACAO,
  lerConfiguracao,
  type Configuracao,
} from '../../src/compartilhado/configuracao/configuracao';
import { configurarAplicacao } from '../../src/compartilhado/configurar-aplicacao';

/**
 * Sobe a aplicação inteira, como o main.ts, contra os serviços de teste do docker-compose.
 * `ajustes` troca partes da configuração (ex: um Redis inalcançável).
 */
export async function subirAplicacao(
  ajustes: Partial<Configuracao> = {},
): Promise<INestApplication<App>> {
  const configuracao = { ...lerConfiguracao(process.env), ...ajustes };
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONFIGURACAO)
    .useValue(configuracao)
    .compile();
  const app = modulo.createNestApplication<INestApplication<App>>({
    logger: ['error'],
  });
  configurarAplicacao(app, configuracao);
  await app.init();
  return app;
}
