/**
 * Etapa 1 - RF23 (dados e horário da loja) e RF12 (logo e cor principal).
 * Etapa 2 - RF24 (pausa de pedidos) e RF25 (pedido mínimo e tempos estimados).
 * rc.3 - RF37 (prazo de aceite), item 14 (faixas da coluna Novo), item 12 (CEP do painel), item 10 (número do
 * endereço). Plano em `etapas/pos-lancamento/`.
 * Taxa por raio (12/12/2026) - RF11: modo de entrega e Ponto da loja na loja do painel; ponto gravado com o endereço.
 *
 * Todas as rotas daqui são do painel: a loja é sempre a da sessão (`tenantId` do token de acesso).
 * Nenhuma rota recebe identificador de loja.
 */
import { z } from 'zod';

import { CAMPO_ARQUIVO_IMAGEM } from '../comum/imagens';
import {
  centavosSchema,
  cepSchema,
  coordenadasSchema,
  modoEntregaSchema,
  corHexSchema,
  estiloCabecalhoSchema,
  padraoFundoSchema,
  horaSchema,
  idSchema,
  numeroEnderecoEntradaSchema,
  prazoAceiteMinutosSchema,
  telefoneSchema,
  ufSchema,
} from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';

// ---------------------------------------------------------------------------
// Horário de funcionamento (RF23)
// ---------------------------------------------------------------------------

/** Dias da semana, na ordem de `Date.prototype.getDay()` (0 = domingo). */
export const DIAS_SEMANA = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
] as const;
export type DiaSemana = (typeof DIAS_SEMANA)[number];

/** Quantidade máxima de faixas de horário em um mesmo dia (suposição registrada). */
export const MAXIMO_FAIXAS_POR_DIA = 4;

/**
 * Uma faixa de funcionamento. Pertence ao dia em que abre.
 *
 * - `fechamento` maior que `abertura`: abre e fecha no mesmo dia (ex: 11:00 a 14:00).
 * - `fechamento` menor que `abertura`: atravessa a meia-noite e fecha no dia seguinte
 *   (ex: sexta 18:00 a 02:00 fecha no sábado às 02:00).
 * - `fechamento` igual a `abertura` não é aceito. Loja aberta 24 horas usa duas faixas
 *   emendadas (ex: 00:00 a 12:00 e 12:00 a 00:00).
 *
 * O instante de `fechamento` já é fechado: 18:00 a 22:00 atende até 21:59.
 */
export const faixaHorarioSchema = z
  .object({
    abertura: horaSchema,
    fechamento: horaSchema,
  })
  .refine((faixa) => faixa.abertura !== faixa.fechamento, {
    error: 'A hora de fechamento deve ser diferente da hora de abertura.',
    path: ['fechamento'],
  });
export type FaixaHorario = z.infer<typeof faixaHorarioSchema>;

const faixasDoDiaSchema = z
  .array(faixaHorarioSchema)
  .max(MAXIMO_FAIXAS_POR_DIA, 'Cada dia aceita no máximo 4 faixas de horário.');

/**
 * Horário de funcionamento da semana. Os sete dias estão sempre presentes;
 * lista vazia significa que a loja não abre naquele dia.
 *
 * Sobreposição de faixas (no mesmo dia ou com a faixa do dia anterior que atravessa a meia-noite)
 * é regra de negócio verificada no servidor: erro HORARIOS_SOBREPOSTOS.
 */
export const horariosSemanaSchema = z.object({
  domingo: faixasDoDiaSchema,
  segunda: faixasDoDiaSchema,
  terca: faixasDoDiaSchema,
  quarta: faixasDoDiaSchema,
  quinta: faixasDoDiaSchema,
  sexta: faixasDoDiaSchema,
  sabado: faixasDoDiaSchema,
});
export type HorariosSemana = z.infer<typeof horariosSemanaSchema>;

// ---------------------------------------------------------------------------
// Endereço da loja
// ---------------------------------------------------------------------------

