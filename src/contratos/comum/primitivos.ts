/**
 * Tipos básicos reutilizados por todos os contratos.
 *
 * Regras gerais dos contratos (valem para todos os arquivos desta pasta):
 * - Importam apenas `zod` (versão 4) e outros arquivos de `contratos/`.
 * - Não fazem conversão de tipo: o tipo de entrada e o de saída de cada esquema são iguais.
 *   A única normalização permitida é `.trim()` em textos.
 * - Valores monetários são inteiros em centavos.
 * - Datas trafegam como texto ISO 8601 em UTC (ex: `2026-11-14T22:30:00.000Z`).
 * - Identificadores de entidades são o ObjectId do MongoDB em texto (24 caracteres hexadecimais).
 */
import { z } from 'zod';

import { SLUGS_RESERVADOS } from './slugs-reservados';

/** Fuso usado para horário de funcionamento e fechamento do faturamento diário (RF23). */
export const FUSO_HORARIO_PADRAO = 'America/Sao_Paulo';

// ---------------------------------------------------------------------------
// Identificador
// ---------------------------------------------------------------------------

export const idSchema = z
  .string()
  .regex(/^[0-9a-f]{24}$/, 'Identificador inválido.');
export type Id = z.infer<typeof idSchema>;

// ---------------------------------------------------------------------------
// Data e hora
// ---------------------------------------------------------------------------

/** Instante em ISO 8601 UTC, como devolvido por `Date.prototype.toISOString()`. */
export const dataHoraSchema = z.iso.datetime();
export type DataHora = z.infer<typeof dataHoraSchema>;

/** Hora do dia no formato `HH:mm` (00:00 a 23:59), no fuso `FUSO_HORARIO_PADRAO`. */
export const horaSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora inválida. Use o formato HH:mm.');
export type Hora = z.infer<typeof horaSchema>;

// ---------------------------------------------------------------------------
// Dinheiro
// ---------------------------------------------------------------------------

/** Teto de sanidade para qualquer valor monetário: R$ 100.000,00. */
export const VALOR_MAXIMO_CENTAVOS = 10_000_000;

/** Valor monetário em centavos inteiros, maior ou igual a zero. */
export const centavosSchema = z
  .number()
  .int('O valor deve ser um número inteiro de centavos.')
  .min(0, 'O valor não pode ser negativo.')
  .max(VALOR_MAXIMO_CENTAVOS, 'O valor é maior que o permitido.');
export type Centavos = z.infer<typeof centavosSchema>;

// ---------------------------------------------------------------------------
// Slug da loja (RF21)
// ---------------------------------------------------------------------------

export const SLUG_TAMANHO_MINIMO = 3;
export const SLUG_TAMANHO_MAXIMO = 40;

/**
 * Formato do slug: letras minúsculas, números e hífen, de 3 a 40 caracteres.
 * Suposição registrada em ARQUITETURA.md: começa e termina com letra ou número.
 * Use este esquema para ler o slug de uma URL.
 */
export const formatoSlugSchema = z
  .string()
  .min(SLUG_TAMANHO_MINIMO, 'O endereço da loja deve ter pelo menos 3 caracteres.')
  .max(SLUG_TAMANHO_MAXIMO, 'O endereço da loja deve ter no máximo 40 caracteres.')
  .regex(
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
    'Use apenas letras minúsculas, números e hífen, começando e terminando com letra ou número.',
  );

/** Slug aceito no cadastro: formato válido e fora da lista de palavras reservadas. */
export const slugSchema = formatoSlugSchema.refine(
  (slug) => !SLUGS_RESERVADOS.includes(slug),
  'Este endereço é reservado pelo sistema. Escolha outro.',
);
export type Slug = z.infer<typeof slugSchema>;

// ---------------------------------------------------------------------------
// Credenciais
// ---------------------------------------------------------------------------

/**
 * E-mail. O back-end compara e grava sempre em minúsculas; o front-end envia sem espaços nas pontas.
 */
export const emailSchema = z
  .email('E-mail inválido.')
  .max(254, 'O e-mail deve ter no máximo 254 caracteres.');
export type Email = z.infer<typeof emailSchema>;

export const SENHA_TAMANHO_MINIMO = 8;
export const SENHA_TAMANHO_MAXIMO = 128;

/**
 * rc.3, item 1 (respostas R3-1 (a) e R3-2 (a) do dono, 06/12/2026; ARQUITETURA.md, seção 12.13): critérios de
 * força de toda senha nova, na ordem do checklist do front-end (fatia F61). `rotulo` é o texto do checklist;
 * `mensagem`, o erro de validação. O `senhaSchema` aplica exatamente estes padrões.
 */
