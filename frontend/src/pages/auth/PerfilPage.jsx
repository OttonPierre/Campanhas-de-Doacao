import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Save, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { apiRequest, extractFieldErrors, isAbortError } from '../../services/api';
import { ErrorState, LoadingState, StatusBanner } from '../../components/UIStates';

export default function PerfilPage() {
  const { updateProfile, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [perfil, setPerfil] = useState(null);
  const [nome, setNome] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchPerfil = useCallback(async (signal) => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiRequest('/auth/eu/', { signal });
      setPerfil(data);
      setNome(data.nome || '');
    } catch (err) {
      if (isAbortError(err)) return;
      setLoadError(err.message || 'Não foi possível carregar o perfil.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchPerfil(controller.signal);
    return () => controller.abort();
  }, [fetchPerfil]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');
    setSuccessMsg('');

    if (!nome.trim()) {
      setFieldErrors({ nome: 'O nome não pode ficar em branco.' });
      return;
    }

    setSaving(true);
    try {
      const updated = await updateProfile(nome);
      setPerfil(updated);
      setNome(updated.nome);
      setSuccessMsg('Nome atualizado com sucesso.');
    } catch (err) {
      const parsed = extractFieldErrors(err);
      setFieldErrors(parsed.fields || {});
      setGeneralError(parsed.general || '');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  if (loading) return <LoadingState text="Carregando seu perfil..." />;
  if (loadError) return <ErrorState message={loadError} onRetry={() => fetchPerfil()} />;

  return (
    <section className="narrow-section">
      <div className="page-header">
        <div>
          <span className="eyebrow">Conta</span>
          <h1>Meu perfil</h1>
        </div>
        <span className={`badge ${isAdmin ? 'badge-admin' : 'badge-active'}`}>
          {isAdmin ? <ShieldCheck size={14} /> : <User size={14} />}
          {isAdmin ? 'Administrador' : 'Doador'}
        </span>
      </div>

      <div className="card">
        <StatusBanner type="error" message={generalError} onClose={() => setGeneralError('')} />
        <StatusBanner type="success" message={successMsg} onClose={() => setSuccessMsg('')} />

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="field">
            <label htmlFor="nome">Nome</label>
            <input
              id="nome"
              type="text"
              autoComplete="name"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
            {fieldErrors.nome && <span className="field-error">{fieldErrors.nome}</span>}
          </div>

          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input id="email" type="email" value={perfil?.email || ''} disabled />
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={16} />
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>

            <Link to="/alterar-senha" className="btn btn-secondary">
              <KeyRound size={16} />
              Alterar senha
            </Link>

            <button type="button" className="btn btn-danger-outline" onClick={handleLogout}>
              <LogOut size={16} />
              Sair
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
