import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server } from 'socket.io';

import type { EmissorTempoReal } from './emissor-tempo-real.porta';

/**
 * Emite pelo servidor Socket.io da aplicação. É um gateway sem namespace só para receber o servidor
 * do Nest; não trata mensagem alguma (na etapa 2 só o servidor emite).
 */
@WebSocketGateway()
export class EmissorTempoRealSocketio implements EmissorTempoReal {
  @WebSocketServer()
  private readonly servidor!: Server;

  emitir(
    namespace: string,
    sala: string,
    nomeEvento: string,
    carga: unknown,
  ): void {
    this.servidor.of(namespace).to(sala).emit(nomeEvento, carga);
  }

  desconectar(namespace: string, sala: string): void {
    this.servidor.of(namespace).in(sala).disconnectSockets(true);
  }
}
