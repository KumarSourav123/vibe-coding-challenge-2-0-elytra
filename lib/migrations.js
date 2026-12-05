/**
 * Small data upgrades run once per process, right after connecting. Each one
 * only touches records still in the old shape, so repeating it is harmless.
 */

/** Players saved with one `sport` get `sports: [sport]`. The old field is kept. */
export function migratePlayerSports(connection) {
  return connection.db
    .collection("players")
    .updateMany({ sports: { $exists: false }, sport: { $type: "string" } }, [{ $set: { sports: ["$sport"] } }]);
}
