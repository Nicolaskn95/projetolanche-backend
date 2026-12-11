/**
 * Formato com que cada contrato descreve uma rota HTTP.
 *
 * Cada rota é uma constante `rotaXxx` declarada com `as const satisfies DefinicaoRota`.
 * O back-end usa `caminho` e `metodo` nos controladores e os esquemas para validar a entrada;
 * o front-end usa os mesmos dados nas funções de serviço e valida a resposta com `saida.corpo`.
 */
import type { ZodType } from 'zod';

import type { CodigoErro } from './erros';

export type MetodoHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Quem pode chamar a rota.
 * - `publico`: qualquer pessoa, sem credencial (cliente final, formulários de login e cadastro).
 * - `lojista`: token de acesso de um usuário com papel lojista; o `tenantId` vem do token.
 * - `super_admin`: token de acesso de um usuário com papel Super Admin.
 * - `cookie_renovacao`: apenas o cookie de renovação da sessão, sem token de acesso.
 * - `webhook` (etapa 3): chamada por um serviço externo (o provedor PIX; na etapa 4, a Evolution API), sem
 *   sessão. A assinatura (PIX) ou o token da URL (Evolution API) é conferido antes de qualquer outro
 *   processamento (RNF08). Exceção (decisão do dono R5-6, 11/12/2026): o webhook PIX do PagBank não tem
 *   assinatura; só aceita o identificador de um pagamento já registrado e confirma pela consulta à API do
 *   provedor (`rotaReceberWebhookPixPagBank`). O front-end nunca chama estas rotas.
 */
export type Acesso = 'publico' | 'lojista' | 'super_admin' | 'cookie_renovacao' | 'webhook';

export interface EntradaRota {
  /** Parâmetros do caminho (os trechos `:nome`). */
  readonly parametros?: ZodType;
  /** Parâmetros da query string. */
  readonly consulta?: ZodType;
  /** Corpo JSON. */
  readonly corpo?: ZodType;
  /**
   * Quando presente, a rota recebe `multipart/form-data` com um único arquivo
   * no campo indicado, em vez de corpo JSON.
   */
  readonly arquivo?: { readonly campo: string };
}

export interface SaidaRota {
  /** Status de sucesso. Com 204 não há corpo. */
  readonly status: 200 | 201 | 204;
  readonly corpo?: ZodType;
}

export interface DefinicaoRota {
  readonly metodo: MetodoHttp;
  /** Caminho completo, já com o prefixo `/api`. Parâmetros no formato `:nome`. */
  readonly caminho: `/api/${string}`;
  readonly acesso: Acesso;
  /** O que a rota faz e as regras que não cabem no esquema. */
  readonly descricao: string;
  readonly entrada: EntradaRota;
  readonly saida: SaidaRota;
  /**
   * Erros de negócio e de acesso que a rota pode devolver.
   * `ERRO_INTERNO` e `ROTA_NAO_ENCONTRADA` valem para qualquer rota e não são repetidos.
   */
  readonly erros: readonly CodigoErro[];
}

/**
 * Erros comuns a toda rota com acesso `lojista` ou `super_admin`.
 *
 * `NAO_AUTENTICADO` também cobre o token de acesso ainda válido cuja loja (`tenantId`) não existe
 * mais: o front-end renova, a renovação responde `SESSAO_INVALIDA` e o lojista vai para o login.
 */
export const ERROS_ROTA_AUTENTICADA = ['NAO_AUTENTICADO', 'ACESSO_NEGADO'] as const;

/**
 * Etapa 6 (RF33; RF14 pela resposta E6-2 (a); lista pela resposta E6-3 (b), ARQUITETURA.md, seções 11.37 e
 * 12.10). Erros das rotas do painel que alteram dados e ficam fechadas com o painel somente leitura (loja na
 * situação `bloqueada`, pela falta de pagamento ou pelo Super Admin): `PAINEL_SOMENTE_LEITURA` (403).
 *
 * O back-end aplica a guarda do painel somente leitura a toda rota que lista o código (fatia B52). Ficam fora,
 * e continuam funcionando com a loja bloqueada: as leituras, assinar a mensalidade (`rotaIniciarAssinatura`) e
 * mudar o status, recusar e cancelar pedidos (`rotaAvancarStatusPedido`, `rotaRecusarPedido`,
 * `rotaCancelarPedidoLoja`, inclusive o estorno do PIX). Sair e trocar a senha não são rotas do painel.
 */
export const ERROS_ROTA_ALTERACAO_PAINEL = [...ERROS_ROTA_AUTENTICADA, 'PAINEL_SOMENTE_LEITURA'] as const;
