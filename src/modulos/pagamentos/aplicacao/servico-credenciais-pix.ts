import type { ProvedorPix as NomeProvedorPix } from '../../../contratos';
import type { Cifrador } from '../../../compartilhado/criptografia/cifrador.porta';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import type { ConexaoPix } from '../../lojas/dominio/conexao-pix';
import { precisaRenovar } from '../dominio/credenciais';
import {
  credenciaisServemAoPagamento,
  type ContaPix,
} from '../dominio/desconexao';
import { cifrarTokens, decifrarCredenciais } from './credenciais-cifradas';
import type { CatalogoProvedoresPix } from './portas/catalogo-provedores-pix.porta';
import {
  CredenciaisRecusadas,
  ProvedorIndisponivel,
  type CredenciaisProvedor,
} from './portas/provedor-pix.porta';

/** Resultado tipado: erro esperado não lança (ARQUITETURA-BACKEND.md, seção 2.7). */
export type ResultadoCredenciais =
  | {
      readonly tipo: 'validas';
      /** O provedor da conexão da loja: quem cria a cobrança (seção 12.13, S5-1). */
      readonly provedor: NomeProvedorPix;
      readonly credenciais: CredenciaisProvedor;
    }
  | { readonly tipo: 'sem_conexao' }
  | { readonly tipo: 'credenciais_recusadas' }
  | { readonly tipo: 'indisponivel' };

const SEM_CONEXAO: ResultadoCredenciais = { tipo: 'sem_conexao' };
const RECUSADAS: ResultadoCredenciais = { tipo: 'credenciais_recusadas' };
const INDISPONIVEL: ResultadoCredenciais = { tipo: 'indisponivel' };

/**
 * Credenciais válidas da loja, para usar antes de toda chamada ao provedor com o token dela
 * (seção 11.15): renova a que vence em menos de 24 horas e grava as novas, cifradas, com
 * atualização condicional pelo token de renovação lido. Quem perde a corrida usa as credenciais
 * que a outra renovação gravou.
 */
export class ServicoCredenciaisPix {
  constructor(
    private readonly conexaoLoja: ConexaoPixLoja,
    private readonly catalogo: CatalogoProvedoresPix,
    private readonly cifrador: Cifrador,
    private readonly relogio: Relogio,
  ) {}

  /**
   * Com `contaDoPagamento`, só serve se a conexão atual é dessa conta, no mesmo provedor (seção
   * 11.15, item 5; S5-2); sem ela (a cobrança de um pedido novo), serve a conta conectada.
   */
  async obter(
    tenantId: TenantId,
    contaDoPagamento?: ContaPix,
  ): Promise<ResultadoCredenciais> {
    const conexao = await this.conexaoLoja.obter(tenantId);
    if (conexao === null) return SEM_CONEXAO;
    if (
      contaDoPagamento !== undefined &&
      !credenciaisServemAoPagamento(conexao, contaDoPagamento)
    ) {
      return SEM_CONEXAO;
    }
    if (conexao.credenciaisRecusadasEm !== null) return RECUSADAS;
    const credenciais = decifrarCredenciais(this.cifrador, conexao);
    if (!precisaRenovar(credenciais.expiraEm, this.relogio.agora())) {
      return { tipo: 'validas', provedor: conexao.provedor, credenciais };
    }
    return this.renovar(tenantId, conexao, credenciais);
  }

  private async renovar(
    tenantId: TenantId,
    conexao: ConexaoPix,
    atuais: CredenciaisProvedor,
  ): Promise<ResultadoCredenciais> {
    try {
      const renovadas = await this.catalogo
        .obter(conexao.provedor)
        .renovarCredenciais(atuais.tokenRenovacao);
      const novas = { ...atuais, ...renovadas };
      const gravou = await this.conexaoLoja.trocarCredenciais(
        tenantId,
        conexao.tokenRenovacaoCifrado,
        cifrarTokens(this.cifrador, novas),
      );
      return gravou
        ? { tipo: 'validas', provedor: conexao.provedor, credenciais: novas }
        : this.jaRenovadas(tenantId);
    } catch (erro) {
      if (erro instanceof ProvedorIndisponivel) return INDISPONIVEL;
      if (erro instanceof CredenciaisRecusadas) {
        return this.renovacaoRecusada(tenantId, conexao);
      }
      throw erro;
    }
  }

  /** Outra renovação gravou primeiro: relê a loja e usa o que ficou gravado. */
  private async jaRenovadas(tenantId: TenantId): Promise<ResultadoCredenciais> {
    return this.validasDe(await this.conexaoLoja.obter(tenantId));
  }

  private validasDe(conexao: ConexaoPix | null): ResultadoCredenciais {
    if (conexao === null) return SEM_CONEXAO;
    return {
      tipo: 'validas',
      provedor: conexao.provedor,
      credenciais: decifrarCredenciais(this.cifrador, conexao),
    };
  }

  /**
   * O token de renovação é de uso único no provedor: se outra renovação já o trocou, a recusa
   * vem dele e as credenciais gravadas valem. Só se nada mudou é recusa de verdade.
   */
  private async renovacaoRecusada(
    tenantId: TenantId,
    lida: ConexaoPix,
  ): Promise<ResultadoCredenciais> {
    const atual = await this.conexaoLoja.obter(tenantId);
    if (atual === null) return SEM_CONEXAO;
    if (atual.tokenRenovacaoCifrado !== lida.tokenRenovacaoCifrado) {
      return this.validasDe(atual);
    }
    await this.conexaoLoja.marcarCredenciaisRecusadas(
      tenantId,
      this.relogio.agora(),
    );
    return RECUSADAS;
  }
}
