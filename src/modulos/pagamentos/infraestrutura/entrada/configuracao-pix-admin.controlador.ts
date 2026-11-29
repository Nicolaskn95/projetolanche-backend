import { Controller } from '@nestjs/common';

import { SessaoAtual } from '../../../../compartilhado/autenticacao/sessao-atual';
import {
  rotaObterConfiguracaoPix,
  rotaSalvarConfiguracaoPix,
  type ConfiguracaoPixPlataforma,
  type ConteudoTokenAcesso,
  type SalvarConfiguracaoPixEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ObterConfiguracaoPix } from '../../aplicacao/casos-de-uso/obter-configuracao-pix.caso-de-uso';
import { SalvarConfiguracaoPix } from '../../aplicacao/casos-de-uso/salvar-configuracao-pix.caso-de-uso';

/** Rotas do Super Admin para o PIX da plataforma (seção 1.1, E6-11 (a)). Sem `tenantId`: é da plataforma. */
@Controller()
export class ConfiguracaoPixAdminControlador {
  constructor(
    private readonly obterConfiguracao: ObterConfiguracaoPix,
    private readonly salvarConfiguracao: SalvarConfiguracaoPix,
  ) {}

  @Rota(rotaObterConfiguracaoPix)
  obter(): Promise<ConfiguracaoPixPlataforma> {
    return this.obterConfiguracao.obter();
  }

  @Rota(rotaSalvarConfiguracaoPix)
  salvar(
    @SessaoAtual() sessao: ConteudoTokenAcesso,
    @Entrada(rotaSalvarConfiguracaoPix, 'corpo')
    entrada: SalvarConfiguracaoPixEntrada,
  ): Promise<ConfiguracaoPixPlataforma> {
    return this.salvarConfiguracao.executar(entrada, sessao.sub);
  }
}
