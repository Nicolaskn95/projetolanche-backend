import type { ProvedorPix } from '../../src/contratos';
import {
  tenantIdDe,
  type TenantId,
} from '../../src/compartilhado/tenant/tenant-id';
import type { RepositorioLojas } from '../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import type { ConexaoPix } from '../../src/modulos/lojas/dominio/conexao-pix';
import { slugIndisponivel } from '../../src/modulos/lojas/dominio/erros-loja';
import type {
  AlteracoesLoja,
  Loja,
  LojaNova,
} from '../../src/modulos/lojas/dominio/loja';
import type { CredenciaisCifradasNovas } from '../../src/modulos/lojas/aplicacao/portas/conexao-pix-loja.porta';
import { proximoId } from './ids';

/** Conexão com o provedor PIX para os testes que precisam da loja conectada. */
export const CONEXAO_PIX_DE_TESTE: ConexaoPix = {
  provedor: 'mercado_pago',
  idConta: '123',
  tokenAcessoCifrado: 'v1.a.b.c',
  tokenRenovacaoCifrado: 'v1.d.e.f',
  expiraEm: new Date('2027-05-20T00:00:00.000Z'),
  conectadoEm: new Date('2026-11-14T00:00:00.000Z'),
  credenciaisRecusadasEm: null,
};

/** Repositório de lojas em memória, com o slug único como o índice do MongoDB. */
export class RepositorioLojasMemoria implements RepositorioLojas {
  lojas: Loja[] = [];

  /** Instante em que as lojas inseridas passam a existir (o `criadoEm` que o banco carimbaria). */
  criadaEm = new Date('2026-11-14T22:30:00.000Z');

  /** Chamado antes de cada gravação; o teste o usa para ver se ela ocorre dentro da transação. */
  aoGravar: () => void = () => undefined;

  /** Grava a conexão PIX direto na loja: a conexão só entra por casos de uso da fatia B22. */
  conectarPix(tenantId: string, conexao: ConexaoPix | null): void {
    this.lojas = this.lojas.map((loja) =>
      loja.id === tenantId ? { ...loja, provedorPix: conexao } : loja,
    );
  }

  /** Marca o WhatsApp da loja, que só muda pela conexão do módulo whatsapp. */
  conectarWhatsapp(tenantId: string, conectado: boolean): void {
    this.lojas = this.lojas.map((loja) =>
      loja.id === tenantId ? { ...loja, whatsappConectado: conectado } : loja,
    );
  }

  inserir(loja: LojaNova): Promise<Loja> {
    this.aoGravar();
    if (this.lojas.some((existente) => existente.slug === loja.slug)) {
      return Promise.reject(slugIndisponivel());
    }
    const criada = {
      ...loja,
      id: tenantIdDe(proximoId()),
      criadoEm: this.criadaEm,
      whatsappConectado: false,
    };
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
    return this.substituirChave(tenantId, { logoChave });
  }

  substituirCapa(
    tenantId: TenantId,
    capaChave: string | null,
  ): Promise<Loja | null> {
    return this.substituirChave(tenantId, { capaChave });
  }

  private substituirChave(
    tenantId: TenantId,
    chave: Partial<Pick<Loja, 'logoChave' | 'capaChave'>>,
  ): Promise<Loja | null> {
    this.aoGravar();
    const posicao = this.lojas.findIndex((loja) => loja.id === tenantId);
    if (posicao === -1) return Promise.resolve(null);
    const anterior = this.lojas[posicao];
    this.lojas[posicao] = { ...anterior, ...chave };
    return Promise.resolve(anterior);
  }

  obter(tenantId: TenantId): Promise<ConexaoPix | null> {
    return Promise.resolve(
      this.lojas.find((loja) => loja.id === tenantId)?.provedorPix ?? null,
    );
  }

  salvar(tenantId: TenantId, conexao: ConexaoPix): Promise<void> {
    this.conectarPix(tenantId, conexao);
    return Promise.resolve();
  }

  marcarCredenciaisRecusadas(
    tenantId: TenantId,
    instante: Date,
  ): Promise<void> {
    const atual = this.lojas.find((loja) => loja.id === tenantId)?.provedorPix;
    if (atual) {
      this.conectarPix(tenantId, {
        ...atual,
        credenciaisRecusadasEm: instante,
      });
    }
    return Promise.resolve();
  }

  trocarCredenciais(
    tenantId: TenantId,
    tokenRenovacaoAnteriorCifrado: string,
    novas: CredenciaisCifradasNovas,
  ): Promise<boolean> {
    const atual = this.lojas.find((loja) => loja.id === tenantId)?.provedorPix;
    if (atual?.tokenRenovacaoCifrado !== tokenRenovacaoAnteriorCifrado) {
      return Promise.resolve(false);
    }
    this.conectarPix(tenantId, { ...atual, ...novas });
    return Promise.resolve(true);
  }

  remover(tenantId: TenantId): Promise<void> {
    this.aoGravar();
    this.conectarPix(tenantId, null);
    return Promise.resolve();
  }

  /** Como o `$inc` condicionado ao `idConta`: a contagem fica em `pedidosGravados`. */
  readonly pedidosGravados = new Map<TenantId, number>();

  reservarParaPedido(
    tenantId: TenantId,
    provedor: ProvedorPix,
    idConta: string,
  ): Promise<boolean> {
    const atual = this.lojas.find((loja) => loja.id === tenantId)?.provedorPix;
    if (atual?.provedor !== provedor || atual.idConta !== idConta) {
      return Promise.resolve(false);
    }
    this.pedidosGravados.set(
      tenantId,
      (this.pedidosGravados.get(tenantId) ?? 0) + 1,
    );
    return Promise.resolve(true);
  }
}
