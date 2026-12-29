interface IconProps {
  size?: number;
  className?: string;
}

function strokeWidthFor(size: number): number {
  return size <= 14 ? 1.75 : 1.5;
}

export function DatabaseIcon({ size = 16, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <ellipse cx="8" cy="3.5" rx="5.5" ry="2" />
      <path d="M2.5 3.5v9c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2v-9" />
      <path d="M2.5 8c0 1.1 2.46 2 5.5 2s5.5-.9 5.5-2" />
    </svg>
  );
}

export function TableIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
      <path d="M2 6h12M6 6v7.5" />
    </svg>
  );
}

export function ViewIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8Z" />
      <circle cx="8" cy="8" r="2" />
    </svg>
  );
}

export function KeyIcon({ size = 10, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="5.5" cy="8" r="3" />
      <path d="M8.5 8H14M12 8v2.5M14 8v2" />
    </svg>
  );
}

export function LinkIcon({ size = 10, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M6.5 9.5 9.5 6.5" />
      <path d="M7 11.5 5.5 13a2.5 2.5 0 0 1-3.5-3.5L3.5 8" />
      <path d="M9 4.5 10.5 3A2.5 2.5 0 0 1 14 6.5L12.5 8" />
    </svg>
  );
}

export function DiamondIcon({ size = 10, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.85} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M8 2 14 8 8 14 2 8Z" />
    </svg>
  );
}

export function FolderOpenIcon({ size = 16, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M2 4.5a1.5 1.5 0 0 1 1.5-1.5h3l1.5 2h4.5A1.5 1.5 0 0 1 14 6.5v5A1.5 1.5 0 0 1 12.5 13h-9A1.5 1.5 0 0 1 2 11.5Z" />
    </svg>
  );
}

export function WarningIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M8 2 14.2 13H1.8Z" />
      <path d="M8 6.3v3.2M8 11.3h.01" />
    </svg>
  );
}

export function ErrorIcon({ size = 18, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M5.2 2h5.6L14 5.2v5.6L10.8 14H5.2L2 10.8V5.2Z" />
      <path d="m6 6 4 4m0-4-4 4" />
    </svg>
  );
}

export function CloseIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="m4 4 8 8m0-8-8 8" />
    </svg>
  );
}

export function SunIcon({ size = 16, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" aria-hidden="true" className={className}>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
    </svg>
  );
}

export function MoonIcon({ size = 16, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M13 9.7A5.5 5.5 0 0 1 6.3 3 5.5 5.5 0 1 0 13 9.7Z" />
    </svg>
  );
}

export function PlusIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function MinusIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M3 8h10" />
    </svg>
  );
}

export function FitViewIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M2.5 5.5v-2a1 1 0 0 1 1-1h2M10.5 2.5h2a1 1 0 0 1 1 1v2M13.5 10.5v2a1 1 0 0 1-1 1h-2M5.5 13.5h-2a1 1 0 0 1-1-1v-2" />
    </svg>
  );
}

export function MapIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M2 3.5 6 2l4 2 4-1.5v10L10 14l-4-2-4 1.5Z" />
      <path d="M6 2v10M10 4v10" />
    </svg>
  );
}

export function LockIcon({ size = 12, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </svg>
  );
}

export function CheckIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M3.2 8.4 6.4 11.6 12.8 4.8" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function PaletteIcon({ size = 16, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M8 2a6 6 0 1 0 1.4 11.83c.96-.23 1.3-1.26.72-2.06a1.15 1.15 0 0 1 .93-1.82h1.35A1.6 1.6 0 0 0 14 8.35 6 6 0 0 0 8 2Z" />
      <circle cx="5.4" cy="7.2" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="7.4" cy="5.1" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="5.8" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DiagramIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="1.8" y="2.5" width="4.8" height="4" rx="1" />
      <rect x="9.4" y="9.5" width="4.8" height="4" rx="1" />
      <path d="M6.6 4.5h2.2a1 1 0 0 1 1 1v3a1 1 0 0 0 1 1h.6" />
      <path d="M4.2 6.5v4a1 1 0 0 0 1 1h4.2" />
    </svg>
  );
}

export function ConstellationIcon({ size = 14, className }: IconProps) {
  return (
    <svg data-icon="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={strokeWidthFor(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <circle cx="8" cy="8" r="2.2" />
      <circle cx="3.2" cy="4.2" r="1.2" />
      <circle cx="12.8" cy="4.6" r="1.2" />
      <circle cx="4.2" cy="12.4" r="1.2" />
      <circle cx="12.4" cy="12" r="1.2" />
      <path d="M4.2 5 6.3 6.7M11.7 5.3 9.7 6.7M5.1 11.5 6.5 9.7M11.4 11.2 9.6 9.6" />
    </svg>
  );
}
