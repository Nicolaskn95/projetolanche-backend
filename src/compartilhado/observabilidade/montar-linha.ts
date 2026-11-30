import type { CamposRegistro, NivelRegistro } from './campos-registro';

export interface EntradaLinha {
  instante: Date;
  nivel: NivelRegistro;
  contexto: string;
  mensagem: string;
  campos: CamposRegistro;
}

/** Em produção o nível `depuracao` não é escrito (seção 11.42). */
export function deveEscrever(nivel: NivelRegistro, producao: boolean): boolean {
  return !(producao && nivel === 'depuracao');
}

/** Uma linha JSON, sem quebra de linha, com os campos na ordem da seção 11.42. */
export function montarLinha({
  instante,
  nivel,
  contexto,
  mensagem,
  campos,
}: EntradaLinha): string {
  const { tenantId, numeroPedido, superAdminId, clienteId, fila, job, erro } =
    campos;
  return JSON.stringify({
    instante: instante.toISOString(),
    nivel,
    contexto,
    mensagem,
    tenantId,
    numeroPedido,
    superAdminId,
    clienteId,
    fila,
    job,
    erro,
  });
}
