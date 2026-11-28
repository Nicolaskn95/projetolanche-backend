import type {
  AssinaturaParaAdministracao,
  AssinaturasParaAdministracao,
  LojaDaAssinatura,
} from './portas/assinaturas-para-administracao.porta';
import type { RepositorioAssinaturas } from './portas/repositorio-assinaturas.porta';
import type { RepositorioPlanos } from './portas/repositorio-planos.porta';
import type { Assinatura } from '../dominio/assinatura';

/** A assinatura de cada loja da lista do Super Admin (RF14, RF15), sem uma consulta por loja. */
export class ServicoAssinaturasParaAdministracao implements AssinaturasParaAdministracao {
  constructor(
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly planos: RepositorioPlanos,
  ) {}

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
}

function planoDe(
  { planoId, valorMensal }: Assinatura,
  planos: readonly { id: string; nome: string }[],
): AssinaturaParaAdministracao['plano'] {
  const plano = planos.find(({ id }) => id === planoId);
  if (plano === undefined || valorMensal === null) return null;
  return { id: plano.id, nome: plano.nome, valorMensal };
}