export const enderecoLojaSchema = z.object({
  cep: cepSchema,
  logradouro: z
    .string()
    .trim()
    .min(1, 'Informe a rua.')
    .max(120, 'A rua deve ter no máximo 120 caracteres.'),
  numero: z
    .string()
    .trim()
    .min(1, 'Informe o número.')
    .max(10, 'O número deve ter no máximo 10 caracteres.'),
  complemento: z
    .string()
    .trim()
    .min(1, 'Deixe o complemento sem valor quando não houver.')
    .max(60, 'O complemento deve ter no máximo 60 caracteres.')
    .nullable(),
  bairro: z
    .string()
    .trim()
    .min(1, 'Informe o bairro.')
    .max(80, 'O bairro deve ter no máximo 80 caracteres.'),
  cidade: z
    .string()
    .trim()
    .min(1, 'Informe a cidade.')
    .max(80, 'A cidade deve ter no máximo 80 caracteres.'),
  uf: ufSchema,
});
export type EnderecoLoja = z.infer<typeof enderecoLojaSchema>;

/**
 * rc.3, item 10 (resposta R3-4 (b)): endereço da loja **na entrada**. O número é só dígitos ou `SEM_NUMERO`;
 * a saída (`enderecoLojaSchema`) continua aceitando o texto livre gravado antes da rc.3.
 */
export const enderecoLojaEntradaSchema = enderecoLojaSchema.extend({
  numero: numeroEnderecoEntradaSchema,
});
export type EnderecoLojaEntrada = z.infer<typeof enderecoLojaEntradaSchema>;

// ---------------------------------------------------------------------------
// Faixas da coluna Novo (rc.3, item 14)
// ---------------------------------------------------------------------------

const percentualFaixaAceiteSchema = z
  .number()
  .int('Informe um percentual inteiro.')
  .min(0, 'O percentual não pode ser negativo.')
  .max(99, 'O percentual deve ser menor que 100.');

/**
 * Item 14 da rc.3 (dono, 06/12/2026): início das faixas amarela e vermelha da coluna Novo do Kanban, em % do
 * prazo de aceite do pedido (RF37). Única regra: amarelo antes do vermelho e os dois abaixo de 100%.
 */
export const faixasAceiteSchema = z
  .object({
    percentualAmarelo: percentualFaixaAceiteSchema,
    percentualVermelho: percentualFaixaAceiteSchema,
  })
  .refine((faixas) => faixas.percentualAmarelo < faixas.percentualVermelho, {
    error: 'O amarelo deve começar antes do vermelho.',
    path: ['percentualVermelho'],
  });
export type FaixasAceite = z.infer<typeof faixasAceiteSchema>;

/** Padrão das lojas novas e dos documentos antigos, sem o campo: 3 e 6 min no prazo de 15. */
export const FAIXAS_ACEITE_PADRAO = { percentualAmarelo: 20, percentualVermelho: 40 } as const;

// ---------------------------------------------------------------------------
// Regras de pedido (RF25), etapa 2
// ---------------------------------------------------------------------------

export const TEMPO_ESTIMADO_MINIMO_MINUTOS = 1;
export const TEMPO_ESTIMADO_MAXIMO_MINUTOS = 240;

/** Tempo estimado em minutos inteiros, de 1 a 240 (suposição registrada). */
export const tempoEstimadoMinutosSchema = z
  .number()
  .int('Informe o tempo em minutos inteiros.')
  .min(TEMPO_ESTIMADO_MINIMO_MINUTOS, 'O tempo estimado deve ser de pelo menos 1 minuto.')
  .max(TEMPO_ESTIMADO_MAXIMO_MINUTOS, 'O tempo estimado deve ser de no máximo 240 minutos.');
export type TempoEstimadoMinutos = z.infer<typeof tempoEstimadoMinutosSchema>;

// ---------------------------------------------------------------------------
// Loja vista pelo painel
// ---------------------------------------------------------------------------

