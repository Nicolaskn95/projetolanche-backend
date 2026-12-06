import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import { ufSchema, type Cep } from '../../../../contratos';
import {
  CEP_INDISPONIVEL,
  type ResultadoCep,
} from '../../dominio/resultado-cep';

/** O que o ViaCEP respondeu dentro do tempo limite. */
export interface RespostaHttp {
  readonly status: number;
  readonly texto: string;
}

/** O ViaCEP manda `erro` como booleano ou como o texto "true" (ARQUITETURA.md, 11.9). */
const naoEncontradoSchema = z
  .object({ erro: z.union([z.literal(true), z.literal('true')]) })
  .transform((): null => null);

const encontradoSchema = z
  .object({
    logradouro: z.string().trim(),
    bairro: z.string().trim(),
    localidade: z.string().trim(),
    uf: ufSchema,
  })
  .transform(({ logradouro, bairro, localidade, uf }) => ({
    logradouro: logradouro || null,
    bairro,
    cidade: localidade,
    uf,
  }));

const respostaViaCepSchema = z.union([naoEncontradoSchema, encontradoSchema]);

/**
 * Converte a resposta do ViaCEP (seção 11.9, item 3; ARQUITETURA-BACKEND.md, 2.6). `indisponivel`
 * quando o serviço falhou: status diferente de 200, corpo fora do formato ou UF fora de `ufSchema`.
 * Só o resultado que não é `indisponivel` vai para o cache.
 */
export function converterRespostaViaCep(
  cep: Cep,
  resposta: RespostaHttp,
): ResultadoCep {
  if (resposta.status !== 200) return CEP_INDISPONIVEL;
  const corpo = respostaViaCepSchema.safeParse(lerJson(resposta.texto));
  if (!corpo.success) return CEP_INDISPONIVEL;
  if (corpo.data === null) return { situacao: 'nao_encontrado' };
  const { bairro, ...resto } = corpo.data;
  return bairro === ''
    ? { situacao: 'sem_bairro', endereco: { cep, ...resto } }
    : { situacao: 'com_bairro', endereco: { cep, bairro, ...resto } };
}
