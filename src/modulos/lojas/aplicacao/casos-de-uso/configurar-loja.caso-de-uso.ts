import type {
  AtualizarCorPrincipalEntrada,
  AtualizarDadosLojaEntrada,
  AtualizarHorariosLojaEntrada,
  LojaPainel,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { garantirHorariosSemSobreposicao } from '../../dominio/horario-funcionamento';
import type { AlteracoesLoja } from '../../dominio/loja';
import type { UrlsImagens } from '../../../../compartilhado/imagens/gravacao-imagens';
import { daSessao, lojaPainelDe } from '../loja-painel';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/**
 * Dados, horário de funcionamento (RF23) e cor principal (RF12) da loja da sessão, pelo painel.
 * Cada atualização substitui só a parte nomeada e devolve a loja inteira.
 */
export class ConfigurarLoja {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly urls: UrlsImagens,
  ) {}

  async obter(tenantId: TenantId): Promise<LojaPainel> {
    return lojaPainelDe(
      daSessao(await this.repositorio.buscarPorId(tenantId)),
      this.urls,
    );
  }

  /**
   * Substitui nome, telefone e endereço (RF23) ou a cor principal (RF12). O horário tem a própria
   * operação, porque passa pela regra de sobreposição.
   */
  atualizar(
    tenantId: TenantId,
    entrada: AtualizarDadosLojaEntrada | AtualizarCorPrincipalEntrada,
  ): Promise<LojaPainel> {
    return this.gravar(tenantId, entrada);
  }

  /** Faixas sobrepostas: HORARIOS_SOBREPOSTOS, sem gravar nada. */
  async atualizarHorarios(
    tenantId: TenantId,
    entrada: AtualizarHorariosLojaEntrada,
  ): Promise<LojaPainel> {
    garantirHorariosSemSobreposicao(entrada.horarios);
    return this.gravar(tenantId, entrada);
  }

  private async gravar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<LojaPainel> {
    return lojaPainelDe(
      daSessao(await this.repositorio.atualizar(tenantId, alteracoes)),
      this.urls,
    );
  }
}
