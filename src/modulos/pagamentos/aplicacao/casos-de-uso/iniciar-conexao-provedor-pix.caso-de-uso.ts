import type { InicioConexaoProvedorPix } from '../../../../contratos';
import type { TokensAleatorios } from '../../../../compartilhado/tokens/tokens-aleatorios.porta';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { validadeDoEstado } from '../../dominio/estado-conexao';
import type { ProvedorPix } from '../portas/provedor-pix.porta';
import type { RepositorioEstadosConexaoPix } from '../portas/repositorio-estados-conexao-pix.porta';

/**
 * Começa a conexão OAuth (RF29, seção 11.15): gera o estado de uso único, ligado à loja da
 * sessão, e devolve a página de autorização do provedor.
 */
export class IniciarConexaoProvedorPix {
  constructor(
    private readonly estados: RepositorioEstadosConexaoPix,
    private readonly tokens: TokensAleatorios,
    private readonly provedor: ProvedorPix,
    private readonly relogio: Relogio,
    /** `URL_FRONTEND + CAMINHO_RETORNO_CONEXAO_PIX`. */
    private readonly urlRetorno: string,
  ) {}

  async executar(tenantId: TenantId): Promise<InicioConexaoProvedorPix> {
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
