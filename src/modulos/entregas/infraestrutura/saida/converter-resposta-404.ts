import type { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import type { Cep } from '../../../../contratos';
import {
  CEP_INDISPONIVEL,
  resultadoComEndereco,
  type EnderecoConvertido,
  type ResultadoCep,
} from '../../dominio/resultado-cep';
import type { RespostaHttp } from './resposta-viacep';

/**
 * Conversor dos serviços que respondem 200 com o endereço e 404 para "CEP não encontrado"
 * (BrasilAPI e OpenCEP). Outro status, ou corpo que o esquema recusa, é `indisponivel`.
 */
export function conversorComNaoEncontrado404(
  esquema: z.ZodType<EnderecoConvertido>,
): (cep: Cep, resposta: RespostaHttp) => ResultadoCep {
  return (cep, resposta) => {
    if (resposta.status === 404) return { situacao: 'nao_encontrado' };
    if (resposta.status !== 200) return CEP_INDISPONIVEL;
    const corpo = esquema.safeParse(lerJson(resposta.texto));
    return corpo.success
      ? resultadoComEndereco(cep, corpo.data)
      : CEP_INDISPONIVEL;
  };
}
