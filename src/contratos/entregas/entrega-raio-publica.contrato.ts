/**
 * Pós-lançamento (decidido pelo dono em 12/12/2026) - Taxa de entrega por raio, visão do cliente final: RF05, RF16 e
 * RF20 no modo raio, seção 5.8 dos requisitos. Os "pN" citados são as regras do modelo aprovado pelo dono
 * (`.socrates-taxa-raio/model/deliverable/`); dúvidas e suposições na seção 12.13 (`decisoes/pos-lancamento.md`,
 * R6-x e S6-x). Fatias B83 e F85.
 *
 * Rotas públicas, com a loja identificada pelo slug (RNF03, RNF08). Valem só com a loja no modo `raio`
 * (`lojaPublicaSchema.modoEntrega`); no modo `bairro`, MODO_ENTREGA_DIFERENTE (o front relê a loja). No modo raio o
 * bairro é só informação do endereço (p2): não há lista de bairros atendidos.
 *
 * O navegador nunca chama o serviço de mapas para localizar endereço nem calcular rota: o back-end chama, atrás de
 * portas (S6-5). Coordenadas vão sempre no corpo (POST), nunca no caminho nem na query string (RNF09, S6-6).
 */
import { z } from 'zod';

import { cepSchema, centavosSchema, coordenadasSchema, ufSchema } from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import { parametrosLojaPublicaSchema } from '../cardapio/cardapio-publico.contrato';
import { consultaCepPainelSchema } from '../lojas/lojas.contrato';
import { enderecoEntregaEntradaSchema } from '../pedidos/pedidos.contrato';

// ---------------------------------------------------------------------------
// CEP no modo raio (RF16)
// ---------------------------------------------------------------------------

/**
 * Mesmo formato da consulta de CEP do painel (`encontrado` com `bairro` e `logradouro` que podem ser `null`,
 * `nao_encontrado`, `indisponivel`) e a mesma ordem de serviços do RNF16. Sem bairro ou sem resposta, o cliente
 * digita o endereço (p2: o bairro não bloqueia nada no modo raio; S6-7).
 */
export const consultaCepRaioSchema = consultaCepPainelSchema;
export type ConsultaCepRaio = z.infer<typeof consultaCepRaioSchema>;

export const parametrosConsultaCepRaioSchema = parametrosLojaPublicaSchema.extend({ cep: cepSchema });
export type ParametrosConsultaCepRaio = z.infer<typeof parametrosConsultaCepRaioSchema>;

// ---------------------------------------------------------------------------
// Endereço digitado → ponto no mapa (RF16; p6)
// ---------------------------------------------------------------------------

export const localizarEnderecoEntregaEntradaSchema = z.object({
  endereco: enderecoEntregaEntradaSchema.pick({
    cep: true,
    logradouro: true,
    numero: true,
    bairro: true,
    cidade: true,
    uf: true,
  }),
});
export type LocalizarEnderecoEntregaEntrada = z.infer<typeof localizarEnderecoEntregaEntradaSchema>;

/**
 * Onde o pino abre (p6). Nunca bloqueia o pedido:
 * - `encontrado`: o serviço de mapas achou o endereço.
 * - `aproximado`: o endereço não foi achado; `coordenadas` é a região conhecida mais próxima (S6-4: rua, depois CEP,
 *   depois bairro e cidade, por fim o Ponto da loja). A tela mostra o aviso para arrastar o pino até o local de
 *   entrega. Serviço de mapas fora do ar também cai aqui.
 */
export const localizacaoEntregaSchema = z.discriminatedUnion('situacao', [
  z.object({ situacao: z.literal('encontrado'), coordenadas: coordenadasSchema }),
  z.object({ situacao: z.literal('aproximado'), coordenadas: coordenadasSchema }),
]);
export type LocalizacaoEntrega = z.infer<typeof localizacaoEntregaSchema>;

// ---------------------------------------------------------------------------
// "Usar minha localização" → endereço (RF16; p5)
// ---------------------------------------------------------------------------

export const obterEnderecoPorLocalizacaoEntradaSchema = z.object({
  coordenadas: coordenadasSchema,
});
export type ObterEnderecoPorLocalizacaoEntrada = z.infer<typeof obterEnderecoPorLocalizacaoEntradaSchema>;

/**
 * Endereço achado para as coordenadas do aparelho (p5), só para preencher a tela; o cliente confere e completa.
 * Cada campo é `null` quando o serviço não o devolve. `numero` vem só com dígitos (outro formato vira `null`).
 */
export const enderecoPorLocalizacaoSchema = z.discriminatedUnion('situacao', [
  z.object({
    situacao: z.literal('encontrado'),
    endereco: z.object({
      cep: cepSchema.nullable(),
      logradouro: z.string().nullable(),
      numero: z.string().regex(/^\d{1,10}$/).nullable(),
      bairro: z.string().nullable(),
      cidade: z.string().nullable(),
      uf: ufSchema.nullable(),
    }),
  }),
  /** Nada achado ou serviço fora do ar: o pino fica nas coordenadas do aparelho e o cliente digita o endereço. */
  z.object({ situacao: z.literal('nao_encontrado') }),
]);
export type EnderecoPorLocalizacao = z.infer<typeof enderecoPorLocalizacaoSchema>;

