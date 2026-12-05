import mongoose from "mongoose";
import { MAX_SQUAD_SIZE, SQUAD_STATUS } from "@/backend/utils/constants";
import { normalizeSport } from "@/backend/utils/sport";
import { toJSONTransform } from "@/backend/utils/schemaHelpers";

/**
 * Trial squad for one sport and one date (docs/SQUAD_DECISIONS.md).
 * `average` and `rank` are only stored when the squad is locked (a snapshot);
 * while it is a draft they are worked out live.
 */
const memberSchema = new mongoose.Schema(
  {
    player: { type: mongoose.Schema.Types.ObjectId, ref: "Player", required: [true, "Player is required"] },
    average: { type: Number, default: null },
    rank: { type: Number, default: null },
  },
  { _id: false }
);

const squadSchema = new mongoose.Schema(
  {
    sport: {
      type: String,
      required: [true, "Sport is required"],
      trim: true,
      set: normalizeSport,
      maxlength: [50, "Sport must be at most 50 characters"],
    },
    // The trial date as "YYYY-MM-DD" text, so it can never shift with time zones.
    date: { type: String, required: [true, "Date is required"], match: [/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"] },
    status: {
      type: String,
      enum: { values: Object.values(SQUAD_STATUS), message: "Status must be DRAFT or LOCKED" },
      default: SQUAD_STATUS.DRAFT,
    },
    members: {
      type: [memberSchema],
      default: [],
      validate: { validator: (list) => list.length <= MAX_SQUAD_SIZE, message: `A squad has at most ${MAX_SQUAD_SIZE} players` },
    },
    isShort: { type: Boolean, default: true },
    lockedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, toJSON: { transform: toJSONTransform } }
);

// One squad per sport and date.
squadSchema.index({ sport: 1, date: 1 }, { unique: true });
// One squad per player per date, across sports. Empty squads are left out so they can't collide.
squadSchema.index(
  { date: 1, "members.player": 1 },
  { unique: true, partialFilterExpression: { "members.player": { $exists: true } } }
);

const Squad = mongoose.models.Squad || mongoose.model("Squad", squadSchema);

export default Squad;
