import type {
  AtualizarCorPrincipalEntrada,
  AtualizarDadosLojaEntrada,
  AtualizarHorariosLojaEntrada,
  LojaPainel,
} from '../../../../contratos';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { garantirHorariosSemSobreposicao } from '../../dominio/horario-funcionamento';
import type { AlteracoesLoja, Loja } from '../../dominio/loja';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/**
 * O tenant vem do token validado, então a loja da sessão sempre existe. Se não existir, o estado
 * está inconsistente: erro interno, não erro de negócio (as rotas não preveem LOJA_NAO_ENCONTRADA).
 */
function daSessao(loja: Loja | null): Loja {
  if (loja === null) {
    throw new Error('A loja do tenantId da sessão não existe.');
  }
  return loja;
}

/** Loja no formato do painel. O logo é da fatia B6: até lá, `logoUrl` é sempre `null`. */
function lojaPainelDe(loja: Loja): LojaPainel {
  const { id, nome, slug, corPrincipal, telefone, endereco, horarios } = loja;
  return {
    id,
    nome,
    slug,
    logoUrl: null,
    corPrincipal,
    telefone,
    endereco,
    horarios,
  };
}

/**
 * Dados, horário de funcionamento (RF23) e cor principal (RF12) da loja da sessão, pelo painel.
 * Cada atualização substitui só a parte nomeada e devolve a loja inteira.
 */
export class ConfigurarLoja {
  constructor(private readonly repositorio: RepositorioLojas) {}

  async obter(tenantId: TenantId): Promise<LojaPainel> {
    return lojaPainelDe(daSessao(await this.repositorio.buscarPorId(tenantId)));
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
    );
  }
}
