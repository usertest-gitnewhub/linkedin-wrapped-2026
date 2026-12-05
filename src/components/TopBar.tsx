import React from 'react';

interface TopBarProps {
  onNavigate: (id: string) => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onNavigate }) => {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    onNavigate(targetId);
  };

  return (
    <header className="top">
      <div className="in">
        <a
          className="brand-lockup"
          href="#hero"
          onClick={(e) => handleLinkClick(e, 'hero')}
          aria-label="LinkedIn Wrapped 2026"
        >
          <svg className="brand-emblem" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="60" height="60" rx="13" fill="#0d0b0d" />
            <rect
              x="22"
              y="13"
              width="25"
              height="34"
              rx="4"
              transform="rotate(9 34.5 30)"
              fill="#7d0a1a"
              stroke="#e2c27d"
              strokeWidth="1.75"
            />
            <rect
              x="16"
              y="15"
              width="25"
              height="34"
              rx="4"
              transform="rotate(-5 28.5 32)"
              fill="#141114"
              stroke="#e2c27d"
              strokeWidth="2.2"
            />
            <path d="M28 22l1.8 4.4 4.4 1.8-4.4 1.8L28 34.4l-1.8-4.4-4.4-1.8 4.4-1.8L28 22z" fill="#e2c27d" />
            <rect x="21" y="38" width="14" height="2.4" rx="1.2" fill="#f2efe9" fillOpacity="0.85" />
            <rect x="21" y="42.5" width="9" height="2.4" rx="1.2" fill="#e2c27d" fillOpacity="0.7" />
          </svg>
          <span className="brand-wordmark">LinkedIn Wrapped</span>
        </a>

        <nav className="nav" aria-label="Page">
          <a className="mono" href="#make" onClick={(e) => handleLinkClick(e, 'make')}>
            Make yours
          </a>
          <a className="mono opt" href="#note" onClick={(e) => handleLinkClick(e, 'note')}>
            2026 Recap
          </a>
          <a className="mono opt" href="#preview" onClick={(e) => handleLinkClick(e, 'preview')}>
            Preview
          </a>
          <a className="mono opt" href="#created-by" onClick={(e) => handleLinkClick(e, 'created-by')}>
            Created by
          </a>
        </nav>
      </div>
    </header>
  );
};
