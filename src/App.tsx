import { useEffect, useRef, useState } from 'react';
import {
  Activity as ActivityIcon, AlertTriangle, ArrowLeft, ArrowRight, Check as CheckIcon,
  ChevronLeft, ChevronRight, Circle, CircleCheck, CirclePause, Clock3, ClipboardCheck,
  GitPullRequest, Layers3, ListChecks, PackageOpen, Plus, LockKeyhole, Rocket, RotateCcw, ShieldCheck, UserRound,
} from 'lucide-react';
import { checkLabels, INITIAL_REVISION, releaseLabels } from '../shared/releases.ts';
import type { Action, Activity, Check, CheckStatus, Release, ReleaseSummary } from '../shared/releases.ts';
import { api, isDemo } from './api.ts';
import { ApiError } from './api-error.ts';
import { resetDemo } from './demo-session.ts';
import { Brand } from './Brand.tsx';
import { actionLabels, CheckForm, CreateForm, DecisionForm, DeleteForm, Modal } from './dialogs.tsx';

type DeleteDialog = { kind: 'delete'; release: Pick<Release, 'id' | 'title' | 'revision'> };
type Dialog = { kind: 'create' } | { kind: 'check'; id: string } | { kind: 'decision'; action: Action } | DeleteDialog;
const currentId = () => window.location.hash.slice(1);
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

function readiness(release: ReleaseSummary) {
  const required = release.checks.filter((check) => check.required);
  const passed = required.filter((check) => check.status === 'passed').length;
  const blocked = required.filter((check) => check.status === 'blocked').length;
  return { total: required.length, passed, blocked, pending: required.length - passed - blocked };
}

function badge(release: ReleaseSummary) {
  const state = readiness(release);
  if (release.status === 'reviewing' && state.blocked) return { tone: 'blocked', label: 'Blocked' };
  if (release.status === 'reviewing' && state.passed === state.total) return { tone: 'passed', label: 'Ready for decision' };
  return { tone: release.status, label: releaseLabels[release.status] };
}

function ReleaseBadge({ release }: { release: ReleaseSummary }) {
  const value = badge(release);
  return <span className={'badge ' + value.tone}><span className="status-dot" />{value.label}</span>;
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase();
}

function EvidenceText({ value }: { value: string }) {
  const url = URL.parse(value);
  if (url && (url.protocol === 'https:' || url.protocol === 'http:')) {
    return <a href={url.href} target="_blank" rel="noreferrer">{value}</a>;
  }
  return value;
}

function CheckRow({ check, locked, onEdit }: { check: Check; locked: boolean; onEdit: () => void }) {
  const Icon = { passed: CheckIcon, pending: Circle, blocked: AlertTriangle }[check.status];
  return (
    <li className="check-row" data-status={check.status}>
      <span className={'check-indicator ' + check.status}><Icon size={15} /></span>
      <div className="check-info">
        <div className="check-title">{check.label} {!check.required && <span className="optional">Optional</span>}</div>
        <div className="check-owner">{check.owner}</div>
        {check.evidence && <p className="evidence"><EvidenceText value={check.evidence} /></p>}
      </div>
      <span className={'badge ' + check.status}>{checkLabels[check.status]}</span>
      {!locked && <button className="icon-button edit-check" onClick={onEdit} aria-label={'Update ' + check.label}>
        <ChevronRight size={17} />
      </button>}
    </li>
  );
}

function EventRow({ event }: { event: Activity }) {
  const Icon = {
    created: Plus, check: ListChecks, approve: CircleCheck, hold: CirclePause, rollback: RotateCcw,
  }[event.kind];
  return (
    <li className="event-row">
      <span className={'event-icon ' + event.kind}><Icon size={15} /></span>
      <div>
        <strong>{event.title}</strong>
        <div className="event-meta">{event.actor} <span>·</span> <time dateTime={event.at}>{dateFormat.format(new Date(event.at))}</time></div>
        {event.detail && <p>{event.kind === 'check' ? <EvidenceText value={event.detail} /> : event.detail}</p>}
      </div>
    </li>
  );
}

