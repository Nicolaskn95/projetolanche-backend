import { io, type Socket } from 'socket.io-client';

import { CAMINHO_TEMPO_REAL } from '../../src/contratos/comum/tempo-real';

export interface PainelAberto {
  fechar(): void;
}

/**
 * Escuta `pedido:recebido` no canal `/painel` da loja. O token de acesso e lido a cada conexao (o servidor desconecta
 * quando ele expira; `connect()` reconecta com o token renovado).
 */
export function conectarPainel(
  urlApi: string,
  lerToken: () => string,
  aoReceber: (numero: number, instante: number) => void,
): PainelAberto {
  const socket: Socket = io(`${urlApi}/painel`, {
    path: CAMINHO_TEMPO_REAL,
    transports: ['websocket'],
    auth: (entregar) => entregar({ tokenAcesso: lerToken() }),
  });
  socket.on('pedido:recebido', (carga: { pedido: { numero: number } }) =>
    aoReceber(carga.pedido.numero, performance.now()),
  );
  socket.on('disconnect', (motivo) => {
    if (motivo === 'io server disconnect') socket.connect();
  });
  return { fechar: () => socket.close() };
}
