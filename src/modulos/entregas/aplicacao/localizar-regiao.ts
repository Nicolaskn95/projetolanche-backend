import type { Coordenadas } from '../../../contratos';
import {
  tentativasDeLocalizacao,
  type EnderecoCompleto,
} from '../dominio/calculo-raio';
import type { GeocodificacaoEndereco } from './portas/geocodificacao-endereco.porta';

/** Ponto achado e se ele é exato (o endereço inteiro) ou só de uma região maior (S6-4). */
export interface Regiao {
  readonly coordenadas: Coordenadas;
  readonly exato: boolean;
}

/**
 * Tenta as regiões da mais precisa à mais ampla (S6-4) e devolve a primeira achada; só a primeira tentativa, com
 * ponto preciso, é exata. Serviço fora do ar interrompe a busca: nada mais será respondido (`null`).
 */
export async function buscarRegiao(
  geocodificacao: GeocodificacaoEndereco,
  endereco: EnderecoCompleto,
): Promise<Regiao | null> {
  const tentativas = tentativasDeLocalizacao(endereco);
  for (const [posicao, tentativa] of tentativas.entries()) {
    const resultado = await geocodificacao.localizar(tentativa);
    if (resultado.situacao === 'indisponivel') return null;
    if (resultado.situacao === 'achado')
      return {
        coordenadas: resultado.coordenadas,
        exato: posicao === 0 && resultado.preciso,
      };
  }
  return null;
}
