import type { Logger } from '@nestjs/common';

import {
  buscaHttpFetch,
  chamarProvedor,
  type BuscaHttp,
} from './chamada-geoapify';

/** Base dos adaptadores do Geoapify: URL e chave da configuração e a busca HTTP injetável (como `FonteCep`). */
export abstract class ProvedorGeoapify {
  constructor(
    private readonly configuracao: { url: string; chave: string },
    private readonly busca: BuscaHttp = buscaHttpFetch,
  ) {}

  /** Chama o caminho com a chave em `apiKey` e `format=json`; `null` = indisponível (nunca lança). */
  protected chamar(
    servico: string,
    caminho: string,
    parametros: [string, string][],
    registro: Logger,
  ): Promise<string | null> {
    const consulta = new URLSearchParams([
      ...parametros,
      ['format', 'json'],
      ['apiKey', this.configuracao.chave],
    ]);
    return chamarProvedor(
      this.busca,
      servico,
      `${this.configuracao.url}${caminho}?${consulta.toString()}`,
      registro,
    );
  }
}
