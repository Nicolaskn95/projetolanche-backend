import { z } from 'zod';

import { rotaReceberWebhookPixPagBank } from '../../contratos';
import { problemasDeProducao } from './regras-producao';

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

const textoObrigatorioSchema = z.string().min(1, 'Informe um valor.');

// Decimal com ponto (ex.: 1.3), no mínimo 1: a contingência nunca encurta a linha reta (p10, S6-2).
const fatorSchema = z
  .string()
  .regex(/^\d+(\.\d+)?$/, 'Use um número decimal com ponto, como 1.3.')
  .transform(Number)
  .pipe(z.number().min(1, 'Use um valor maior ou igual a 1.'));

const urlHttpSchema = z.url({ protocol: /^https?$/ });

// Base que recebe "/" + resto do caminho: sem barra no fim, para não gerar "//".
const urlBaseSchema = urlHttpSchema.refine(
  (url) => !url.endsWith('/'),
  'Não termine com barra.',
);

// 32 bytes em base64 (AES-256): o tamanho certo é conferido pelo decodificador do Node.
const chaveAes256Schema = z
  .string()
  .refine(
    (chave) =>
      /^[A-Za-z0-9+/]+={0,2}$/.test(chave) &&
      Buffer.from(chave, 'base64').length === 32,
    'Use 32 bytes em base64.',
  );

const ambienteSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']),
    PORTA: portaSchema,
    URL_FRONTEND: urlHttpSchema,
    QUANTIDADE_PROXIES_CONFIAVEIS: inteiroSchema,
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
    ARMAZENAMENTO_CHAVE_ACESSO: textoObrigatorioSchema,
    ARMAZENAMENTO_CHAVE_SECRETA: textoObrigatorioSchema,
    ARMAZENAMENTO_BUCKET: textoObrigatorioSchema,
    ARMAZENAMENTO_ENDPOINT: urlHttpSchema,
    ARMAZENAMENTO_REGIAO: textoObrigatorioSchema,
    ARMAZENAMENTO_ESTILO_CAMINHO: booleanoSchema,
    // A URL pública é ARMAZENAMENTO_URL_PUBLICA + "/" + chave (ARQUITETURA.md, seção 10).
    ARMAZENAMENTO_URL_PUBLICA: urlBaseSchema,
    // A consulta é VIACEP_URL + "/" + cep + "/json/" (ARQUITETURA.md, seção 9.2; RF16).
    VIACEP_URL: urlBaseSchema,
    // Reservas do ViaCEP, nesta ordem (RNF16): BRASILAPI_URL + "/" + cep e OPENCEP_URL + "/" + cep.
    BRASILAPI_URL: urlBaseSchema,
    OPENCEP_URL: urlBaseSchema,
    // Etapa 3 (seção 9.2): PIX.
    URL_API_PUBLICA: urlBaseSchema,
    CRIPTOGRAFIA_CHAVE_CREDENCIAIS: chaveAes256Schema,
    MERCADO_PAGO_ID_CLIENTE: textoObrigatorioSchema,
    MERCADO_PAGO_SEGREDO_CLIENTE: textoObrigatorioSchema,
    MERCADO_PAGO_SEGREDO_WEBHOOK: textoObrigatorioSchema,
    MERCADO_PAGO_URL_API: urlBaseSchema,
    MERCADO_PAGO_URL_AUTORIZACAO: urlBaseSchema,
    PAGBANK_ID_CLIENTE: textoObrigatorioSchema,
    PAGBANK_SEGREDO_CLIENTE: textoObrigatorioSchema,
    PAGBANK_TOKEN_PLATAFORMA: textoObrigatorioSchema,
    PAGBANK_URL_API: urlBaseSchema,
    PAGBANK_URL_AUTORIZACAO: urlBaseSchema,
    MERCADO_PAGO_EMAIL_PAGADOR: z.email('Use um endereço de e-mail.'),
    // Só para teste local: "APRO" aprova a order de teste. Vazio = não enviar.
    MERCADO_PAGO_NOME_PAGADOR: textoOpcionalSchema,
    // Etapa 6 (seção 9.2): assinatura do SaaS, na conta do dono da plataforma (RNF05 (b)).
    MERCADO_PAGO_ASSINATURA_TOKEN_ACESSO: textoObrigatorioSchema,
    MERCADO_PAGO_ASSINATURA_SEGREDO_WEBHOOK: textoObrigatorioSchema,
    // Etapa 4 (seção 9.2): Evolution API do WhatsApp.
    EVOLUTION_URL: urlBaseSchema,
    EVOLUTION_CHAVE_API: textoObrigatorioSchema,
    EVOLUTION_URL_RETORNO: urlBaseSchema,
    // Etapa 7 (seção 11.43): GlitchTip. Vazio ou ausente = desligado, sem chamada de rede.
    REGISTRO_ERROS_DSN: textoOpcionalSchema.pipe(urlHttpSchema.nullable()),
    // Seção 11.44: destino dos alertas de fila e de webhook. Vazio = só log e GlitchTip.
    ALERTA_EMAIL_DESTINO: textoOpcionalSchema.pipe(
      z.email('Use um endereço de e-mail.').nullable(),
    ),
    // Seção 9.9 (taxa por raio): serviços de mapas, opcionais; vazios, as portas ficam "indisponíveis" (p6, p9).
    GEOCODIFICACAO_URL: textoOpcionalSchema.pipe(urlBaseSchema.nullable()),
    GEOCODIFICACAO_CHAVE: textoOpcionalSchema,
    ROTAS_URL: textoOpcionalSchema.pipe(urlBaseSchema.nullable()),
    ROTAS_CHAVE: textoOpcionalSchema,
    // Parâmetro interno da plataforma (S6-2); invisível ao lojista.
    ENTREGA_FATOR_CORRECAO_CONTINGENCIA: fatorSchema,
  })
  .transform(({ SMTP_USUARIO, SMTP_SENHA, ...variaveis }, contexto) => {
    const problemas = problemasDeProducao({ ...variaveis });
    for (const problema of problemas) {
      contexto.addIssue({
        code: 'custom',
        path: [problema.variavel],
        message: problema.mensagem,
      });
    }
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

/** Armazenamento S3 das imagens: MinIO local, Cloudflare R2 em produção (seção 10). */
export interface ConfiguracaoArmazenamento {
  readonly endpoint: string;
  readonly regiao: string;
  readonly bucket: string;
  readonly chaveAcesso: string;
  readonly chaveSecreta: string;
  /** Endereço no estilo caminho (`endpoint/bucket/chave`): `true` no MinIO, `false` no R2. */
  readonly estiloCaminho: boolean;
  /** Base das URLs públicas das imagens, sem barra no fim. */
  readonly urlPublica: string;
}

/** Aplicação da plataforma no Mercado Pago (RF29, RNF08); o resto do sistema não lê isto. */
export interface ConfiguracaoMercadoPago {
  readonly idCliente: string;
  readonly segredoCliente: string;
  readonly segredoWebhook: string;
  /** Base da API, sem barra no fim. */
  readonly urlApi: string;
  /** Página de autorização OAuth, sem barra no fim. */
  readonly urlAutorizacao: string;
  /** E-mail fixo do pagador: o RF04 não coleta e-mail do cliente (RNF09). */
  readonly emailPagador: string;
  /** Só para teste local ("APRO" aprova a order de teste); null = não enviar. */
  readonly nomePagador: string | null;
}

/** Aplicação da plataforma no PagBank (RF29, RNF08); o resto do sistema não lê isto. */
export interface ConfiguracaoPagBank {
  readonly idCliente: string;
  readonly segredoCliente: string;
  /** Token da conta da plataforma, `Authorization: Bearer` nas chamadas de token (R5-10). Nunca em log. */
  readonly tokenPlataforma: string;
  /** Base da API, sem barra no fim. */
  readonly urlApi: string;
  /** Página de autorização OAuth (Connect), sem barra no fim. */
  readonly urlAutorizacao: string;
  /** URL que o PagBank notifica: `URL_API_PUBLICA` + rota do webhook. */
  readonly urlNotificacao: string;
  /** E-mail fixo do comprador (S5-12): o mesmo `MERCADO_PAGO_EMAIL_PAGADOR`, sem dado do cliente. */
  readonly emailPagador: string;
}

/**
 * Conta do SaaS no Mercado Pago, só para a cobrança da mensalidade (RF32, RNF05 (b)); a base da API é
 * a mesma do PIX (`mercadoPago.urlApi`). Nunca em log (RNF08).
 */
export interface ConfiguracaoMercadoPagoAssinatura {
  readonly tokenAcesso: string;
  readonly segredoWebhook: string;
}

/** Evolution API do WhatsApp (RF30, RNF04); o resto do sistema não lê isto. */
export interface ConfiguracaoEvolution {
  /** Base da API, sem barra no fim. */
  readonly url: string;
  /** Chave global, enviada no cabeçalho `apikey`. Nunca em log (RNF08). */
  readonly chaveApi: string;
  /** Base da API como a Evolution a alcança, sem barra no fim: URL do webhook de cada instância. */
  readonly urlRetorno: string;
}

/** Um serviço de mapas (geocodificação ou rotas); o provedor é detalhe do adaptador (R6-1, R6-2). */
export interface ConfiguracaoServicoMapa {
  /** Base da API, sem barra no fim; `null` = sem provedor, a porta fica "indisponível". */
  readonly url: string | null;
  /** Chave do serviço. Nunca em log (RNF08). */
  readonly chave: string | null;
}

export interface Configuracao {
  readonly ambiente: 'development' | 'test' | 'production';
  readonly porta: number;
  readonly urlFrontend: string;
  /** Saltos de proxy em que a API confia para ler o IP do cliente (`trust proxy`, seção 5.2). */
  readonly quantidadeProxiesConfiaveis: number;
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
  readonly armazenamento: ConfiguracaoArmazenamento;
  /** Base da API do ViaCEP, sem barra no fim (RF16, RNF16). */
  readonly viacepUrl: string;
  /** Base da BrasilAPI (`/api/cep/v1`), sem barra no fim: a 2ª da cadeia de CEP (RNF16). */
  readonly brasilapiUrl: string;
  /** Base da OpenCEP (`/v1`), sem barra no fim: a 3ª da cadeia de CEP (RNF16). */
  readonly opencepUrl: string;
  /** Endereço público da API, sem barra no fim: base da URL de notificação do provedor PIX. */
  readonly urlApiPublica: string;
  /** Chave AES-256-GCM das credenciais OAuth dos lojistas: 32 bytes em base64 (RNF08). */
  readonly criptografiaChaveCredenciais: string;
  readonly mercadoPago: ConfiguracaoMercadoPago;
  readonly pagBank: ConfiguracaoPagBank;
  readonly mercadoPagoAssinatura: ConfiguracaoMercadoPagoAssinatura;
  readonly evolution: ConfiguracaoEvolution;
  /** DSN do projeto do back-end no GlitchTip (RNF13); `null` = serviço de erros desligado. Nunca em log. */
  readonly registroErrosDsn: string | null;
  readonly alertaEmailDestino: string | null;
  readonly geocodificacao: ConfiguracaoServicoMapa;
  readonly rotas: ConfiguracaoServicoMapa;
  /** Fator da Estimativa por contingência (p9, p10), >= 1. */
  readonly entregaFatorCorrecaoContingencia: number;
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
    quantidadeProxiesConfiaveis: variaveis.QUANTIDADE_PROXIES_CONFIAVEIS,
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
    armazenamento: {
      endpoint: variaveis.ARMAZENAMENTO_ENDPOINT,
      regiao: variaveis.ARMAZENAMENTO_REGIAO,
      bucket: variaveis.ARMAZENAMENTO_BUCKET,
      chaveAcesso: variaveis.ARMAZENAMENTO_CHAVE_ACESSO,
      chaveSecreta: variaveis.ARMAZENAMENTO_CHAVE_SECRETA,
      estiloCaminho: variaveis.ARMAZENAMENTO_ESTILO_CAMINHO,
      urlPublica: variaveis.ARMAZENAMENTO_URL_PUBLICA,
    },
    viacepUrl: variaveis.VIACEP_URL,
    brasilapiUrl: variaveis.BRASILAPI_URL,
    opencepUrl: variaveis.OPENCEP_URL,
    urlApiPublica: variaveis.URL_API_PUBLICA,
    criptografiaChaveCredenciais: variaveis.CRIPTOGRAFIA_CHAVE_CREDENCIAIS,
    mercadoPago: {
      idCliente: variaveis.MERCADO_PAGO_ID_CLIENTE,
      segredoCliente: variaveis.MERCADO_PAGO_SEGREDO_CLIENTE,
      segredoWebhook: variaveis.MERCADO_PAGO_SEGREDO_WEBHOOK,
      urlApi: variaveis.MERCADO_PAGO_URL_API,
      urlAutorizacao: variaveis.MERCADO_PAGO_URL_AUTORIZACAO,
      emailPagador: variaveis.MERCADO_PAGO_EMAIL_PAGADOR,
      nomePagador: variaveis.MERCADO_PAGO_NOME_PAGADOR,
    },
    pagBank: {
      idCliente: variaveis.PAGBANK_ID_CLIENTE,
      segredoCliente: variaveis.PAGBANK_SEGREDO_CLIENTE,
      tokenPlataforma: variaveis.PAGBANK_TOKEN_PLATAFORMA,
      urlApi: variaveis.PAGBANK_URL_API,
      urlAutorizacao: variaveis.PAGBANK_URL_AUTORIZACAO,
      urlNotificacao:
        variaveis.URL_API_PUBLICA + rotaReceberWebhookPixPagBank.caminho,
      emailPagador: variaveis.MERCADO_PAGO_EMAIL_PAGADOR,
    },
    mercadoPagoAssinatura: {
      tokenAcesso: variaveis.MERCADO_PAGO_ASSINATURA_TOKEN_ACESSO,
      segredoWebhook: variaveis.MERCADO_PAGO_ASSINATURA_SEGREDO_WEBHOOK,
    },
    evolution: {
      url: variaveis.EVOLUTION_URL,
      chaveApi: variaveis.EVOLUTION_CHAVE_API,
      urlRetorno: variaveis.EVOLUTION_URL_RETORNO,
    },
    registroErrosDsn: variaveis.REGISTRO_ERROS_DSN,
    alertaEmailDestino: variaveis.ALERTA_EMAIL_DESTINO,
    geocodificacao: {
      url: variaveis.GEOCODIFICACAO_URL,
      chave: variaveis.GEOCODIFICACAO_CHAVE,
    },
    rotas: { url: variaveis.ROTAS_URL, chave: variaveis.ROTAS_CHAVE },
    entregaFatorCorrecaoContingencia:
      variaveis.ENTREGA_FATOR_CORRECAO_CONTINGENCIA,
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
