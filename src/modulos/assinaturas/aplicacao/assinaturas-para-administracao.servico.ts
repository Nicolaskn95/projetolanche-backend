import type {
  AssinaturaParaAdministracao,
  AssinaturasParaAdministracao,
  LojaDaAssinatura,
} from './portas/assinaturas-para-administracao.porta';
import type { RepositorioAssinaturas } from './portas/repositorio-assinaturas.porta';
import type { RepositorioPlanos } from './portas/repositorio-planos.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import type { Assinatura } from '../dominio/assinatura';
import type { Reavaliacao } from './casos-de-uso/reavaliar-situacao-loja.caso-de-uso';

/** A assinatura de cada loja da lista do Super Admin (RF14, RF15), sem uma consulta por loja. */
export class ServicoAssinaturasParaAdministracao implements AssinaturasParaAdministracao {
  constructor(
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly planos: RepositorioPlanos,
    private readonly situacao: Reavaliacao,
  ) {}

  reavaliar(tenantId: TenantId): Promise<void> {
    return this.situacao.executar(tenantId);
  }

  async listarPorLojas(
    lojas: readonly LojaDaAssinatura[],
  ): Promise<AssinaturaParaAdministracao[]> {
    const gravadas = await this.assinaturas.listarPorLojas(
      lojas.map(({ tenantId }) => tenantId),
    );
    const planos = await this.planos.listar();
    return Promise.all(
      lojas.map(async ({ tenantId, criadoEm }) => {
        const gravada = gravadas.find((a) => a.tenantId === tenantId);
        const assinatura =
          gravada === undefined
            ? await this.assinaturas.obterOuCriar(tenantId, criadoEm)
            : gravada;
        return { tenantId, assinatura, plano: planoDe(assinatura, planos) };
      }),
    );
  }

  async somarValorMensal(tenantIds: readonly TenantId[]): Promise<number> {
    const gravadas = await this.assinaturas.listarPorLojas(tenantIds);
    return gravadas.reduce(
      (soma, { valorMensal }) =>
        valorMensal === null ? soma : soma + valorMensal,
      0,
    );
  }
}

function planoDe(
  { planoId, valorMensal }: Assinatura,
  planos: readonly { id: string; nome: string }[],
): AssinaturaParaAdministracao['plano'] {
  const plano = planos.find(({ id }) => id === planoId);
  if (plano === undefined || valorMensal === null) return null;
  return { id: plano.id, nome: plano.nome, valorMensal };
}
