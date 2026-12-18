import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { extractFieldErrors } from '../../services/api';
import { PasswordInput } from '../../components/UIStates';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [errors, setErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from?.pathname;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setGeneralError('');
    setSubmitting(true);

    try {
      const me = await login(email, senha);
      const target = from || (me?.is_staff ? '/admin/recebimentos' : '/');
      navigate(target, { replace: true });
    } catch (err) {
      if (err.status === 401 || err.status === 400) {
        const parsed = extractFieldErrors(err);
        setErrors(parsed.fields || {});
        setGeneralError(
          parsed.general || 'E-mail ou senha inválidos. Confira os dados e tente novamente.'
        );
      } else {
        setGeneralError(err.message || 'Erro ao entrar.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-wrap">
      <div className="card auth-card">
        <div className="auth-header">
          <div className="auth-icon">
            <LogIn size={22} />
          </div>
          <h1>Entrar</h1>
          <p>Acesse sua conta de doador ou administrador.</p>
        </div>

        {generalError && <div className="alert alert-error">{generalError}</div>}

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
              required
            />
            {errors.username && <span className="field-error">{errors.username}</span>}
          </div>

          <div className="field">
            <label htmlFor="senha">Senha</label>
            <PasswordInput
              id="senha"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Sua senha"
              autoComplete="current-password"
              required
            />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </div>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>

        <p className="auth-footer">
          Ainda não possui conta? <Link to="/cadastro">Criar conta</Link>
        </p>
      </div>
    </section>
  );
}
