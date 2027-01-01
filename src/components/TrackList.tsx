import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { CheckIn, Objective } from '../types';
import { useApp } from '../store';
import { useToast } from '../toast';
import {
  STATUS_LABEL,
  deadlineLabel,
  deltaIsProgress,
  fmt,
  fmtDate,
  fmtValue,
  objectiveProgress,
  objectiveStatus,
  pct,
  roman,
  todayISO,
} from '../lib';
import { ProgressRing } from './ProgressRing';
import { ArrowUpRight, Close, Pencil } from '../icons';

interface ListProps {
  objectives: Objective[];
  showProject?: boolean;
  onEdit: (objective: Objective) => void;
  empty?: ReactNode;
}

export function TrackList({ objectives, showProject = true, onEdit, empty }: ListProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    if (openId && !objectives.some((o) => o.id === openId)) setOpenId(null);
  }, [objectives, openId]);

  if (!objectives.length) return <>{empty ?? null}</>;

  return (
    <div className="tracklist">
      {objectives.map((o, i) => (
        <TrackRow
          key={o.id}
          objective={o}
          index={i + 1}
          showProject={showProject}
          expanded={openId === o.id}
          onToggle={() => setOpenId((cur) => (cur === o.id ? null : o.id))}
          onEdit={onEdit}
        />
      ))}
    </div>
  );
}

interface RowProps {
  objective: Objective;
  index: number;
  showProject: boolean;
  expanded: boolean;
  onToggle: () => void;
  onEdit: (objective: Objective) => void;
}

