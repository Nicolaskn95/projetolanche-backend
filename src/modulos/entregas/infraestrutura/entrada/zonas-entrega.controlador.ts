import { Controller } from '@nestjs/common';

import {
  rotaAtualizarZonaEntrega,
  rotaCriarZonaEntrega,
  rotaExcluirZonaEntrega,
  rotaListarZonasEntrega,
  type ListaZonasEntrega,
  type ParametrosZonaEntrega,
  type SalvarZonaEntregaEntrada,
  type ZonaEntrega,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../../../compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { GerirZonasEntrega } from '../../aplicacao/casos-de-uso/gerir-zonas-entrega.caso-de-uso';

/**
 * Rotas das zonas de entrega do painel (RF11). A loja é sempre a do token de acesso;
 * zona de outra loja responde ZONA_ENTREGA_NAO_ENCONTRADA.
 */
@Controller()
export class ZonasEntregaControlador {
  constructor(private readonly gerir: GerirZonasEntrega) {}

  @Rota(rotaListarZonasEntrega)
  listar(@TenantAtual() tenantId: TenantId): Promise<ListaZonasEntrega> {
    return this.gerir.listar(tenantId);
  }

  @Rota(rotaCriarZonaEntrega)
  criar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaCriarZonaEntrega, 'corpo') entrada: SalvarZonaEntregaEntrada,
  ): Promise<ZonaEntrega> {
    return this.gerir.criar(tenantId, entrada);
  }

  @Rota(rotaAtualizarZonaEntrega)
  atualizar(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaAtualizarZonaEntrega, 'parametros')
    { zonaId }: ParametrosZonaEntrega,
    @Entrada(rotaAtualizarZonaEntrega, 'corpo')
    entrada: SalvarZonaEntregaEntrada,
  ): Promise<ZonaEntrega> {
    return this.gerir.atualizar(tenantId, zonaId, entrada);
  }

  @Rota(rotaExcluirZonaEntrega)
  excluir(
    @TenantAtual() tenantId: TenantId,
    @Entrada(rotaExcluirZonaEntrega, 'parametros')
    { zonaId }: ParametrosZonaEntrega,
  ): Promise<void> {
    return this.gerir.excluir(tenantId, zonaId);
  }
}