export const lojaPainelSchema = z.object({
  /** É o `tenantId`. */
  id: idSchema,
  nome: z.string(),
  /** Não muda depois do cadastro (RF21). */
  slug: z.string(),
  /** URL pública do logo em WebP, ou `null` se a loja ainda não enviou. */
  logoUrl: z.url().nullable(),
  corPrincipal: corHexSchema,
  /** RF35: padrão decorativo do fundo do cardápio. */
  padraoFundo: padraoFundoSchema,
  /** RF36: estilo do cabeçalho do cardápio. */
  estiloCabecalho: estiloCabecalhoSchema,
  /** RF36: URL pública da foto de capa em WebP, ou `null` se a loja não enviou. */
  capaUrl: z.url().nullable(),
  /** `null` até o lojista preencher os dados da loja. */
  telefone: telefoneSchema.nullable(),
  /** `null` até o lojista preencher os dados da loja. */
  endereco: enderecoLojaSchema.nullable(),
  horarios: horariosSemanaSchema,
  /** Etapa 2 (RF24): pausa manual do recebimento de pedidos, independente do horário. */
  pausada: z.boolean(),
  /** Etapa 2 (RF25): mínimo do subtotal, em centavos, sem desconto e sem taxa. Zero = sem mínimo. */
  pedidoMinimo: centavosSchema,
  /** Etapa 2 (RF25): `null` = não informado. */
  tempoEstimadoEntregaMinutos: tempoEstimadoMinutosSchema.nullable(),
  /** Etapa 2 (RF25): `null` = não informado. */
  tempoEstimadoRetiradaMinutos: tempoEstimadoMinutosSchema.nullable(),
  /** rc.3 (RF37): prazo de aceite. Vale para os pedidos que entrarem em `novo` depois de salvo (seção 5.7). */
  prazoAceiteMinutos: prazoAceiteMinutosSchema,
  /** rc.3 (item 14): faixas da coluna Novo do Kanban. */
  faixasAceite: faixasAceiteSchema,
  /**
   * Taxa por raio (RF11, p2; 12/12/2026): modo de entrega ativo. Lojas antigas são `bairro`. A configuração completa
   * do raio (faixas e raio) está em `rotaObterConfiguracaoEntrega` (`entregas/entrega-raio.contrato.ts`).
   */
  modoEntrega: modoEntregaSchema,
  /**
   * Taxa por raio (RF11, p11): Ponto da loja confirmado pelo lojista, origem de todas as rotas; `null` enquanto não
   * confirmado. Mostrado no formulário de endereço da loja para conferir ou arrastar.
   */
  pontoLoja: coordenadasSchema.nullable(),
});
export type LojaPainel = z.infer<typeof lojaPainelSchema>;

// ---------------------------------------------------------------------------
// Entradas
// ---------------------------------------------------------------------------

export const atualizarDadosLojaEntradaSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Informe o nome da loja.')
    .max(80, 'O nome da loja deve ter no máximo 80 caracteres.'),
  telefone: telefoneSchema,
  /** rc.3: número só dígitos ou `SEM_NUMERO` (resposta R3-4 (b)). */
  endereco: enderecoLojaEntradaSchema,
  /**
   * Taxa por raio (RF11, p11 e p12; 12/12/2026): Ponto da loja que o lojista conferiu ou arrastou no mapa, gravado
   * junto com o endereço. Ausente ou `null`: mantém o ponto gravado, salvo quando o endereço muda (regras em
   * `rotaAtualizarDadosLoja`).
   */
  pontoLoja: coordenadasSchema.nullable().optional(),
});
export type AtualizarDadosLojaEntrada = z.infer<typeof atualizarDadosLojaEntradaSchema>;

export const atualizarHorariosLojaEntradaSchema = z.object({
  horarios: horariosSemanaSchema,
});
export type AtualizarHorariosLojaEntrada = z.infer<typeof atualizarHorariosLojaEntradaSchema>;

export const atualizarCorPrincipalEntradaSchema = z.object({
  corPrincipal: corHexSchema,
});
export type AtualizarCorPrincipalEntrada = z.infer<typeof atualizarCorPrincipalEntradaSchema>;

export const atualizarPadraoFundoEntradaSchema = z.object({
  padraoFundo: padraoFundoSchema,
});
export type AtualizarPadraoFundoEntrada = z.infer<typeof atualizarPadraoFundoEntradaSchema>;

export const atualizarEstiloCabecalhoEntradaSchema = z.object({
  estiloCabecalho: estiloCabecalhoSchema,
});
export type AtualizarEstiloCabecalhoEntrada = z.infer<typeof atualizarEstiloCabecalhoEntradaSchema>;

export const definirLojaPausadaEntradaSchema = z.object({
  pausada: z.boolean(),
});
export type DefinirLojaPausadaEntrada = z.infer<typeof definirLojaPausadaEntradaSchema>;

export const atualizarRegrasPedidoEntradaSchema = z.object({
  pedidoMinimo: centavosSchema,
  tempoEstimadoEntregaMinutos: tempoEstimadoMinutosSchema.nullable(),
  tempoEstimadoRetiradaMinutos: tempoEstimadoMinutosSchema.nullable(),
});
export type AtualizarRegrasPedidoEntrada = z.infer<typeof atualizarRegrasPedidoEntradaSchema>;

