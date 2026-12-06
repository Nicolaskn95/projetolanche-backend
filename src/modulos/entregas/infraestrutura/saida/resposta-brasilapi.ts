import { z } from 'zod';

import { ufSchema } from '../../../../contratos';
import { conversorComNaoEncontrado404 } from './converter-resposta-404';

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
export const converterRespostaBrasilApi =
  conversorComNaoEncontrado404(brasilApiSchema);
