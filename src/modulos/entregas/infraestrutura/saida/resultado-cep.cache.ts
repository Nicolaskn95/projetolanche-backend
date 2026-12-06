import { z } from 'zod';

import { enderecoCepSchema } from '../../../../contratos';
import { lerJson } from '../../../../compartilhado/http/ler-json';
import type { ResultadoCep } from '../../dominio/resultado-cep';

const resultadoGuardavelSchema = z.discriminatedUnion('situacao', [
  z.object({ situacao: z.literal('com_bairro'), endereco: enderecoCepSchema }),
  z.object({
    situacao: z.literal('sem_bairro'),
    endereco: enderecoCepSchema.omit({ bairro: true }),
  }),
  z.object({ situacao: z.literal('nao_encontrado') }),
]);

/** Texto guardado no cache: o resultado já convertido, nunca a resposta crua de um serviço. */
export function serializarResultado(resultado: ResultadoCep): string {
  return JSON.stringify(resultado);
}

/** O resultado guardado, ou `null` quando o texto está estragado (o cache é só dica). */
export function lerResultadoGuardado(texto: string): ResultadoCep | null {
  const lido = resultadoGuardavelSchema.safeParse(lerJson(texto));
  return lido.success ? lido.data : null;
}
