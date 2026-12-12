import { Logger } from '@nestjs/common';

import type { Coordenadas, Uf } from '../../../../contratos';
import type {
  GeocodificacaoEndereco,
  ResultadoEnderecoDe,
  ResultadoLocalizacao,
} from '../../aplicacao/portas/geocodificacao-endereco.porta';
import type { EnderecoParaLocalizar } from '../../dominio/calculo-raio';
import { ProvedorGeoapify } from './provedor-geoapify';
import {
  converterLocalizacao,
  converterReversa,
  NOME_DO_ESTADO,
} from './respostas-geoapify';

const registro = new Logger('GeocodificacaoGeoapify');

const INDISPONIVEL = { situacao: 'indisponivel' } as const;

function cepComHifen(cep: string): string {
  return /^\d{8}$/.test(cep) ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep;
}

/** Só os campos presentes na tentativa (S6-4), nos nomes da busca estruturada do provedor. */
function camposDaBusca(endereco: EnderecoParaLocalizar): [string, string][] {
  const campos: [string, string | undefined][] = [
    ['housenumber', endereco.numero],
    ['street', endereco.logradouro],
    [
      'postcode',
      endereco.cep === undefined ? undefined : cepComHifen(endereco.cep),
    ],
    ['city', endereco.cidade],
    ['state', NOME_DO_ESTADO[endereco.uf as Uf]],
  ];
  return campos.filter(
    (campo): campo is [string, string] => campo[1] !== undefined,
  );
}

/** Geocodificação pelo Geoapify (S6-15). Nunca lança e nunca registra endereço, coordenada, URL nem chave. */
export class GeocodificacaoGeoapify
  extends ProvedorGeoapify
  implements GeocodificacaoEndereco
{
  async localizar(
    endereco: EnderecoParaLocalizar,
  ): Promise<ResultadoLocalizacao> {
    const campos = camposDaBusca(endereco);
    if (campos.length === 0) return { situacao: 'nao_encontrado' };
    const corpo = await this.chamar(
      'Geocodificação',
      '/v1/geocode/search',
      [
        ...campos,
        ['country', 'Brasil'],
        ['filter', 'countrycode:br'],
        ['lang', 'pt'],
        ['limit', '1'],
      ],
      registro,
    );
    return corpo === null ? INDISPONIVEL : converterLocalizacao(corpo);
  }

  async enderecoDe({
    latitude,
    longitude,
  }: Coordenadas): Promise<ResultadoEnderecoDe> {
    const corpo = await this.chamar(
      'Geocodificação',
      '/v1/geocode/reverse',
      [
        ['lat', String(latitude)],
        ['lon', String(longitude)],
        ['lang', 'pt'],
      ],
      registro,
    );
    return corpo === null ? INDISPONIVEL : converterReversa(corpo);
  }
}
