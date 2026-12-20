import type { Item } from "../../archive/api";

export function MergeTrace({ winner, mirror }: { winner: Item; mirror: Item }) {
  return (
    <div className="mt-4 flex max-w-sm items-center gap-2 text-xs font-medium text-[#50625c]">
      <span
        data-chosen
        className="rounded-md bg-[#e1f2ec] px-2 py-1.5 font-mono text-[#006556]"
      >
        {winner.sourceId ?? winner.key}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <svg
          aria-hidden="true"
          viewBox="0 0 10 12"
          className="size-3 shrink-0 stroke-current"
          fill="none"
        >
          <path d="M6 2 2 6l4 4M2 6h8" />
        </svg>
        <span className="grow border-t border-dashed border-[#697d75]" />
        Merged
        <span className="grow border-t border-dashed border-[#697d75]" />
      </span>
      <span className="relative rounded-md border border-dashed border-[#697d75] px-2 py-1.5 font-mono">
        <span>{mirror.sourceId ?? mirror.key}</span>
        <span
          aria-hidden="true"
          data-mirror
          className="pointer-events-none absolute inset-0 grid place-items-center rounded-md bg-white text-[#006556] opacity-0"
        >
          {mirror.sourceId ?? mirror.key}
        </span>
      </span>
    </div>
  );
}
