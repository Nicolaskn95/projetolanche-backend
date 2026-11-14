import { z } from 'zod';

/**
 * Variáveis de ambiente usadas pela aplicação, lidas e validadas uma única vez, na subida
 * (ARQUITETURA.md, seção 9.2). Variáveis de etapas futuras entram aqui quando forem usadas.
 */
const inteiroSchema = z
  .string()
  .regex(/^\d+$/, 'Use um número inteiro.')
  .transform(Number);

const inteiroPositivoSchema = inteiroSchema.pipe(z.number().min(1));

const portaSchema = inteiroSchema.pipe(z.number().min(1).max(65535));

// Vazio ou ausente vira null.
const textoOpcionalSchema = z
  .string()
  .optional()
  .transform((texto) => texto || null);

const booleanoSchema = z
  .enum(['true', 'false'])
  .transform((valor) => valor === 'true');

const ambienteSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORTA: portaSchema,
    URL_FRONTEND: z.url({ protocol: /^https?$/ }),
    MONGODB_URL: z.url({ protocol: /^mongodb(\+srv)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    JWT_SEGREDO: z.string().min(16, 'Use pelo menos 16 caracteres.'),
    JWT_VALIDADE_SEGUNDOS: inteiroPositivoSchema,
    SESSAO_VALIDADE_DIAS: inteiroPositivoSchema,
    // Vazio ou ausente: o cookie fica sem atributo Domain (desenvolvimento).
    COOKIE_DOMINIO: textoOpcionalSchema,
    COOKIE_SEGURO: booleanoSchema,
    SMTP_HOST: z.string().min(1, 'Informe o servidor SMTP.'),
    SMTP_PORTA: portaSchema,
    // Os dois vazios: SMTP sem autenticação (Mailpit).
    SMTP_USUARIO: textoOpcionalSchema,
    SMTP_SENHA: textoOpcionalSchema,
    SMTP_SEGURO: booleanoSchema,
    EMAIL_REMETENTE: z.email('Use um endereço de e-mail.'),
  })
  .transform(({ SMTP_USUARIO, SMTP_SENHA, ...variaveis }, contexto) => {
    const credenciais = credenciaisSmtp(SMTP_USUARIO, SMTP_SENHA);
    if (credenciais === undefined) {
      contexto.addIssue({
        code: 'custom',
        path: ['SMTP_USUARIO'],
        message:
          'Informe SMTP_USUARIO e SMTP_SENHA juntos, ou deixe os dois vazios.',
      });
      return z.NEVER;
    }
    return { ...variaveis, SMTP_CREDENCIAIS: credenciais };
  });

/** Login no servidor SMTP. */
export interface CredenciaisSmtp {
  readonly usuario: string;
  readonly senha: string;
}

export interface ConfiguracaoSmtp {
  readonly host: string;
  readonly porta: number;
  /** TLS desde o início da conexão. */
  readonly seguro: boolean;
  /** null: servidor sem autenticação (Mailpit no ambiente local). */
  readonly credenciais: CredenciaisSmtp | null;
}

export interface Configuracao {
  readonly ambiente: 'development' | 'test' | 'production';
  readonly porta: number;
  readonly urlFrontend: string;
  readonly mongodbUrl: string;
  readonly redisUrl: string;
  /** Segredo HS256 do token de acesso (ARQUITETURA.md, seção 5.2). */
  readonly jwtSegredo: string;
  readonly jwtValidadeSegundos: number;
  /** Validade deslizante do token de renovação, em dias. */
  readonly sessaoValidadeDias: number;
  readonly cookieDominio: string | null;
  readonly cookieSeguro: boolean;
  readonly smtp: ConfiguracaoSmtp;
  /** Endereço "De" dos e-mails enviados pela plataforma. */
  readonly emailRemetente: string;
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
    jwtSegredo: variaveis.JWT_SEGREDO,
    jwtValidadeSegundos: variaveis.JWT_VALIDADE_SEGUNDOS,
    sessaoValidadeDias: variaveis.SESSAO_VALIDADE_DIAS,
    cookieDominio: variaveis.COOKIE_DOMINIO,
    cookieSeguro: variaveis.COOKIE_SEGURO,
    smtp: {
      host: variaveis.SMTP_HOST,
      porta: variaveis.SMTP_PORTA,
      seguro: variaveis.SMTP_SEGURO,
      credenciais: variaveis.SMTP_CREDENCIAIS,
    },
    emailRemetente: variaveis.EMAIL_REMETENTE,
  };
}

/** Os dois vazios: sem autenticação (null). Só um deles: configuração incompleta (undefined). */
function credenciaisSmtp(
  usuario: string | null,
  senha: string | null,
): CredenciaisSmtp | null | undefined {
  if (usuario === null && senha === null) return null;
  if (usuario !== null && senha !== null) return { usuario, senha };
  return undefined;
}
