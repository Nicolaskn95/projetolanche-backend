import type { ProvedorPix, SituacaoConexaoPix } from '../../../contratos';

/**
 * Conexão OAuth da loja com o provedor PIX (RF29; ARQUITETURA-BANCO.md, 4.2). Os tokens ficam
 * cifrados (RNF08): o domínio nunca os vê em texto puro.
 */
export interface ConexaoPix {
  readonly provedor: ProvedorPix;
  readonly idConta: string;
  readonly tokenAcessoCifrado: string;
  readonly tokenRenovacaoCifrado: string;
  /** Validade do token de acesso. */
  readonly expiraEm: Date;
  readonly conectadoEm: Date;
  /** Preenchido quando o provedor recusa as credenciais; pede nova conexão. */
  readonly credenciaisRecusadasEm: Date | null;
}

/**
 * Situação da conexão (seção 11.15): sem conexão `desconectado`; com credenciais recusadas
 * `reconectar`; senão `conectado`.
 */
export function situacaoConexaoPix(
  conexao: ConexaoPix | null,
): SituacaoConexaoPix {
  if (conexao === null) return 'desconectado';
  return conexao.credenciaisRecusadasEm === null ? 'conectado' : 'reconectar';
}

/** O PIX só aparece no checkout com a loja `conectado` (RF06, RF29). */
export function pixDisponivel(conexao: ConexaoPix | null): boolean {
  return situacaoConexaoPix(conexao) === 'conectado';
}
