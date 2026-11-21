import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

import { CAMINHO_TEMPO_REAL } from '../../contratos';
import { origemPermitida } from './origem-permitida';

/**
 * Um único servidor Socket.io, no processo e na porta da API (ARQUITETURA.md, seção 11.12): caminho
 * CAMINHO_TEMPO_REAL e só a origem URL_FRONTEND (RNF08). Sem cookies: a credencial vai no `auth`.
 * Os canais são os gateways (namespaces) registrados nos módulos.
 */
export class AdaptadorSocketIo extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly urlFrontend: string,
  ) {
    super(app);
  }

  override createIOServer(
    porta: number,
    opcoes?: Partial<ServerOptions>,
  ): Server {
    const doTempoReal: Partial<ServerOptions> = {
      ...opcoes,
      path: CAMINHO_TEMPO_REAL,
      cors: { origin: this.urlFrontend },
      allowRequest: (requisicao, responder) =>
        responder(
          null,
          origemPermitida(requisicao.headers.origin, this.urlFrontend),
        ),
    };
    return super.createIOServer(porta, doTempoReal) as Server;
  }
}
