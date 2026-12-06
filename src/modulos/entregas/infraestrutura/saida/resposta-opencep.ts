import { z } from 'zod';

import { ufSchema } from '../../../../contratos';
import { conversorComNaoEncontrado404 } from './converter-resposta-404';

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
export const converterRespostaOpenCep =
  conversorComNaoEncontrado404(openCepSchema);
