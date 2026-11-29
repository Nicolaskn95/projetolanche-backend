import type {
  ConcluirConexaoProvedorPixEntrada,
  ConexaoProvedorPix,
} from '../../../../contratos';
import type { Cifrador } from '../../../../compartilhado/criptografia/cifrador.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConexaoPixLoja } from '../../../lojas/aplicacao/portas/conexao-pix-loja.porta';
import type { ConexaoPix } from '../../../lojas/dominio/conexao-pix';
import {
  conexaoPixRecusada,
  estadoConexaoInvalido,
  pixDesativadoPlataforma,
  provedorPixIndisponivel,
} from '../../dominio/erros-pagamentos';
import { cifrarTokens } from '../credenciais-cifradas';
import { conexaoProvedorPixDe } from '../conexao-provedor-pix';
import type { ConfiguracaoPixParaCheckout } from '../portas/configuracao-pix-para-checkout.porta';
import {
  CodigoRecusado,
  ProvedorIndisponivel,
  type CredenciaisProvedor,
  type ProvedorPix,
} from '../portas/provedor-pix.porta';
import type { RepositorioEstadosConexaoPix } from '../portas/repositorio-estados-conexao-pix.porta';

/**
 * Conclui a conexão OAuth (RF29, seção 11.15). O estado é consumido antes de falar com o
 * provedor: se a troca do código falha, o lojista recomeça. A conexão nova substitui a anterior
 * e limpa `credenciaisRecusadasEm`. Com o PIX da plataforma desligado, recusa antes de consumir o
 * estado e sem chamar o provedor (E6-11 (a)).
 */
export class ConcluirConexaoProvedorPix {
  constructor(
    private readonly estados: RepositorioEstadosConexaoPix,
    private readonly provedor: ProvedorPix,
    private readonly conexaoLoja: ConexaoPixLoja,
    private readonly cifrador: Cifrador,
    private readonly relogio: Relogio,
    private readonly urlRetorno: string,
    private readonly configuracaoPix: ConfiguracaoPixParaCheckout,
  ) {}

  async executar(
    tenantId: TenantId,
    { codigo, estado }: ConcluirConexaoProvedorPixEntrada,
  ): Promise<ConexaoProvedorPix> {
    if (!(await this.configuracaoPix.obter()).ativo) {
      throw pixDesativadoPlataforma();
    }
    const agora = this.relogio.agora();
    if (!(await this.estados.consumir(tenantId, estado, agora))) {
      throw estadoConexaoInvalido();
    }
    const credenciais = await this.trocarCodigo(codigo);
    const conexao: ConexaoPix = {
      provedor: this.provedor.nome,
      idConta: credenciais.idConta,
      ...cifrarTokens(this.cifrador, credenciais),
      conectadoEm: agora,
      credenciaisRecusadasEm: null,
    };
    await this.conexaoLoja.salvar(tenantId, conexao);
    return conexaoProvedorPixDe(conexao);
  }

  private async trocarCodigo(codigo: string): Promise<CredenciaisProvedor> {
    try {
      return await this.provedor.trocarCodigo(codigo, this.urlRetorno);
    } catch (erro) {
      if (erro instanceof CodigoRecusado) throw conexaoPixRecusada();
      if (erro instanceof ProvedorIndisponivel) throw provedorPixIndisponivel();
      throw erro;
    }
  }
}
