import type { EnderecoParaLocalizar } from '../../dominio/calculo-raio';
import type {
  GeocodificacaoEndereco,
  ResultadoLocalizacao,
} from '../../aplicacao/portas/geocodificacao-endereco.porta';

/** Sem provedor configurado (`GEOCODIFICACAO_URL` vazia): tudo é "serviço fora do ar" (p6, S6-4). */
export class GeocodificacaoIndisponivel implements GeocodificacaoEndereco {
  localizar(_endereco: EnderecoParaLocalizar): Promise<ResultadoLocalizacao> {
    return Promise.resolve({ situacao: 'indisponivel' });
  }
}
