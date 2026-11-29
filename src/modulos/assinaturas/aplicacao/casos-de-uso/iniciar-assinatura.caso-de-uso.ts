import type { InicioAssinatura } from '../../../../contratos';
import { naoAutenticado } from '../../../../compartilhado/autenticacao/erros-acesso';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { ConsultaSituacaoLoja } from '../../../lojas/aplicacao/portas/situacao-loja.porta';
import {
  inicioDaCobranca,
  passoAoAssinar,
} from '../../dominio/cobranca-mensal';
import {
  assinaturaJaAutorizada,
  cobrancaAssinaturaIndisponivel,
} from '../../dominio/erros-assinatura';
import { planoParaAssinar } from '../../dominio/plano';
import {
  CobrancaAssinaturaIndisponivel,
  type CobrancaAssinatura,
} from '../portas/cobranca-assinatura.porta';
import type { EmailLojista } from '../portas/email-lojista.porta';
import type { RepositorioAssinaturas } from '../portas/repositorio-assinaturas.porta';
import type { RepositorioPlanos } from '../portas/repositorio-planos.porta';
import {
  comCampos,
  type MensagemEstruturada,
} from '../../../../compartilhado/observabilidade/campos-registro';
import { registrarErro } from '../../../../compartilhado/observabilidade/registrar-erro';

interface Registro {
  log(mensagem: string | MensagemEstruturada): void;
  error(mensagem: string | MensagemEstruturada): void;
}

/** Falha de comunicação com o Mercado Pago vira COBRANCA_ASSINATURA_INDISPONIVEL; o resto sobe. */
async function noMercadoPago<T>(chamada: () => Promise<T>): Promise<T> {
  try {
    return await chamada();
  } catch (erro) {
    if (erro instanceof CobrancaAssinaturaIndisponivel) {
      throw cobrancaAssinaturaIndisponivel();
    }
    throw erro;
  }
}

/**
 * `rotaIniciarAssinatura` (RF32; seção 11.36; E6-4 (a), E6-5 (a), E6-6 (a)): assina um plano ativo
 * com cobrança mensal automática no Mercado Pago, na conta do SaaS. Pode ser chamada no teste
 * grátis e com o painel somente leitura. Repetir depois de uma falha é seguro.
 */
export class IniciarAssinatura {
  constructor(
    private readonly planos: RepositorioPlanos,
    private readonly lojas: ConsultaSituacaoLoja,
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly emails: EmailLojista,
    private readonly cobranca: CobrancaAssinatura,
    private readonly relogio: Relogio,
    private readonly registro: Registro,
    private readonly urlRetorno: string,
  ) {}

  async executar(
    tenantId: TenantId,
    planoId: string,
  ): Promise<InicioAssinatura> {
    const plano = planoParaAssinar(await this.planos.obterPorId(planoId));
    const loja = await this.lojas.obter(tenantId);
    const email = await this.emails.obter(tenantId);
    if (loja === null || email === null) throw naoAutenticado();
    const lida = await this.assinaturas.obterOuCriar(tenantId, loja.criadoEm);
    const passo = passoAoAssinar(lida);
    if (passo.tipo === 'recusar') throw assinaturaJaAutorizada();
    const anterior = passo.cancelarAntes;
    if (anterior !== null) {
      await noMercadoPago(() => this.cobranca.cancelarAssinatura(anterior));
    }
    const criada = await noMercadoPago(() =>
      this.cobranca.criarAssinatura({
        referencia: tenantId,
        descricao: `Mensalidade ${plano.nome}`,
        valorMensal: plano.valorMensal,
        emailPagador: email,
        inicioCobranca: inicioDaCobranca(lida.fimTeste, this.relogio.agora()),
        urlRetorno: this.urlRetorno,
      }),
    );
    const gravou = await this.assinaturas.gravarPlanoAssinado(
      tenantId,
      lida.idMercadoPago,
      {
        planoId: plano.id,
        valorMensal: plano.valorMensal,
        idMercadoPago: criada.idExterno,
      },
    );
    if (!gravou) {
      await this.desfazer(tenantId, criada.idExterno);
      throw cobrancaAssinaturaIndisponivel();
    }
    this.registro.log(
      comCampos(`Assinatura do plano ${plano.id} criada no Mercado Pago.`, {
        tenantId,
      }),
    );
    return { urlPagamento: criada.urlPagamento };
  }

  /** Outra requisição gravou antes: a assinatura recém-criada não pode ficar cobrando. */
  private async desfazer(tenantId: TenantId, idExterno: string): Promise<void> {
    try {
      await this.cobranca.cancelarAssinatura(idExterno);
    } catch (erro) {
      registrarErro(
        this.registro,
        `Falha ao cancelar a assinatura ${idExterno}, criada por uma requisição repetida.`,
        erro,
        { tenantId },
      );
    }
  }
}
