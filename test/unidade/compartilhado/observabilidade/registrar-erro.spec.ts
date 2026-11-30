import {
  descarregarRegistroErros,
  ligarRegistroErros,
  registrarErro,
} from '../../../../src/compartilhado/observabilidade/registrar-erro';
import type {
  EventoErro,
  RegistroErros,
} from '../../../../src/compartilhado/observabilidade/registro-erros';

class RegistroErrosMemoria implements RegistroErros {
  readonly eventos: EventoErro[] = [];
  limites: number[] = [];
  registrar(evento: EventoErro): void {
    this.eventos.push(evento);
  }
  descarregar(limiteMs: number): Promise<void> {
    this.limites.push(limiteMs);
    return Promise.resolve();
  }
}

describe('registrarErro com o serviço de erros', () => {
  afterEach(() => ligarRegistroErros(null));

  it('além do log, manda ao serviço o evento com a mensagem, o erro e as etiquetas', () => {
    const servico = new RegistroErrosMemoria();
    ligarRegistroErros(servico);
    const linhas: unknown[] = [];

    registrarErro({ error: (m) => linhas.push(m) }, 'Falha.', new Error('x'), {
      tenantId: 'loja-1',
      fila: 'f',
    });

    expect(linhas).toHaveLength(1);
    expect(servico.eventos).toHaveLength(1);
    expect(servico.eventos[0]).toMatchObject({
      mensagem: 'Falha.',
      erro: { nome: 'Error', mensagem: 'x' },
      etiquetas: { tenantId: 'loja-1', fila: 'f' },
    });
  });

  it('sem serviço ligado só escreve o log', () => {
    const linhas: unknown[] = [];
    registrarErro({ error: (m) => linhas.push(m) }, 'Falha.', new Error('x'));
    expect(linhas).toHaveLength(1);
  });

  it('descarregar repassa o limite ao serviço; sem serviço, não faz nada', async () => {
    await descarregarRegistroErros(10);
    const servico = new RegistroErrosMemoria();
    ligarRegistroErros(servico);
    await descarregarRegistroErros(1500);
    expect(servico.limites).toEqual([1500]);
  });
});
