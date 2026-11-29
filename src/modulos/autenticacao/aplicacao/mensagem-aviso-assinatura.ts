import { CAMINHO_RETORNO_ASSINATURA } from '../../../contratos';
import type { MensagemEmail } from '../../../compartilhado/email/envio-email.porta';
import type { DadosJobAvisoAssinatura } from '../../../compartilhado/filas/filas';
import { dataEHoraEmSaoPaulo } from '../../../compartilhado/formatacao/data-hora';

/** Quem recebe o aviso e de que loja (lidos pelo `tenantId` do job; RNF13). */
export interface DestinoAviso {
  readonly para: string;
  readonly nomeLoja: string;
}

const EFEITO_DO_BLOQUEIO =
  'o cardápio continua visível, mas a loja não recebe pedidos e o painel fica somente leitura até o pagamento.';

/** A frase do bloqueio: o que vai acontecer, ou, montado depois do bloqueio, desde quando vale. */
function fraseDoBloqueio(bloqueioEm: Date, agora: Date): string {
  if (agora >= bloqueioEm) {
    return `A loja está bloqueada desde ${dataEHoraEmSaoPaulo(bloqueioEm)}: ${EFEITO_DO_BLOQUEIO}`;
  }
  return `Sem o pagamento confirmado até lá, a loja será bloqueada: ${EFEITO_DO_BLOQUEIO}`;
}

/**
 * E-mail de aviso de vencimento sem pagamento (RF33, E6-8 (a); textos da seção 11.37). Datas no
 * fuso de São Paulo.
 */
export function mensagemAvisoAssinatura(
  { para, nomeLoja }: DestinoAviso,
  aviso: DadosJobAvisoAssinatura,
  urlFrontend: string,
  agora: Date,
): MensagemEmail {
  const bloqueioEm = new Date(aviso.bloqueioEm);
  const vencimento = dataEHoraEmSaoPaulo(new Date(aviso.vencimentoEm));
  const link = `${urlFrontend}${CAMINHO_RETORNO_ASSINATURA}`;
  const ate = `até ${dataEHoraEmSaoPaulo(bloqueioEm)}. ${fraseDoBloqueio(bloqueioEm, agora)}`;
  if (aviso.tipo === 'teste_vencido') {
    return {
      para,
      assunto: 'Seu teste grátis terminou',
      texto: `O teste grátis da loja ${nomeLoja} terminou em ${vencimento}. Assine um plano em ${link} ${ate}`,
    };
  }
  return {
    para,
    assunto: 'Mensalidade em aberto',
    texto: `A mensalidade da loja ${nomeLoja} de ${vencimento} não foi paga. Regularize em ${link} ${ate}`,
  };
}
