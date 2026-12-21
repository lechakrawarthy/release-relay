import { useState } from 'react';
import { ArrowRight, ArrowUpRight, CircleCheck, RotateCcw, ShieldAlert } from 'lucide-react';
import { Brand } from './Brand.tsx';
import './landing.css';

const demoPath = '#demo-checkout';
const repository = 'https://github.com/lechakrawarthy/release-relay';

const steps = [
  { icon: ShieldAlert, title: 'Find the failed check', caption: 'Open the payment smoke test to see what failed and who owns the rerun.' },
  { icon: CircleCheck, title: 'Review the rerun', caption: 'Add the new result and approve the release once every required check passes.' },
  { icon: RotateCcw, title: 'Plan for recovery', caption: 'If errors spike after rollout, follow the recovery steps and log the outcome.' },
];

export function Landing() {
  const [approved, setApproved] = useState(false);
  return (
    <div className="relay-landing">
      <header className="landing-header">
        <div className="landing-shell landing-nav">
          <Brand link />
          <a className="landing-source" href={repository}>View on GitHub <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
      </header>
      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-shell landing-hero-grid">
            <div className="landing-intro">
              <h1 id="landing-title">Would you ship <span>this release?</span></h1>
              <p>A payment retry triggered a second authorization. Use Release Relay to hold the rollout, review the fix, and decide when checkout is ready.</p>
              <div className="landing-actions">
                <a className="landing-cta" href={demoPath}>Try the checkout demo <ArrowRight size={19} aria-hidden="true" /></a>
                <a className="landing-workflow-link" href="#workflow">See the workflow</a>
              </div>
            </div>
            <figure className="landing-preview">
              <div className="landing-preview-bar" role="group" aria-label="Compare checkout results">
                <button aria-pressed={!approved} onClick={() => setApproved(false)}>
                  <ShieldAlert size={16} /> Failed test
                </button>
                <ArrowRight size={16} aria-hidden="true" />
                <button aria-pressed={approved} onClick={() => setApproved(true)}>
                  <CircleCheck size={16} /> After the fix
                </button>
              </div>
              <div className="landing-shot">
                <div className="preview-service"><strong>checkout-api</strong><code>v2.8.0</code></div>
                <div className="preview-result" data-passed={approved}>
                  {approved ? <CircleCheck /> : <ShieldAlert />}
                  <strong>{approved ? 'Ready for approval' : 'Approval blocked'}</strong>
                  <span>{approved ? 3 : 2} / 3 passed</span>
                </div>
                {['Integration suite', 'Payment smoke test', 'Rollback rehearsal'].map((label, index) => {
                  const failed = index === 1 && !approved;
                  return <div className="preview-check" key={label}>
                    {failed ? <ShieldAlert color="#b13251" /> : <CircleCheck color="#187557" />}
                    <span>{label}</span><strong>{failed ? 'Blocked' : 'Passed'}</strong>
                  </div>;
                })}
              </div>
              <figcaption aria-live="polite">
                <strong>Alex Rivera · Payment smoke test</strong>
                {approved ? 'One authorization on retry. The fix passed in staging.' : 'The retry created a second authorization for the same order.'}
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="workflow" className="landing-workflow" aria-labelledby="workflow-title">
          <div className="landing-shell">
            <h2 id="workflow-title">Inside the checkout release</h2>
            <div className="landing-steps">
              {steps.map(({ icon: Icon, title, caption }) => (
                <article className="landing-step" key={title}>
                  <span className="landing-step-icon"><Icon size={20} aria-hidden="true" /></span>
                  <div><h3>{title}</h3><p>{caption}</p></div>
                </article>
              ))}
            </div>
            <a className="landing-workflow-cta" href={demoPath}>Open the release board <ArrowRight size={18} aria-hidden="true" /></a>
          </div>
        </section>
      </main>
    </div>
  );
}
