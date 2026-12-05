import PageHeader from "@/frontend/components/layout/PageHeader";
import ScoutSquads from "@/frontend/features/squads/components/ScoutSquads";

export const metadata = { title: "Squads" };

export default function ScoutSquadsPage() {
  return (
    <>
      <PageHeader title="Trial squads" description="Each squad's players and their average score in that sport." />
      <ScoutSquads />
    </>
  );
}
