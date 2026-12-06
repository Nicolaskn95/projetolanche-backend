import { z } from 'zod';

import { ufSchema } from '../../../../contratos';
import { conversorComNaoEncontrado404 } from './converter-resposta-404';
import type { RespostaHttp } from './resposta-viacep';
import {
  CEP_INDISPONIVEL,
  type ResultadoCep,
} from '../../dominio/resultado-cep';
import type { Cep } from '../../../../contratos';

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

const converterCorpo = conversorComNaoEncontrado404(brasilApiSchema);

/**
 * Converte a resposta da BrasilAPI (RNF16; seção 9.4). Só 200 com os campos é sucesso. O 404 dela
 * NÃO quer dizer "CEP não existe": vem também (`service_error`) com CEP válido quando os serviços
 * por trás falham. Por isso todo o resto é `indisponivel` e a cadeia segue para o OpenCEP.
 */
export function converterRespostaBrasilApi(
  cep: Cep,
  resposta: RespostaHttp,
): ResultadoCep {
  return resposta.status === 200
    ? converterCorpo(cep, resposta)
    : CEP_INDISPONIVEL;
}
