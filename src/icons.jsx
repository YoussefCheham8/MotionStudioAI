import React from "react";

const Icon = ({ children, size = 18, strokeWidth = 1.7, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    {...rest}
  >
    {children}
  </svg>
);

export const SparkIcon = (p) => (
  <Icon {...p}>
    <path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5z" />
    <path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" />
  </Icon>
);

export const GridIcon = (p) => (
  <Icon {...p}>
    <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
    <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
    <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
  </Icon>
);

export const CubeIcon = (p) => (
  <Icon {...p}>
    <path d="M12 3.2l7.5 4.2v8.9L12 20.8l-7.5-4.5V7.4L12 3.2z" />
    <path d="M4.8 7.6L12 11.8l7.2-4.2M12 11.8v8.6" />
  </Icon>
);

export const SlidersIcon = (p) => (
  <Icon {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2.1" />
    <circle cx="9" cy="17" r="2.1" />
  </Icon>
);

export const InfoIcon = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8.6" />
    <path d="M12 11v5.2M12 7.9h.01" />
  </Icon>
);

export const UploadIcon = (p) => (
  <Icon {...p}>
    <path d="M12 16V5.5M8.2 9.1L12 5.3l3.8 3.8" />
    <path d="M4.5 15.5v2.2a2 2 0 002 2h11a2 2 0 002-2v-2.2" />
  </Icon>
);

export const ImageIcon = (p) => (
  <Icon {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.4" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="M4.5 17l4.4-4.2 3.3 3.1 3-2.6 4.3 4.2" />
  </Icon>
);

export const FilmIcon = (p) => (
  <Icon {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.4" />
    <path d="M8 4.5v15M16 4.5v15M3.5 9h4.5M3.5 15h4.5M16 9h4.5M16 15h4.5" />
  </Icon>
);

export const PlayIcon = (p) => (
  <Icon {...p}>
    <path d="M8.5 5.8l9.2 5.5c.6.4.6 1 0 1.4l-9.2 5.5c-.6.4-1.2 0-1.2-.7V6.5c0-.7.6-1.1 1.2-.7z" />
  </Icon>
);

export const DownloadIcon = (p) => (
  <Icon {...p}>
    <path d="M12 4.5v10.4M8.2 11.3L12 15.1l3.8-3.8" />
    <path d="M5 17.5v1a2 2 0 002 2h10a2 2 0 002-2v-1" />
  </Icon>
);

export const FolderIcon = (p) => (
  <Icon {...p}>
    <path d="M3.8 7.2a2 2 0 012-2h3.4l2 2.3h7a2 2 0 012 2v7.3a2 2 0 01-2 2H5.8a2 2 0 01-2-2V7.2z" />
  </Icon>
);

export const TrashIcon = (p) => (
  <Icon {...p}>
    <path d="M4.8 7h14.4M9.5 7V5.2h5V7M6.6 7l.8 11.1a1.8 1.8 0 001.8 1.7h5.6a1.8 1.8 0 001.8-1.7L17.4 7" />
  </Icon>
);

export const CheckIcon = (p) => (
  <Icon {...p}>
    <path d="M5 12.5l4.2 4.2L19 6.5" />
  </Icon>
);

export const AlertIcon = (p) => (
  <Icon {...p}>
    <path d="M12 4.2l8.2 14.2H3.8L12 4.2z" />
    <path d="M12 9.6v4.1M12 16.6h.01" />
  </Icon>
);

export const ChevronIcon = (p) => (
  <Icon {...p}>
    <path d="M8.5 6.5l5.5 5.5-5.5 5.5" />
  </Icon>
);

export const CloseIcon = (p) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const StopIcon = (p) => (
  <Icon {...p}>
    <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
  </Icon>
);

export const RefreshIcon = (p) => (
  <Icon {...p}>
    <path d="M19.2 12a7.2 7.2 0 11-2.1-5.1M19.5 4.5v4.2h-4.2" />
  </Icon>
);

export const CpuIcon = (p) => (
  <Icon {...p}>
    <rect x="7" y="7" width="10" height="10" rx="2" />
    <path d="M10 3.6v3.2M14 3.6v3.2M10 17.2v3.2M14 17.2v3.2M3.6 10h3.2M3.6 14h3.2M17.2 10h3.2M17.2 14h3.2" />
  </Icon>
);

export const GitHubIcon = ({ size = 18, ...rest }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...rest}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

export const Aperture = ({ size = 32, id = "ap" }) => (
  <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id={`${id}-g`} x1="18" y1="80" x2="80" y2="18" gradientUnits="userSpaceOnUse">
        <stop stopColor="#2F6BFF" />
        <stop offset="0.55" stopColor="#3D8BFF" />
        <stop offset="1" stopColor="#A78BFA" />
      </linearGradient>
    </defs>
    <circle cx="48" cy="48" r="33" stroke="rgba(157,192,255,0.22)" strokeWidth="1.2" />
    <g>
      {[0, 60, 120, 180, 240, 300].map((a, i) => (
        <path
          key={a}
          d="M48 22 L61 30.5 L55 47 L48 48 Z"
          fill={`url(#${id}-g)`}
          opacity={1 - i * 0.08}
          transform={`rotate(${a} 48 48)`}
        />
      ))}
    </g>
    <circle cx="48" cy="48" r="7" fill="#080A0E" stroke="rgba(255,255,255,0.16)" />
    <circle cx="48" cy="48" r="2" fill="#9DC0FF" />
  </svg>
);

export const Wordmark = ({ compact = false }) => (
  <div className={`wordmark ${compact ? "compact" : ""}`}>
    <Aperture size={compact ? 26 : 30} />
    <div className="wordmark-text">
      <span className="wordmark-name">MOTION STUDIO AI</span>
      <span className="wordmark-by">Youssef Cheham</span>
    </div>
  </div>
);
