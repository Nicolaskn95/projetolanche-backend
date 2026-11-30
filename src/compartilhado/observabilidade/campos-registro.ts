/** Erro reduzido para o log: o do driver do MongoDB leva só nome e código (RNF09). */
export type ErroRegistrado =
  | { nome: string; mensagem: string; pilha: string }
  | { nome: string; codigo?: number };

/**
 * Campos que uma linha de log aceita (seção 11.42). Tipo fechado: nome, WhatsApp, e-mail,
 * endereço, senha e token não têm onde entrar (RNF09).
 */
export interface CamposRegistro {
  tenantId?: string;
  numeroPedido?: number;
  superAdminId?: string;
  clienteId?: string;
  fila?: string;
  job?: string;
  erro?: ErroRegistrado;
}

export type NivelRegistro = 'depuracao' | 'info' | 'aviso' | 'erro';

/** Mensagem com campos, o que os pontos de log passam ao `Logger` do Nest. */
export type MensagemEstruturada = CamposRegistro & { mensagem: string };

export function comCampos(
  mensagem: string,
  campos: CamposRegistro,
): MensagemEstruturada {
  return { ...campos, mensagem };
}
