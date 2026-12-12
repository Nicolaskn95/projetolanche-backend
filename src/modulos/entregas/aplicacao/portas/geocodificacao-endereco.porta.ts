import type { Coordenadas } from '../../../../contratos';
import type { EnderecoParaLocalizar } from '../../dominio/calculo-raio';

/** Resultado de procurar um endereço: `indisponivel` = rede, tempo, cota, 5xx ou resposta ilegível (S6-5). */
export type ResultadoLocalizacao =
  | {
      readonly situacao: 'achado';
      readonly coordenadas: Coordenadas;
      /** `true` quando o serviço achou o ponto exato do endereço pedido, não só uma região. */
      readonly preciso: boolean;
    }
  | { readonly situacao: 'nao_encontrado' }
  | { readonly situacao: 'indisponivel' };

/** Endereço devolvido para um ponto; cada campo é `null` quando o serviço não o traz. Ainda não validado. */
export interface EnderecoParcial {
  readonly cep: string | null;
  readonly logradouro: string | null;
  readonly numero: string | null;
  readonly bairro: string | null;
  readonly cidade: string | null;
  readonly uf: string | null;
}

export type ResultadoEnderecoDe =
  | { readonly situacao: 'achado'; readonly endereco: EnderecoParcial }
  | { readonly situacao: 'nao_encontrado' }
  | { readonly situacao: 'indisponivel' };

/**
 * Geocodificação (S6-5): do endereço ao ponto no mapa e do ponto ao endereço. Nunca lança: a falha do serviço é
 * `indisponivel`. O provedor fica só no adaptador (R6-1); coordenadas nunca em log (S6-6).
 */
export interface GeocodificacaoEndereco {
  localizar(endereco: EnderecoParaLocalizar): Promise<ResultadoLocalizacao>;
  enderecoDe(coordenadas: Coordenadas): Promise<ResultadoEnderecoDe>;
}

export const GEOCODIFICACAO_ENDERECO = Symbol('GEOCODIFICACAO_ENDERECO');
