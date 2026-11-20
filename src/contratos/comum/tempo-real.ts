/**
 * Formato com que os contratos descrevem o tempo real (Socket.io), a partir da etapa 2.
 *
 * - Canal = namespace do Socket.io. Todos ficam no mesmo servidor, no caminho `CAMINHO_TEMPO_REAL`.
 * - A autenticação vai no objeto `auth` do handshake e é validada pelo esquema `autenticacao`
 *   do canal. Recusada, a conexão termina em `connect_error` com `message` igual ao código de erro
 *   e `data` no formato `respostaErroSchema` (comum/erros.ts).
 * - A sala é escolhida pelo servidor a partir da autenticação; o cliente nunca pede sala.
 * - Na etapa 2 todos os eventos vão do servidor para o cliente. Os eventos avisam; a fonte da
 *   verdade continua sendo a rota HTTP, que o cliente chama de novo a cada (re)conexão.
 */
import type { ZodType } from 'zod';

import type { CodigoErro } from './erros';

/**
 * Caminho HTTP do Socket.io (opção `path` no servidor e no cliente), sob o mesmo prefixo `/api`
 * das rotas, para um único proxy atender os dois.
 */
export const CAMINHO_TEMPO_REAL = '/api/tempo-real';

export interface DefinicaoCanalTempoReal {
  /** Namespace do Socket.io. */
  readonly namespace: `/${string}`;
  readonly descricao: string;
  /** Esquema do objeto `auth` enviado pelo cliente no handshake. */
  readonly autenticacao: ZodType;
  /** Padrão do nome da sala em que o servidor coloca a conexão aceita. */
  readonly sala: string;
  /** Códigos possíveis no `connect_error`. `ERRO_INTERNO` vale sempre e não é repetido. */
  readonly errosConexao: readonly CodigoErro[];
}

export interface DefinicaoEventoTempoReal {
  /** Nome do evento: `<entidade>:<fato no particípio>` (ARQUITETURA.md, seção 7.3). */
  readonly nome: `${string}:${string}`;
  /** Namespace do canal em que o evento é emitido. */
  readonly canal: `/${string}`;
  readonly descricao: string;
  /** Esquema da carga do evento (o único argumento enviado). */
  readonly carga: ZodType;
}
