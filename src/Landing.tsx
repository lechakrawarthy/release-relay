import { useState } from 'react';
import { ArrowRight, ArrowUpRight, CircleCheck, RotateCcw, ShieldAlert } from 'lucide-react';
import checkoutPreview from '../docs/release-board.png';
import approvedPreview from '../docs/decision-history.png';
import { Brand } from './Brand.tsx';
import './landing.css';

const demoPath = '#demo-checkout';
const repository = 'https://github.com/lechakrawarthy/release-relay';

const steps = [
  { icon: ShieldAlert, title: 'Catch the blocker', caption: 'A smoke test finds a duplicate payment authorization. Approval stays locked.' },
  { icon: CircleCheck, title: 'Make the go decision', caption: 'Record a passing rerun with evidence, then approve once every required check passes.' },
  { icon: RotateCcw, title: 'Keep the rollback ready', caption: 'See the rollback trigger and recovery steps alongside the decision history.' },
];

export function Landing() {
  const [approved, setApproved] = useState(false);
  return (
    <div className="relay-landing">
      <header className="landing-header">
        <div className="landing-shell landing-nav">
          <Brand link />
          <a className="landing-source" href={repository}>Source on GitHub <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
      </header>
      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-shell landing-hero-grid">
            <div className="landing-intro">
              <h1 id="landing-title">Would you ship <span>this release?</span></h1>
              <p>One checkout retry. Two payment authorizations. See what’s blocking the release, record the fix, and decide when to ship.</p>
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
                <img src={approved ? approvedPreview : checkoutPreview}
                  alt={approved ? 'Approved checkout with the passing test in Activity' : 'Checkout with a blocked payment test and disabled approval'} />
              </div>
              <figcaption aria-live="polite">
                {approved ? 'One authorization on retry. All three required checks passed.' : 'A duplicate authorization blocks approval. Two of three checks passed.'}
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
