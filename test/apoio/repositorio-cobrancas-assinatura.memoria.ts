import type {
  CobrancaAprovada,
  RepositorioCobrancasAssinatura,
} from '../../src/modulos/assinaturas/aplicacao/portas/repositorio-cobrancas-assinatura.porta';

/** Cobranças aprovadas em memória, únicas pelo `idCobranca`, como o índice do MongoDB. */
export class RepositorioCobrancasAssinaturaMemoria implements RepositorioCobrancasAssinatura {
  readonly cobrancas: CobrancaAprovada[] = [];

  registrar(cobranca: CobrancaAprovada): Promise<boolean> {
    if (this.cobrancas.some((c) => c.idCobranca === cobranca.idCobranca)) {
      return Promise.resolve(false);
    }
    this.cobrancas.push(cobranca);
    return Promise.resolve(true);
  }
}
