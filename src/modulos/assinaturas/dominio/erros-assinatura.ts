import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/** E6-6 (a): sem troca de plano pelo painel. Mensagem da seção 11.41. */
export const assinaturaJaAutorizada = fabricaErro(
  'ASSINATURA_JA_AUTORIZADA',
  'Sua loja já tem a cobrança mensal automática no Mercado Pago.',
);

/** O Mercado Pago não respondeu ou falhou; repetir é seguro (seção 11.36). */
export const cobrancaAssinaturaIndisponivel = fabricaErro(
  'COBRANCA_ASSINATURA_INDISPONIVEL',
  'Não foi possível falar com o Mercado Pago agora. Tente de novo em instantes.',
);

/** RNF08: assinatura digital da notificação inválida ou ausente. */
export const notificacaoAssinaturaInvalida = fabricaErro(
  'ASSINATURA_WEBHOOK_INVALIDA',
  'Assinatura da notificação inválida.',
);
