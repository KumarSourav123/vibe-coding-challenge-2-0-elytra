import mongoose from "mongoose";
import { MAX_SPORTS_PER_PLAYER } from "@/backend/utils/constants";
import { normalizeSports } from "@/backend/utils/sport";
import { toJSONTransform } from "@/backend/utils/schemaHelpers";

/** Player profile created by a Coach (core rule #1: name, age, sport). */
const playerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [100, "Name must be at most 100 characters"],
    },
    age: {
      type: Number,
      required: [true, "Age is required"],
      min: [5, "Age must be at least 5"],
      max: [60, "Age must be at most 60"],
      validate: { validator: Number.isInteger, message: "Age must be a whole number" },
    },
    sports: {
      type: [String],
      set: normalizeSports,
      validate: [
        {
          validator: (list) => list.length >= 1 && list.length <= MAX_SPORTS_PER_PLAYER,
          message: `Choose 1 to ${MAX_SPORTS_PER_PLAYER} sports`,
        },
        { validator: (list) => list.every((s) => s.length <= 50), message: "Sport must be at most 50 characters" },
      ],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { transform: toJSONTransform } }
);

playerSchema.index({ sports: 1, isActive: 1 });

const Player = mongoose.models.Player || mongoose.model("Player", playerSchema);

export default Player;