export const atualizarPrazoAceiteEntradaSchema = z.object({
  prazoAceiteMinutos: prazoAceiteMinutosSchema,
});
export type AtualizarPrazoAceiteEntrada = z.infer<typeof atualizarPrazoAceiteEntradaSchema>;

export const atualizarFaixasAceiteEntradaSchema = z.object({
  faixasAceite: faixasAceiteSchema,
});
export type AtualizarFaixasAceiteEntrada = z.infer<typeof atualizarFaixasAceiteEntradaSchema>;

// ---------------------------------------------------------------------------
// Consulta de CEP do painel (rc.3, item 12)
// ---------------------------------------------------------------------------

/**
 * Item 12 da rc.3: resultado da consulta de CEP para o endereço da loja.
 * - `encontrado`: `logradouro` é `null` em CEP de cidade; `bairro` é `null` quando o serviço não devolve bairro.
 * - `nao_encontrado`: o serviço não conhece o CEP.
 * - `indisponivel`: os serviços estão fora do ar, lentos ou com resposta inválida. Nunca é erro HTTP.
 */
export const consultaCepPainelSchema = z.discriminatedUnion('situacao', [
  z.object({
    situacao: z.literal('encontrado'),
    endereco: z.object({
      cep: cepSchema,
      logradouro: z.string().nullable(),
      bairro: z.string().nullable(),
      cidade: z.string(),
      uf: ufSchema,
    }),
  }),
  z.object({ situacao: z.literal('nao_encontrado') }),
  z.object({ situacao: z.literal('indisponivel') }),
]);
export type ConsultaCepPainel = z.infer<typeof consultaCepPainelSchema>;

