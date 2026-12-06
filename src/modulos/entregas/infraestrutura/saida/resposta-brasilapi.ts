import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import { ufSchema, type Cep } from '../../../../contratos';
import {
  CEP_INDISPONIVEL,
  resultadoComEndereco,
  type ResultadoCep,
} from '../../dominio/resultado-cep';
import type { RespostaHttp } from './resposta-viacep';

/** `/api/cep/v1/{cep}` da BrasilAPI: `street` e `neighborhood` podem faltar ou vir vazios. */
const brasilApiSchema = z
  .object({
    street: z.string().trim().nullish(),
    neighborhood: z.string().trim().nullish(),
    city: z.string().trim().min(1),
    state: ufSchema,
  })
  .transform(({ street, neighborhood, city, state }) => ({
    logradouro: street || null,
    bairro: neighborhood ?? '',
    cidade: city,
    uf: state,
  }));

/**
 * Converte a resposta da BrasilAPI (RNF16; seção 9.4). 404 é "CEP não encontrado"; qualquer outro
 * status que não seja 200, ou corpo fora do formato, é `indisponivel` (passa ao serviço seguinte).
 */
export function converterRespostaBrasilApi(
  cep: Cep,
  resposta: RespostaHttp,
): ResultadoCep {
  if (resposta.status === 404) return { situacao: 'nao_encontrado' };
  if (resposta.status !== 200) return CEP_INDISPONIVEL;
  const corpo = brasilApiSchema.safeParse(lerJson(resposta.texto));
  return corpo.success
    ? resultadoComEndereco(cep, corpo.data)
    : CEP_INDISPONIVEL;
}
