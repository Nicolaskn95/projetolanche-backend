import type { MensagemEmail } from '../../../compartilhado/email/envio-email.porta';
import {
  montagemMensagemPronta,
  type MontagemEmail,
} from '../../../compartilhado/email/montagem-email.porta';
import {
  JOBS_ENVIO_EMAIL,
  type DadosJobAvisoAssinatura,
} from '../../../compartilhado/filas/filas';
import type { Relogio } from '../../../compartilhado/tempo/relogio.porta';
import { tenantIdDe } from '../../../compartilhado/tenant/tenant-id';
import type { Lojas } from '../../lojas/aplicacao/portas/lojas.porta';
import { mensagemAvisoAssinatura } from './mensagem-aviso-assinatura';
import type { LojistasDaLojaConsulta } from './portas/lojistas-da-loja.porta';

/**
 * Mensagens da fila `envio-email`. O job `aviso-assinatura` (seção 11.37) leva só o `tenantId` e as
 * datas: o e-mail do lojista e o nome da loja são lidos aqui, na hora do envio (RNF13). Os outros
 * jobs levam a mensagem pronta.
 */
export class MontagemEmailAutenticacao implements MontagemEmail {
  constructor(
    private readonly lojistas: LojistasDaLojaConsulta,
    private readonly lojas: Lojas,
    private readonly relogio: Relogio,
    private readonly urlFrontend: string,
  ) {}

  montar(nomeJob: string, dados: unknown): Promise<MensagemEmail | null> {
    if (nomeJob === JOBS_ENVIO_EMAIL.avisoAssinatura) {
      return this.montarAviso(dados as DadosJobAvisoAssinatura);
    }
    return montagemMensagemPronta.montar(nomeJob, dados);
  }

  /** Loja sem lojista, ou que não existe mais: ninguém para avisar. */
  private async montarAviso(
    aviso: DadosJobAvisoAssinatura,
  ): Promise<MensagemEmail | null> {
    const tenantId = tenantIdDe(aviso.tenantId);
    const [lojista] = await this.lojistas.listarPorLojas([tenantId]);
    const loja = await this.lojas.obterResumo(tenantId);
    if (lojista === undefined || loja === null) return null;
    return mensagemAvisoAssinatura(
      { para: lojista.email, nomeLoja: loja.nome },
      aviso,
      this.urlFrontend,
      this.relogio.agora(),
    );
  }
}
