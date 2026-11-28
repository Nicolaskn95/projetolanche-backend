import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioCupons } from '../../src/modulos/cupons/aplicacao/portas/repositorio-cupons.porta';
import {
  cupomCodigoDuplicado,
  type Cupom,
  type DadosCupom,
} from '../../src/modulos/cupons/dominio/cupom';
import { proximoId } from './ids';

interface Registro {
  readonly tenantId: TenantId;
  readonly cupom: Cupom;
}

/** Repositório de cupons em memória: lista na ordem de cadastro e recusa código repetido na loja, como o índice único. */
export class RepositorioCuponsMemoria implements RepositorioCupons {
  registros: Registro[] = [];

  listar(tenantId: TenantId): Promise<Cupom[]> {
    return Promise.resolve(this.daLoja(tenantId).map((r) => r.cupom));
  }

  buscar(tenantId: TenantId, cupomId: string): Promise<Cupom | null> {
    return Promise.resolve(this.achar(tenantId, cupomId)?.cupom ?? null);
  }

  /** Como o `$inc` condicional do MongoDB: ativo e, com limite, abaixo dele. */
  somarUso(tenantId: TenantId, cupomId: string): Promise<boolean> {
    const cupom = this.achar(tenantId, cupomId)?.cupom;
    const coube =
      cupom !== undefined &&
      cupom.ativo &&
      (cupom.limiteUsos === null || cupom.usosRealizados < cupom.limiteUsos);
    if (coube) {
      this.trocar(tenantId, cupomId, {
        usosRealizados: cupom.usosRealizados + 1,
      });
    }
    return Promise.resolve(coube);
  }

  descontarUso(tenantId: TenantId, cupomId: string): Promise<void> {
    const cupom = this.achar(tenantId, cupomId)?.cupom;
    if (cupom !== undefined && cupom.usosRealizados > 0) {
      this.trocar(tenantId, cupomId, {
        usosRealizados: cupom.usosRealizados - 1,
      });
    }
    return Promise.resolve();
  }

  buscarPorCodigo(tenantId: TenantId, codigo: string): Promise<Cupom | null> {
    return Promise.resolve(
      this.daLoja(tenantId).find((r) => r.cupom.codigo === codigo)?.cupom ??
        null,
    );
  }

  inserir(tenantId: TenantId, dados: DadosCupom): Promise<Cupom> {
    if (this.codigoUsado(tenantId, dados.codigo, undefined)) {
      return Promise.reject(cupomCodigoDuplicado());
    }
    const cupom = { id: proximoId(), ...dados, usosRealizados: 0, ativo: true };
    this.registros.push({ tenantId, cupom });
    return Promise.resolve(cupom);
  }

  atualizar(
    tenantId: TenantId,
    cupomId: string,
    dados: DadosCupom,
  ): Promise<Cupom | null> {
    if (this.codigoUsado(tenantId, dados.codigo, cupomId)) {
      return Promise.reject(cupomCodigoDuplicado());
    }
    return Promise.resolve(this.trocar(tenantId, cupomId, dados));
  }

  alterarAtivo(
    tenantId: TenantId,
    cupomId: string,
    ativo: boolean,
  ): Promise<Cupom | null> {
    return Promise.resolve(this.trocar(tenantId, cupomId, { ativo }));
  }

  excluir(tenantId: TenantId, cupomId: string): Promise<Cupom | null> {
    const registro = this.achar(tenantId, cupomId);
    this.registros = this.registros.filter((r) => r !== registro);
    return Promise.resolve(registro?.cupom ?? null);
  }

  private trocar(
    tenantId: TenantId,
    cupomId: string,
    campos: Partial<Cupom>,
  ): Cupom | null {
    const registro = this.achar(tenantId, cupomId);
    if (registro === undefined) return null;
    const cupom = { ...registro.cupom, ...campos };
    this.registros = this.registros.map((r) =>
      r === registro ? { tenantId, cupom } : r,
    );
    return cupom;
  }

  private codigoUsado(
    tenantId: TenantId,
    codigo: string,
    exceto: string | undefined,
  ): boolean {
    return this.daLoja(tenantId).some(
      (r) => r.cupom.codigo === codigo && r.cupom.id !== exceto,
    );
  }

  private daLoja(tenantId: TenantId): Registro[] {
    return this.registros.filter((r) => r.tenantId === tenantId);
  }

  private achar(tenantId: TenantId, cupomId: string) {
    return this.daLoja(tenantId).find((r) => r.cupom.id === cupomId);
  }
}
