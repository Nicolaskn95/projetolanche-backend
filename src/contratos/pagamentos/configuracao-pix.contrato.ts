/**
 * Etapa 6, segunda versão - PIX definido pelo Super Admin para a plataforma inteira (seção 1.1 dos requisitos: "O
 * Super Admin define um provedor para a plataforma inteira (etapa 6)"; respostas E3-1 (a) e E3-3 (a), seção 12.5).
 *
 * Resposta do dono à dúvida E6-11 (a) (ARQUITETURA.md, seção 12.10): o Super Admin liga ou desliga o PIX da
 * plataforma e escolhe o provedor. Desligado, o PIX sai do checkout de todas as lojas na hora; as conexões das
 * lojas ficam guardadas (religar não pede nova conexão); os pedidos PIX à espera seguem até pagar ou expirar e os
 * estornos continuam; o painel do lojista mostra "PIX desativado pela plataforma" e não começa conexão nova
 * (PIX_DESATIVADO_PLATAFORMA em `pagamentos.contrato.ts`). Dinheiro e Cartão na Entrega continuam sempre aceitos
 * e não têm configuração (E3-3 (a)).
 *
 * Sem configuração gravada vale `CONFIGURACAO_PIX_PADRAO`, o comportamento da etapa 3.
 *
 * Regras completas: ARQUITETURA.md, seção 11.40 (arquitetura/contratos-etapa-6.md).
 */
import { z } from 'zod';

import { ERROS_ROTA_AUTENTICADA } from '../comum/rotas';
import type { DefinicaoRota } from '../comum/rotas';
import { provedorPixSchema } from './pagamentos.contrato';

export const configuracaoPixPlataformaSchema = z.object({
  /** PIX ligado na plataforma. Desligado, nenhuma loja oferece PIX no checkout (E6-11 (a)). */
  ativo: z.boolean(),
  /** Provedor da plataforma (seção 1.1). O lojista conecta a própria conta nele (RF29). */
  provedor: provedorPixSchema,
});
export type ConfiguracaoPixPlataforma = z.infer<typeof configuracaoPixPlataformaSchema>;

/** Valor sem documento gravado: o comportamento da etapa 3 (PIX ligado, pelo Mercado Pago). */
export const CONFIGURACAO_PIX_PADRAO = {
  ativo: true,
  provedor: 'mercado_pago',
} as const satisfies ConfiguracaoPixPlataforma;

export const salvarConfiguracaoPixEntradaSchema = configuracaoPixPlataformaSchema;
export type SalvarConfiguracaoPixEntrada = z.infer<typeof salvarConfiguracaoPixEntradaSchema>;

// ---------------------------------------------------------------------------
// Rotas do Super Admin
// ---------------------------------------------------------------------------

export const rotaObterConfiguracaoPix = {
  metodo: 'GET',
  caminho: '/api/admin/configuracao-pix',
  acesso: 'super_admin',
  descricao:
    'Devolve a definição de PIX da plataforma (seção 1.1, E6-11 (a)). Sem definição gravada, devolve ' +
    '`CONFIGURACAO_PIX_PADRAO`.',
  entrada: {},
  saida: { status: 200, corpo: configuracaoPixPlataformaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;

export const rotaSalvarConfiguracaoPix = {
  metodo: 'PUT',
  caminho: '/api/admin/configuracao-pix',
  acesso: 'super_admin',
  descricao:
    'Grava a definição de PIX da plataforma (seção 1.1, E6-11 (a)). Vale na hora: desligado, o cardápio público ' +
    'de todas as lojas passa a `pixDisponivel: false` e `rotaCriarPedido` com PIX responde PIX_INDISPONIVEL; as ' +
    'conexões das lojas não mudam; pedidos PIX já criados, a confirmação deles pelo webhook e os estornos seguem ' +
    'como antes. Com outro provedor, só a loja conectada a esse provedor oferece PIX. Repetir com os mesmos ' +
    'valores responde 200.',
  entrada: { corpo: salvarConfiguracaoPixEntradaSchema },
  saida: { status: 200, corpo: configuracaoPixPlataformaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA, 'VALIDACAO'],
} as const satisfies DefinicaoRota;

// ---------------------------------------------------------------------------
// Rota do painel (RF29)
// ---------------------------------------------------------------------------

export const rotaObterPixPlataforma = {
  metodo: 'GET',
  caminho: '/api/painel/provedor-pix/plataforma',
  acesso: 'lojista',
  descricao:
    'Devolve ao lojista a definição de PIX da plataforma (E6-11 (a)), para a tela de pagamentos mostrar "PIX ' +
    'desativado pela plataforma" e o provedor em que ele conecta a conta. Responde também com o painel somente ' +
    'leitura.',
  entrada: {},
  saida: { status: 200, corpo: configuracaoPixPlataformaSchema },
  erros: [...ERROS_ROTA_AUTENTICADA],
} as const satisfies DefinicaoRota;
