import { Controller } from '@nestjs/common';

import {
  rotaConcluirConexaoProvedorPix,
  rotaDesconectarProvedorPix,
  rotaIniciarConexaoProvedorPix,
  rotaObterPixPlataforma,
  rotaObterProvedorPix,
  type ConcluirConexaoProvedorPixEntrada,
  type ConfiguracaoPixPlataforma,
  type ConexaoProvedorPix,
  type InicioConexaoProvedorPix,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ConcluirConexaoProvedorPix } from '../../aplicacao/casos-de-uso/concluir-conexao-provedor-pix.caso-de-uso';
import { DesconectarProvedorPix } from '../../aplicacao/casos-de-uso/desconectar-provedor-pix.caso-de-uso';
import { IniciarConexaoProvedorPix } from '../../aplicacao/casos-de-uso/iniciar-conexao-provedor-pix.caso-de-uso';
import { ObterConfiguracaoPix } from '../../aplicacao/casos-de-uso/obter-configuracao-pix.caso-de-uso';
import { ObterProvedorPix } from '../../aplicacao/casos-de-uso/obter-provedor-pix.caso-de-uso';

/**
 * Rotas de `/api/painel/provedor-pix` (RF29). A loja é sempre a do token de acesso: nenhuma rota
 * recebe identificador de loja (RNF08).
 */
@Controller()
export class ProvedorPixControlador {
  constructor(
    private readonly obterProvedor: ObterProvedorPix,
    private readonly iniciarConexao: IniciarConexaoProvedorPix,
    private readonly concluirConexao: ConcluirConexaoProvedorPix,
    private readonly desconectarProvedor: DesconectarProvedorPix,
    private readonly configuracaoPix: ObterConfiguracaoPix,
  ) {}

  @Rota(rotaObterProvedorPix)
  obter(@TenantAtual() tenantId: TenantId): Promise<ConexaoProvedorPix> {
    return this.obterProvedor.executar(tenantId);
  }

  /** A definição de PIX da plataforma é a mesma para todas as lojas: não usa o `tenantId` (E6-11 (a)). */
  @Rota(rotaObterPixPlataforma)
  obterPlataforma(): Promise<ConfiguracaoPixPlataforma> {
    return this.configuracaoPix.obter();
  }

  @Rota(rotaIniciarConexaoProvedorPix)
  iniciar(
    @TenantAtual() tenantId: TenantId,
  ): Promise<InicioConexaoProvedorPix> {
    return this.iniciarConexao.executar(tenantId);
  }

  @Rota(rotaConcluirConexaoProvedorPix)
  concluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaConcluirConexaoProvedorPix, 'corpo')
    entrada: ConcluirConexaoProvedorPixEntrada,
  ): Promise<ConexaoProvedorPix> {
    return this.concluirConexao.executar(tenantId, entrada);
  }

  @Rota(rotaDesconectarProvedorPix)
  desconectar(@TenantAtual() tenantId: TenantId): Promise<void> {
    return this.desconectarProvedor.executar(tenantId);
  }
}