function TrackRow({ objective: o, index, showProject, expanded, onToggle, onEdit }: RowProps) {
  const { state, deleteObjective, deleteCheckin, updateCheckin } = useApp();
  const { push } = useToast();
  const [confirming, setConfirming] = useState(false);
  const [confirmCheckin, setConfirmCheckin] = useState<string | null>(null);
  const [deletingCheckin, setDeletingCheckin] = useState<string | null>(null);
  const [editingCheckin, setEditingCheckin] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [savingEdit, setSavingEdit] = useState<string | null>(null);
  const project = state.projects.find((p) => p.id === o.projectId);
  const status = objectiveStatus(o);
  const prog = objectiveProgress(o);
  const checkins = state.checkins
    .filter((c) => c.objectiveId === o.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  useEffect(() => {
    if (!expanded) {
      setConfirming(false);
      setConfirmCheckin(null);
      setEditingCheckin(null);
      setDraftValue('');
      setDraftDate('');
      setDraftNote('');
    }
  }, [expanded]);

  useEffect(() => {
    if (confirmCheckin && !state.checkins.some((c) => c.id === confirmCheckin)) {
      setConfirmCheckin(null);
    }
    if (editingCheckin && !state.checkins.some((c) => c.id === editingCheckin)) {
      setEditingCheckin(null);
      setDraftValue('');
      setDraftDate('');
      setDraftNote('');
    }
  }, [state.checkins, confirmCheckin, editingCheckin]);

  const meta =
    o.metric === 'check' ? (prog >= 1 ? 'Fait' : 'À faire') : `${fmtValue(o.current, o.unit)} / ${fmtValue(o.target, o.unit)}`;
  // Objectif à la baisse : la valeur d'un check-in ne peut pas dépasser le point de départ.
  const descending = o.metric === 'number' && o.target < o.start;

  async function remove() {
    try {
      await deleteObjective(o.id);
      push('Objectif supprimé avec son journal.');
    } catch (err) {
      push(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    }
  }

  function startEdit(c: CheckIn) {
    setConfirmCheckin(null);
    setEditingCheckin(c.id);
    setDraftValue(String(c.value));
    setDraftDate(c.date);
    setDraftNote(c.note);
  }

  function cancelEdit() {
    setEditingCheckin(null);
    setDraftValue('');
    setDraftDate('');
    setDraftNote('');
  }

  async function saveEdit(e: FormEvent, c: CheckIn) {
    e.preventDefault();
    let nextValue: number;
    if (o.metric === 'check') {
      nextValue = draftValue === '1' ? 1 : 0;
    } else {
      nextValue = Number(draftValue);
      if (draftValue.trim() === '' || !Number.isFinite(nextValue)) {
        push('Entre une valeur numérique.', 'error');
        return;
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draftDate)) {
      push('Choisis une date valide.', 'error');
      return;
    }
    const note = draftNote.trim();
    const valueChanged = nextValue !== c.value;
    const dateChanged = draftDate !== c.date;
    const noteChanged = note !== c.note;
    if (!valueChanged && !dateChanged && !noteChanged) {
      push('Aucune modification.');
      cancelEdit();
      return;
    }
    setSavingEdit(c.id);
    try {
      await updateCheckin(o.id, c.id, { value: nextValue, date: draftDate, note });
      if (valueChanged || dateChanged) push('Check-in modifié. Le suivi est recalculé.');
      else push(note ? 'Note enregistrée.' : 'Note retirée.');
      cancelEdit();
    } catch (err) {
      push(err instanceof Error ? err.message : 'Enregistrement impossible.', 'error');
    } finally {
      setSavingEdit(null);
    }
  }

  async function removeCheckin(checkinId: string) {
    setDeletingCheckin(checkinId);
    try {
      await deleteCheckin(o.id, checkinId);
      push('Check-in supprimé. Le suivi est recalculé.');
      setConfirmCheckin(null);
    } catch (err) {
      push(err instanceof Error ? err.message : 'Suppression impossible.', 'error');
    } finally {
      setDeletingCheckin(null);
    }
  }

  return (
    <article
      className={`track track--${index % 2 === 0 ? 'dark' : 'light'} ${expanded ? 'is-open' : ''} track--${status}`}
    >
      <button type="button" className="track__main" onClick={onToggle} aria-expanded={expanded}>
        <span className="track__left">
          <span className="track__num">{roman(index)}.</span>
          <span className="track__body">
            <span className="track__title">{o.title}</span>
            <span className="track__credits">
              {showProject && project ? <span>{project.title}</span> : null}
              <span>{meta}</span>
              <span className={status === 'late' ? 'is-late' : ''}>{deadlineLabel(o.deadline)}</span>
            </span>
          </span>
        </span>
        <span className="track__right">
          <span className="track__ring-wrap">
            <ProgressRing value={prog} size={46} stroke={4} />
            <span className="track__pct">{Math.round(prog * 100)}</span>
          </span>
        </span>
      </button>

      {expanded ? (
        <div className="track__panel">
          <div className="track__intro">
            {o.description ? <p className="track__desc">{o.description}</p> : null}
            <dl className="track__facts">
              <div>
                <dt>Statut</dt>
                <dd>
                  <span className={`tag tag--${status}`}>{STATUS_LABEL[status]}</span>
                </dd>
              </div>
              <div>
                <dt>Progression</dt>
                <dd>{pct(prog)}</dd>
              </div>
              {o.deadline ? (
                <div>
                  <dt>Échéance</dt>
                  <dd>
                    {fmtDate(o.deadline)} · {deadlineLabel(o.deadline)}
                  </dd>
                </div>
              ) : null}
              {o.metric !== 'check' ? (
                <div>
                  <dt>Parcours</dt>
                  <dd>
                    {fmtValue(o.start, o.unit)} → {fmtValue(o.current, o.unit)} → {fmtValue(o.target, o.unit)}
                  </dd>
                </div>
              ) : null}
              {o.completedAt ? (
                <div>
                  <dt>Terminé le</dt>
                  <dd>{fmtDate(o.completedAt)}</dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="track__cols">
            <CheckInForm objective={o} />

            <div className="track__history">
              <h4 className="micro">
                Journal · {checkins.length} check-in{checkins.length > 1 ? 's' : ''}
              </h4>
              {checkins.length ? (
                <ul className="history">
                  {checkins.map((c) => (
                    <li key={c.id} className="history__item">
                      <span className="history__date">{fmtDate(c.date, true)}</span>
                      <span className="history__value">
                        {o.metric === 'check'
                          ? c.value >= 1
                            ? 'Terminé'
                            : 'Rouvert'
                          : fmtValue(c.value, o.unit)}
                        {o.metric !== 'check' && c.delta !== 0 ? (
                          <em className={deltaIsProgress(c.delta, o) ? 'delta delta--up' : 'delta delta--down'}>
                            {c.delta > 0 ? '+' : '−'}
                            {fmt(Math.abs(c.delta))}
                          </em>
                        ) : null}
                      </span>
                      {confirmCheckin === c.id ? (
                        <span className="history__confirm" role="group" aria-label={`Supprimer le check-in du ${fmtDate(c.date)}`}>
                          <span>Supprimer ?</span>
                          <button
                            type="button"
                            className="history__confirm-btn history__confirm-btn--danger"
                            onClick={() => void removeCheckin(c.id)}
                            disabled={deletingCheckin === c.id}
                          >
                            {deletingCheckin === c.id ? '…' : 'Oui'}
                          </button>
                          <button
                            type="button"
                            className="history__confirm-btn"
                            onClick={() => setConfirmCheckin(null)}
                            disabled={deletingCheckin === c.id}
                          >
                            Non
                          </button>
                        </span>
                      ) : (
                        <span className="history__actions">
                          <button
                            type="button"
                            className="history__edit-btn"
                            onClick={() => startEdit(c)}
                            aria-label={`Modifier le check-in du ${fmtDate(c.date)}`}
                            title="Modifier ce check-in"
                            aria-expanded={editingCheckin === c.id}
                          >
                            <Pencil width={12} height={12} />
                          </button>
                          <button
                            type="button"
                            className="history__del"
                            onClick={() => {
                              cancelEdit();
                              setConfirmCheckin(c.id);
                            }}
                            aria-label={`Supprimer le check-in du ${fmtDate(c.date)}`}
                            title="Supprimer ce check-in"
                          >
                            <Close width={12} height={12} />
                          </button>
                        </span>
                      )}
                      {editingCheckin === c.id ? (
                        <form
                          className="history__edit"
                          onSubmit={(e) => void saveEdit(e, c)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              cancelEdit();
                            }
                          }}
                        >
                          <div className="history__edit-fields">
                            {o.metric === 'check' ? (
                              <select
                                className="input history__edit-value"
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                aria-label={`État du check-in du ${fmtDate(c.date)}`}
                                autoFocus
                              >
                                <option value="1">Terminé</option>
                                <option value="0">Rouvert</option>
                              </select>
                            ) : (
                              <input
                                className="input history__edit-value"
                                type="number"
                                step="any"
                                min={o.metric === 'percent' ? o.start : descending ? undefined : o.start}
                                max={o.metric === 'percent' ? 100 : descending ? o.start : undefined}
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                aria-label={`Valeur du check-in du ${fmtDate(c.date)}${o.unit ? ` (${o.unit})` : ''}`}
                                placeholder="Valeur"
                                required
                                autoFocus
                              />
                            )}
                            <input
                              className="input history__edit-date"
                              type="date"
                              value={draftDate}
                              onChange={(e) => setDraftDate(e.target.value)}
                              aria-label={`Date du check-in du ${fmtDate(c.date)}`}
                              required
                            />
                            <input
                              className="input history__edit-note"
                              value={draftNote}
                              onChange={(e) => setDraftNote(e.target.value)}
                              placeholder="Note (facultatif)"
                              aria-label={`Note du check-in du ${fmtDate(c.date)}`}
                              maxLength={300}
                            />
                          </div>
                          <div className="history__edit-actions">
                            <button type="submit" className="btn btn--lime btn--sm" disabled={savingEdit === c.id}>
                              {savingEdit === c.id ? '…' : 'Enregistrer'}
                            </button>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={cancelEdit}
                              disabled={savingEdit === c.id}
                            >
                              Annuler
                            </button>
                          </div>
                        </form>
                      ) : c.note ? (
                        <span className="history__note">{c.note}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">
                  Aucun check-in pour l'instant. Le premier note simplement où tu en es.
                </p>
              )}
            </div>
          </div>

          <div className="track__actions">
            <Link to={`/projets/${o.projectId}`} className="btn btn--ghost btn--sm">
              Voir le projet <ArrowUpRight width={15} height={15} />
            </Link>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onEdit(o)}>
              Modifier
            </button>
            {confirming ? (
              <span className="confirm-inline">
                <span>Supprimer cet objectif et son journal ?</span>
                <button type="button" className="btn btn--danger btn--sm" onClick={remove}>
                  Oui, supprimer
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(false)}>
                  Annuler
                </button>
              </span>
            ) : (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirming(true)}>
                Supprimer
              </button>
            )}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function CheckInForm({ objective: o }: { objective: Objective }) {
  const { addCheckin } = useApp();
  const { push } = useToast();
  const [value, setValue] = useState(o.metric === 'check' ? '' : String(o.current));
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isDone = objectiveProgress(o) >= 1;
  // Objectif à la baisse : la valeur ne peut pas dépasser le point de départ.
  const descending = o.metric === 'number' && o.target < o.start;

  useEffect(() => {
    setValue(o.metric === 'check' ? '' : String(o.current));
  }, [o.current, o.metric]);

  async function save(next: number) {
    if (!Number.isFinite(next)) {
      setError('Entre une valeur numérique.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const nextState = await addCheckin(o.id, { value: next, note: note.trim(), date: date || todayISO() });
      const updated = nextState.objectives.find((item) => item.id === o.id);
      push(
        o.metric === 'check'
          ? next >= 1
            ? 'Objectif marqué comme terminé.'
            : 'Objectif rouvert.'
          : `Check-in enregistré : ${fmtValue(next, o.unit)}.`,
      );
      setNote('');
      setDate(todayISO());
      // Un check-in antidaté peut ne pas changer la valeur actuelle : on revient au total en cours.
      setValue(o.metric === 'check' ? '' : String(updated?.current ?? next));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in impossible.');
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (o.metric === 'check') {
      void save(isDone ? 0 : 1);
      return;
    }
    void save(Number(value));
  }

  return (
    <form className="checkin" onSubmit={onSubmit}>
      <h4 className="micro">Ajouter un check-in</h4>

      {o.metric === 'check' ? (
        <p className="checkin__lead">
          {isDone
            ? 'Cet objectif est marqué comme terminé. Tu peux le rouvrir avec une note si les choses ont changé.'
            : 'Une fois le jalon atteint, marque-le ici. La date est conservée dans le journal.'}
        </p>
      ) : (
        <label className="field">
          <span className="field__label">Nouvelle valeur totale{o.unit ? ` (${o.unit})` : ''}</span>
          <div className="checkin__value">
            <input
              className="input"
              type="number"
              step="any"
              min={descending ? undefined : o.start}
              max={descending ? o.start : undefined}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setValue(String(o.target))}
            >
              Cible · {fmtValue(o.target, o.unit)}
            </button>
          </div>
        </label>
      )}

      <div className="checkin__row">
        <label className="field">
          <span className="field__label">Date</span>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field field--grow">
          <span className="field__label">Note (facultatif)</span>
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ce qui a marché, ce qui bloque…"
            maxLength={300}
          />
        </label>
      </div>

      {error ? <p className="form__error">{error}</p> : null}

      <div>
        <button
          type="submit"
          className={`btn btn--sm ${o.metric === 'check' && !isDone ? 'btn--lime' : ''}`}
          disabled={busy}
        >
          {busy
            ? 'Enregistrement…'
            : o.metric === 'check'
              ? isDone
                ? "Rouvrir l'objectif"
                : 'Marquer comme terminé'
              : 'Enregistrer le check-in'}
        </button>
      </div>
    </form>
  );
}
