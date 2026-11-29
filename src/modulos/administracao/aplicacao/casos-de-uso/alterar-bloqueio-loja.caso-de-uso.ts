import { lojaNaoEncontrada } from '../../../../compartilhado/tenant/resolucao-tenant.porta';
import type { LojaAdmin } from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { AssinaturasParaAdministracao } from '../../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type { LojistasDaLojaConsulta } from '../../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { LojasParaAdministracao } from '../../../lojas/aplicacao/portas/lojas-para-administracao.porta';
import type { ConsultaSituacaoLoja } from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import { montarLojaAdmin } from '../montar-loja-admin';
import {
  comCampos,
  type MensagemEstruturada,
} from '../../../../compartilhado/observabilidade/campos-registro';

interface Registro {
  log(mensagem: string | MensagemEstruturada): void;
}

/**
 * RF14, E6-1 (a), E6-2 (a): o Super Admin bloqueia ou desbloqueia uma loja. Grava a marca à parte
 * da falta de pagamento e reavalia a situação na mesma requisição, para o checkout e o painel
 * mudarem na hora; a resposta é a loja relida. Repetir o mesmo valor reavalia de novo e responde
 * igual (RNF10). O log leva o `sub` e o `tenantId`, nunca dados do lojista (RNF13).
 */
export class AlterarBloqueioLoja {
  constructor(
    private readonly lojas: LojasParaAdministracao,
    private readonly situacao: ConsultaSituacaoLoja,
    private readonly lojistas: LojistasDaLojaConsulta,
    private readonly assinaturas: AssinaturasParaAdministracao,
    private readonly registro: Registro,
  ) {}

  async executar(
    tenantId: TenantId,
    bloqueada: boolean,
    superAdminId: string,
  ): Promise<LojaAdmin> {
    if (!(await this.situacao.gravarBloqueioManual(tenantId, bloqueada))) {
      throw lojaNaoEncontrada();
    }
    await this.assinaturas.reavaliar(tenantId);
    this.registro.log(
      comCampos(
        `Super Admin ${bloqueada ? 'bloqueou' : 'desbloqueou'} a loja.`,
        {
          superAdminId,
          tenantId,
        },
      ),
    );
    const loja = (await this.lojas.obter(tenantId))!;
    const [lojistas, [assinatura]] = await Promise.all([
      this.lojistas.listarPorLojas([tenantId]),
      this.assinaturas.listarPorLojas([loja]),
    ]);
    return montarLojaAdmin(loja, lojistas[0], assinatura);
  }
}