function ReleaseDetail({ release, show }: { release: Release; show: (dialog: Dialog) => void }) {
  const [tab, setTab] = useState<'checks' | 'activity'>('checks');
  const [filter, setFilter] = useState<'all' | CheckStatus>('all');
  const visibleChecks = release.checks.filter((check) => filter === 'all' || check.status === filter);
  const state = readiness(release);
  const locked = release.status === 'approved' || release.status === 'rolled_back';
  const allPassed = state.passed === state.total;
  const unresolved = release.checks.filter((check) => check.required && check.status !== 'passed');
  const nextCheck = unresolved.find((check) => check.status === 'blocked') ?? unresolved[0];
  const decision = release.activity.find((event) => event.kind !== 'created' && event.kind !== 'check');
  const decisionMessage = {
    reviewing: allPassed ? 'All required checks passed. You can approve this release.' : 'Review the remaining checks before approval.',
    on_hold: allPassed ? 'All required checks passed. Approving will lift the hold.' : 'This release is on hold.',
    approved: 'Approved for ' + release.environment.toLowerCase() + '. Checks are locked.',
    rolled_back: 'Rollback complete. Start a new release for the next attempt.',
  }[release.status];

  return (
    <>
      <section className="release-heading">
        <div className="breadcrumb"><Layers3 size={15} /> Releases <ChevronRight size={13} /> <span>{release.service}</span></div>
        <div className="title-row"><h1>{release.title}</h1><ReleaseBadge release={release} /></div>
        <p className="release-description">{release.description}</p>
        <div className="release-meta">
          <span><GitPullRequest size={15} /> <code>{release.version}</code></span>
          <span><Layers3 size={15} /> {release.environment}</span>
          <span><UserRound size={15} /> {release.owner}</span>
          {release.revision === INITIAL_REVISION && <button className="button secondary delete-release"
            onClick={() => show({ kind: 'delete', release })}>Delete release</button>}
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="card readiness" aria-labelledby="readiness-title">
            <div className="readiness-header">
              <div className="feature-icon"><ShieldCheck size={21} /></div>
              <div><h2 id="readiness-title">Release readiness</h2><p>{state.passed} of {state.total} required checks passed</p></div>
              <strong className="percentage">{Math.round(state.passed / state.total * 100)}%</strong>
            </div>
            <div className="readiness-track" aria-hidden="true">
              {release.checks.filter((check) => check.required).map((check) =>
                <span key={check.id} className={'track-' + check.status} title={check.label} />)}
            </div>
          </section>

          <section className="card checklist">
            <div className="tabs" aria-label="Release details">
              <button className={tab === 'checks' ? 'active' : ''} aria-pressed={tab === 'checks'} onClick={() => setTab('checks')}>
                <ClipboardCheck size={17} /> Checklist <span>{release.checks.length}</span>
              </button>
              <button className={tab === 'activity' ? 'active' : ''} aria-pressed={tab === 'activity'} onClick={() => setTab('activity')}>
                <ActivityIcon size={17} /> Activity
              </button>
            </div>
            {tab === 'checks' ? (
              <>
                <div className="check-filter" role="group" aria-label="Check status">
                  {(['all', 'blocked', 'pending', 'passed'] as const).map((status) => {
                    const count = status === 'all' ? release.checks.length
                      : release.checks.filter((check) => check.status === status).length;
                    return (
                      <button key={status} data-status={status} aria-pressed={filter === status}
                        onClick={() => setFilter(status)}>
                        {status === 'all' ? 'All' : checkLabels[status]} <span>{count}</span>
                      </button>
                    );
                  })}
                </div>
                {visibleChecks.length ? <ul className="check-list">
                  {visibleChecks.map((check) => <CheckRow key={check.id} check={check} locked={locked}
                    onEdit={() => show({ kind: 'check', id: check.id })} />)}
                </ul> : <p className="check-empty" role="status">No checks match this status.</p>}
              </>
            ) : (
              <ol className="event-list">
                {release.activity.map((event) => <EventRow key={event.id} event={event} />)}
              </ol>
            )}
          </section>
        </div>

        <aside className="detail-side" aria-label="Release decision and rollback">
          <section className="card decision">
            <div className="side-heading"><span className="feature-icon"><Rocket size={19} /></span><h2>Release decision</h2></div>
            <p>{decisionMessage}</p>
            {decision && <blockquote className="decision-note">
              {decision.detail}<footer>{decision.actor} · {dateFormat.format(new Date(decision.at))}</footer>
            </blockquote>}
            {nextCheck && <button className={'next-check ' + nextCheck.status}
              onClick={() => show({ kind: 'check', id: nextCheck.id })}>
              <span>{checkLabels[nextCheck.status]} · {nextCheck.owner}</span>
              <strong>{nextCheck.label}</strong>
              <ChevronRight size={18} />
            </button>}
            {!locked && (
              <div className="decision-buttons">
                <button className="button primary" disabled={!allPassed}
                  onClick={() => show({ kind: 'decision', action: 'approve' })}>Approve release {allPassed ? <ArrowRight size={17} /> : <LockKeyhole size={16} />}</button>
                {release.status !== 'on_hold' && <button className="button secondary"
                  onClick={() => show({ kind: 'decision', action: 'hold' })}><CirclePause size={17} /> Put on hold</button>}
              </div>
            )}
            {release.status === 'approved' && <button className="button secondary full"
              onClick={() => show({ kind: 'decision', action: 'rollback' })}><RotateCcw size={16} /> Record rollback</button>}
          </section>

          <section className="card rollback">
            <div className="side-heading"><span className="feature-icon amber"><RotateCcw size={19} /></span><h2>Rollback plan</h2></div>
            <div className="rollback-content">
              <h3>When to roll back</h3><p>{release.rollbackTrigger}</p>
              <h3>Recovery steps</h3><p>{release.rollbackSteps}</p>
            </div>
          </section>

          <div className="updated"><Clock3 size={15} /> Updated {dateFormat.format(new Date(release.updatedAt))}</div>
        </aside>
      </div>
    </>
  );
}

