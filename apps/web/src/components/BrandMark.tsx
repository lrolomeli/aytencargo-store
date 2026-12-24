export function BrandMark({ className = 'h-6 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" className={className} fill="none" aria-hidden="true">
      <circle cx="17" cy="20" r="11" stroke="currentColor" strokeWidth="5" />
      <path
        d="M30 20h24m-8-8 8 8-8 8"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
