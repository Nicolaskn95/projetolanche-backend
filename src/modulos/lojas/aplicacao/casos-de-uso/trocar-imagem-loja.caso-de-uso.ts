import { LARGURA_MAXIMA_CAPA_PX, type LojaPainel } from '../../../../contratos';
import type {
  ArquivoEnviado,
  ChaveDaImagem,
  GravacaoImagens,
} from '../../../../compartilhado/imagens/gravacao-imagens';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { pastaCapa, pastaLogo, type Loja } from '../../dominio/loja';
import { daSessao, lojaPainelDe } from '../loja-painel';
import type { RepositorioLojas } from '../portas/repositorio-lojas.porta';

/** O que muda entre as imagens da loja: a pasta, o campo da chave e como gravá-lo. */
interface ImagemDaLoja {
  /** `undefined`: a largura padrão das imagens (RNF17). */
  readonly larguraMaximaPx?: number;
  readonly pasta: (tenantId: TenantId) => string;
  readonly chaveDe: (loja: Loja) => string | null;
  readonly comChave: (loja: Loja, chave: string) => Loja;
  readonly substituir: (
    repositorio: RepositorioLojas,
    tenantId: TenantId,
    chave: string | null,
  ) => Promise<Loja | null>;
}

const LOGO: ImagemDaLoja = {
  pasta: pastaLogo,
  chaveDe: (loja) => loja.logoChave,
  comChave: (loja, logoChave) => ({ ...loja, logoChave }),
  substituir: (repositorio, tenantId, chave) =>
    repositorio.substituirLogo(tenantId, chave),
};

const CAPA: ImagemDaLoja = {
  larguraMaximaPx: LARGURA_MAXIMA_CAPA_PX,
  pasta: pastaCapa,
  chaveDe: (loja) => loja.capaChave,
  comChave: (loja, capaChave) => ({ ...loja, capaChave }),
  substituir: (repositorio, tenantId, chave) =>
    repositorio.substituirCapa(tenantId, chave),
};

/**
 * Logo (RF12) ou foto de capa (RF36) da loja da sessão (RNF17). Cada envio grava em chave nova (a
 * URL muda e não fica imagem antiga em cache) e remove o arquivo anterior (GravacaoImagens.enviar).
 */
abstract class TrocarImagemLoja {
  protected constructor(
    private readonly repositorio: RepositorioLojas,
    private readonly imagens: GravacaoImagens,
    private readonly imagem: ImagemDaLoja,
  ) {}

  /** Arquivo ausente, de outro tipo ou ilegível: erro da GravacaoImagens, sem mudar nada. */
  async enviar(
    tenantId: TenantId,
    arquivo: ArquivoEnviado | undefined,
  ): Promise<LojaPainel> {
    const { anterior, chave } = await this.imagens.enviar(
      arquivo,
      this.imagem.pasta(tenantId),
      this.donoDa(tenantId),
      this.imagem.larguraMaximaPx,
    );
    return lojaPainelDe(this.imagem.comChave(anterior, chave), this.imagens);
  }

  /** Sem imagem, não há o que remover: termina sem erro. */
  remover(tenantId: TenantId): Promise<void> {
    return this.imagens.retirar(this.donoDa(tenantId));
  }

  private donoDa(tenantId: TenantId): ChaveDaImagem<Loja> {
    return {
      trocar: async (chave) =>
        daSessao(
          await this.imagem.substituir(this.repositorio, tenantId, chave),
        ),
      de: this.imagem.chaveDe,
    };
  }
}

export class TrocarLogo extends TrocarImagemLoja {
  constructor(repositorio: RepositorioLojas, imagens: GravacaoImagens) {
    super(repositorio, imagens, LOGO);
  }
}

export class TrocarCapa extends TrocarImagemLoja {
  constructor(repositorio: RepositorioLojas, imagens: GravacaoImagens) {
    super(repositorio, imagens, CAPA);
  }
}
