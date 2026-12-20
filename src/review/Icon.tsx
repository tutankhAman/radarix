import { Check, ChevronRight, CircleHelp, Search, X } from "lucide-react";

const symbols = {
  check: Check,
  fail: X,
  query: CircleHelp,
  arrow: ChevronRight,
  search: Search,
};
export function Icon({ name }: { name: keyof typeof symbols }) {
  const Glyph = symbols[name];
  return <Glyph size={18} aria-hidden="true" />;
}
