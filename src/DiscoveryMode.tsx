import "@fontsource-variable/dm-sans";
import { Layers3, Radio } from "lucide-react";

export const modeHeader =
  "grid min-h-20 grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 pt-2 pb-4 lg:grid-cols-[1fr_auto_1fr] lg:py-0";

const modes = [
  {
    name: "Synthetic discovery",
    href: "/",
    icon: Layers3,
    accent: "bg-[#eae6ff] text-[#5744ac]",
  },
  {
    name: "Live discovery",
    href: "/discover",
    icon: Radio,
    accent: "bg-[#d4f6e8] text-[#00634e]",
  },
] as const;

export function DiscoveryMode({ current }: { current: "/" | "/discover" }) {
  return (
    <nav
      aria-label="Discovery mode"
      className="col-span-full row-start-2 mx-auto grid w-full max-w-[386px] grid-cols-[1.12fr_1fr] rounded-full bg-[#e9eeeb] p-1 font-['DM_Sans_Variable',sans-serif] text-[13px] font-semibold tracking-[-.025em] whitespace-nowrap text-[#485953] ring-1 ring-inset ring-black/5 max-[360px]:text-xs sm:text-sm lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:w-[386px]"
    >
      {modes.map(({ name, href, icon: Icon, accent }) => {
        const active = href === current;
        return (
          <a
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            onClick={active ? (e) => e.preventDefault() : undefined}
            className={`group inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075b70] motion-safe:transition-colors sm:gap-2 ${active ? "cursor-default bg-white text-[#132521] shadow-[0_1px_3px_#163a3021,0_3px_8px_#163a300a]" : "hover:bg-white/55 hover:text-[#142924]"}`}
          >
            <span
              className={`grid size-6 place-items-center rounded-full max-[360px]:size-5 sm:size-7 ${active ? accent : "motion-safe:transition-transform motion-safe:group-hover:scale-110"}`}
            >
              <Icon aria-hidden size={17} strokeWidth={2} />
            </span>
            {name}
          </a>
        );
      })}
    </nav>
  );
}
