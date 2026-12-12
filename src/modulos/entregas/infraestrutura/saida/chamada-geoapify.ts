import { Logger } from '@nestjs/common';

import { comTempoLimite } from '../../../../compartilhado/tempo/com-tempo-limite';
import type { RespostaHttp } from './resposta-viacep';

/** Busca HTTP injetável (como `FonteCep`); recebe a URL já montada, com a chave. */
export type BuscaHttp = (url: string) => Promise<RespostaHttp>;

/** Tempo limite de cada chamada ao provedor de mapas (S6-5). */
export const TEMPO_LIMITE_MAPA_MS = 3000;

export const buscaHttpFetch: BuscaHttp = async (url) => {
  const resposta = await fetch(url);
  return { status: resposta.status, texto: await resposta.text() };
};

/**
 * Chama o provedor e devolve o corpo de uma resposta 2xx, ou `null` (indisponível). Nunca lança. A URL leva a chave
 * (`apiKey`): o log só tem o nome do serviço e o status, nunca a URL, o erro do `fetch`, o endereço nem as coordenadas.
 */
export async function chamarProvedor(
  busca: BuscaHttp,
  servico: string,
  url: string,
  registro: Logger,
): Promise<string | null> {
  const resposta = await comTempoLimite(busca(url), TEMPO_LIMITE_MAPA_MS).catch(
    () => null,
  );
  if (resposta === null) {
    registro.warn(`${servico} indisponível (sem resposta).`);
    return null;
  }
  if (resposta.status < 200 || resposta.status > 299) {
    registro.warn(`${servico} indisponível (status ${resposta.status}).`);
    return null;
  }
  return resposta.texto;
}