// ---------------------------------------------------------------------------
// Cálculo da faixa (RF05, RF20; p4, p9, p15, p22)
// ---------------------------------------------------------------------------

export const calcularEntregaRaioEntradaSchema = z.object({
  /** Ponto de entrega confirmado pelo cliente no mapa (p19). */
  pontoEntrega: coordenadasSchema,
});
export type CalcularEntregaRaioEntrada = z.infer<typeof calcularEntregaRaioEntradaSchema>;

/**
 * - `atendido`: a Distância de rota (ou a Estimativa por contingência, p9) cabe no raio; `taxa` é a da faixa (p4, p15).
 * - `fora_do_raio`: passa do raio; o Delivery fica bloqueado e o checkout oferece a Retirada (p22, RF20).
 * A distância não é devolvida: nenhum requisito pede mostrá-la ao cliente.
 */
export const calculoEntregaRaioSchema = z.discriminatedUnion('situacao', [
  z.object({ situacao: z.literal('atendido'), taxa: centavosSchema }),
  z.object({ situacao: z.literal('fora_do_raio') }),
]);
export type CalculoEntregaRaio = z.infer<typeof calculoEntregaRaioSchema>;

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------

const ERROS_ROTA_RAIO_PUBLICA = ['VALIDACAO', 'LOJA_NAO_ENCONTRADA', 'MODO_ENTREGA_DIFERENTE'] as const;

export const rotaConsultarCepRaio = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/entrega/raio/cep/:cep',
  acesso: 'publico',
  descricao:
    'Consulta o CEP (ViaCEP, BrasilAPI, OpenCEP, com cache, RNF16) para preencher o endereço no modo raio (RF16, p2). ' +
    'Não diz se há entrega: isso é do cálculo pelo ponto (`rotaCalcularEntregaRaio`). Serviços fora do ar nunca são ' +
    'erro: `indisponivel`. Loja no modo bairro: MODO_ENTREGA_DIFERENTE.',
  entrada: { parametros: parametrosConsultaCepRaioSchema },
  saida: { status: 200, corpo: consultaCepRaioSchema },
  erros: [...ERROS_ROTA_RAIO_PUBLICA],
} as const satisfies DefinicaoRota;

export const rotaLocalizarEnderecoEntrega = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/entrega/raio/localizacao',
  acesso: 'publico',
  descricao:
    'Localiza no mapa o endereço digitado pelo cliente para abrir o pino (RF16, p6). Endereço não achado ou serviço ' +
    'fora do ar: `aproximado`, na região conhecida mais próxima (nunca erro, nunca bloqueia). Sujeita a limite de ' +
    'requisições por IP (S6-8).',
  entrada: { parametros: parametrosLojaPublicaSchema, corpo: localizarEnderecoEntregaEntradaSchema },
  saida: { status: 200, corpo: localizacaoEntregaSchema },
  erros: [...ERROS_ROTA_RAIO_PUBLICA, 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaObterEnderecoPorLocalizacao = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/entrega/raio/endereco-por-localizacao',
  acesso: 'publico',
  descricao:
    'Converte as coordenadas do aparelho ("Usar minha localização") em endereço para preencher a tela (RF16, p5). ' +
    'Não confirma a entrega nem calcula a taxa. Nada achado ou serviço fora do ar: `nao_encontrado`. As coordenadas ' +
    'não são gravadas nem vão para log. Sujeita a limite de requisições por IP (S6-8).',
  entrada: { parametros: parametrosLojaPublicaSchema, corpo: obterEnderecoPorLocalizacaoEntradaSchema },
  saida: { status: 200, corpo: enderecoPorLocalizacaoSchema },
  erros: [...ERROS_ROTA_RAIO_PUBLICA, 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;

export const rotaCalcularEntregaRaio = {
  metodo: 'POST',
  caminho: '/api/publico/lojas/:slug/entrega/raio/calculo',
  acesso: 'publico',
  descricao:
    'Calcula a disponibilidade e a taxa do Delivery para o Ponto de entrega (RF05, RF20; p4, p9, p15, p22): Distância ' +
    'de rota do Ponto da loja ao Ponto de entrega; serviço de rotas fora do ar, Estimativa por contingência (linha ' +
    'reta × fator da plataforma). Ponto a mais do que o raio em linha reta é `fora_do_raio` sem consultar o serviço ' +
    'de rotas (S6-9). O valor mostrado é conferido de novo ao criar o pedido (seção 5.6, p23). Sujeita a limite de ' +
    'requisições por IP (S6-8).',
  entrada: { parametros: parametrosLojaPublicaSchema, corpo: calcularEntregaRaioEntradaSchema },
  saida: { status: 200, corpo: calculoEntregaRaioSchema },
  erros: [...ERROS_ROTA_RAIO_PUBLICA, 'LIMITE_REQUISICOES'],
} as const satisfies DefinicaoRota;
