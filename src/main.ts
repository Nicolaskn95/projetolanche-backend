import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import {
  CONFIGURACAO,
  type Configuracao,
} from './compartilhado/configuracao/configuracao';
import { configurarAplicacao } from './compartilhado/configurar-aplicacao';

async function iniciar(): Promise<void> {
  // Variáveis já definidas no ambiente têm prioridade sobre o arquivo .env.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.create(AppModule);
  const configuracao = app.get<Configuracao>(CONFIGURACAO);
  configurarAplicacao(app, configuracao);
  await app.listen(configuracao.porta);
}

void iniciar();
