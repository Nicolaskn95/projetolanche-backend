import type {
  ConfiguracaoPixPlataforma,
  ProvedorPix,
  SituacaoConexaoPix,
} from '../../../contratos';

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

/**
 * O PIX só aparece no checkout com o PIX ligado na plataforma, a loja `conectado` (RF06, RF29) e
 * conectada ao provedor da plataforma (seção 11.40, E6-11 (a)).
 */
export function pixDisponivel(
  conexao: ConexaoPix | null,
  configuracao: ConfiguracaoPixPlataforma,
): boolean {
  if (!configuracao.ativo || conexao === null) return false;
  return (
    situacaoConexaoPix(conexao) === 'conectado' &&
    conexao.provedor === configuracao.provedor
  );
}

/** A definição de PIX da plataforma com o que o checkout precisa saber do provedor dela (R5-5). */
export type ConfiguracaoPixDoCheckout = ConfiguracaoPixPlataforma & {
  /** O adaptador do provedor da plataforma pede o CPF do pagador (`ProvedorPix.exigeCpfPagador`). */
  readonly exigeCpfPagador: boolean;
};

/**
 * O checkout pede o CPF só com o PIX disponível e o provedor da plataforma exigindo o CPF (R5-5);
 * `pixDisponivel` já garante que é o provedor da conexão da loja, o mesmo que cria a cobrança.
 */
export function pixExigeCpf(
  conexao: ConexaoPix | null,
  configuracao: ConfiguracaoPixDoCheckout,
): boolean {
  return configuracao.exigeCpfPagador && pixDisponivel(conexao, configuracao);
}
