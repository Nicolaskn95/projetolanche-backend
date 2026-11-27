import { Controller } from '@nestjs/common';

import {
  rotaAlterarAtivoEntregador,
  rotaCriarEntregador,
  rotaEditarEntregador,
  rotaListarEntregadores,
  type AlterarAtivoEntregadorEntrada,
  type Entregador,
  type ListaEntregadores,
  type ParametrosEntregador,
  type SalvarEntregadorEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { EditarEntregador } from '../../aplicacao/casos-de-uso/editar-entregador.caso-de-uso';
import { GerirEntregadores } from '../../aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';

/**
 * Rotas dos entregadores do painel (RF28). A loja é sempre a do token de acesso; entregador de
 * outra loja responde ENTREGADOR_NAO_ENCONTRADO.
 */
@Controller()
export class EntregadoresControlador {
  constructor(
    private readonly gerir: GerirEntregadores,
    private readonly editar: EditarEntregador,
  ) {}

  @Rota(rotaListarEntregadores)
  listar(@TenantAtual() tenantId: TenantId): Promise<ListaEntregadores> {
    return this.gerir.listar(tenantId);
  }

  @Rota(rotaCriarEntregador)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarEntregador, 'corpo') entrada: SalvarEntregadorEntrada,
  ): Promise<Entregador> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaAlterarAtivoEntregador)
  alterarAtivo(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAlterarAtivoEntregador, 'parametros')
    { entregadorId }: ParametrosEntregador,
    @Entrada(rotaAlterarAtivoEntregador, 'corpo')
    { ativo }: AlterarAtivoEntregadorEntrada,
  ): Promise<Entregador> {
    return this.gerir.alterarAtivo(tenantId, entregadorId, ativo);
  }

  @Rota(rotaEditarEntregador)
  editarEntregador(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaEditarEntregador, 'parametros')
    { entregadorId }: ParametrosEntregador,
    @Entrada(rotaEditarEntregador, 'corpo') dados: SalvarEntregadorEntrada,
  ): Promise<Entregador> {
    return this.editar.executar(tenantId, entregadorId, dados);
  }
}
