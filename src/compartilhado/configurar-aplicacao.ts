import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';

import type { Configuracao } from './configuracao/configuracao';
import { ligarEncerramentoLimpo } from './encerramento-limpo';
import { FiltroErros } from './erros/filtro-erros';
import { PREFIXO_API } from './rotas/rota.decorator';
import { AdaptadorSocketIo } from './tempo-real/adaptador-socketio';

/**
 * Configuração HTTP comum a main.ts e aos testes que sobem a aplicação:
 * prefixo /api, CORS para o front-end com credenciais, leitura de cookies, filtro global de erros e
 * o servidor Socket.io do tempo real (seção 11.12) e o número de proxies em que se confia para ler o IP do cliente (seção 5.2). Nunca `true`: com ele
 * o cliente escolheria o próprio IP pelo X-Forwarded-For e escaparia do limite de requisições.
 */
export function configurarAplicacao(
  app: NestExpressApplication,
  configuracao: Configuracao,
): void {
  app.set('trust proxy', configuracao.quantidadeProxiesConfiaveis);
  app.setGlobalPrefix(PREFIXO_API);
  app.enableCors({ origin: configuracao.urlFrontend, credentials: true });
  app.use(cookieParser());
  app.useGlobalFilters(new FiltroErros());
  app.useWebSocketAdapter(new AdaptadorSocketIo(app, configuracao.urlFrontend));
  ligarEncerramentoLimpo(app);
}
