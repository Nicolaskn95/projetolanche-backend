import type { InicioConexaoProvedorPix } from '../../../../contratos';
import type { TokensAleatorios } from '../../../../compartilhado/tokens/tokens-aleatorios.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { pixDesativadoPlataforma } from '../../dominio/erros-pagamentos';
import { validadeDoEstado } from '../../dominio/estado-conexao';
import type { ConfiguracaoPixParaCheckout } from '../portas/configuracao-pix-para-checkout.porta';
import type { ProvedorPix } from '../portas/provedor-pix.porta';
import type { RepositorioEstadosConexaoPix } from '../portas/repositorio-estados-conexao-pix.porta';

/**
 * Começa a conexão OAuth (RF29, seção 11.15): gera o estado de uso único, ligado à loja da
 * sessão, e devolve a página de autorização do provedor. Com o PIX da plataforma desligado, recusa
 * sem chamar o provedor nem gravar nada (E6-11 (a)).
 */
export class IniciarConexaoProvedorPix {
  constructor(
    private readonly estados: RepositorioEstadosConexaoPix,
    private readonly tokens: TokensAleatorios,
    private readonly provedor: ProvedorPix,
    private readonly relogio: Relogio,
    /** `URL_FRONTEND + CAMINHO_RETORNO_CONEXAO_PIX`. */
    private readonly urlRetorno: string,
    private readonly configuracaoPix: ConfiguracaoPixParaCheckout,
  ) {}

  async executar(tenantId: TenantId): Promise<InicioConexaoProvedorPix> {
    if (!(await this.configuracaoPix.obter()).ativo) {
      throw pixDesativadoPlataforma();
    }
    const estado = this.tokens.gerar();
    await this.estados.criar(
      tenantId,
      estado,
      validadeDoEstado(this.relogio.agora()),
    );
    return {
      urlAutorizacao: this.provedor.montarUrlAutorizacao(
        estado,
        this.urlRetorno,
      ),
    };
  }
}
