import Badge from "@/frontend/components/ui/Badge";

/** DRAFT / LOCKED, plus SHORT when there are fewer than 5 players. */
export default function SquadStatusBadges({ squad }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={squad.status === "LOCKED" ? "success" : "info"} dot>
        {squad.status}
      </Badge>
      {squad.isShort && <Badge tone="warning">SHORT</Badge>}
    </span>
  );
}
