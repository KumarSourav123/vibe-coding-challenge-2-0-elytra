"use client";

import Badge from "@/frontend/components/ui/Badge";
import Card from "@/frontend/components/ui/Card";
import ErrorState from "@/frontend/components/ui/ErrorState";
import { LoadingBlock } from "@/frontend/components/ui/Spinner";
import { useApiQuery } from "@/frontend/hooks/useApiQuery";
import { formatDayLabel } from "@/frontend/utils/date";
import { getOwnSquads } from "../api/squadsApi";
import { formatAverage } from "../utils/squadText";

/** The signed-in player's trial squads: in or out, and their own average. Nobody else's data. */
export default function PlayerSquads() {
  const { result, reload } = useApiQuery("player-squads", () => getOwnSquads());

  if (!result) return <LoadingBlock label="Loading your squads" />;
  if (!result.ok) return <ErrorState result={result} onRetry={reload} title="Could not load your squads" />;

  const { squads } = result.data;
  return (
    <Card data-tour="player-squads" title="Trial squads" description="Whether you're in or out, and your average in that sport." padding={false}>
      {squads.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500 sm:px-6">No squad has been picked for your sports yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {squads.map((squad) => (
            <li key={squad.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{squad.sport}</p>
                <p className="text-xs text-slate-500">{formatDayLabel(squad.date)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-slate-500">
                  Your average{" "}
                  <span className="font-semibold text-slate-900 tabular-nums">{formatAverage(squad.average)}</span>
                </p>
                <Badge tone={squad.status === "LOCKED" ? "neutral" : "info"}>{squad.status}</Badge>
                <Badge tone={squad.selected ? "success" : "danger"} dot>
                  {squad.selected ? "In" : "Out"}
                </Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
