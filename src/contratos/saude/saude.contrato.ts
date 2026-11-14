/**
 * Etapa 0 - Rota de saúde da API.
 */
import { z } from 'zod';

import { dataHoraSchema } from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';

export const situacaoSaudeSchema = z.enum(['operante', 'inoperante']);
export type SituacaoSaude = z.infer<typeof situacaoSaudeSchema>;

export const componenteSaudeSchema = z.object({
  situacao: situacaoSaudeSchema,
});
export type ComponenteSaude = z.infer<typeof componenteSaudeSchema>;

export const saudeSaidaSchema = z.object({
  /** `operante` somente quando todos os componentes estão operantes. */
  situacao: situacaoSaudeSchema,
  componentes: z.object({
    /** A própria aplicação. Se ela respondeu, está operante. */
    aplicacao: componenteSaudeSchema,
    mongodb: componenteSaudeSchema,
    redis: componenteSaudeSchema,
  }),
  verificadoEm: dataHoraSchema,
});
export type SaudeSaida = z.infer<typeof saudeSaidaSchema>;

/**
 * Status HTTP quando algum componente está inoperante. O corpo continua sendo `saudeSaidaSchema`
 * (e não o padrão de erro), para que o monitoramento saiba qual componente falhou.
 */
export const STATUS_HTTP_SAUDE_INOPERANTE = 503;

export const rotaConsultarSaude = {
  metodo: 'GET',
  caminho: '/api/saude',
  acesso: 'publico',
  descricao:
    'Informa a situação da aplicação, do MongoDB e do Redis. Responde 200 quando tudo está operante ' +
    'e 503 (STATUS_HTTP_SAUDE_INOPERANTE) quando algum componente está inoperante, com o mesmo corpo nos dois casos. ' +
    'Cada verificação tem tempo limite curto, para a rota nunca ficar pendurada.',
  entrada: {},
  saida: { status: 200, corpo: saudeSaidaSchema },
  erros: [],
} as const satisfies DefinicaoRota;
