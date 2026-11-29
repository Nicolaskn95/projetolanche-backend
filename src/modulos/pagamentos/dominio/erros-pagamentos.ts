import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

export const estadoConexaoInvalido = fabricaErro(
  'ESTADO_CONEXAO_INVALIDO',
  'O link de retorno da conexão não vale mais. Comece a conexão de novo.',
);

export const conexaoPixRecusada = fabricaErro(
  'CONEXAO_PIX_RECUSADA',
  'O provedor PIX recusou a conexão. Comece a conexão de novo.',
);

export const provedorPixIndisponivel = fabricaErro(
  'PROVEDOR_PIX_INDISPONIVEL',
  'O provedor PIX não está disponível agora. Tente de novo em instantes.',
);

/** Forma `pix` com a loja sem o provedor conectado (RF06, RF29; seção 11.16, passos 8a, 8b e 9). */
export const pixIndisponivel = fabricaErroDeCampo(
  'PIX_INDISPONIVEL',
  'Esta loja não está aceitando PIX agora. Escolha outra forma de pagamento.',
  'pagamento.forma',
  'Escolha outra forma de pagamento.',
);

/** Iniciar ou concluir a conexão com o PIX da plataforma desligado (E6-11 (a); seção 11.40). */
export const pixDesativadoPlataforma = fabricaErro(
  'PIX_DESATIVADO_PLATAFORMA',
  'PIX desativado pela plataforma.',
);

/** Desconexão com pedido PIX aguardando pagamento (E3-6 (b); seção 11.15, "Desconexão", passo 1). */
export const pedidosPixAguardandoPagamento = fabricaErro(
  'PEDIDOS_PIX_AGUARDANDO_PAGAMENTO',
  'Há pedidos PIX aguardando pagamento. Tente de novo quando eles forem pagos ou expirarem (no máximo 30 minutos).',
);

/** A cobrança não foi gerada: o provedor está fora ou lento (seção 11.16, passo 8b). Repetir é seguro. */
export const cobrancaPixIndisponivel = fabricaErro(
  'PROVEDOR_PIX_INDISPONIVEL',
  'Não foi possível gerar o PIX agora. Tente de novo ou escolha outra forma de pagamento.',
);

/** Notificação do webhook sem assinatura, com assinatura errada ou sem `data.id` (RNF08; seção 11.17). */
export const assinaturaWebhookInvalida = fabricaErro(
  'ASSINATURA_WEBHOOK_INVALIDA',
  'Assinatura da notificação inválida.',
);
