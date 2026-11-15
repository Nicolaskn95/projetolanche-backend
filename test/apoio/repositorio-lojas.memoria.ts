import {
  tenantIdDe,
  type TenantId,
} from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioLojas } from '../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import { slugIndisponivel } from '../../src/modulos/lojas/dominio/erros-loja';
import type {
  AlteracoesLoja,
  Loja,
  LojaNova,
} from '../../src/modulos/lojas/dominio/loja';
import { proximoId } from './ids';

/** Repositório de lojas em memória, com o slug único como o índice do MongoDB. */
export class RepositorioLojasMemoria implements RepositorioLojas {
  lojas: Loja[] = [];

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  inserir(loja: LojaNova): Promise<Loja> {
    this.aoGravar();
    if (this.lojas.some((existente) => existente.slug === loja.slug)) {
      return Promise.reject(slugIndisponivel());
    }
    const criada = { ...loja, id: tenantIdDe(proximoId()) };
    this.lojas.push(criada);
    return Promise.resolve(criada);
  }

  buscarPorId(tenantId: TenantId): Promise<Loja | null> {
    return Promise.resolve(
      this.lojas.find((loja) => loja.id === tenantId) ?? null,
    );
  }

  buscarPorSlug(slug: string): Promise<Loja | null> {
    return Promise.resolve(
      this.lojas.find((loja) => loja.slug === slug) ?? null,
    );
  }

  atualizar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<Loja | null> {
    this.aoGravar();
    const posicao = this.lojas.findIndex((loja) => loja.id === tenantId);
    if (posicao === -1) return Promise.resolve(null);
    this.lojas[posicao] = { ...this.lojas[posicao], ...alteracoes };
    return Promise.resolve(this.lojas[posicao]);
  }

  substituirLogo(
    tenantId: TenantId,
    logoChave: string | null,
  ): Promise<Loja | null> {
    this.aoGravar();
    const posicao = this.lojas.findIndex((loja) => loja.id === tenantId);
    if (posicao === -1) return Promise.resolve(null);
    const anterior = this.lojas[posicao];
    this.lojas[posicao] = { ...anterior, logoChave };
    return Promise.resolve(anterior);
  }
}
