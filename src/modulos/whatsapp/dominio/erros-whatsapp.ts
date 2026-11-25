import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

/** A Evolution API não respondeu ou falhou ao iniciar a conexão (RF30, RNF04; seção 11.22). */
export const whatsappIndisponivel = fabricaErro(
  'WHATSAPP_INDISPONIVEL',
  'Não foi possível falar com o WhatsApp agora. Tente de novo em instantes.',
);
