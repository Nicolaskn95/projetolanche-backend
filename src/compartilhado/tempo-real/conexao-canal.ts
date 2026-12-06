import { Logger } from '@nestjs/common';
import type { ZodType } from 'zod';

import type { RespostaErro } from '../../contratos';
import { converterErro } from '../erros/converter-erro';
import type { Relogio } from '../tempo/relogio.porta';
import { registrarErro } from '../observabilidade/registrar-erro';

/** Conexão autenticada: as salas em que entra e, se tiver, o instante em que o servidor a encerra. */
export interface ConexaoAceita {
  readonly salas: readonly string[];
  readonly expiraEm: Date | null;
}

/** O que o canal usa do socket do Socket.io. */
export interface SocketDoCanal {
  readonly handshake: { readonly auth: unknown };
  join(salas: string[]): unknown;
  disconnect(fechar: boolean): unknown;
  once(evento: 'disconnect', ouvinte: () => void): unknown;
}

/** O que o canal usa do namespace do Socket.io. */
export interface CanalProtegido {
  use(
    middleware: (
      socket: SocketDoCanal,
      proximo: (erro?: Error) => void,
    ) => void,
  ): unknown;
}

const registro = new Logger('TempoReal');

/**
 * Autentica cada conexão num middleware do namespace, antes de aceitá-la (ARQUITETURA.md, seção
 * 11.12): o `auth` passa pelo esquema do canal (fora dele, VALIDACAO), `autenticar` escolhe a sala
 * e a recusa chega ao cliente em `connect_error`. Com `expiraEm`, o servidor desconecta nesse instante.
 */
export function protegerCanal<Auth>(
  canal: CanalProtegido,
  esquema: ZodType<Auth>,
  autenticar: (auth: Auth) => ConexaoAceita | Promise<ConexaoAceita>,
  relogio: Relogio,
): void {
  canal.use((socket, proximo) => {
    aceitar(socket, esquema, autenticar, relogio).then(
      () => proximo(),
      (erro: unknown) => proximo(erroDeConexao(erro)),
    );
  });
}

async function aceitar<Auth>(
  socket: SocketDoCanal,
  esquema: ZodType<Auth>,
  autenticar: (auth: Auth) => ConexaoAceita | Promise<ConexaoAceita>,
  relogio: Relogio,
): Promise<void> {
  const { salas, expiraEm } = await autenticar(
    esquema.parse(socket.handshake.auth),
  );
  await socket.join([...salas]);
  if (expiraEm !== null) encerrarNo(socket, expiraEm, relogio);
}

function encerrarNo(
  socket: SocketDoCanal,
  expiraEm: Date,
  relogio: Relogio,
): void {
  const temporizador = setTimeout(
    () => socket.disconnect(true),
    expiraEm.getTime() - relogio.agora().getTime(),
  );
  socket.once('disconnect', () => clearTimeout(temporizador));
}

/**
 * Recusa no formato do contrato (`comum/tempo-real.ts`): `message` é o código e `data`, o corpo de
 * respostaErroSchema, montado pelo mesmo conversor das rotas (seção 6).
 */
export function erroDeConexao(erro: unknown): Error & { data: RespostaErro } {
  const { corpo } = converterErro(erro);
  if (corpo.codigo === 'ERRO_INTERNO')
    registrarErro(registro, 'Erro inesperado no canal em tempo real.', erro);
  return Object.assign(new Error(corpo.codigo), { data: corpo });
}
