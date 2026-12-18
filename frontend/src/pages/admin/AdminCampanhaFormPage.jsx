import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save, Trash2 } from 'lucide-react';
import {
  apiRequest,
  extractFieldErrors,
  fetchAllPages,
  isAbortError,
} from '../../services/api';
import { CATEGORIAS } from '../../utils/formatters';
import { ConfirmModal, ErrorState, LoadingState } from '../../components/UIStates';

export default function AdminCampanhaFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [pontosDisponiveis, setPontosDisponiveis] = useState([]);
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [categoria, setCategoria] = useState('alimentos');
  const [unidade, setUnidade] = useState('kg');
  const [meta, setMeta] = useState('100');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [imagemPreview, setImagemPreview] = useState('');
  const [pontosSelecionados, setPontosSelecionados] = useState([]);
  const [campanhaAtual, setCampanhaAtual] = useState(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');

  const objectUrlRef = useRef(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

  const loadInitial = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadError('');
      try {
        const listaPontos = await fetchAllPages('/pontos/', { signal });
        setPontosDisponiveis(listaPontos);

        if (isEdit) {
          const camp = await apiRequest(`/campanhas/${id}/`, { signal });
          setCampanhaAtual(camp);
          setTitulo(camp.titulo || '');
          setDescricao(camp.descricao || '');
          setCategoria(camp.categoria || 'alimentos');
          setUnidade(camp.unidade || '');
          setMeta(String(camp.meta || 1));
          setInicio(camp.inicio || '');
          setFim(camp.fim || '');
          setImagemPreview(camp.imagem || '');
          setPontosSelecionados((camp.pontos || []).map((p) => p.id));
        }
      } catch (err) {
        if (isAbortError(err)) return;
        setLoadError(
          err.status === 404 ? 'Não encontrado.' : err.message || 'Erro ao carregar dados.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id, isEdit]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadInitial(controller.signal);
    return () => controller.abort();
  }, [loadInitial]);

  const togglePonto = (pontoId) => {
    setPontosSelecionados((prev) =>
      prev.includes(pontoId) ? prev.filter((item) => item !== pontoId) : [...prev, pontoId]
    );
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(file);
      objectUrlRef.current = nextUrl;
      setImagemFile(file);
      setImagemPreview(nextUrl);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError('');

    const clientErrors = {};
    if (pontosSelecionados.length === 0) {
      clientErrors.pontos = 'Selecione pelo menos um ponto de coleta.';
    }
    if (!isEdit && !imagemFile) {
      clientErrors.imagem = 'Envie uma imagem para a campanha.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('titulo', titulo.trim());
      formData.append('descricao', descricao.trim());
      formData.append('categoria', categoria);
      formData.append('unidade', unidade.trim());
      formData.append('meta', meta);
      formData.append('inicio', inicio);
      formData.append('fim', fim);
      if (imagemFile) {
        formData.append('imagem', imagemFile);
      }
      pontosSelecionados.forEach((ptId) => {
        formData.append('pontos', String(ptId));
      });

      await apiRequest(isEdit ? `/campanhas/${id}/` : '/campanhas/', {
        method: isEdit ? 'PATCH' : 'POST',
        body: formData,
      });

      navigate('/admin/campanhas');
    } catch (err) {
      const parsed = extractFieldErrors(err);
      setFieldErrors(parsed.fields || {});
      setGeneralError(parsed.general || '');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    setGeneralError('');
    setDeleting(true);
    try {
      await apiRequest(`/campanhas/${id}/`, { method: 'DELETE' });
      navigate('/admin/campanhas');
    } catch (err) {
      setConfirmDeleteOpen(false);
      setGeneralError(err.message || 'Não foi possível excluir esta campanha.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <LoadingState text="Carregando formulário..." />;
  if (loadError) {
    return (
      <section className="narrow-section">
        <ErrorState
          message={loadError}
          onRetry={loadError === 'Não encontrado.' ? undefined : () => loadInitial()}
        />
        <div className="center-actions">
          <Link to="/admin/campanhas" className="btn btn-outline">
            Voltar às campanhas
          </Link>
        </div>
      </section>
    );
  }

  const temDoacoes = Boolean(
    campanhaAtual &&
      (campanhaAtual.total_doacoes > 0 ||
        campanhaAtual.arrecadado > 0 ||
        campanhaAtual.prometido > 0)
  );

  return (
    <section className="narrow-section">
      <div className="back-row">
        <Link to="/admin/campanhas" className="back-link">
          <ArrowLeft size={16} />
          Voltar às campanhas
        </Link>
      </div>

      <div className="card">
        <h1>{isEdit ? 'Editar campanha' : 'Nova campanha'}</h1>

        {generalError && <div className="alert alert-error">{generalError}</div>}

        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          <div className="field">
            <label htmlFor="titulo">Título</label>
            <input
              id="titulo"
              type="text"
              maxLength={150}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              required
            />
            {fieldErrors.titulo && <span className="field-error">{fieldErrors.titulo}</span>}
          </div>

          <div className="field">
            <label htmlFor="descricao">Descrição</label>
            <textarea
              id="descricao"
              rows={4}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              required
            />
            {fieldErrors.descricao && (
              <span className="field-error">{fieldErrors.descricao}</span>
            )}
          </div>

          <div className="form-row-3">
            <div className="field">
              <label htmlFor="categoria">Categoria</label>
              <select
                id="categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
              >
                {CATEGORIAS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              {fieldErrors.categoria && (
                <span className="field-error">{fieldErrors.categoria}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="unidade">Unidade</label>
              <input
                id="unidade"
                type="text"
                maxLength={20}
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                placeholder="Ex.: kg, peças, itens"
                required
              />
              {fieldErrors.unidade && <span className="field-error">{fieldErrors.unidade}</span>}
            </div>

            <div className="field">
              <label htmlFor="meta">Meta</label>
              <input
                id="meta"
                type="number"
                min="1"
                step="1"
                value={meta}
                onChange={(e) => setMeta(e.target.value)}
                required
              />
              {fieldErrors.meta && <span className="field-error">{fieldErrors.meta}</span>}
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="inicio">Data de início</label>
              <input
                id="inicio"
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                required
              />
              {fieldErrors.inicio && <span className="field-error">{fieldErrors.inicio}</span>}
            </div>

            <div className="field">
              <label htmlFor="fim">Data de término</label>
              <input
                id="fim"
                type="date"
                min={inicio || undefined}
                value={fim}
                onChange={(e) => setFim(e.target.value)}
                required
              />
              {fieldErrors.fim && <span className="field-error">{fieldErrors.fim}</span>}
            </div>
          </div>

          <div className="field">
            <label htmlFor="imagem">Imagem da campanha (até 5 MB)</label>
            <input
              id="imagem"
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              required={!isEdit}
            />
            {fieldErrors.imagem && <span className="field-error">{fieldErrors.imagem}</span>}
            {imagemPreview && (
              <div className="image-preview">
                <img src={imagemPreview} alt="Prévia da campanha" />
              </div>
            )}
          </div>

          <div className="field">
            <label>Pontos de coleta</label>
            <div className="checkbox-grid">
              {pontosDisponiveis.map((pt) => (
                <label key={pt.id} className="checkbox-card">
                  <input
                    type="checkbox"
                    checked={pontosSelecionados.includes(pt.id)}
                    onChange={() => togglePonto(pt.id)}
                  />
                  <span>
                    <strong>{pt.nome}</strong>
                    <small>
                      {pt.horario} {!pt.ativo ? '(Inativo)' : ''}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            {fieldErrors.pontos && <span className="field-error">{fieldErrors.pontos}</span>}
          </div>

          <div className="form-actions-between">
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <Save size={16} />
              {submitting ? 'Salvando...' : 'Salvar'}
            </button>

            {isEdit && !temDoacoes && (
              <button
                type="button"
                className="btn btn-danger-outline"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 size={16} />
                Excluir
              </button>
            )}
          </div>

          {isEdit && temDoacoes && (
            <p className="muted-note">
              Campanhas que já possuem doações registradas não podem ser excluídas.
            </p>
          )}
        </form>
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Excluir campanha"
        message={`Tem certeza que deseja excluir a campanha "${titulo}"? Essa ação não pode ser desfeita.`}
        confirmLabel="Sim, excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </section>
  );
}
