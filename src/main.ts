import { existsSync } from 'node:fs';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module';
import {
  CONFIGURACAO,
  type Configuracao,
} from './compartilhado/configuracao/configuracao';
import { configurarAplicacao } from './compartilhado/configurar-aplicacao';
import { ligarObservabilidade } from './compartilhado/observabilidade/ligar-observabilidade';

async function iniciar(): Promise<void> {
  // Variáveis já definidas no ambiente têm prioridade sobre o arquivo .env.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  ligarObservabilidade(app, process);
  const configuracao = app.get<Configuracao>(CONFIGURACAO);
  configurarAplicacao(app, configuracao);
  await app.listen(configuracao.porta);
}

void iniciar();
