import type { AssinaturaLoja } from '../../../../contratos';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConsultaSituacaoLoja } from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import type { RepositorioAssinaturas } from '../portas/repositorio-assinaturas.porta';
import type { RepositorioPlanos } from '../portas/repositorio-planos.porta';
import { bloqueioDe, type Assinatura } from '../../dominio/assinatura';
import type { Reavaliacao } from './reavaliar-situacao-loja.caso-de-uso';

function isoOuNulo(data: Date | null): string | null {
  return data === null ? null : data.toISOString();
}

/**
 * RF15, RF32: a situação da loja e da assinatura dela, no painel. Loja anterior à etapa 6 recebe a
 * assinatura em teste na primeira leitura (seção 4.14). Reavalia a loja antes de ler, para o aviso e
 * o desbloqueio pelo pagamento valerem na hora da leitura (seção 11.35, B48).
 */
export class ObterAssinatura {
  constructor(
    private readonly lojas: ConsultaSituacaoLoja,
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly planos: RepositorioPlanos,
    private readonly reavaliar: Reavaliacao,
  ) {}

  async executar(tenantId: TenantId): Promise<AssinaturaLoja> {
    await this.reavaliar.executar(tenantId);
    const loja = await this.lojas.obter(tenantId);
    // Token ainda válido de loja que não existe mais: o front-end renova e vai para o login.
    if (loja === null) throw naoAutenticado();
    const assinatura = await this.assinaturas.obterOuCriar(
      tenantId,
      loja.criadoEm,
    );
    return {
      situacaoLoja: loja.situacao,
      situacao: assinatura.situacao,
      fimTeste: assinatura.fimTeste.toISOString(),
      plano: await this.planoDe(assinatura),
      proximaCobrancaEm: isoOuNulo(assinatura.proximaCobrancaEm),
      vencimentoEm: assinatura.vencimentoEm.toISOString(),
      bloqueioEm: bloqueioDe(assinatura.vencimentoEm).toISOString(),
      bloqueadaPeloSuperAdmin: loja.bloqueadaPeloSuperAdmin,
    };
  }

  private async planoDe(
    assinatura: Assinatura,
  ): Promise<AssinaturaLoja['plano']> {
    if (assinatura.planoId === null || assinatura.valorMensal === null) {
      return null;
    }
    const plano = await this.planos.obterPorId(assinatura.planoId);
    if (plano === null) return null;
    return {
      id: plano.id,
      nome: plano.nome,
      valorMensal: assinatura.valorMensal,
    };
  }
}
