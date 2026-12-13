import type {
  Cep,
  ConsultaCepRaio,
  LocalizacaoEntrega,
} from '../../../../contratos';
import type { ResolucaoTenant } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import { paraConsultaCepPainel } from '../../../lojas/aplicacao/casos-de-uso/consultar-cep-painel.caso-de-uso';
import type { ConfiguracaoEntregaLoja } from '../../../lojas/aplicacao/portas/configuracao-entrega-loja.porta';
import type { EnderecoCompleto } from '../../dominio/calculo-raio';
import { lojaNoRaio } from '../loja-no-raio';
import { buscarRegiao } from '../localizar-regiao';
import type { ConsultaCep } from '../portas/consulta-cep.porta';
import type { GeocodificacaoEndereco } from '../portas/geocodificacao-endereco.porta';

/**
 * Mapa da entrega por raio vista pelo cliente final, com a loja do slug (RF16; p2, p6): CEP e localização do
 * endereço digitado. As duas conferem o modo raio (S6-14) e nenhuma grava nada (S6-6).
 */
export class EntregaRaioPublica {
  constructor(
    private readonly resolucao: ResolucaoTenant,
    private readonly configuracao: ConfiguracaoEntregaLoja,
    private readonly ceps: ConsultaCep,
    private readonly geocodificacao: GeocodificacaoEndereco,
  ) {}

  /** Só o endereço do CEP, sem dizer se há entrega (p2). */
  async consultarCep(slug: string, cep: Cep): Promise<ConsultaCepRaio> {
    await lojaNoRaio(this.resolucao, this.configuracao, slug);
    return paraConsultaCepPainel(await this.ceps.consultar(cep));
  }

  /** Nunca falha (p6): sem nada achado ou com o serviço fora do ar, o último recurso é o Ponto da loja. */
  async localizar(
    slug: string,
    endereco: EnderecoCompleto,
  ): Promise<LocalizacaoEntrega> {
    const { pontoLoja } = await lojaNoRaio(
      this.resolucao,
      this.configuracao,
      slug,
    );
    const regiao = await buscarRegiao(this.geocodificacao, endereco);
    if (regiao === null)
      return { situacao: 'aproximado', coordenadas: pontoLoja };
    return {
      situacao: regiao.exato ? 'encontrado' : 'aproximado',
      coordenadas: regiao.coordenadas,
    };
  }
}
