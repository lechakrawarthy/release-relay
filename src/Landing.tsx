import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUpRight, CircleCheck, RotateCcw, ShieldAlert } from 'lucide-react';
import { Brand } from './Brand.tsx';
import './landing.css';

const demoPath = '#demo-checkout';
const repository = 'https://github.com/lechakrawarthy/release-relay';

const steps = [
  { icon: ShieldAlert, title: 'The hold', caption: 'Alex retries a payment in staging. The same order gets two authorizations, so Maya puts the release on hold.' },
  { icon: CircleCheck, title: 'The rerun', caption: 'After the fix, the retry returns a single authorization. Alex adds the result to the check. Maya can now approve the release.' },
  { icon: RotateCcw, title: 'The fallback', caption: 'If checkout errors exceed 2% for five minutes, the on-call engineer knows which flag to disable and which version to restore.' },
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
          <div className="relay-trails" aria-hidden="true">
            {Array.from({ length: 20 }, (_, index) => (
              <i key={index} style={{ transform: 'rotate(' + (-16 + index * 1.15) + 'deg)' }} />
            ))}
          </div>
          <div className="landing-shell landing-hero-grid">
            <div className="landing-intro">
              <h1 id="landing-title">Are we ready <span>to ship?</span></h1>
              <p>See which checks are still open, who’s on them, and how to roll back if something goes wrong.</p>
              <div className="landing-actions">
                <a className="landing-cta" href={demoPath}>Explore the demo <ArrowRight size={19} aria-hidden="true" /></a>
                <a className="landing-workflow-link" href="#workflow">Follow a release <ArrowDown size={15} /></a>
              </div>
            </div>
            <figure className="landing-preview">
              <div className="landing-preview-bar" role="group" aria-label="Compare checkout results">
                <button aria-pressed={!approved} onClick={() => setApproved(false)}>
                  <ShieldAlert size={16} /> First run
                </button>
                <ArrowRight size={16} aria-hidden="true" />
                <button aria-pressed={approved} onClick={() => setApproved(true)}>
                  <CircleCheck size={16} /> After the fix
                </button>
              </div>
              <div className="landing-shot">
                <div className="preview-service"><strong>checkout-api</strong><code>v2.8.0</code></div>
                <div className="preview-progress" aria-hidden="true" data-passed={approved}>
                  <i /><i /><i />
                </div>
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
                <span className="preview-avatar" aria-hidden="true">AR</span>
                <strong>Alex Rivera <span>· Payment smoke test</span></strong>
                {approved ? 'I retried the same order in staging. Just one authorization this time.' : 'I retried the payment and got two authorizations for the same order.'}
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="workflow" className="landing-workflow" aria-labelledby="workflow-title">
          <div className="landing-shell">
            <h2 id="workflow-title">One order, <em>two authorizations.</em></h2>
            <div className="landing-steps">
              {steps.map(({ icon: Icon, title, caption }) => (
                <article className="landing-step" key={title}>
                  <span className="landing-step-icon"><Icon size={20} aria-hidden="true" /></span>
                  <div><h3>{title}</h3><p>{caption}</p></div>
                </article>
              ))}
            </div>
            <a className="landing-workflow-cta" href={demoPath}>Review the checkout release <ArrowRight size={18} aria-hidden="true" /></a>
          </div>
        </section>
      </main>
    </div>
  );
}