export const REGRAS_FORCA_SENHA = [
  {
    chave: 'tamanho',
    rotulo: 'Pelo menos 8 caracteres',
    mensagem: 'A senha deve ter pelo menos 8 caracteres.',
    padrao: /^[\s\S]{8,}$/,
  },
  {
    chave: 'maiuscula',
    rotulo: 'Uma letra maiúscula',
    mensagem: 'A senha deve ter pelo menos uma letra maiúscula.',
    padrao: /\p{Lu}/u,
  },
  {
    chave: 'minuscula',
    rotulo: 'Uma letra minúscula',
    mensagem: 'A senha deve ter pelo menos uma letra minúscula.',
    padrao: /\p{Ll}/u,
  },
  {
    chave: 'numero',
    rotulo: 'Um número',
    mensagem: 'A senha deve ter pelo menos um número.',
    padrao: /\d/,
  },
] as const;

/**
 * Senha nova: cadastro (RF21), redefinição (RF22) e troca pelo perfil (RF39), de lojista e de Super Admin
 * (resposta R3-2 (a)). De 8 a 128 caracteres, com os critérios de `REGRAS_FORCA_SENHA` (resposta R3-1 (a)).
 * O login e a senha atual da troca não usam este esquema: senha antiga continua entrando.
 */
export const senhaSchema = z
  .string()
  .max(SENHA_TAMANHO_MAXIMO, 'A senha deve ter no máximo 128 caracteres.')
  .regex(REGRAS_FORCA_SENHA[0].padrao, REGRAS_FORCA_SENHA[0].mensagem)
  .regex(REGRAS_FORCA_SENHA[1].padrao, REGRAS_FORCA_SENHA[1].mensagem)
  .regex(REGRAS_FORCA_SENHA[2].padrao, REGRAS_FORCA_SENHA[2].mensagem)
  .regex(REGRAS_FORCA_SENHA[3].padrao, REGRAS_FORCA_SENHA[3].mensagem);
export type Senha = z.infer<typeof senhaSchema>;

// ---------------------------------------------------------------------------
// Contato e endereço
// ---------------------------------------------------------------------------

/** Telefone brasileiro só com dígitos: DDD + número (10 ou 11 dígitos). Sem máscara e sem +55. */
export const telefoneSchema = z
  .string()
  .regex(/^\d{10,11}$/, 'Telefone inválido. Informe DDD e número, apenas dígitos.');
export type Telefone = z.infer<typeof telefoneSchema>;

/**
 * CPF só com dígitos (11), sem máscara, com os dois dígitos verificadores conferidos; 11 dígitos iguais são
 * recusados. Pós-lançamento (decisão do dono R5-5, 11/12/2026; ARQUITETURA.md, seção 12.13): pedido no checkout
 * só para pagar com PIX quando o provedor exige o CPF do pagador (PagBank). **Nunca é gravado** (banco, fila, log,
 * evento nem resposta): vai só ao provedor, na criação da cobrança.
 */
export const cpfSchema = z
  .string()
  .trim()
  .regex(/^\d{11}$/, 'Informe os 11 números do CPF.')
  .refine((cpf) => {
    if (/^(\d)\1{10}$/.test(cpf)) return false;
    const digitos = [...cpf].map(Number);
    /** Dígito verificador sobre os `quantidade` primeiros dígitos, com pesos de `quantidade + 1` até 2. */
    const verificador = (quantidade: number) => {
      const soma = digitos
        .slice(0, quantidade)
        .reduce((total, digito, indice) => total + digito * (quantidade + 1 - indice), 0);
      return ((soma * 10) % 11) % 10;
    };
    return verificador(9) === digitos[9] && verificador(10) === digitos[10];
  }, 'CPF inválido. Confira os números.');
export type Cpf = z.infer<typeof cpfSchema>;

/** CEP só com dígitos (8 dígitos). */
export const cepSchema = z.string().regex(/^\d{8}$/, 'CEP inválido. Informe os 8 dígitos.');
export type Cep = z.infer<typeof cepSchema>;

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export const ufSchema = z.enum(UFS, 'UF inválida.');
export type Uf = z.infer<typeof ufSchema>;

/** rc.3, item 10 (resposta R3-4 (b) do dono, 06/12/2026): valor gravado quando o endereço não tem número. */
export const SEM_NUMERO = 'S/N';

/**
 * Número do endereço **na entrada** (dados da loja e checkout; resposta R3-4 (b)): só dígitos, de 1 a 10, ou
 * `SEM_NUMERO`. As saídas continuam aceitando o texto livre dos endereços gravados antes da rc.3 (sem migração).
 */
export const numeroEnderecoEntradaSchema = z
  .string()
  .trim()
  .regex(/^(\d{1,10}|S\/N)$/, 'Informe o número só com dígitos, ou marque "Sem número".');
export type NumeroEnderecoEntrada = z.infer<typeof numeroEnderecoEntradaSchema>;

// ---------------------------------------------------------------------------
// Aparência (RF12)
// ---------------------------------------------------------------------------

