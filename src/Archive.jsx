import React from 'react'
import { ChevronRight } from 'lucide-react'
import { checks, tires, LAST_SERVICE } from './data'
import { Disclosure, Facts, fmt, date, recall, Photo } from './ui'
import { useLanguage } from './language.jsx'

export function Health({ odo, openRecord }) {
  const { t, locale } = useLanguage()
  return (
    <section className="subpage narrow">
      <div className="page-title">
        <div>
          <h1>{t('Vehicle health')}</h1>
          <p>{t('Based on service records through {date}.', { date: date(LAST_SERVICE, locale) })}</p>
        </div>
      </div>
      <div className="list">
        <Disclosure
          image="tire"
          title="Falken Wildpeak A/T Trail"
          subtitle="Tire history"
          status="Estimated"
        >
          <Facts
            items={[
              ['Size', '225/60R18'],
              ['Likely installation', date(tires.date, locale)],
              ['Estimated odometer', '~' + fmt(tires.estimatedOdo, locale) + ' ' + t('mi')],
              [
                'Estimated use',
                tires.odoBounds
                  .map((m) => fmt(Math.max(0, odo.miles - m), locale))
                  .reverse()
                  .join('–') + ' ' + t('mi'),
              ],
            ]}
          />
          <p>
            The range uses Toyota’s August and December readings. The estimate assumes a September 19
            installation and steady driving between visits. Tread depth is unknown.
          </p>
          <button className="text-link" onClick={() => openRecord(tires.date)}>
            {t('View tire record')} <ChevronRight size={16} />
          </button>
        </Disclosure>
        {checks.map((c) => (
          <Disclosure key={c.title} image={c.image} title={c.title} status={c.status}>
            <p>{c.desc}</p>
            <p>
              {c.recordDate ? date(c.recordDate, locale) : t('No replacement record')}
              {c.odo ? ' · ' + fmt(c.odo, locale) + ' ' + t('mi') : ''}
            </p>
            {c.recordDate && (
              <button className="text-link" onClick={() => openRecord(c.recordDate)}>
                {t('View service record')} <ChevronRight size={16} />
              </button>
            )}
          </Disclosure>
        ))}
      </div>
    </section>
  )
}
export function Coverage({ openRecord }) {
  const { t, locale } = useLanguage()
  return (
    <section className="subpage narrow">
      <div className="page-title">
        <h1>{t('Recall & coverage')}</h1>
      </div>
      <div className="list">
        <Disclosure
          image="hybrid"
          title="Cablegate · 25TD01"
          subtitle={date(recall.date, locale)}
          status="Completed"
        >
          <Photo name="hybrid" alt={t('Hybrid drivetrain illustration')} className="recall-photo" />
          <p>
            Hudson Toyota inspected the rear motor cable and installed a connector seal under operation
            25TD01R2. The invoice does not show a full cable replacement.
          </p>
          <Facts
            items={[
              ['Odometer', fmt(recall.odo, locale) + ' ' + t('mi')],
              ['Owner cost', '$0.00 · ' + t('Warranty')],
            ]}
          />
          <button className="text-link" onClick={() => openRecord(recall.date)}>
            {t('View repair record')} <ChevronRight size={16} />
          </button>
        </Disclosure>
      </div>
      <h2 className="subheading">{t('Prepaid maintenance')}</h2>
      <div className="list">
        <Disclosure title="Hudson Toyota" subtitle={date('2026-10-14', locale)}>
          <Facts
            items={[
              ['Service plan', '$325.00'],
              ['Tax', '$21.54'],
              ['Invoice total', '$346.54'],
            ]}
          />
          <p>
            The invoice confirms a prepaid maintenance purchase. It does not state the number of included
            visits or the coverage end date.
          </p>
          <button className="text-link" onClick={() => openRecord('2026-10-14')}>
            {t('View purchase record')} <ChevronRight size={16} />
          </button>
        </Disclosure>
        <Disclosure title="Team Toyota of Glen Mills" subtitle={date('2024-03-12', locale)}>
          <Facts
            items={[
              ['Toyota Service Care', '$339.20'],
              ['Term', t('{n} years', { n: fmt(2, locale) })],
              ['Last recorded use', date('2025-11-24', locale)],
            ]}
          />
          <button className="text-link" onClick={() => openRecord('2024-03-12')}>
            {t('View purchase record')} <ChevronRight size={16} />
          </button>
        </Disclosure>
      </div>
    </section>
  )
}
