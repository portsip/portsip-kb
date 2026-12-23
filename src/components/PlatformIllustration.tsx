import React from 'react';

// A small isometric network. The image remains the original PortSIP wordmark.
const endpoints = [
  {
    x: 115, y: 91,
    icon: <path d="M8 3H5c-1 0-2 1-2 2a18 18 0 0 0 16 16c1 0 2-1 2-2v-3l-5-2-2 2a15 15 0 0 1-6-6l2-2zM14 3a8 8 0 0 1 7 7m-7-3a4 4 0 0 1 3 3" />,
  },
  {
    x: 545, y: 91,
    icon: <path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4v-4a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2Zm3 5h10M7 13h6" />,
  },
  {
    x: 115, y: 309,
    icon: <path d="M8 7l-5 5 5 5m8-10 5 5-5 5M14 3l-4 18" />,
  },
  {
    x: 545, y: 309,
    icon: <path d="M3 14v-3a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4m-9-9h4v6H5a2 2 0 0 1-2-2zm18 0h-4v6h3" />,
  },
];

export default function PlatformIllustration() {
  return (
    <svg viewBox="0 0 660 420" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="kb-panel" x2=".45" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#edf7ff" />
        </linearGradient>
        <linearGradient id="kb-rim">
          <stop stopColor="#b4d9ff" />
          <stop offset=".48" stopColor="#82b1ff" />
          <stop offset=".53" stopColor="#dcedff" />
          <stop offset="1" stopColor="#c4e7ff" />
        </linearGradient>
        <linearGradient id="kb-core">
          <stop stopColor="#429aff" />
          <stop offset=".48" stopColor="#1354e9" />
          <stop offset="1" stopColor="#27caff" />
        </linearGradient>
        <filter id="kb-shadow" x="-40%" y="-80%" width="180%" height="280%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <path id="kb-tile" d="M-154-10 -20-77Q0-87 20-77L154-10Q174 0 154 10L20 77Q0 87-20 77L-154 10Q-174 0-154-10Z" />
        <path id="kb-edge" d="M-164 0V15Q-164 20-154 25L-20 92Q0 102 20 92L154 25Q164 20 164 15V0Z" />
        <g id="kb-wire" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 167l42-21q10-5 20 0l32 16q10 5 20 0l31-15m-4-134 162 81m-298 9 92-46q16-8 32 0l113 57" stroke="currentColor" strokeOpacity=".34" strokeWidth="1.4" />
          <path d="M115 101l187 93" stroke="currentColor" strokeWidth="3" />
          <path d="M115 98l187 93" stroke="white" strokeOpacity=".9" strokeWidth="1.5" />
          <g fill="currentColor" stroke="white" strokeWidth="2">
            <circle cx="191" cy="139" r="5" />
            <circle cx="143" cy="13" r="4" />
            <circle cx="147" cy="147" r="3.5" />
          </g>
        </g>
      </defs>
      <g transform="translate(0 10)">
        <use href="#kb-wire" />
        <use href="#kb-wire" transform="translate(660 0) scale(-1 1)" />
        <use href="#kb-wire" transform="translate(0 400) scale(1 -1)" />
        <use href="#kb-wire" transform="translate(660 400) scale(-1)" />
      </g>
      <g transform="translate(330 170)">
        <use href="#kb-tile" y="108" fill="#1a62ea" opacity=".26" filter="url(#kb-shadow)" />
        <use href="#kb-edge" y="78" fill="url(#kb-rim)" opacity=".7" />
        <use href="#kb-tile" y="78" fill="#b6e3ff" fillOpacity=".68" stroke="white" strokeWidth="2" />
        <use href="#kb-edge" y="43" fill="url(#kb-core)" />
        <use href="#kb-tile" y="43" fill="#5ab7ff" stroke="#baf7ff" strokeWidth="2" />
        <use href="#kb-tile" y="25" fill="#0c50e7" opacity=".58" filter="url(#kb-shadow)" />
        <use href="#kb-edge" fill="url(#kb-rim)" />
        <use href="#kb-tile" fill="url(#kb-panel)" stroke="white" strokeWidth="3" />
        <image href="/img/portsip-wordmark.png" x="-67" y="-32.6" width="134" height="65.2"
          transform="matrix(1 -.5 1 .5 0 0)" />
        <path d="M-126 31l25 12m5 3 6 3" stroke="white" strokeWidth="3" strokeLinecap="round" />
        <g fill="#bcfffe">
          <circle cx="92" cy="85" r="2.5" />
          <circle cx="102" cy="80" r="2.5" />
          <circle cx="112" cy="75" r="2.5" />
        </g>
      </g>
      {endpoints.map(({x,y,icon}) => (
        <g key={x+'-'+y} transform={`translate(${x} ${y})`}>
          <ellipse cy="25" rx="47" ry="16" fill="#2672e7" opacity=".35" filter="url(#kb-shadow)" />
          <g transform="scale(.39 .44)">
            <use href="#kb-edge" y="6" fill="url(#kb-core)" />
            <use href="#kb-edge" fill="url(#kb-rim)" />
            <use href="#kb-tile" fill="url(#kb-panel)" stroke="white" strokeWidth="5" />
          </g>
          <g transform="translate(-18 -19) scale(1.5)" stroke="#2269ef" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {icon}
          </g>
        </g>
      ))}
    </svg>
  );
}
