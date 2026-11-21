import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioZonasEntrega } from '../../src/modulos/entregas/aplicacao/portas/repositorio-zonas-entrega.porta';
import type { LugarNormalizado } from '../../src/modulos/entregas/dominio/nome-lugar';
import {
  zonaEntregaDuplicada,
  type DadosZonaEntrega,
  type ZonaEntrega,
} from '../../src/modulos/entregas/dominio/zona-entrega';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  readonly dados: DadosZonaEntrega;
  readonly id: string;
}

const chave = ({ cidade, bairro }: LugarNormalizado) => `${cidade}\n${bairro}`;

function paraZona({ id, dados }: Registro): ZonaEntrega {
  return { id, cidade: dados.cidade, bairro: dados.bairro, taxa: dados.taxa };
}

/**
 * Repositório de zonas em memória, com a unicidade do índice `{ tenantId, cidadeNormalizada,
 * bairroNormalizado }` e a listagem ordenada pelo lugar normalizado, como o MongoDB.
 */
export class RepositorioZonasEntregaMemoria implements RepositorioZonasEntrega {
  registros: Registro[] = [];

  listar(tenantId: TenantId): Promise<ZonaEntrega[]> {
    const ordenados = this.daLoja(tenantId).sort((a, b) =>
      chave(a.dados.lugar) < chave(b.dados.lugar) ? -1 : 1,
    );
    return Promise.resolve(ordenados.map(paraZona));
  }

  inserir(tenantId: TenantId, dados: DadosZonaEntrega): Promise<ZonaEntrega> {
    return this.gravar({ tenantId, dados, id: proximoId() });
  }

  async substituir(
    tenantId: TenantId,
    zonaId: string,
    dados: DadosZonaEntrega,
  ): Promise<ZonaEntrega | null> {
    if (this.buscar(tenantId, zonaId) === undefined) return null;
    return this.gravar({ tenantId, dados, id: zonaId });
  }

  excluir(tenantId: TenantId, zonaId: string): Promise<ZonaEntrega | null> {
    const registro = this.buscar(tenantId, zonaId);
    this.registros = this.registros.filter((r) => r !== registro);
    return Promise.resolve(registro === undefined ? null : paraZona(registro));
  }

  buscarPorLugar(
    tenantId: TenantId,
    lugar: LugarNormalizado,
  ): Promise<ZonaEntrega | null> {
    const registro = this.daLoja(tenantId).find(
      (r) => chave(r.dados.lugar) === chave(lugar),
    );
    return Promise.resolve(registro === undefined ? null : paraZona(registro));
  }

  private gravar(registro: Registro): Promise<ZonaEntrega> {
    const outros = this.registros.filter((r) => r.id !== registro.id);
    const colide = outros.some(
      (r) =>
        r.tenantId === registro.tenantId &&
        chave(r.dados.lugar) === chave(registro.dados.lugar),
    );
    if (colide) return Promise.reject(zonaEntregaDuplicada());
    this.registros = [...outros, registro];
    return Promise.resolve(paraZona(registro));
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private buscar(tenantId: TenantId, zonaId: string) {
    return this.daLoja(tenantId).find((r) => r.id === zonaId);
  }
}
