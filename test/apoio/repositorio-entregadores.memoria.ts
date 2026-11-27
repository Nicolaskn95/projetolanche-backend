import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioEntregadores } from '../../src/modulos/entregadores/aplicacao/portas/repositorio-entregadores.porta';
import type {
  DadosEntregador,
  Entregador,
} from '../../src/modulos/entregadores/dominio/entregador';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  readonly entregador: Entregador;
}

/** Repositório de entregadores em memória: lista na ordem de cadastro, como o MongoDB. */
export class RepositorioEntregadoresMemoria implements RepositorioEntregadores {
  registros: Registro[] = [];

  listar(tenantId: TenantId): Promise<Entregador[]> {
    return Promise.resolve(this.daLoja(tenantId).map((r) => r.entregador));
  }

  inserir(tenantId: TenantId, dados: DadosEntregador): Promise<Entregador> {
    const entregador = { id: proximoId(), ...dados, ativo: true };
    this.registros.push({ tenantId, entregador });
    return Promise.resolve(entregador);
  }

  buscar(tenantId: TenantId, entregadorId: string): Promise<Entregador | null> {
    return Promise.resolve(
      this.achar(tenantId, entregadorId)?.entregador ?? null,
    );
  }

  alterarAtivo(
    tenantId: TenantId,
    entregadorId: string,
    ativo: boolean,
  ): Promise<Entregador | null> {
    const registro = this.achar(tenantId, entregadorId);
    if (registro === undefined) return Promise.resolve(null);
    const alterado = { ...registro.entregador, ativo };
    this.registros = this.registros.map((r) =>
      r === registro ? { tenantId, entregador: alterado } : r,
    );
    return Promise.resolve(alterado);
  }

  atualizar(
    tenantId: TenantId,
    entregadorId: string,
    dados: DadosEntregador,
  ): Promise<Entregador | null> {
    const registro = this.achar(tenantId, entregadorId);
    if (registro === undefined) return Promise.resolve(null);
    const alterado = { ...registro.entregador, ...dados };
    this.registros = this.registros.map((r) =>
      r === registro ? { tenantId, entregador: alterado } : r,
    );
    return Promise.resolve(alterado);
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private achar(tenantId: TenantId, entregadorId: string) {
    return this.daLoja(tenantId).find((r) => r.entregador.id === entregadorId);
  }
}
