import { registrarErro } from './registrar-erro';

/** Liga os eventos fatais do processo ao ponto único do erro; depois do log, encerra como o Node faria. */
export function registrarErrosDoProcesso(
  processo: Pick<NodeJS.Process, 'on'>,
  registro: Parameters<typeof registrarErro>[0],
  encerrar: (codigo: number) => void,
): void {
  processo.on('unhandledRejection', (motivo: unknown) => {
    registrarErro(registro, 'Promessa rejeitada sem tratamento.', motivo);
    encerrar(1);
  });
  processo.on('uncaughtException', (erro: Error) => {
    registrarErro(registro, 'Exceção não capturada.', erro);
    encerrar(1);
  });
}
