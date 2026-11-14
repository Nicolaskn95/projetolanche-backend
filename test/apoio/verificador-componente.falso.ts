import type { VerificadorComponente } from '../../src/modulos/saude/aplicacao/portas/verificador-componente.porta';

/** Verificador em memória: responde conforme o comportamento escolhido no teste. */
export class VerificadorComponenteFalso implements VerificadorComponente {
  chamadas = 0;

  constructor(
    private comportamento: 'operante' | 'falha' | 'sem_resposta' = 'operante',
  ) {}

  passarA(comportamento: 'operante' | 'falha' | 'sem_resposta'): void {
    this.comportamento = comportamento;
  }

  verificar(): Promise<void> {
    this.chamadas += 1;
    if (this.comportamento === 'operante') return Promise.resolve();
    if (this.comportamento === 'falha')
      return Promise.reject(new Error('conexão recusada'));
    return new Promise<void>(() => undefined);
  }
}
