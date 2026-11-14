import type { INestApplication } from '@nestjs/common';

import type { Configuracao } from './configuracao/configuracao';
import { FiltroErros } from './erros/filtro-erros';
import { PREFIXO_API } from './rotas/rota.decorator';

/**
 * Configuração HTTP comum a main.ts e aos testes que sobem a aplicação:
 * prefixo /api, CORS para o front-end com credenciais e filtro global de erros.
 */
export function configurarAplicacao(
  app: INestApplication,
  configuracao: Configuracao,
): void {
  app.setGlobalPrefix(PREFIXO_API);
  app.enableCors({ origin: configuracao.urlFrontend, credentials: true });
  app.useGlobalFilters(new FiltroErros());
  app.enableShutdownHooks();
}
