import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module';
import {
  CONFIGURACAO,
  type Configuracao,
} from './compartilhado/configuracao/configuracao';
import { configurarAplicacao } from './compartilhado/configurar-aplicacao';
import { ligarServicoDeErros } from './compartilhado/observabilidade/ligar-registro-erros';
import { LoggerJson } from './compartilhado/observabilidade/logger-json';
import { recusarSubida } from './compartilhado/observabilidade/recusar-subida';
import { RelogioSistema } from './compartilhado/tempo/relogio.sistema';
import { ligarObservabilidade } from './compartilhado/observabilidade/ligar-observabilidade';

async function iniciar(): Promise<void> {
  // Variáveis já definidas no ambiente têm prioridade sobre o arquivo .env.
  if (existsSync('.env')) process.loadEnvFile('.env');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new LoggerJson(
      new RelogioSistema(),
      process.env['NODE_ENV'] === 'production',
    ),
    abortOnError: false,
    // O corpo bruto confere a assinatura de webhook que a cobre (seção 11.17).
    rawBody: true,
  });
  ligarObservabilidade(app, process);
  const configuracao = app.get<Configuracao>(CONFIGURACAO);
  ligarServicoDeErros(configuracao, join(__dirname, '..'));
  configurarAplicacao(app, configuracao);
  await app.listen(configuracao.porta);
}

iniciar().catch((erro: unknown) =>
  recusarSubida(
    erro,
    (linha) => process.stdout.write(`${linha}\n`),
    (codigo) => process.exit(codigo),
    new RelogioSistema().agora(),
  ),
);
