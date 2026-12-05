import React from 'react';

interface TickerBandProps {
  profileName: string;
}

export const TickerBand: React.FC<TickerBandProps> = ({ profileName }) => {
  const displayName = profileName.trim() || 'Your Profile';

  const Group = () => (
    <div className="ticker-group">
      <span className="tk-pair">
        <span className="tk-meta mono">Now arriving</span>
        <b className="tk-display">{displayName}</b>
      </span>
      <span className="dia" />
      <span className="tk-display tk-ivory">Class of 2026</span>
      <span className="dia" />
      <span className="tk-stamp mono">LinkedIn Wrapped</span>
      <span className="dia" />
      <span className="tk-meta mono">Zero-AI Direct Import</span>
      <span className="dia" />
      <span className="tk-display tk-ivory">Two Cards · One Year</span>
      <span className="dia" />
      <span className="tk-stamp tk-stamp-gold mono">2026 Closing Night</span>
      <span className="dia" />
    </div>
  );

  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        <Group />
        <Group />
      </div>
    </div>
  );
};
