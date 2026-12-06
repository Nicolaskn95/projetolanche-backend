/** O que o aviso de cancelamento ao motoboy usa (RF28 ampliado). Nenhum dado do cliente entra. */
export interface DadosDoAvisoDeCancelamento {
  readonly loja: string;
  readonly numero: number;
  readonly motivo: string;
}

/** O texto do aviso ao motoboy de que a entrega foi cancelada, com o motivo (RF28). */
export function textoDoAvisoDeCancelamentoAoEntregador({
  loja,
  numero,
  motivo,
}: DadosDoAvisoDeCancelamento): string {
  return `${loja}: a entrega do pedido #${numero} foi cancelada.\nMotivo: ${motivo}`;
}
