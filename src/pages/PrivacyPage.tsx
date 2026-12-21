import { t } from '../i18n';
import { HIDE_REQUEST_URL, REPOSITORY_URL } from '../lib/site';

/** What the site shows and keeps, and how a player asks to be hidden (src/data/hidden.ts). */
export function PrivacyPage() {
  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{t.privacy.title}</h1>
        <p className="muted">{t.privacy.intro}</p>
      </header>

      <section className="card privacy-hide">
        <h2>{t.privacy.hideTitle}</h2>
        <p>{t.privacy.hide}</p>
        <p className="muted">{t.privacy.howTo}</p>
        <a className="button primary" href={HIDE_REQUEST_URL} target="_blank" rel="noreferrer">
          {t.privacy.hideButton}
        </a>
      </section>

      <section className="card">
        <h2>{t.privacy.showsTitle}</h2>
        <p>{t.privacy.shows}</p>
      </section>

      <section className="card">
        <h2>{t.privacy.neverTitle}</h2>
        <p>{t.privacy.never}</p>
      </section>

      <section className="card">
        <h2>{t.privacy.browserTitle}</h2>
        <p>{t.privacy.browser}</p>
      </section>

      <p className="page-source muted small">
        {t.privacy.questions(
          <a href={`${REPOSITORY_URL}/issues/new`} target="_blank" rel="noreferrer">
            {t.privacy.github}
          </a>,
        )}
      </p>
    </div>
  );
}
