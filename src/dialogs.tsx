import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import { checkLabels } from '../shared/releases.ts';
import type { Action, Check, CheckStatus, NewRelease, Release } from '../shared/releases.ts';
import { api } from './api.ts';

type Save = (operation: () => Promise<Release>) => Promise<void>;

export function Modal({ title, children, error, busy, onClose }: {
  title: string; children: ReactNode; error: string; busy: boolean; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-button" type="button" disabled={busy} onClick={onClose} aria-label="Close">
          <X size={19} />
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {children}
    </dialog>
  );
}

function Footer({ busy, onClose, label, danger }: {
  busy: boolean; onClose: () => void; label: string; danger?: boolean;
}) {
  return (
    <div className="dialog-actions">
      <button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button>
      <button className={'button ' + (danger ? 'danger-button' : 'primary')} disabled={busy}>
        {busy ? 'Saving…' : label}
      </button>
    </div>
  );
}

export function DeleteForm({ title, busy, onClose, onConfirm }: {
  title: string; busy: boolean; onClose: () => void; onConfirm: () => void;
}) {
  return (
    <form onSubmit={(event) => { event.preventDefault(); onConfirm(); }}>
      <p className="dialog-note">Permanently delete <strong>{title}</strong>?</p>
      <Footer busy={busy} onClose={onClose} label="Delete release" danger />
    </form>
  );
}

const blankCheck = () => ({ id: crypto.randomUUID(), label: '', owner: '', required: true });

export function CreateForm({ busy, onClose, save }: { busy: boolean; onClose: () => void; save: Save }) {
  const [checks, setChecks] = useState(() => [blankCheck()]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const read = (field: string) => String(values.get(field) ?? '').trim();
    const input: NewRelease = {
      title: read('title'),
      service: read('service'),
      version: read('version'),
      environment: read('environment') === 'Staging' ? 'Staging' : 'Production',
      owner: read('owner'),
      description: read('description'),
      rollbackTrigger: read('rollbackTrigger'),
      rollbackSteps: read('rollbackSteps'),
      checks: checks.map(({ label, owner, required }) => ({ label, owner, required })),
    };
    void save(() => api.create(input));
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Release name<input name="title" required maxLength={90} placeholder="Checkout reliability update" /></label>
        <div className="fields-row">
          <label>Service<input name="service" required maxLength={60} placeholder="checkout-api" /></label>
          <label>Version<input name="version" required maxLength={40} placeholder="v2.8.0" /></label>
        </div>
        <div className="fields-row">
          <label><span id="environment-label">Environment</span><select name="environment" aria-labelledby="environment-label"><option>Production</option><option>Staging</option></select></label>
          <label>Release owner<input name="owner" required maxLength={60} /></label>
        </div>
        <label>What is changing?<textarea name="description" required maxLength={1200} rows={2} /></label>
        <label>Rollback trigger<input name="rollbackTrigger" required maxLength={400} /></label>
        <label>Rollback steps<textarea name="rollbackSteps" required maxLength={1600} rows={2} /></label>
        <div className="form-section">
          <h3>Release checks</h3>
          {checks.map((check, index) => (
            <div className="check-field" key={check.id}>
              <label>Check {index + 1}<input value={check.label} required maxLength={90}
                onChange={(event) => setChecks(checks.map((item) => item.id === check.id ? { ...item, label: event.target.value } : item))} /></label>
              <label>Owner<input value={check.owner} required maxLength={60}
                onChange={(event) => setChecks(checks.map((item) => item.id === check.id ? { ...item, owner: event.target.value } : item))} /></label>
              <label className="checkbox"><input type="checkbox" checked={check.required}
                onChange={(event) => setChecks(checks.map((item) => item.id === check.id ? { ...item, required: event.target.checked } : item))} /> Required</label>
              {checks.length > 1 && <button className="icon-button" type="button" aria-label={'Remove check ' + (index + 1)}
                onClick={() => setChecks(checks.filter((item) => item.id !== check.id))}><X size={16} /></button>}
            </div>
          ))}
          {checks.length < 12 && <button className="button secondary" type="button"
            onClick={() => setChecks([...checks, blankCheck()])}><Plus size={16} /> Add check</button>}
        </div>
      </fieldset>
      <Footer busy={busy} onClose={onClose} label="Create release" />
    </form>
  );
}

export function CheckForm({ release, check, busy, onClose, save }: {
  release: Release; check: Check; busy: boolean; onClose: () => void; save: Save;
}) {
  const [status, setStatus] = useState<CheckStatus>(check.status);
  const [evidence, setEvidence] = useState(check.evidence);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void save(() => api.check(release, check.id, { actor: String(values.get('actor')), status, evidence }));
  }

  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Checked by<input name="actor" defaultValue={check.owner} required maxLength={60} /></label>
        <label><span id="check-status-label">Status</span><select aria-labelledby="check-status-label" value={status}
          onChange={(event) => setStatus(event.target.value as CheckStatus)}>
          {Object.entries(checkLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Evidence {status === 'pending' && '(optional)'}
          <textarea value={evidence} onChange={(event) => setEvidence(event.target.value)}
            required={status !== 'pending'} maxLength={500} rows={4} placeholder="Summarize the result or paste a link." />
        </label>
      </fieldset>
      <Footer busy={busy} onClose={onClose} label="Save check" />
    </form>
  );
}

export const actionLabels: Record<Action, string> = {
  approve: 'Record go decision',
  hold: 'Record no-go',
  rollback: 'Record rollback',
};

export function DecisionForm({ release, action, busy, onClose, save }: {
  release: Release; action: Action; busy: boolean; onClose: () => void; save: Save;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    void save(() => api.decide(release, action, {
      actor: String(values.get('actor')),
      note: String(values.get('note')),
    }));
  }

  return (
    <form onSubmit={submit}>
      {action === 'rollback' && <p className="dialog-note">Carry out the rollback outside Release Relay, then record the result here.</p>}
      <fieldset disabled={busy}>
        <label>Recorded by<input name="actor" defaultValue={release.owner} required maxLength={60} /></label>
        <label>{action === 'rollback' ? 'Rollback result' : 'Decision note'}
          <textarea name="note" required maxLength={500} rows={4} />
        </label>
      </fieldset>
      <Footer busy={busy} onClose={onClose} label={actionLabels[action]} danger={action !== 'approve'} />
    </form>
  );
}
