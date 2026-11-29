import type { ConfiguracaoPixPlataforma } from '../../../../contratos';

/**
 * Definição de PIX da plataforma (coleção `configuracoes_plataforma`, `chave: 'pix'`; banco 4.15).
 * É da plataforma inteira: não tem `tenantId`, e só o Super Admin grava.
 */
export interface RepositorioConfiguracaoPix {
  /** `null` quando nenhuma definição foi gravada. */
  obter(): Promise<ConfiguracaoPixPlataforma | null>;
  /** Substitui a definição; sem documento, cria. */
  salvar(configuracao: ConfiguracaoPixPlataforma): Promise<void>;
}

export const REPOSITORIO_CONFIGURACAO_PIX = Symbol(
  'REPOSITORIO_CONFIGURACAO_PIX',
);
