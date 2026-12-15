import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { demoOnly } from './release'

// Static captures from one saved run. All editable calculations happen in /demo.
const scenes = [
  { name: 'Path', title: 'Where does B4 lead?', image: 'path',
    alt: 'Cost Inputs B4 to Acquisition B5, Financials B6, range B6:B7 and profit B8',
    copy: 'Cost per acquisition feeds monthly spend. Financials subtracts that spend and fixed costs from gross profit.' },
  { name: 'Scenario', title: 'The monthly loss grows by $3,000', image: 'scenario',
    alt: 'Profit at Financials B8 moves from minus $5,000 to minus $8,000 in the higher cost scenario',
    copy: 'The target stays at 100 new customers. The saved scenario changes just their acquisition cost and keeps the original revision intact.' },
  { name: 'Canvas', title: 'Keep profit in sight', image: 'canvas',
    alt: 'Bar comparison of monthly profit, baseline minus $5,000 and current minus $8,000',
    copy: 'The green bar shows the original profit. The orange bar shows the new loss. Pin B8 in Impact Canvas to follow the next edit.' },
]

export function Overview() {
  const [scene, setScene] = useState(scenes[0])
  return <section className="overview"><div className="frame editorial">
    <div className="hero-copy">
      <h1>Change one cell.<br />See <em>what follows.</em></h1>
      <p>If I change this cell, what else changes, and why? Follow a formula across sheets and compare the results before you commit to a new assumption.</p>
      <div className="demo-entry-actions">
        <Link to="/demo" className="action">Try demo <span aria-hidden="true">↗</span></Link>
        {!demoOnly && <Link to="/projects">Open projects</Link>}
      </div>
      <small>30-second walkthrough · No signup</small>
    </div>
    <section className="preview" aria-label="Acquisition workbook preview">
      <h2>What if acquiring a customer costs more?</h2>
      <div className="preview-edit"><span>Cost Inputs!B4</span><strong>$120 <span aria-hidden="true">→</span> $150</strong></div>
      <div className="preview-views" role="group" aria-label="Workbook captures">
        {scenes.map(item => <button key={item.name} aria-pressed={item === scene} onClick={() => setScene(item)}>{item.name}</button>)}
      </div>
      <figure aria-live="polite">
        <a href={'/preview/' + scene.image + '.png'} target="_blank" rel="noopener" aria-label={'Enlarge ' + scene.name + ' capture in a new tab'}>
          <img src={'/preview/' + scene.image + '.png'} alt={scene.alt} />
        </a>
        <figcaption><strong>{scene.title}</strong>{scene.copy}</figcaption>
      </figure>
      <small>Captured in Ripple · Open image to enlarge</small>
    </section>
  </div></section>
}
