import type {
  ConfiguracaoPixPlataforma,
  SalvarConfiguracaoPixEntrada,
} from '../../../../contratos';
import type { RepositorioConfiguracaoPix } from '../portas/repositorio-configuracao-pix.porta';
import {
  comCampos,
  type MensagemEstruturada,
} from '../../../../compartilhado/observabilidade/campos-registro';

interface Registro {
  log(mensagem: string | MensagemEstruturada): void;
}

/**
 * Grava a definição de PIX da plataforma (seção 11.40). Repetir com os mesmos valores é seguro
 * (RNF10). Log com o `sub` do Super Admin (RNF13).
 */
export class SalvarConfiguracaoPix {
  constructor(
    private readonly repositorio: RepositorioConfiguracaoPix,
    private readonly registro: Registro,
  ) {}

  async executar(
    entrada: SalvarConfiguracaoPixEntrada,
    superAdminId: string,
  ): Promise<ConfiguracaoPixPlataforma> {
    const configuracao = { ativo: entrada.ativo, provedor: entrada.provedor };
    await this.repositorio.salvar(configuracao);
    this.registro.log(
      comCampos(
        `PIX da plataforma: ativo ${String(configuracao.ativo)}, provedor ${configuracao.provedor}.`,
        { superAdminId },
      ),
    );
    return configuracao;
  }
}
