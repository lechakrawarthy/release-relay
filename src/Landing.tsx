import { ArrowRight, ArrowUpRight, CircleCheck, GitPullRequest, RotateCcw, ShieldAlert } from 'lucide-react';
import checkoutPreview from '../docs/release-board.png';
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
              <h1 id="landing-title">Know what’s blocking <span>your release.</span></h1>
              <p>Track required checks, record the go/no-go decision, and keep the rollback plan ready for whoever is on call.</p>
              <div className="landing-actions">
                <a className="landing-cta" href={demoPath}>Try the checkout demo <ArrowRight size={19} aria-hidden="true" /></a>
                <a className="landing-workflow-link" href="#workflow">See the workflow</a>
              </div>
            </div>
            <figure className="landing-preview">
              <div className="landing-preview-bar">
                <span><GitPullRequest size={16} aria-hidden="true" /> Checkout reliability update</span>
                <span className="landing-blocked">Approval blocked</span>
              </div>
              <img src={checkoutPreview} width="1440" height="940"
                alt="Checkout release board showing a blocked payment smoke test and a disabled approval button" />
            </figure>
          </div>
        </section>

        <section id="workflow" className="landing-workflow" aria-labelledby="workflow-title">
          <div className="landing-shell">
            <h2 id="workflow-title">From blocker to rollback</h2>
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
