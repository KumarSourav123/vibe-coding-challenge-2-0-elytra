import PageHeader from "@/frontend/components/layout/PageHeader";
import CoachSquadBoard from "@/frontend/features/squads/components/CoachSquadBoard";

export const metadata = { title: "Squads" };

export default function CoachSquadPage() {
  return (
    <>
      <PageHeader
        title="Trial squads"
        description="Up to 5 Ready players for one sport and date, ranked by average score. A player can be in only one squad per date."
      />
      <CoachSquadBoard />
    </>
  );
}
