import type {
  ListaZonasEntrega,
  SalvarZonaEntregaEntrada,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { normalizarLugar } from '../../dominio/nome-lugar';
import {
  dadosZonaEntrega,
  zonaEntregaNaoEncontrada,
  type ZonaEntrega,
} from '../../dominio/zona-entrega';
import type { RepositorioZonasEntrega } from '../portas/repositorio-zonas-entrega.porta';
import type { ZonasEntrega } from '../portas/zonas-entrega.porta';

function encontrada(zona: ZonaEntrega | null): ZonaEntrega {
  if (zona === null) throw zonaEntregaNaoEncontrada();
  return zona;
}

/**
 * Zonas de entrega da loja da sessão (RF11) e a busca da zona de um endereço (porta ZonasEntrega).
 * Zona de outra loja é tratada como inexistente: ZONA_ENTREGA_NAO_ENCONTRADA. Lugar repetido na
 * loja: ZONA_ENTREGA_DUPLICADA, pelo índice único do repositório.
 */
export class GerirZonasEntrega implements ZonasEntrega {
  constructor(private readonly repositorio: RepositorioZonasEntrega) {}

  async listar(tenantId: TenantId): Promise<ListaZonasEntrega> {
    return { zonas: await this.repositorio.listar(tenantId) };
  }

  criar(
    tenantId: TenantId,
    entrada: SalvarZonaEntregaEntrada,
  ): Promise<ZonaEntrega> {
    return this.repositorio.inserir(tenantId, dadosZonaEntrega(entrada));
  }

  async atualizar(
    tenantId: TenantId,
    zonaId: string,
    entrada: SalvarZonaEntregaEntrada,
  ): Promise<ZonaEntrega> {
    return encontrada(
      await this.repositorio.substituir(
        tenantId,
        zonaId,
        dadosZonaEntrega(entrada),
      ),
    );
  }

  async excluir(tenantId: TenantId, zonaId: string): Promise<void> {
    encontrada(await this.repositorio.excluir(tenantId, zonaId));
  }

  buscarPorLugar(
    tenantId: TenantId,
    cidade: string,
    bairro: string,
  ): Promise<ZonaEntrega | null> {
    return this.repositorio.buscarPorLugar(
      tenantId,
      normalizarLugar(cidade, bairro),
    );
  }
}