/** Cor aplicada às lojas que ainda não escolheram a própria (suposição registrada). */
export const COR_PRINCIPAL_PADRAO = '#C2410C';

/** Cor hexadecimal no formato `#RRGGBB`. */
export const corHexSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida. Use o formato #RRGGBB.');

/** Padrões decorativos do fundo do cardápio (RF35). `nenhum` = fundo liso, o padrão. */
export const PADROES_FUNDO = [
  'nenhum',
  'bolinhas',
  'pontilhado',
  'quadriculado',
  'listras',
  'xadrez',
  'ondas',
  'losangos',
  'circulos',
] as const;
export const padraoFundoSchema = z.enum(PADROES_FUNDO, 'Padrão de fundo inválido.');
export type PadraoFundo = z.infer<typeof padraoFundoSchema>;
/** Padrão das lojas que ainda não escolheram (e dos documentos antigos, sem o campo). */
export const PADRAO_FUNDO_PADRAO: PadraoFundo = 'nenhum';

/**
 * Estilos do cabeçalho do cardápio (RF36). `toldo` = faixa na cor da loja com borda de toldo (o de sempre).
 * - `capa`: foto de capa larga com o logo sobreposto na borda de baixo.
 * - `compacto`: barra baixa com logo pequeno e nome, que fica fixa no topo ao rolar.
 * - `cartao`: cartão flutuante com logo, nome e situação, sobre a capa ou a cor da loja.
 * - `parallax`: capa alta que rola mais devagar que o conteúdo.
 * Sem foto de capa, `capa`, `cartao` e `parallax` usam a cor principal (com o padrão de fundo, se houver).
 */
export const ESTILOS_CABECALHO = ['toldo', 'capa', 'compacto', 'cartao', 'parallax'] as const;
export const estiloCabecalhoSchema = z.enum(ESTILOS_CABECALHO, 'Estilo de cabeçalho inválido.');
export type EstiloCabecalho = z.infer<typeof estiloCabecalhoSchema>;
/** Estilo das lojas que ainda não escolheram (e dos documentos antigos, sem o campo). */
export const ESTILO_CABECALHO_PADRAO: EstiloCabecalho = 'toldo';
export type CorHex = z.infer<typeof corHexSchema>;

// ---------------------------------------------------------------------------
// Prazo de aceite (RF37, seção 5.7), rc.3: usado pela loja e pelo pedido
// ---------------------------------------------------------------------------

export const PRAZO_ACEITE_MINIMO_MINUTOS = 5;
export const PRAZO_ACEITE_MAXIMO_MINUTOS = 60;
/** RF37: toda loja começa com 15 minutos. */
export const PRAZO_ACEITE_PADRAO_MINUTOS = 15;

/** RF37: prazo de aceite em minutos inteiros, de 5 a 60. Não existe valor que desligue o cancelamento. */
export const prazoAceiteMinutosSchema = z
  .number()
  .int('Informe o prazo em minutos inteiros.')
  .min(PRAZO_ACEITE_MINIMO_MINUTOS, 'O prazo de aceite deve ser de pelo menos 5 minutos.')
  .max(PRAZO_ACEITE_MAXIMO_MINUTOS, 'O prazo de aceite deve ser de no máximo 60 minutos.');
export type PrazoAceiteMinutos = z.infer<typeof prazoAceiteMinutosSchema>;

// ---------------------------------------------------------------------------
// Entrega por raio (RF11, RF16, seção 5.8; decidido pelo dono em 12/12/2026), usada pela loja, pela entrega e
// pelo pedido. Fica aqui para os contratos de lojas, entregas e pedidos não se importarem em ciclo.
// ---------------------------------------------------------------------------

/** RF11 (p2, p21): como a loja calcula a entrega; só um ativo por vez. Lojas antigas, sem o campo, são `bairro`. */
export const MODOS_ENTREGA = ['bairro', 'raio'] as const;
export const modoEntregaSchema = z.enum(MODOS_ENTREGA, 'Modo de entrega inválido.');
export type ModoEntrega = z.infer<typeof modoEntregaSchema>;
export const MODO_ENTREGA_PADRAO: ModoEntrega = 'bairro';

/**
 * Ponto no mapa em graus decimais (WGS 84), como o pino o devolve. Ponto da loja e Ponto de entrega (p19).
 * Coordenadas de pessoa são dado pessoal (RNF09): trafegam só no corpo da requisição, nunca em caminho, query
 * string nem log (S6-6).
 */
export const coordenadasSchema = z.object({
  latitude: z
    .number('Latitude inválida.')
    .min(-90, 'Latitude inválida.')
    .max(90, 'Latitude inválida.'),
  longitude: z
    .number('Longitude inválida.')
    .min(-180, 'Longitude inválida.')
    .max(180, 'Longitude inválida.'),
});
export type Coordenadas = z.infer<typeof coordenadasSchema>;
