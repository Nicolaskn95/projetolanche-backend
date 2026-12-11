import type { ProvedorPix } from '../../src/contratos';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  EstadoConsumido,
  RepositorioEstadosConexaoPix,
} from '../../src/modulos/pagamentos/aplicacao/portas/repositorio-estados-conexao-pix.porta';

interface EstadoGravado {
  readonly tenantId: TenantId;
  readonly estado: string;
  readonly provedor: ProvedorPix | undefined;
  readonly expiraEm: Date;
}

/** Estados do OAuth em memória, com a regra do banco: o uso apaga, e só vale no futuro. */
export class RepositorioEstadosConexaoPixMemoria implements RepositorioEstadosConexaoPix {
  estados: EstadoGravado[] = [];

  criar(
    tenantId: TenantId,
    estado: string,
    provedor: ProvedorPix,
    expiraEm: Date,
  ): Promise<void> {
    this.estados.push({ tenantId, estado, provedor, expiraEm });
    return Promise.resolve();
  }

  consumir(
    tenantId: TenantId,
    estado: string,
    agora: Date,
  ): Promise<EstadoConsumido | null> {
    const posicao = this.estados.findIndex(
      (gravado) =>
        gravado.tenantId === tenantId &&
        gravado.estado === estado &&
        gravado.expiraEm.getTime() > agora.getTime(),
    );
    if (posicao === -1) return Promise.resolve(null);
    const [apagado] = this.estados.splice(posicao, 1);
    return Promise.resolve({ provedor: apagado.provedor });
  }
}
