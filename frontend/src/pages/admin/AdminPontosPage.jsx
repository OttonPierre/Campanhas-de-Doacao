import { useCallback, useEffect, useState } from 'react';
import { Edit3, MapPin, Plus, Power, Save, Trash2, X } from 'lucide-react';
import { apiRequest, extractFieldErrors, isAbortError } from '../../services/api';
import {
  ConfirmModal,
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  StatusBanner,
} from '../../components/UIStates';

export default function AdminPontosPage() {
  const [data, setData] = useState({ count: 0, results: [] });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState({ type: 'success', message: '' });

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [nome, setNome] = useState('');
  const [endereco, setEndereco] = useState('');
  const [horario, setHorario] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formGeneralError, setFormGeneralError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchPontos = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const res = await apiRequest(`/pontos/?page=${page}`, { signal });
        setData(res || { count: 0, results: [] });
      } catch (err) {
        if (isAbortError(err)) return;
        if (err.status === 404 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
          return;
        }
        setError(err.message || 'Erro ao carregar pontos de coleta.');
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchPontos(controller.signal);
    return () => controller.abort();
  }, [fetchPontos]);

  const openCreate = () => {
    setEditingId(null);
    setNome('');
    setEndereco('');
    setHorario('');
    setAtivo(true);
    setFieldErrors({});
    setFormGeneralError('');
    setFormOpen(true);
  };

  const openEdit = (ponto) => {
    setEditingId(ponto.id);
    setNome(ponto.nome);
    setEndereco(ponto.endereco);
    setHorario(ponto.horario);
    setAtivo(Boolean(ponto.ativo));
    setFieldErrors({});
    setFormGeneralError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormGeneralError('');
    setSaving(true);

    try {
      await apiRequest(editingId ? `/pontos/${editingId}/` : '/pontos/', {
        method: editingId ? 'PATCH' : 'POST',
        body: {
          nome: nome.trim(),
          endereco: endereco.trim(),
          horario: horario.trim(),
          ativo,
        },
      });
      setFormOpen(false);
      setFeedback({
        type: 'success',
        message: editingId
          ? 'Ponto de coleta atualizado com sucesso.'
          : 'Ponto de coleta cadastrado com sucesso.',
      });
      await fetchPontos();
    } catch (err) {
      const parsed = extractFieldErrors(err);
      setFieldErrors(parsed.fields || {});
      setFormGeneralError(parsed.general || '');
    } finally {
      setSaving(false);
    }
  };

  const toggleAtivo = async (ponto) => {
    setFeedback({ type: 'success', message: '' });
    setBusyId(ponto.id);
    try {
      await apiRequest(`/pontos/${ponto.id}/`, {
        method: 'PATCH',
        body: { ativo: !ponto.ativo },
      });
      setFeedback({
        type: 'success',
        message: `Ponto "${ponto.nome}" ${ponto.ativo ? 'desativado' : 'ativado'} com sucesso.`,
      });
      await fetchPontos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.message || 'Erro ao alterar status do ponto.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setFeedback({ type: 'success', message: '' });
    setDeleting(true);
    try {
      await apiRequest(`/pontos/${deleteTarget.id}/`, { method: 'DELETE' });
      const removedName = deleteTarget.nome;
      setDeleteTarget(null);
      setFeedback({
        type: 'success',
        message: `Ponto "${removedName}" excluído com sucesso.`,
      });
      if (data.results.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await fetchPontos();
      }
    } catch (err) {
      setDeleteTarget(null);
      setFeedback({
        type: 'error',
        message: err.message || 'Não foi possível excluir o ponto.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <span className="eyebrow">Administração</span>
          <h1>Pontos de coleta</h1>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          <Plus size={17} />
          Novo ponto
        </button>
      </div>

      {formOpen && (
        <div className="card">
          <div className="form-actions-between">
            <h2>{editingId ? 'Editar ponto de coleta' : 'Novo ponto de coleta'}</h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setFormOpen(false)}
            >
              <X size={16} />
              Fechar
            </button>
          </div>

          {formGeneralError && <div className="alert alert-error">{formGeneralError}</div>}

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            <div className="form-row-2">
              <div className="field">
                <label htmlFor="ponto-nome">Nome</label>
                <input
                  id="ponto-nome"
                  type="text"
                  maxLength={100}
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: IFRN Campus SPP, recepção"
                  required
                />
                {fieldErrors.nome && <span className="field-error">{fieldErrors.nome}</span>}
              </div>

              <div className="field">
                <label htmlFor="ponto-horario">Horário de funcionamento</label>
                <input
                  id="ponto-horario"
                  type="text"
                  maxLength={100}
                  value={horario}
                  onChange={(e) => setHorario(e.target.value)}
                  placeholder="Ex.: Seg a Sex, 8h às 17h"
                  required
                />
                {fieldErrors.horario && (
                  <span className="field-error">{fieldErrors.horario}</span>
                )}
              </div>
            </div>

            <div className="field">
              <label htmlFor="ponto-endereco">Endereço</label>
              <input
                id="ponto-endereco"
                type="text"
                maxLength={200}
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                required
              />
              {fieldErrors.endereco && (
                <span className="field-error">{fieldErrors.endereco}</span>
              )}
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={ativo}
                onChange={(e) => setAtivo(e.target.checked)}
              />
              <span>Ponto ativo para receber doações</span>
            </label>

            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} />
                {saving ? 'Salvando...' : 'Salvar ponto'}
              </button>
            </div>
          </form>
        </div>
      )}

      <StatusBanner
        type={feedback.type}
        message={feedback.message}
        onClose={() => setFeedback({ type: 'success', message: '' })}
      />

      {loading ? (
        <LoadingState text="Carregando pontos..." />
      ) : error ? (
        <ErrorState message={error} onRetry={() => fetchPontos()} />
      ) : data.results.length === 0 ? (
        <EmptyState
          title="Nenhum ponto cadastrado"
          description="Cadastre o primeiro ponto de coleta para vincular às campanhas."
        />
      ) : (
        <>
          <div className="donations-list">
            {data.results.map((pt) => (
              <article key={pt.id} className="card donation-card">
                <div className="donation-main">
                  <div className="badge-row">
                    <span className={`status-pill ${pt.ativo ? 'status-ativa' : 'status-cancelada'}`}>
                      {pt.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                  </div>
                  <h2>
                    <MapPin size={17} /> {pt.nome}
                  </h2>
                  <p className="donation-desc">{pt.endereco}</p>
                  <p className="point-hours">Horário: {pt.horario}</p>
                </div>

                <div className="donation-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyId === pt.id}
                    onClick={() => openEdit(pt)}
                  >
                    <Edit3 size={15} />
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busyId === pt.id}
                    onClick={() => toggleAtivo(pt)}
                  >
                    <Power size={15} />
                    {busyId === pt.id
                      ? 'Atualizando...'
                      : pt.ativo
                        ? 'Desativar'
                        : 'Ativar'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={busyId === pt.id}
                    onClick={() => setDeleteTarget(pt)}
                  >
                    <Trash2 size={15} />
                    Excluir
                  </button>
                </div>
              </article>
            ))}
          </div>

          <Pagination count={data.count} page={page} onPageChange={setPage} />
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Excluir ponto de coleta"
        message={
          deleteTarget
            ? `Deseja excluir o ponto "${deleteTarget.nome}"? Se já houver doações vinculadas, será necessário desativá-lo em vez de excluir.`
            : ''
        }
        confirmLabel="Sim, excluir"
        danger
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
