import type { Collected } from "./collect.ts";
import type { StatsView } from "./presentation.ts";

export function viewHasData(view: StatsView, stats: Pick<Collected, "acc" | "perModel" | "subs">): boolean {
  switch (view) {
    case "summary":
    case "usage":
      return stats.acc.reqs > 0;
    case "models":
      return stats.perModel.size > 0;
    case "agents":
      return stats.subs.length > 0;
    case "help":
      return true;
  }
}
