import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioEstadosConexaoPix } from '../../src/modulos/pagamentos/aplicacao/portas/repositorio-estados-conexao-pix.porta';

interface EstadoGravado {
  readonly tenantId: TenantId;
  readonly estado: string;
  readonly expiraEm: Date;
}

/** Estados do OAuth em memória, com a regra do banco: o uso apaga, e só vale no futuro. */
export class RepositorioEstadosConexaoPixMemoria implements RepositorioEstadosConexaoPix {
  estados: EstadoGravado[] = [];

  criar(tenantId: TenantId, estado: string, expiraEm: Date): Promise<void> {
    this.estados.push({ tenantId, estado, expiraEm });
    return Promise.resolve();
  }

  consumir(tenantId: TenantId, estado: string, agora: Date): Promise<boolean> {
    const posicao = this.estados.findIndex(
      (gravado) =>
        gravado.tenantId === tenantId &&
        gravado.estado === estado &&
        gravado.expiraEm.getTime() > agora.getTime(),
    );
    if (posicao === -1) return Promise.resolve(false);
    this.estados.splice(posicao, 1);
    return Promise.resolve(true);
  }
}