export const parametrosConsultaCepPainelSchema = z.object({ cep: cepSchema });
export type ParametrosConsultaCepPainel = z.infer<typeof parametrosConsultaCepPainelSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaObterLoja = {
  metodo: 'GET',
  caminho: '/api/painel/loja',
  acesso: 'lojista',
  descricao: 'Devolve os dados da loja da sessão.',
  entrada: {},
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaAtualizarDadosLoja = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/dados',
  acesso: 'lojista',
  descricao:
    'Substitui nome, telefone e endereço da loja (RF23). O slug não é alterável. Taxa por raio (RF11, p11 e p12; ' +
    '12/12/2026): com `pontoLoja`, grava o endereço e o ponto juntos, numa só atualização. Sem `pontoLoja` (ausente ou ' +
    '`null`): endereço igual ao gravado (mesmos cep, logradouro, numero, bairro, cidade e uf; o complemento não conta) ' +
    'mantém o ponto; endereço diferente no modo `raio` é PONTO_LOJA_OBRIGATORIO (campo `pontoLoja`) e **nada** é ' +
    'gravado, ficando ativos o endereço e o ponto anteriores; endereço diferente no modo `bairro` grava o endereço e ' +
    'apaga o ponto (`null`), porque ele era do endereço antigo (S6-3).',
  entrada: { corpo: atualizarDadosLojaEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'PONTO_LOJA_OBRIGATORIO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarHorariosLoja = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/horarios',
  acesso: 'lojista',
  descricao:
    'Substitui o horário de funcionamento da semana inteira (RF23). ' +
    'Faixas que se sobrepõem, no mesmo dia ou com a faixa do dia anterior que atravessa a meia-noite ' +
    '(incluindo sábado para domingo), devolvem HORARIOS_SOBREPOSTOS, com um detalhe por faixa em conflito.',
  entrada: { corpo: atualizarHorariosLojaEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'HORARIOS_SOBREPOSTOS'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarCorPrincipal = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/cor-principal',
  acesso: 'lojista',
  descricao: 'Define a cor principal do cardápio da loja (RF12).',
  entrada: { corpo: atualizarCorPrincipalEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarPadraoFundo = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/padrao-fundo',
  acesso: 'lojista',
  descricao: 'Define o padrão decorativo do fundo do cardápio da loja (RF35).',
  entrada: { corpo: atualizarPadraoFundoEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaEnviarLogo = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/logo',
  acesso: 'lojista',
  descricao:
    'Envia ou troca o logo da loja (RF12), em multipart/form-data. Regras de imagem em comum/imagens.ts (RNF17). ' +
    'O arquivo anterior é removido do armazenamento. Requisição sem o arquivo é VALIDACAO com campo `arquivo`.',
  entrada: { arquivo: { campo: CAMPO_ARQUIVO_IMAGEM } },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'IMAGEM_MUITO_GRANDE',
    'FORMATO_IMAGEM_INVALIDO',
  ],
} as const satisfies DefinicaoRota;

export const rotaRemoverLogo = {
  metodo: 'DELETE',
  caminho: '/api/painel/loja/logo',
  acesso: 'lojista',
  descricao:
    'Remove o logo da loja e o arquivo do armazenamento. Responde 204 mesmo que a loja não tenha logo.',
  entrada: {},
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL],
} as const satisfies DefinicaoRota;

export const rotaAtualizarEstiloCabecalho = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/estilo-cabecalho',
  acesso: 'lojista',
  descricao: 'Define o estilo do cabeçalho do cardápio da loja (RF36).',
  entrada: { corpo: atualizarEstiloCabecalhoEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaEnviarCapa = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/capa',
  acesso: 'lojista',
  descricao:
    'Envia ou troca a foto de capa da loja (RF36), em multipart/form-data, com as mesmas regras do logo ' +
    '(comum/imagens.ts, RNF17), exceto a largura máxima, que é `LARGURA_MAXIMA_CAPA_PX`. O arquivo anterior é removido do armazenamento. Sem o arquivo: VALIDACAO com campo `arquivo`.',
  entrada: { arquivo: { campo: CAMPO_ARQUIVO_IMAGEM } },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [
    ...ERROS_ROTA_ALTERACAO_PAINEL,
    'VALIDACAO',
    'IMAGEM_MUITO_GRANDE',
    'FORMATO_IMAGEM_INVALIDO',
  ],
} as const satisfies DefinicaoRota;

export const rotaRemoverCapa = {
  metodo: 'DELETE',
  caminho: '/api/painel/loja/capa',
  acesso: 'lojista',
  descricao:
    'Remove a foto de capa da loja e o arquivo do armazenamento. Responde 204 mesmo que a loja não tenha capa.',
  entrada: {},
  saida: { status: 204 },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rotas da etapa 2
// ---------------------------------------------------------------------------

export const rotaDefinirLojaPausada = {
  metodo: 'PATCH',
  caminho: '/api/painel/loja/pausada',
  acesso: 'lojista',
  descricao:
    'Pausa ou retoma o recebimento de pedidos (RF24), independente do horário. Vale na hora: o pedido ' +
    'seguinte já é recusado com LOJA_INDISPONIVEL. Pedidos já recebidos não mudam.',
  entrada: { corpo: definirLojaPausadaEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarRegrasPedido = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/regras-pedido',
  acesso: 'lojista',
  descricao:
    'Substitui o pedido mínimo e os tempos estimados de entrega e de retirada (RF25). ' +
    'Pedidos já criados não mudam.',
  entrada: { corpo: atualizarRegrasPedidoEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rotas da rc.3 (etapas/pos-lancamento/: B69, B72, B75)
// ---------------------------------------------------------------------------

export const rotaAtualizarPrazoAceite = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/prazo-aceite',
  acesso: 'lojista',
  descricao:
    'Define o prazo de aceite da loja (RF37), de 5 a 60 minutos. Pedidos já em `novo` mantêm o prazo com que ' +
    'entraram (seção 5.7). Não há como desligar o cancelamento automático.',
  entrada: { corpo: atualizarPrazoAceiteEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaAtualizarFaixasAceite = {
  metodo: 'PUT',
  caminho: '/api/painel/loja/faixas-aceite',
  acesso: 'lojista',
  descricao:
    'Define onde começam as faixas amarela e vermelha da coluna Novo do Kanban, em % do prazo de aceite ' +
    '(item 14 da rc.3).',
  entrada: { corpo: atualizarFaixasAceiteEntradaSchema },
  saida: { status: 200, corpo: lojaPainelSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaConsultarCepPainel = {
  metodo: 'GET',
  caminho: '/api/painel/loja/cep/:cep',
  acesso: 'lojista',
  descricao:
    'Item 12 da rc.3: consulta o CEP para preencher o endereço da loja (RF23), pelos mesmos serviços e cache da ' +
    'consulta pública (RNF16). Serviços fora do ar ou lentos: 200 com `indisponivel`. Leitura: funciona com o ' +
    'painel somente leitura. Não grava nada na loja.',
  entrada: { parametros: parametrosConsultaCepPainelSchema },
  saida: { status: 200, corpo: consultaCepPainelSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;
