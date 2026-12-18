import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { apiRequest, extractFieldErrors } from '../../services/api';
import { PasswordInput, StatusBanner } from '../../components/UIStates';

export default function AlterarSenhaPage() {
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setGeneralError('');
    setSuccessMsg('');

    const clientErrors = {};
    if (!senhaAtual) {
      clientErrors.senha_atual = 'Informe sua senha atual.';
    }
    if (!novaSenha) {
      clientErrors.nova_senha = 'Informe a nova senha.';
    }
    if (novaSenha !== confirmarSenha) {
      clientErrors.confirmar_senha = 'A confirmação da senha não confere com a nova senha.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/auth/alterar-senha/', {
        method: 'POST',
        body: {
          senha_atual: senhaAtual,
          nova_senha: novaSenha,
        },
      });
      setSuccessMsg('Senha alterada com sucesso.');
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmarSenha('');
    } catch (err) {
      const parsed = extractFieldErrors(err);
      setErrors(parsed.fields || {});
      setGeneralError(parsed.general || '');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="narrow-section">
      <div className="back-row">
        <Link to="/perfil" className="back-link">
          <ArrowLeft size={16} />
          Voltar ao perfil
        </Link>
      </div>

      <div className="card">
        <div className="card-header-inline">
          <KeyRound size={20} />
          <h1>Alterar senha</h1>
        </div>

        <StatusBanner type="error" message={generalError} onClose={() => setGeneralError('')} />
        <StatusBanner type="success" message={successMsg} onClose={() => setSuccessMsg('')} />

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="field">
            <label htmlFor="senha_atual">Senha atual</label>
            <PasswordInput
              id="senha_atual"
              value={senhaAtual}
              onChange={(e) => setSenhaAtual(e.target.value)}
              autoComplete="current-password"
              required
            />
            {errors.senha_atual && <span className="field-error">{errors.senha_atual}</span>}
          </div>

          <div className="field">
            <label htmlFor="nova_senha">Nova senha</label>
            <PasswordInput
              id="nova_senha"
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              placeholder="Mínimo de 8 caracteres"
              autoComplete="new-password"
              required
            />
            {errors.nova_senha && <span className="field-error">{errors.nova_senha}</span>}
          </div>

          <div className="field">
            <label htmlFor="confirmar_senha">Confirmar nova senha</label>
            <PasswordInput
              id="confirmar_senha"
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              autoComplete="new-password"
              required
            />
            {errors.confirmar_senha && (
              <span className="field-error">{errors.confirmar_senha}</span>
            )}
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Alterando...' : 'Atualizar senha'}
          </button>
        </form>
      </div>
    </section>
  );
}
