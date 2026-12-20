export function Mark() {
  return (
    <svg
      aria-hidden="true"
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <circle cx="16" cy="16" r="14" />
      <path d="M8 16a8 8 0 1 0 8-8M16 16 26 6" />
      <circle cx="16" cy="16" r="2" fill="currentColor" />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2 font-bold tracking-[-.055em] text-[#063f35] [&_svg]:text-[#006556]">
      <Mark />
      Radarix
    </span>
  );
}
