import { opcoesTransporteSmtp } from '../../../../src/compartilhado/email/envio-email.smtp';

describe('opcoesTransporteSmtp', () => {
  const smtp = {
    host: 'smtp.exemplo.com',
    porta: 465,
    seguro: true,
    credenciais: null,
  };

  it('sem credenciais, conecta sem autenticação', () => {
    expect(opcoesTransporteSmtp(smtp)).toEqual({
      host: 'smtp.exemplo.com',
      port: 465,
      secure: true,
    });
  });

  it('com credenciais, autentica com usuário e senha', () => {
    expect(
      opcoesTransporteSmtp({
        ...smtp,
        seguro: false,
        credenciais: { usuario: 'remetente', senha: 'senha-smtp' },
      }),
    ).toEqual({
      host: 'smtp.exemplo.com',
      port: 465,
      secure: false,
      auth: { user: 'remetente', pass: 'senha-smtp' },
    });
  });
});
