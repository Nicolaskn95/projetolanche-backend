import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { ReaplicarExclusoes } from './modulos/pedidos/aplicacao/casos-de-uso/reaplicar-exclusoes.caso-de-uso';
import { executarComandoReaplicarExclusoes } from './modulos/pedidos/infraestrutura/entrada/comando-reaplicar-exclusoes';

/**
 * `npm run reaplicar-exclusoes -- <arquivo>` (RNF09, G5): roda no banco restaurado
 * (`MONGODB_URL`), antes de a API voltar a usá-lo. Sobe só o contexto Nest, sem HTTP.
 */
async function iniciar(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    return await executarComandoReaplicarExclusoes(
      process.argv.slice(2),
      (caminho) => readFile(caminho, 'utf8'),
      app.get(ReaplicarExclusoes),
      (texto) => console.log(texto),
    );
  } finally {
    await app.close();
  }
}

iniciar().then(
  (codigo) => process.exit(codigo),
  () => {
    console.error('Falha ao reaplicar as exclusões.');
    process.exit(1);
  },
);
