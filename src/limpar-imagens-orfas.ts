import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { executarComandoLimparImagensOrfas } from './compartilhado/imagens/comando-limpar-imagens-orfas';
import { LimparImagensOrfas } from './compartilhado/imagens/limpar-imagens-orfas';

/** `npm run limpar-imagens-orfas [-- --executar]` (RNF17): sobe só o contexto Nest, sem HTTP. */
async function iniciar(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    return await executarComandoLimparImagensOrfas(
      process.argv.slice(2),
      app.get(LimparImagensOrfas),
      (texto) => console.log(texto),
    );
  } finally {
    await app.close();
  }
}

iniciar().then(
  (codigo) => process.exit(codigo),
  () => {
    console.error('Falha ao limpar imagens órfãs.');
    process.exit(1);
  },
);
