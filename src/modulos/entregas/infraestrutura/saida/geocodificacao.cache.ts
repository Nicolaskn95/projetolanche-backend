import { createHash } from 'node:crypto';

import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import { coordenadasSchema, type Coordenadas } from '../../../../contratos';
import type {
  GeocodificacaoEndereco,
  ResultadoEnderecoDe,
  ResultadoLocalizacao,
} from '../../aplicacao/portas/geocodificacao-endereco.porta';
import { normalizarNomeLugar } from '../../dominio/nome-lugar';
import type { EnderecoParaLocalizar } from '../../dominio/calculo-raio';
import { DecoradorComCache } from './cache-sem-falhar';

/** 24 h (S6-16). */
export const VALIDADE_CACHE_LOCAL_SEGUNDOS = 86_400;

const registro = new Logger('GeocodificacaoComCache');

const guardavelSchema = z.discriminatedUnion('situacao', [
  z.object({
    situacao: z.literal('achado'),
    coordenadas: coordenadasSchema,
    preciso: z.boolean(),
  }),
  z.object({ situacao: z.literal('nao_encontrado') }),
]);

/** Chave do endereço da tentativa: campos presentes em ordem fixa, normalizados e em hash (nada legível no Redis). */
export function chaveDoEndereco(endereco: EnderecoParaLocalizar): string {
  const { cep, logradouro, numero, bairro, cidade, uf } = endereco;
  const campos = [cep, logradouro, numero, bairro, cidade, uf].join('|');
  const hash = createHash('sha256')
    .update(normalizarNomeLugar(campos))
    .digest('hex');
  return `mapa:local:${hash}`;
}

/** Cache curto de endereço digitado para ponto (S6-16); vale para qualquer provedor. Falha aberta. */
export class GeocodificacaoComCache
  extends DecoradorComCache<GeocodificacaoEndereco>
  implements GeocodificacaoEndereco
{
  async localizar(
    endereco: EnderecoParaLocalizar,
  ): Promise<ResultadoLocalizacao> {
    const chave = chaveDoEndereco(endereco);
    const guardado = await this.ler(chave);
    if (guardado !== null) return guardado;
    const resultado = await this.interna.localizar(endereco);
    if (resultado.situacao !== 'indisponivel')
      await this.gravar(chave, resultado);
    return resultado;
  }

  /** Ponto do aparelho: dado pessoal, nunca guardado (S6-16). */
  enderecoDe(coordenadas: Coordenadas): Promise<ResultadoEnderecoDe> {
    return this.interna.enderecoDe(coordenadas);
  }

  private async ler(chave: string): Promise<ResultadoLocalizacao | null> {
    const texto = await this.semFalhar(this.cache.ler(chave), null, registro);
    if (texto === null) return null;
    const lido = guardavelSchema.safeParse(lerJson(texto));
    return lido.success ? lido.data : null;
  }

  private async gravar(
    chave: string,
    resultado: ResultadoLocalizacao,
  ): Promise<void> {
    await this.semFalhar(
      this.cache.gravar(
        chave,
        JSON.stringify(resultado),
        VALIDADE_CACHE_LOCAL_SEGUNDOS,
      ),
      undefined,
      registro,
    );
  }
}