export function App() {
  const [selected, setSelected] = useState(currentId);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [list, setList] = useState<{ items: ReleaseSummary[]; hasMore: boolean } | null>(null);
  const [listError, setListError] = useState('');
  const [detail, setDetail] = useState<Release | null>(null);
  const [detailError, setDetailError] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const deleting = useRef(false);
  const [notice, setNotice] = useState('');
  const active = detail?.id === selected ? detail : null;

  function select(id: string) {
    setNotice('');
    setDetailError('');
    setSelected(id);
    if (currentId() !== id) window.location.hash = id;
  }

  useEffect(() => {
    function syncSelection() {
      setDetailError('');
      setSelected(currentId());
    }
    window.addEventListener('hashchange', syncSelection);
    return () => window.removeEventListener('hashchange', syncSelection);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api.list(page, controller.signal).then((data) => {
      setList(data);
      setListError('');
      if (!currentId() && data.items.length) {
        const id = data.items[0].id;
        window.history.replaceState(null, '', '#' + id);
        setSelected(id);
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setListError(errorMessage(error));
    });
    return () => controller.abort();
  }, [page, reload]);

  useEffect(() => {
    if (!selected || active) return;
    const controller = new AbortController();
    api.get(selected, controller.signal).then(setDetail).catch((error: unknown) => {
      if (!controller.signal.aborted) setDetailError(errorMessage(error));
    });
    return () => controller.abort();
  }, [selected, reload, active]);

  function show(next: Dialog) {
    setFormError('');
    setNotice('');
    setDialog(next);
  }

  async function save(operation: () => Promise<Release>) {
    setBusy(true);
    setFormError('');
    try {
      const updated = await operation();
      setDetail(updated);
      select(updated.id);
      if (dialog?.kind === 'create') setPage(1);
      setReload((count) => count + 1);
      setNotice(dialog?.kind === 'create' ? 'Release created.' : dialog?.kind === 'check' ? 'Check updated.' : 'Decision recorded.');
      setDialog(null);
    } catch (error) {
      setFormError(errorMessage(error));
      if (active && error instanceof ApiError && error.code === 'stale_release') {
        try {
          const latest = await api.get(active.id);
          setDetail(latest);
          setReload((count) => count + 1);
          setDialog(null);
          setNotice('This release changed. Review the latest state before trying again.');
        } catch (refreshError) {
          setFormError(errorMessage(refreshError));
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function finishRemoval(id: string, message: string) {
    setDetail((previous) => previous?.id === id ? null : previous);
    setList((previous) => previous && { ...previous, items: previous.items.filter((item) => item.id !== id) });
    if (currentId() === id) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setSelected('');
      setDetailError('');
      setPage(1);
    }
    setReload((count) => count + 1);
    setDialog(null);
    setNotice(message);
  }

  async function deleteRelease(release: DeleteDialog['release']) {
    if (deleting.current) return;
    deleting.current = true;
    setBusy(true);
    setFormError('');
    try {
      await api.remove(release);
      finishRemoval(release.id, 'Release deleted.');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        finishRemoval(release.id, 'This release is no longer available.');
      } else if (error instanceof ApiError && error.code === 'stale_release') {
        try {
          const latest = await api.get(release.id);
          if (currentId() === release.id) setDetail(latest);
          setReload((count) => count + 1);
          setDialog(null);
          setNotice(error.message);
        } catch (refreshError) {
          if (refreshError instanceof ApiError && refreshError.status === 404) {
            finishRemoval(release.id, 'This release is no longer available.');
          } else {
            setFormError(errorMessage(refreshError));
          }
        }
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      deleting.current = false;
      setBusy(false);
    }
  }

  const check = dialog?.kind === 'check' ? active?.checks.find((item) => item.id === dialog.id) : undefined;
  const close = () => setDialog(null);
  const retry = () => { setListError(''); setDetailError(''); setReload((count) => count + 1); };

  return (
    <div className="app">
      <header className="topbar">
        <Brand link={isDemo} />
        <div className="topbar-actions">
          {isDemo && <button className="button reset-demo" onClick={resetDemo}><RotateCcw size={16} /> Reset demo</button>}
          <button className="button primary" onClick={() => show({ kind: 'create' })}><Plus size={18} /> New release</button>
        </div>
      </header>
      {isDemo && <p className="demo-banner">Interactive demo · Changes stay in this browser tab.</p>}

      <div className="workspace">
        <aside className="sidebar" aria-label="Release list">
          <div className="sidebar-heading"><span><Layers3 size={17} /> Releases</span></div>
          {listError && <div className="sidebar-error"><p role="alert">{listError}</p><button className="button secondary" onClick={retry}>Retry</button></div>}
          {!list && !listError && <p className="sidebar-empty" role="status">Loading releases…</p>}
          {list?.items.length === 0 && <p className="sidebar-empty">No releases yet.</p>}
          <nav aria-label="Select a release">
            {list?.items.map((release) => (
              <button className={'release-link ' + (release.id === selected ? 'selected' : '')} key={release.id}
                aria-current={release.id === selected ? 'true' : undefined} onClick={() => select(release.id)}>
                <span className="release-avatar">{initials(release.service.replace(/-/g, ' '))}</span>
                <span className="link-copy"><strong>{release.title}</strong><small>{release.service} <span>·</span> {release.version}</small></span>
                <span className={'list-dot ' + badge(release).tone} aria-label={badge(release).label} role="img" />
              </button>
            ))}
          </nav>
          {list && (page > 1 || list.hasMore) && <div className="pagination">
            <button className="icon-button" aria-label="Previous page" disabled={page === 1}
              onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
            <span>Page {page}</span>
            <button className="icon-button" aria-label="Next page" disabled={!list.hasMore}
              onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
          </div>}
        </aside>

        <main className="workspace-main">
          <div className="main-inner">
            {notice && <div className="notice" role="status"><CircleCheck size={17} />{notice}</div>}
            {active ? <ReleaseDetail key={active.id} release={active} show={show} /> : (
              <section className="card empty-state">
                <span className="feature-icon"><PackageOpen size={24} /></span>
                <h1>{detailError ? 'Release unavailable' : selected ? 'Loading release…' : list ? 'Your release board' : 'Loading releases…'}</h1>
                {detailError && <><p role="alert">{detailError}</p><button className="button secondary" onClick={retry}><ArrowLeft size={16} /> Retry</button></>}
                {!selected && list && <><p>Create a release to track checks, decisions, and recovery steps.</p>
                  <button className="button primary" onClick={() => show({ kind: 'create' })}><Plus size={17} /> New release</button></>}
              </section>
            )}
          </div>
        </main>
      </div>

      {dialog?.kind === 'create' && <Modal title="New release" error={formError} busy={busy} onClose={close}>
        <CreateForm busy={busy} onClose={close} save={save} />
      </Modal>}
      {dialog?.kind === 'check' && active && check && <Modal title={check.label} error={formError} busy={busy} onClose={close}>
        <CheckForm release={active} check={check} busy={busy} onClose={close} save={save} />
      </Modal>}
      {dialog?.kind === 'decision' && active && <Modal title={actionLabels[dialog.action]} error={formError} busy={busy} onClose={close}>
        <DecisionForm action={dialog.action} release={active} busy={busy} onClose={close} save={save} />
      </Modal>}
      {dialog?.kind === 'delete' && <Modal title="Delete release" error={formError} busy={busy} onClose={close}>
        <DeleteForm title={dialog.release.title} busy={busy} onClose={close} onConfirm={() => void deleteRelease(dialog.release)} />
      </Modal>}
    </div>
  );
}
