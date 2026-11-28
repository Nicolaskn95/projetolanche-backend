import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { CriarPrimeiroSuperAdmin } from './modulos/autenticacao/aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { executarComandoCriarSuperAdmin } from './modulos/autenticacao/infraestrutura/entrada/comando-criar-super-admin';

/** `npm run criar-super-admin` (RF14): sobe só o contexto Nest, sem HTTP. */
async function iniciar(): Promise<number> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    return await executarComandoCriarSuperAdmin(
      process.env,
      app.get(CriarPrimeiroSuperAdmin),
      (texto) => console.log(texto),
    );
  } finally {
    await app.close();
  }
}

iniciar().then(
  (codigo) => process.exit(codigo),
  () => {
    console.error('Falha ao criar o Super Admin.');
    process.exit(1);
  },
);
