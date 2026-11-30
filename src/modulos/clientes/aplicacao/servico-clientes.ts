import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { ClientePainel } from '../../../contratos';
import { enderecosNovos } from '../dominio/enderecos';
import { clientePainelDe } from './cliente-painel';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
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

  anonimizar(
    tenantId: TenantId,
    clienteId: string,
    instante: Date,
  ): Promise<boolean> {
    return this.repositorio.anonimizar(tenantId, clienteId, instante);
  }

  async obter(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<ClientePainel | null> {
    return converterSeExiste(
      await this.repositorio.buscar(tenantId, clienteId),
      clientePainelDe,
    );
  }
}
