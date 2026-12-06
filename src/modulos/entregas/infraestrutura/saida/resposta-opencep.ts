import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import { ufSchema, type Cep } from '../../../../contratos';
import {
  CEP_INDISPONIVEL,
  resultadoComEndereco,
  type ResultadoCep,
} from '../../dominio/resultado-cep';
import type { RespostaHttp } from './resposta-viacep';

/** `/v1/{cep}` da OpenCEP: `logradouro`, `bairro`, `localidade` e `uf`, como no ViaCEP. */
const openCepSchema = z
  .object({
    logradouro: z.string().trim().nullish(),
    bairro: z.string().trim().nullish(),
    localidade: z.string().trim().min(1),
    uf: ufSchema,
  })
  .transform(({ logradouro, bairro, localidade, uf }) => ({
    logradouro: logradouro || null,
    bairro: bairro ?? '',
    cidade: localidade,
    uf,
  }));

/**
 * Converte a resposta da OpenCEP (RNF16; seção 9.4). 404 é "CEP não encontrado"; outro status que
 * não seja 200, ou corpo fora do formato, é `indisponivel`.
 */
export function converterRespostaOpenCep(
  cep: Cep,
  resposta: RespostaHttp,
): ResultadoCep {
  if (resposta.status === 404) return { situacao: 'nao_encontrado' };
  if (resposta.status !== 200) return CEP_INDISPONIVEL;
  const corpo = openCepSchema.safeParse(lerJson(resposta.texto));
  return corpo.success
    ? resultadoComEndereco(cep, corpo.data)
    : CEP_INDISPONIVEL;
}
