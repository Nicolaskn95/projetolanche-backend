import type { Coordenadas, FaixaDistancia } from '../../../contratos';

/** Raio médio da Terra em metros (S6-9). */
const RAIO_TERRA_METROS = 6_371_008.8;

const paraRadianos = (graus: number): number => (graus * Math.PI) / 180;

/** Distância em linha reta entre dois pontos, por haversine (S6-9). */
export function linhaRetaMetros(a: Coordenadas, b: Coordenadas): number {
  const dLatitude = paraRadianos(b.latitude - a.latitude);
  const dLongitude = paraRadianos(b.longitude - a.longitude);
  const cosenos =
    Math.cos(paraRadianos(a.latitude)) * Math.cos(paraRadianos(b.latitude));
  const haversineLatitude = Math.sin(dLatitude / 2) ** 2;
  const haversineLongitude = Math.sin(dLongitude / 2) ** 2;
  const h = haversineLatitude + cosenos * haversineLongitude;
  return 2 * RAIO_TERRA_METROS * Math.asin(Math.sqrt(h));
}

/** Estimativa por contingência (p9): linha reta × fator da plataforma, arredondada ao metro. */
export function estimativaContingencia(
  linhaReta: number,
  fator: number,
): number {
  return Math.round(linhaReta * fator);
}

/**
 * Faixa que cobre a distância (p15, p22, S6-1): a primeira, em ordem crescente, com `tetoMetros >= distância`
 * (teto inclusivo), medida arredondada ao metro. `null` = fora do raio.
 */
export function faixaDaDistancia(
  faixas: readonly FaixaDistancia[],
  distanciaMetros: number,
): FaixaDistancia | null {
  const distancia = Math.round(distanciaMetros);
  const faixa = faixas.find((candidata) => candidata.tetoMetros >= distancia);
  return faixa === undefined ? null : faixa;
}

/** Endereço, inteiro ou em parte, que a porta de geocodificação procura. */
export interface EnderecoParaLocalizar {
  readonly cep?: string;
  readonly logradouro?: string;
  readonly numero?: string;
  readonly bairro?: string;
  readonly cidade?: string;
  readonly uf?: string | null;
}

/** Endereço informado inteiro; `uf` é `null` quando o cliente não a informou (RF16). */
export interface EnderecoCompleto {
  readonly cep: string;
  readonly logradouro: string;
  readonly numero: string;
  readonly bairro: string;
  readonly cidade: string;
  readonly uf: string | null;
}

/**
 * Ordem de tentativas da região conhecida mais próxima (S6-4): endereço completo, rua com cidade, CEP, bairro com
 * cidade e cidade. A primeira é a única que vale `encontrado`.
 */
export function tentativasDeLocalizacao(
  endereco: EnderecoCompleto,
): readonly EnderecoParaLocalizar[] {
  const { cep, logradouro, bairro, cidade, uf } = endereco;
  return [
    endereco,
    { logradouro, cidade, uf },
    { cep },
    { bairro, cidade, uf },
    { cidade, uf },
  ];
}
