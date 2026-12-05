"use client";

import { useState } from "react";
import Alert from "@/frontend/components/ui/Alert";
import Avatar from "@/frontend/components/ui/Avatar";
import Badge from "@/frontend/components/ui/Badge";
import Button from "@/frontend/components/ui/Button";
import Card from "@/frontend/components/ui/Card";
import EmptyState from "@/frontend/components/ui/EmptyState";
import ErrorState from "@/frontend/components/ui/ErrorState";
import Select from "@/frontend/components/ui/Select";
import { LoadingBlock } from "@/frontend/components/ui/Spinner";
import { useApiQuery } from "@/frontend/hooks/useApiQuery";
import { formatDayLabel } from "@/frontend/utils/date";
import { generateSquad, getCandidates, getSquad, lockSquad, swapMember } from "../api/squadsApi";
import { formatAverage } from "../utils/squadText";
import SquadStatusBadges from "./SquadStatusBadges";

/** The server's messages, one line each (e.g. every member who blocks a lock). */
function errorText(result) {
  const lines = result.errors?.map((e) => e.message).filter(Boolean) ?? [];
  return lines.length ? lines.join(". ") : result.message;
}

/** One ranked member, with the swap / remove controls while the squad is a draft. */
function MemberRow({ member, draft, candidates, busy, onChange }) {
  const [open, setOpen] = useState(false);
  const [replacement, setReplacement] = useState("");

  async function swap() {
    if (await onChange({ removePlayerId: member.playerId, addPlayerId: replacement })) setOpen(false);
  }

  return (
    <li className="px-5 py-3.5 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-6 text-sm font-semibold text-slate-400 tabular-nums">{member.rank}</span>
        <Avatar name={member.name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-900">{member.name}</p>
          {!member.isReady && <Badge tone="danger">No longer Ready</Badge>}
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold text-slate-900 tabular-nums">{formatAverage(member.average)}</p>
          <p className="text-xs text-slate-500">average</p>
        </div>
        {draft && (
          <div className="flex w-full justify-end gap-2 sm:w-auto">
            <Button variant="secondary" icon="refresh" onClick={() => setOpen((v) => !v)} disabled={busy}>
              Swap
            </Button>
            {!member.isReady && (
              <Button variant="secondary" onClick={() => onChange({ removePlayerId: member.playerId })} disabled={busy}>
                Remove
              </Button>
            )}
          </div>
        )}
      </div>

      {draft && open && (
        <div className="mt-3 rounded-lg bg-slate-50 p-3">
          {candidates === null ? (
            <p className="text-sm text-slate-500">Loading replacements...</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-slate-500">No other Ready player is free on this date.</p>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <Select
                label={`Replace ${member.name} with`}
                className="flex-1"
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                disabled={busy}
                options={[
                  { value: "", label: "Choose a player" },
                  ...candidates.map((c) => ({ value: c.playerId, label: `${c.name} (average ${formatAverage(c.average)})` })),
                ]}
              />
              <Button onClick={swap} disabled={busy || !replacement}>
                Confirm swap
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** Lock with a confirmation step, because it can't be undone. */
function LockPanel({ squad, busy, onLock }) {
  const [confirming, setConfirming] = useState(false);
  const notReady = squad.members.filter((m) => !m.isReady).length;
  let blocker = null;
  if (squad.members.length === 0) blocker = "An empty squad can't be locked.";
  else if (notReady) blocker = "Swap out players who are no longer Ready first.";

  return (
    <Card data-tour="squad-lock" title="Lock squad" description="Freezes the players and their averages for good.">
      {confirming ? (
        <div className="space-y-4">
          <Alert tone="warning" title="This can't be undone">
            A locked squad can never be changed, regenerated or deleted.
          </Alert>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              icon="lock"
              disabled={busy}
              onClick={async () => {
                await onLock();
                setConfirming(false);
              }}
            >
              {busy ? "Locking..." : "Yes, lock squad"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">{blocker ?? "Ready to lock."}</p>
          <Button variant="secondary" icon="lock" onClick={() => setConfirming(true)} disabled={busy || Boolean(blocker)}>
            Lock squad
          </Button>
        </div>
      )}
    </Card>
  );
}

/**
 * The coach's squad for one sport and date: generate it, swap players while
 * it's a draft, then lock it. Render with a `key` of sport + date.
 */
export default function CoachSquad({ sport, date, onCreated }) {
  const { result, reload, setResult } = useApiQuery(`squad:${sport}:${date}`, () => getSquad({ sport, date }));
  const squad = result?.ok ? result.data.squad : null;
  const draft = squad?.status === "DRAFT";
  const membersKey = squad ? `${squad.id}:${squad.members.map((m) => m.playerId).join()}` : "none";
  const candidatesQuery = useApiQuery(`candidates:${membersKey}:${draft}`, () =>
    draft ? getCandidates(squad.id) : Promise.resolve(null)
  );
  const candidates = candidatesQuery.loading ? null : (candidatesQuery.result?.data?.candidates ?? []);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [skipped, setSkipped] = useState([]);

  /** Run a change; show the new squad, or the error and reload what's really stored. */
  async function run(request) {
    setBusy(true);
    setError(null);
    const response = await request();
    setBusy(false);
    if (response.ok) {
      setResult(response);
      return true;
    }
    setError(errorText(response));
    reload();
    return false;
  }

  async function generate() {
    const done = await run(async () => {
      const response = await generateSquad({ sport, date });
      if (response.ok) setSkipped(response.data.skipped);
      return response;
    });
    if (done) onCreated?.();
  }

  async function lock() {
    if (await run(() => lockSquad(squad.id))) onCreated?.();
  }

  if (!result) return <LoadingBlock label="Loading squad" />;
  if (!result.ok && result.code !== "NOT_FOUND") {
    return <ErrorState result={result} onRetry={reload} title="Could not load the squad" />;
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger">{error}</Alert>}

      {skipped.length > 0 && (
        <Alert tone="info" title="Some players were skipped">
          <ul className="list-disc pl-5">
            {skipped.map((s) => (
              <li key={s.playerId}>
                {s.name}: {s.reason}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      {!squad ? (
        <Card padding={false}>
          <EmptyState
            icon="shield"
            title={`No ${sport} squad for ${formatDayLabel(date)}`}
            description="Generating picks the top 5 Ready players by average score in this sport."
          />
          <div className="flex justify-center pb-8">
            <Button icon="sparkle" onClick={generate} disabled={busy}>
              {busy ? "Generating..." : "Generate squad"}
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {squad.isShort && (
            <Alert tone="warning" title="Squad is short">
              Only {squad.members.length} of 5 places are filled.
            </Alert>
          )}
          <Card
            data-tour="squad-list"
            title={`${squad.sport} · ${formatDayLabel(squad.date)}`}
            description={draft ? "Averages are live until the squad is locked." : "Locked. Averages are as they were at lock."}
            padding={false}
          >
            <div className="px-5 pb-3 sm:px-6">
              <SquadStatusBadges squad={squad} />
            </div>
            {squad.members.length === 0 ? (
              <EmptyState icon="users" title="No Ready players" description={`Nobody is Ready in ${squad.sport} and free on this date.`} />
            ) : (
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {squad.members.map((member) => (
                  <MemberRow key={member.playerId} member={member} draft={draft} candidates={candidates} busy={busy} onChange={(change) => run(() => swapMember(squad.id, change))} />
                ))}
              </ul>
            )}
          </Card>
          {draft && <LockPanel squad={squad} busy={busy} onLock={lock} />}
        </>
      )}
    </div>
  );
}
