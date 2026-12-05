"use client";

import { useState } from "react";
import Button from "@/frontend/components/ui/Button";
import Card from "@/frontend/components/ui/Card";
import Input from "@/frontend/components/ui/Input";
import Select from "@/frontend/components/ui/Select";
import { listPlayers } from "@/frontend/features/players/api/playersApi";
import { useApiQuery } from "@/frontend/hooks/useApiQuery";
import { formatDayLabel, todayDateOnly } from "@/frontend/utils/date";
import { COMMON_SPORTS } from "@/frontend/utils/sport";
import { listSquads } from "../api/squadsApi";
import CoachSquad from "./CoachSquad";
import SquadStatusBadges from "./SquadStatusBadges";

/** Pick a sport and a date, then work on that squad. Earlier squads are listed below. */
export default function CoachSquadBoard() {
  const [sport, setSport] = useState("");
  const [date, setDate] = useState(() => todayDateOnly());

  const players = useApiQuery("squad-sports", () => listPlayers({ status: "active" }));
  const squads = useApiQuery("squad-list", () => listSquads());
  const inUse = players.result?.ok ? players.result.data.players.flatMap((p) => p.sports) : [];
  const sports = [...new Set(inUse.length ? inUse : COMMON_SPORTS)].sort();
  const options = [{ value: "", label: "Choose a sport" }, ...[...new Set([...sports, ...(sport ? [sport] : [])])].map((s) => ({ value: s, label: s }))];
  const saved = squads.result?.ok ? squads.result.data.squads : [];

  return (
    <div className="space-y-6">
      <Card title="Choose a squad" data-tour="squad-picker">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Sport" options={options} value={sport} onChange={(e) => setSport(e.target.value)} />
          <Input label="Trial date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </Card>

      {sport && date ? <CoachSquad key={`${sport}:${date}`} sport={sport} date={date} onCreated={squads.reload} /> : null}

      {saved.length > 0 && (
        <Card title="All squads" description="Newest date first" padding={false}>
          <ul className="divide-y divide-slate-100">
            {saved.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
                <div>
                  <p className="text-sm font-medium text-slate-900">{s.sport}</p>
                  <p className="text-xs text-slate-500">{formatDayLabel(s.date)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <SquadStatusBadges squad={s} />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSport(s.sport);
                      setDate(s.date);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Open
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
