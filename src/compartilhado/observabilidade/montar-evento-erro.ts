import type { CamposRegistro, ErroRegistrado } from './campos-registro';
import type { EventoErro } from './registro-erros';

const ETIQUETAS = ['tenantId', 'numeroPedido', 'fila', 'job'] as const;

/** O evento é montado a partir dos campos da linha de log, sem nada a mais (seção 11.43, RNF09). */
export function montarEventoErro(
  mensagem: string,
  erro: ErroRegistrado,
  campos: CamposRegistro,
): EventoErro {
  const etiquetas: Record<string, string> = {};
  for (const nome of ETIQUETAS) {
    const valor = campos[nome];
    if (valor !== undefined) etiquetas[nome] = String(valor);
  }
  return { mensagem, erro, etiquetas };
}
