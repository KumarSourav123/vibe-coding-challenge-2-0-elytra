"use client";

import { useState } from "react";
import Avatar from "@/frontend/components/ui/Avatar";
import Card from "@/frontend/components/ui/Card";
import EmptyState from "@/frontend/components/ui/EmptyState";
import ErrorState from "@/frontend/components/ui/ErrorState";
import Select from "@/frontend/components/ui/Select";
import { LoadingBlock } from "@/frontend/components/ui/Spinner";
import { useApiQuery } from "@/frontend/hooks/useApiQuery";
import { formatDayLabel } from "@/frontend/utils/date";
import { getSquad, listSquads } from "../api/squadsApi";
import { formatAverage } from "../utils/squadText";
import SquadStatusBadges from "./SquadStatusBadges";

/** One squad, read-only. The server has already removed anyone who isn't Ready. */
function ScoutSquad({ sport, date }) {
  const { result, reload } = useApiQuery(`scout-squad:${sport}:${date}`, () => getSquad({ sport, date }));

  if (!result) return <LoadingBlock label="Loading squad" />;
  if (!result.ok) return <ErrorState result={result} onRetry={reload} title="Could not load the squad" />;

  const { squad } = result.data;
  return (
    <Card title={`${squad.sport} · ${formatDayLabel(squad.date)}`} padding={false}>
      <div className="px-5 pb-3 sm:px-6">
        <SquadStatusBadges squad={squad} />
      </div>
      {squad.members.length === 0 ? (
        <EmptyState icon="users" title="No players to show" description="This squad has no Ready players right now." />
      ) : (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {squad.members.map((member) => (
            <li key={member.playerId} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
              <span className="w-6 text-sm font-semibold text-slate-400 tabular-nums">{member.rank}</span>
              <Avatar name={member.name} size="sm" />
              <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">{member.name}</p>
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatAverage(member.average)}</p>
                <p className="text-xs text-slate-500">average</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Scout view: pick one of the coach's squads and read it. */
export default function ScoutSquads() {
  const [selected, setSelected] = useState("");
  const { result, reload } = useApiQuery("scout-squad-list", () => listSquads());

  if (!result) return <LoadingBlock label="Loading squads" />;
  if (!result.ok) return <ErrorState result={result} onRetry={reload} title="Could not load squads" />;

  const { squads } = result.data;
  if (squads.length === 0) {
    return (
      <Card padding={false}>
        <EmptyState icon="shield" title="No squads yet" description="Squads appear here once a coach picks one." />
      </Card>
    );
  }

  // Newest date first from the server, so the first one is shown by default.
  const current = squads.find((s) => s.id === selected) ?? squads[0];

  return (
    <div className="space-y-6">
      <Card title="Choose a squad" data-tour="scout-squad-picker">
        <Select
          aria-label="Squad"
          value={current.id}
          onChange={(e) => setSelected(e.target.value)}
          options={squads.map((s) => ({ value: s.id, label: `${s.sport} · ${formatDayLabel(s.date)} · ${s.status}` }))}
        />
      </Card>
      <ScoutSquad key={current.id} sport={current.sport} date={current.date} />
    </div>
  );
}
