import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { enderecosNovos } from '../dominio/enderecos';
import type { ClienteDoPedido, Clientes } from './portas/clientes.porta';
import type { RepositorioClientes } from './portas/repositorio-clientes.porta';

/** Implementa a porta Clientes sobre o repositório do próprio módulo (RF04, RF16). */
export class ServicoClientes implements Clientes {
  constructor(private readonly repositorio: RepositorioClientes) {}

  async registrarPedido(
    tenantId: TenantId,
    { nome, whatsapp, endereco }: ClienteDoPedido,
    instante: Date,
  ): Promise<string> {
    const salvos = await this.repositorio.enderecosDe(tenantId, whatsapp);
    return this.repositorio.registrarPedido(tenantId, whatsapp, {
      nome,
      ultimoPedidoEm: instante,
      enderecosNovos: enderecosNovos(salvos, endereco),
    });
  }
}
