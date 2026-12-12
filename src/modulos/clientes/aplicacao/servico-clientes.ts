import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type {
  ClientePainel,
  Coordenadas,
  EnderecoEntrega,
} from '../../../contratos';
import { enderecosNovos, type PontoDoEndereco } from '../dominio/enderecos';
import { clientePainelDe } from './cliente-painel';
import { converterSeExiste } from '../../../compartilhado/banco/converter-se-existe';
import type { ClienteDoPedido, Clientes } from './portas/clientes.porta';
import type { RepositorioClientes } from './portas/repositorio-clientes.porta';

/**
 * O endereço do Delivery que já estava salvo: o pedido não o acrescenta, só troca o ponto (S6-10). Sem
 * ponto no pedido (modo bairro), nada muda: o ponto já confirmado fica (decisão do dono de 12/12/2026).
 */
function repetido(
  endereco: EnderecoEntrega | null,
  novos: readonly EnderecoEntrega[],
  pontoEntrega: Coordenadas | null,
): PontoDoEndereco | null {
  if (endereco === null || pontoEntrega === null || novos.length > 0)
    return null;
  const { cep, numero, complemento } = endereco;
  return { cep, numero, complemento, pontoEntrega };
}

/** Implementa a porta Clientes sobre o repositório do próprio módulo (RF04, RF16). */
export class ServicoClientes implements Clientes {
  constructor(private readonly repositorio: RepositorioClientes) {}

  async registrarPedido(
    tenantId: TenantId,
    { nome, whatsapp, endereco, pontoEntrega }: ClienteDoPedido,
    instante: Date,
  ): Promise<string> {
    const salvos = await this.repositorio.enderecosDe(tenantId, whatsapp);
    const novos = enderecosNovos(salvos, endereco);
    return this.repositorio.registrarPedido(tenantId, whatsapp, {
      nome,
      ultimoPedidoEm: instante,
      enderecosNovos: novos.map((novo) => ({ ...novo, pontoEntrega })),
      pontoDoRepetido: repetido(endereco, novos, pontoEntrega),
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
