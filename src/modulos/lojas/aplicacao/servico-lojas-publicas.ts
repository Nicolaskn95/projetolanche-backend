import type { LojaPublica } from '../../../contratos';
import type { UrlsImagens } from '../../../compartilhado/imagens/gravacao-imagens';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import {
  lojaNaoEncontrada,
  type ResolucaoTenant,
} from '../../../compartilhado/tenant/resolucao-tenant.porta';
import type { TenantId } from '../../../compartilhado/tenant/tenant-id';
import { lojaAbertaEm } from '../dominio/horario-funcionamento';
import type { Loja } from '../dominio/loja';
import { dadosVisiveisDe } from './loja-painel';
import type { LojasPublicas } from './portas/lojas-publicas.porta';
import type { RepositorioLojas } from './portas/repositorio-lojas.porta';

/** Loja inexistente pelo slug ou pelo tenantId: LOJA_NAO_ENCONTRADA. */
function existente(loja: Loja | null): Loja {
  if (loja === null) throw lojaNaoEncontrada();
  return loja;
}

/**
 * Loja para o cliente final: resolve o slug no tenantId (ResolucaoTenant) e devolve os dados
 * públicos da loja, com `aberta` pelo horário de funcionamento no instante do relógio.
 * Na etapa 1, `aberta` considera só o horário (ARQUITETURA.md, seção 12.1).
 */
export class ServicoLojasPublicas implements ResolucaoTenant, LojasPublicas {
  constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly urls: UrlsImagens,
    private readonly relogio: Relogio,
  ) {}

  async porSlug(slug: string): Promise<TenantId> {
    return existente(await this.repositorio.buscarPorSlug(slug)).id;
  }

  async obter(tenantId: TenantId): Promise<LojaPublica> {
    const loja = existente(await this.repositorio.buscarPorId(tenantId));
    return {
      ...dadosVisiveisDe(loja, this.urls),
      aberta: lojaAbertaEm(loja.horarios, this.relogio.agora()),
    };
  }
}
