import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from './api';
import type { Release, Status } from '../shared/releases';

const labels: Record<Status, string> = { planned: 'Planned', ongoing: 'Ongoing', done: 'Done' };
const formatDate = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
const sortReleases = (items: Release[]) => [...items].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong.';

function Badge({ status }: { status: Status }) {
  return <span className={`badge ${status}`}><span className="dot" />{labels[status]}</span>;
}

function CreateRelease({ onCreate, onClose }: { onCreate: (release: Release) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const result = await api.create({
        name: String(form.get('name')),
        date: new Date(String(form.get('date'))).toISOString(),
        additionalInfo: String(form.get('additionalInfo'))
      });
      onCreate(result.createRelease);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} aria-labelledby="create-title">
    <form onSubmit={submit}>
      <div className="dialog-head"><h2 id="create-title">New release</h2><button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="Close">×</button></div>
      <label>Release name <input name="name" required maxLength={200} autoFocus placeholder="e.g. Version 2.4.0" /></label>
      <label>Due date and time <input name="date" type="datetime-local" required /></label>
      <label>Additional information <span className="optional">Optional</span><textarea name="additionalInfo" rows={4} maxLength={4000} placeholder="Notes, links, or context..." /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className="secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Creating…' : 'Create release'}</button></div>
    </form>
  </dialog>;
}

function ReleaseDetail({ release, steps, onUpdate, onDelete }: { release: Release; steps: string[]; onUpdate: (release: Release) => void; onDelete: (id: string) => void }) {
  const [info, setInfo] = useState(release.additionalInfo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const count = release.completedSteps.length;

  async function update(action: () => Promise<Release>) {
    setBusy(true);
    setError('');
    try { onUpdate(await action()); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true);
    setError('');
    try {
      const { deleteRelease } = await api.remove(release.id);
      if (!deleteRelease) throw new Error('Release no longer exists.');
      onDelete(release.id);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <section className="panel detail">
    <div className="detail-title"><div><h2>{release.name}</h2><p className="muted">{formatDate(release.date)}</p></div><Badge status={release.status} /></div>
    <div className="progress-summary"><h3>Release checklist</h3><span className="muted">{count} of {steps.length} complete</span></div>
    <progress max={steps.length} value={count} aria-label="Release progress" />
    <div className="steps">
      {steps.map((step, index) => <label key={step} className={`step ${release.completedSteps.includes(index) ? 'checked' : ''}`}>
        <input type="checkbox" checked={release.completedSteps.includes(index)} disabled={busy} onChange={event => {
          const completed = event.target.checked;
          void update(async () => (await api.step(release.id, index, completed)).setStep);
        }} /><span>{step}</span>
      </label>)}
    </div>
    <form className="notes" onSubmit={event => {
      event.preventDefault();
      void update(async () => (await api.info(release.id, info)).updateAdditionalInfo);
    }}>
      <label htmlFor="info">Additional information</label>
      <textarea id="info" rows={4} maxLength={4000} value={info} onChange={event => setInfo(event.target.value)} placeholder="Add notes about this release..." />
      <div className="notes-actions"><span className="muted small">{info.length}/4000</span><button className="secondary" disabled={busy || info === release.additionalInfo}>Save changes</button></div>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="delete-area">
      {confirmDelete ? <div className="delete-confirm"><p>Delete this release permanently?</p><div><button className="secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button><button className="danger" disabled={busy} onClick={remove}>Delete</button></div></div> : <button className="delete-link" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete release</button>}
    </div>
  </section>;
}

export function App() {
  const [releases, setReleases] = useState<Release[]>([]);
  const [steps, setSteps] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.list();
      setReleases(data.releases);
      setSteps(data.steps);
      setSelected(id => data.releases.some(release => release.id === id) ? id : data.releases[0]?.id ?? null);
    } catch (error) { setError(errorMessage(error)); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  const visible = releases.filter(release => filter === 'all' || release.status === filter);
  const current = releases.find(release => release.id === selected);

  function replace(release: Release) {
    setReleases(items => sortReleases(items.map(item => item.id === release.id ? release : item)));
  }

  return <>
    <header className="topbar"><div className="topbar-inner"><div className="brand"><span className="brand-mark" aria-hidden="true">✓</span> Release Checklist</div><button className="primary" disabled={loading || !!error} onClick={() => setCreating(true)}>+ New release</button></div></header>
    <main>
      <div className="page-title"><div><h1>Releases</h1><p className="muted">Track every step from planning to production.</p></div><span className="muted">{releases.length} {releases.length === 1 ? 'release' : 'releases'}</span></div>
      <nav className="filters" aria-label="Filter releases">
        {(['all', 'planned', 'ongoing', 'done'] as const).map(value => <button key={value} className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'All releases' : labels[value]} <span>{value === 'all' ? releases.length : releases.filter(release => release.status === value).length}</span></button>)}
      </nav>
      {error ? <div className="panel empty" role="alert"><h2>Unable to load releases</h2><p>{error}</p><button className="secondary" onClick={load}>Try again</button></div> : loading ? <div className="panel empty" role="status">Loading releases…</div> : <div className="workspace">
        <section className="panel list-panel" aria-label="Release list">
          <div className="list-heading"><h2>Release list</h2><span className="muted small">{visible.length} shown</span></div>
          {visible.length ? visible.map(release => <button key={release.id} className={`release-row ${release.id === selected ? 'selected' : ''}`} onClick={() => setSelected(release.id)} aria-pressed={release.id === selected}>
            <div className="row-top"><strong>{release.name}</strong><Badge status={release.status} /></div>
            <span className="muted small">{formatDate(release.date)}</span>
            <div className="row-progress"><progress max={steps.length} value={release.completedSteps.length} aria-label={`${release.name} progress`} /><span>{release.completedSteps.length}/{steps.length}</span></div>
          </button>) : <div className="empty"><h3>{releases.length ? 'No matching releases' : 'No releases yet'}</h3><p className="muted">{releases.length ? 'Choose another status.' : 'Create your first release to get started.'}</p>{!releases.length && <button className="primary" onClick={() => setCreating(true)}>+ New release</button>}</div>}
        </section>
        {current ? <ReleaseDetail key={current.id} release={current} steps={steps} onUpdate={replace} onDelete={id => {
          const remaining = sortReleases(releases.filter(release => release.id !== id));
          setReleases(remaining);
          setSelected(remaining[0]?.id ?? null);
        }} /> : <section className="panel empty detail-placeholder"><h2>Select a release</h2><p className="muted">Its checklist and notes will appear here.</p></section>}
      </div>}
    </main>
    {creating && <CreateRelease onClose={() => setCreating(false)} onCreate={release => {
      setReleases(items => sortReleases([...items, release]));
      setSelected(release.id);
      setFilter('all');
      setCreating(false);
    }} />}
  </>;
}
