import type { ConfiguracaoPixPlataforma } from '../../src/contratos';
import type { RepositorioConfiguracaoPix } from '../../src/modulos/pagamentos/aplicacao/portas/repositorio-configuracao-pix.porta';

/** Repositório da definição de PIX da plataforma em memória: sem documento até a primeira gravação. */
export class RepositorioConfiguracaoPixMemoria implements RepositorioConfiguracaoPix {
  configuracao: ConfiguracaoPixPlataforma | null = null;

  obter(): Promise<ConfiguracaoPixPlataforma | null> {
    return Promise.resolve(this.configuracao);
  }

  salvar(configuracao: ConfiguracaoPixPlataforma): Promise<void> {
    this.configuracao = configuracao;
    return Promise.resolve();
  }
}
