import { z } from 'zod';

import { ufSchema, type Cep, type EnderecoCep } from '../../../../contratos';

/** O que o ViaCEP respondeu dentro do tempo limite. */
export interface RespostaHttp {
  readonly status: number;
  readonly texto: string;
}

/**
 * Resposta aproveitável do ViaCEP. `endereco` é `null` quando o CEP não existe ou não tem bairro
 * (CEP único da cidade): o cliente escolhe o bairro na lista (RF16).
 */
export interface ResultadoViaCep {
  readonly endereco: EnderecoCep | null;
}

type EnderecoSemCep = Omit<EnderecoCep, 'cep'>;

/** O ViaCEP manda `erro` como booleano ou como o texto "true" (ARQUITETURA.md, 11.9). */
const naoEncontradoSchema = z
  .object({ erro: z.union([z.literal(true), z.literal('true')]) })
  .transform((): EnderecoSemCep | null => null);

const encontradoSchema = z
  .object({
    logradouro: z.string().trim(),
    bairro: z.string().trim(),
    localidade: z.string().trim(),
    uf: ufSchema,
  })
  .transform(({ logradouro, bairro, localidade, uf }): EnderecoSemCep | null =>
    bairro === ''
      ? null
      : { logradouro: logradouro || null, bairro, cidade: localidade, uf },
  );

const respostaViaCepSchema = z.union([naoEncontradoSchema, encontradoSchema]);

function lerJson(texto: string): unknown {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}

/**
 * Converte a resposta do ViaCEP (seção 11.9, item 3; ARQUITETURA-BACKEND.md, 2.6). `null` quando o
 * serviço está indisponível: status diferente de 200, corpo fora do formato ou UF fora de
 * `ufSchema`. Só a resposta aproveitável vai para o cache.
 */
export function converterRespostaViaCep(
  cep: Cep,
  resposta: RespostaHttp,
): ResultadoViaCep | null {
  if (resposta.status !== 200) return null;
  const corpo = respostaViaCepSchema.safeParse(lerJson(resposta.texto));
  if (!corpo.success) return null;
  return { endereco: corpo.data && { cep, ...corpo.data } };
}
