import { montarLinha } from './montar-linha';
import { reduzirErro } from './reduzir-erro';

/** Falha na subida (ex.: variável de ambiente inválida): uma linha JSON da seção 11.42 e saída 1. */
export function recusarSubida(
  erro: unknown,
  escrever: (linha: string) => void,
  encerrar: (codigo: number) => void,
  instante: Date,
): void {
  escrever(
    montarLinha({
      instante,
      nivel: 'erro',
      contexto: 'Subida',
      mensagem: 'A API não subiu: configuração inválida.',
      campos: { erro: reduzirErro(erro) },
    }),
  );
  encerrar(1);
}
