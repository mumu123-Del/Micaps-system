'use client';

interface IconProps {
  className?: string;
}

export function MicapsLogo({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="#38bdf8" strokeWidth="1.5" strokeOpacity="0.8" />
      <circle cx="12" cy="12" r="5.5" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="2.5 2" strokeOpacity="0.65" />
      <path d="M12 2.5V6M12 18V21.5M2.5 12H6M18 12H21.5" stroke="#38bdf8" strokeWidth="1.1" strokeOpacity="0.5" />
      <path d="M12 12L18.2 6.8" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 12A6 6 0 0 1 17.8 10.2" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" strokeOpacity="0.45" />
      <circle cx="12" cy="12" r="1.9" fill="#f59e0b" />
    </svg>
  );
}

export function ColdFrontIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2 12.5H18" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4.5 12.5L7 7L9.5 12.5Z" fill="#38bdf8" />
      <path d="M10.5 12.5L13 7L15.5 12.5Z" fill="#38bdf8" />
    </svg>
  );
}

export function WarmFrontIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2 12.5H18" stroke="#f87171" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4.2 12.5A2.7 2.7 0 0 1 9.6 12.5Z" fill="#f87171" />
      <path d="M10.4 12.5A2.7 2.7 0 0 1 15.8 12.5Z" fill="#f87171" />
    </svg>
  );
}

export function OccludedFrontIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2 12.5H18" stroke="#c084fc" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M4 12.5L6.5 7L9 12.5Z" fill="#c084fc" />
      <path d="M10.4 12.5A2.7 2.7 0 0 1 15.8 12.5Z" fill="#c084fc" />
    </svg>
  );
}

export function StationaryFrontIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2 10H10" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M10 10H18" stroke="#f87171" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.8 10L6.3 5.2L8.8 10Z" fill="#38bdf8" />
      <path d="M11 10A2.6 2.6 0 0 0 16.2 10Z" fill="#f87171" />
    </svg>
  );
}

export function TroughIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M14 3.5L11.2 10L6 16.5" stroke="#fbbf24" strokeWidth="2.1" strokeLinecap="round" strokeDasharray="3.2 2.4" />
    </svg>
  );
}

export function RidgeIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M6 16.5C8 14 7 12.5 9.5 10.5C12 8.5 10.8 6.8 14 3.5"
        stroke="#fb7185"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function JetAxisIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 14C6.5 14 9 6.5 16.5 6.5" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
      <path d="M13 3.8L17.2 6.5L13 9.2" stroke="#34d399" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ShearLineIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path d="M2.5 8H7.5M12.5 8H17.5" stroke="#f59e0b" strokeWidth="1.7" />
      <path d="M2.5 12H7.5M12.5 12H17.5" stroke="#f59e0b" strokeWidth="1.7" />
    </svg>
  );
}

export function TyphoonIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="3" stroke="currentColor" strokeWidth="1.7" />
      <path d="M10 7C10.5 4.2 13 3 15.5 3.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M10 13C9.5 15.8 7 17 4.5 16.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
