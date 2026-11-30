import { execFile } from 'node:child_process';

export const CONTAINER_EVOLUTION = 'projetolanche-evolution-api-1';

export type EstadoContainer = 'rodando' | 'parado' | 'indisponivel';

/** Antes de qualquer carga: a Evolution real tem de estar parada (regra de 28/11, nenhum WhatsApp de verdade). */
export async function conferirEvolutionParada(
  estado: () => Promise<EstadoContainer>,
): Promise<{ ok: true } | { ok: false; motivo: string }> {
  const atual = await estado();
  if (atual === 'parado') return { ok: true };
  if (atual === 'rodando') {
    return {
      ok: false,
      motivo: `A Evolution API esta rodando. Pare o container ${CONTAINER_EVOLUTION} e rode de novo.`,
    };
  }
  return {
    ok: false,
    motivo:
      'Nao foi possivel conferir que a Evolution API esta parada (docker indisponivel).',
  };
}

/** Estado real, pelo docker da maquina que roda a medicao. */
export function estadoDoContainerDocker(): Promise<EstadoContainer> {
  return new Promise((resolver) => {
    execFile(
      'docker',
      ['inspect', '-f', '{{.State.Running}}', CONTAINER_EVOLUTION],
      (erro, saida) => {
        if (erro) return resolver('indisponivel');
        resolver(saida.trim() === 'true' ? 'rodando' : 'parado');
      },
    );
  });
}
