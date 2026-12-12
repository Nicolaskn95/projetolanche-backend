import type { LocalizacaoEnderecoLoja } from '../../../../contratos';
import type { EnderecoCompleto } from '../../dominio/calculo-raio';
import { buscarRegiao } from '../localizar-regiao';
import type { GeocodificacaoEndereco } from '../portas/geocodificacao-endereco.porta';

/** Localiza o endereço da loja para o lojista conferir o pino (RF11, p11). Nada achado: `nao_encontrado`. */
export class LocalizarEnderecoLoja {
  constructor(private readonly geocodificacao: GeocodificacaoEndereco) {}

  async localizar(
    endereco: EnderecoCompleto,
  ): Promise<LocalizacaoEnderecoLoja> {
    const regiao = await buscarRegiao(this.geocodificacao, endereco);
    if (regiao === null) return { situacao: 'nao_encontrado' };
    return {
      situacao: regiao.exato ? 'encontrado' : 'aproximado',
      coordenadas: regiao.coordenadas,
    };
  }
}
