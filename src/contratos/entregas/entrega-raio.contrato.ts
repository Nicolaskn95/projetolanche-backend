/**
 * Pós-lançamento (decidido pelo dono em 12/12/2026) - Taxa de entrega por raio, visão do lojista: RF11 (modo de
 * entrega, faixas de distância, raio e Ponto da loja) e seção 5.8 dos requisitos. Os "pN" citados são as regras do
 * modelo aprovado pelo dono (`.socrates-taxa-raio/model/deliverable/`); dúvidas e suposições na seção 12.13
 * (`decisoes/pos-lancamento.md`, R6-x e S6-x). Fatias B82, B83, F83 e F84.
 *
 * Todas as rotas daqui são do painel: a configuração é sempre a da loja da sessão.
 *
 * Unidades: distâncias em **metros inteiros** (`tetoMetros`, `raioMetros`); a tela mostra km com uma casa decimal
 * ("até 2,5 km" = 2500). Dinheiro em centavos.
 */
import { z } from 'zod';

import { centavosSchema, coordenadasSchema, modoEntregaSchema } from '../comum/primitivos';
import { ERROS_ROTA_ALTERACAO_PAINEL, ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { enderecoLojaEntradaSchema } from '../lojas/lojas.contrato';

// ---------------------------------------------------------------------------
// Limites das faixas (suposição S6-1)
// ---------------------------------------------------------------------------

/** Passo do teto: 100 m (o lojista digita km com uma casa decimal). */
export const PASSO_TETO_FAIXA_METROS = 100;
export const TETO_MINIMO_FAIXA_METROS = 100;
/** Maior raio de entrega aceito: 50 km. */
export const RAIO_MAXIMO_METROS = 50_000;
export const MAXIMO_FAIXAS_DISTANCIA = 10;

// ---------------------------------------------------------------------------
// Faixas de distância (RF11; p4, p7, p15, p16, p17)
// ---------------------------------------------------------------------------

/**
 * Faixa de distância (p16): teto em metros e taxa. O teto é inclusivo (p15): "até 2 km" cobre distâncias menores ou
 * iguais a 2000 m; a faixa seguinte começa acima disso.
 */
export const faixaDistanciaSchema = z.object({
  tetoMetros: z
    .number()
    .int('Informe a distância em quilômetros com no máximo uma casa decimal.')
    .min(TETO_MINIMO_FAIXA_METROS, 'A faixa deve ir até pelo menos 0,1 km.')
    .max(RAIO_MAXIMO_METROS, 'O raio de entrega deve ser de no máximo 50 km.')
    .multipleOf(PASSO_TETO_FAIXA_METROS, 'Informe a distância em quilômetros com no máximo uma casa decimal.'),
  taxa: centavosSchema,
});
export type FaixaDistancia = z.infer<typeof faixaDistanciaSchema>;

/**
 * Faixas na **entrada**: pelo menos uma (p17), em ordem crescente de teto, sem teto repetido. O raio de entrega é o
 * teto da última (p7), então nunca existe faixa fora do limite nem trecho sem preço (p25).
 */
export const faixasDistanciaEntradaSchema = z
  .array(faixaDistanciaSchema)
  .min(1, 'Cadastre pelo menos uma faixa de distância.')
  .max(MAXIMO_FAIXAS_DISTANCIA, 'Cadastre no máximo 10 faixas de distância.')
  .refine(
    (faixas) => faixas.every((faixa, i, lista) => i === 0 || faixa.tetoMetros > (lista[i - 1]?.tetoMetros ?? 0)),
    'As faixas devem estar em ordem crescente de distância, sem distância repetida.',
  );
export type FaixasDistanciaEntrada = z.infer<typeof faixasDistanciaEntradaSchema>;

/** Origem da medição gravada no cálculo da entrega do pedido (p20): rota de rua ou estimativa por contingência (p9). */
export const ORIGENS_MEDICAO_DISTANCIA = ['rota', 'contingencia'] as const;
export const origemMedicaoDistanciaSchema = z.enum(ORIGENS_MEDICAO_DISTANCIA);
export type OrigemMedicaoDistancia = z.infer<typeof origemMedicaoDistanciaSchema>;

// ---------------------------------------------------------------------------
// Configuração da entrega vista pelo painel (RF11; p2, p7, p11, p14)
// ---------------------------------------------------------------------------

export const configuracaoEntregaSchema = z.object({
  /** Modo ativo (p2, p21). Só a configuração dele vale para os pedidos (p14). */
  modoEntrega: modoEntregaSchema,
  /** Ponto da loja (p11, p19); `null` enquanto não confirmado. Pré-requisito do modo raio. */
  pontoLoja: coordenadasSchema.nullable(),
  /**
   * Faixas guardadas, em ordem crescente de teto. Lista vazia só enquanto o lojista nunca salvou faixas; continuam
   * guardadas com o modo bairro ativo (p14).
   */
  faixas: z.array(faixaDistanciaSchema),
  /** Raio de entrega = teto da última faixa (p7, p21); `null` com a lista vazia. Círculo de referência no mapa (p4). */
  raioMetros: z.number().int().nullable(),
});
export type ConfiguracaoEntrega = z.infer<typeof configuracaoEntregaSchema>;

export const salvarFaixasDistanciaEntradaSchema = z.object({
  faixas: faixasDistanciaEntradaSchema,
});
export type SalvarFaixasDistanciaEntrada = z.infer<typeof salvarFaixasDistanciaEntradaSchema>;

export const definirModoEntregaEntradaSchema = z.object({
  modoEntrega: modoEntregaSchema,
});
export type DefinirModoEntregaEntrada = z.infer<typeof definirModoEntregaEntradaSchema>;

// ---------------------------------------------------------------------------
// Localização do endereço da loja no mapa (RF11, p11)
// ---------------------------------------------------------------------------

export const localizarEnderecoLojaEntradaSchema = z.object({
  endereco: enderecoLojaEntradaSchema,
});
export type LocalizarEnderecoLojaEntrada = z.infer<typeof localizarEnderecoLojaEntradaSchema>;

/**
 * Resultado da localização do endereço da loja (p11), sempre para o lojista conferir ou arrastar o pino:
 * - `encontrado`: o serviço de mapas achou o endereço; o pino abre nele.
 * - `aproximado`: achou só uma região (rua, CEP ou cidade, S6-4); o pino abre nela com o aviso para arrastar.
 * - `nao_encontrado`: nada achado ou serviço fora do ar. A tela abre no ponto atual da loja ou, sem ele, na visão
 *   padrão do mapa (S6-4), com o aviso para arrastar o pino até a loja. Nunca é erro HTTP.
 */
export const localizacaoEnderecoLojaSchema = z.discriminatedUnion('situacao', [
  z.object({ situacao: z.literal('encontrado'), coordenadas: coordenadasSchema }),
  z.object({ situacao: z.literal('aproximado'), coordenadas: coordenadasSchema }),
  z.object({ situacao: z.literal('nao_encontrado') }),
]);
export type LocalizacaoEnderecoLoja = z.infer<typeof localizacaoEnderecoLojaSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

export const rotaObterConfiguracaoEntrega = {
  metodo: 'GET',
  caminho: '/api/painel/entrega/configuracao',
  acesso: 'lojista',
  descricao:
    'Devolve o modo de entrega ativo, o Ponto da loja, as faixas de distância guardadas e o raio (teto da última ' +
    'faixa) da loja (RF11; p2, p7, p11, p14). As zonas do modo bairro continuam em `rotaListarZonasEntrega`.',
  entrada: {},
  saida: { status: 200, corpo: configuracaoEntregaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaSalvarFaixasDistancia = {
  metodo: 'PUT',
  caminho: '/api/painel/entrega/faixas',
  acesso: 'lojista',
  descricao:
    'Substitui todas as faixas de distância da loja (RF11; p4, p7, p8, p17, p25), em qualquer modo: com o modo bairro ' +
    'ativo, ficam guardadas para quando o raio for ligado (p14). A prévia do impacto da mudança de raio e a ' +
    'confirmação antes de salvar são da tela (p8); o servidor recebe só a lista final. Lista vazia, fora de ordem ou ' +
    'com teto repetido é VALIDACAO (p17). Pedidos já criados não mudam (p20).',
  entrada: { corpo: salvarFaixasDistanciaEntradaSchema },
  saida: { status: 200, corpo: configuracaoEntregaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

export const rotaDefinirModoEntrega = {
  metodo: 'PUT',
  caminho: '/api/painel/entrega/modo',
  acesso: 'lojista',
  descricao:
    'Troca o modo de entrega ativo (RF11; p2, p11, p14, p17). Nunca apaga a configuração do outro modo (p14). Para ' +
    '`raio`, exige o Ponto da loja confirmado e pelo menos uma faixa: sem eles, MODO_RAIO_INCOMPLETO, com um detalhe ' +
    'por falta (campos `pontoLoja` e `faixas`). Para `bairro`, sempre aceito. Pedir o modo que já está ativo devolve ' +
    '200 sem mudar nada.',
  entrada: { corpo: definirModoEntregaEntradaSchema },
  saida: { status: 200, corpo: configuracaoEntregaSchema },
  erros: [...ERROS_ROTA_ALTERACAO_PAINEL, 'VALIDACAO', 'MODO_RAIO_INCOMPLETO'],
} as const satisfies DefinicaoRota;

export const rotaLocalizarEnderecoLoja = {
  metodo: 'POST',
  caminho: '/api/painel/entrega/localizacao',
  acesso: 'lojista',
  descricao:
    'Localiza no mapa o endereço informado (ainda não salvo ou o já salvo) para o lojista conferir ou arrastar o pino ' +
    'da loja (RF11, p11). Não grava nada: o ponto é gravado por `rotaAtualizarDadosLoja` (p12). Serviço de mapas ' +
    'fora do ar nunca é erro: responde `nao_encontrado`.',
  entrada: { corpo: localizarEnderecoLojaEntradaSchema },
  saida: { status: 200, corpo: localizacaoEnderecoLojaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;
