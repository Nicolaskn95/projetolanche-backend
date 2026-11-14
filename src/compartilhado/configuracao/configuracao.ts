import { z } from 'zod';

/**
 * Variáveis de ambiente usadas pela aplicação, lidas e validadas uma única vez, na subida
 * (ARQUITETURA.md, seção 9.2). Variáveis de etapas futuras entram aqui quando forem usadas.
 */
const ambienteSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORTA: z
    .string()
    .regex(/^\d+$/, 'Use um número inteiro.')
    .transform(Number)
    .pipe(z.number().min(1).max(65535)),
  URL_FRONTEND: z.url({ protocol: /^https?$/ }),
  MONGODB_URL: z.url({ protocol: /^mongodb(\+srv)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
});

export interface Configuracao {
  readonly ambiente: 'development' | 'test' | 'production';
  readonly porta: number;
  readonly urlFrontend: string;
  readonly mongodbUrl: string;
  readonly redisUrl: string;
}

/** Token de injeção da configuração já validada. */
export const CONFIGURACAO = Symbol('CONFIGURACAO');

export function lerConfiguracao(
  ambiente: Record<string, string | undefined>,
): Configuracao {
  const resultado = ambienteSchema.safeParse(ambiente);
  if (!resultado.success) {
    const problemas = resultado.error.issues.map(
      (problema) => `${problema.path.join('.')}: ${problema.message}`,
    );
    throw new Error(
      `Configuração inválida. Confira o arquivo .env:\n${problemas.join('\n')}`,
    );
  }
  const variaveis = resultado.data;
  return {
    ambiente: variaveis.NODE_ENV,
    porta: variaveis.PORTA,
    urlFrontend: variaveis.URL_FRONTEND,
    mongodbUrl: variaveis.MONGODB_URL,
    redisUrl: variaveis.REDIS_URL,
  };
}
