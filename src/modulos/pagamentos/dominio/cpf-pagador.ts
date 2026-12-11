import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

/** Pedido PIX sem CPF quando o provedor da loja o exige (RF04, decisão R5-5; seção 11.16, passo 8b). */
export const cpfPagadorObrigatorio = fabricaErroDeCampo(
  'CPF_PAGADOR_OBRIGATORIO',
  'Informe o CPF para pagar com PIX.',
  'pagamento.cpf',
  'Informe o CPF para pagar com PIX.',
);

/**
 * O CPF que vai ao provedor (S5-11): o do pedido se o provedor o exige, `null` se não exige (o CPF
 * recebido é descartado e nunca chega ao Mercado Pago). Exige e falta: CPF_PAGADOR_OBRIGATORIO.
 */
export function cpfParaCobranca(
  exigeCpfPagador: boolean,
  cpf: string | null | undefined,
): string | null {
  if (!exigeCpfPagador) return null;
  if (cpf == null) throw cpfPagadorObrigatorio();
  return cpf;
}
