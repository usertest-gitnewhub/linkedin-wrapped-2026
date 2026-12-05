import React from 'react';

const CREATOR_NAME = 'Shashank';
const CREATOR_EMAIL = ''; // Add Shashank's email here, e.g. 'shashank@example.com'

export const CreatedBySection: React.FC = () => {
  const email = CREATOR_EMAIL.trim();

  return (
    <section className="team wiped" id="created-by" data-wipe aria-labelledby="h-team">
      <div className="wipe-band" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <div className="in">
        <div className="team-grid">
          <div className="team-h" data-wipe-head>
            <p className="kicker">Creator</p>
            <h2 className="h2" id="h-team">
              Created by
            </h2>
            <p className="sub">Designed and built for the Class of 2026.</p>
          </div>

          <div>
            <ul className="people">
              <li className="reveal">
                <span className="person">{CREATOR_NAME}</span>
                {email && (
                  <a className="mono" href={`mailto:${email}`}>
                    {email} ↗
                  </a>
                )}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};
