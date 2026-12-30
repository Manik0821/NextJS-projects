import mongoose, { Schema, Model, Document, Types } from "mongoose";

export type AnalysisStatus = "pending" | "completed" | "failed";

export interface IDailyAnalysis extends Document {
  _id: Types.ObjectId;

  dateKey: string;

  summary: {
    totalTasks: number;
    totalDurationMinutes: number;
    totalDurationFormatted: string;
    workloadScore: number;
    tasksByPriority: {
      high: number;
      medium: number;
      low: number;
    };
    tasksByStatus: {
      pending: number;
      in_progress: number;
      completed: number;
    };
    conflicts: Array<{
      taskId: string;
      taskTitle: string;
      conflictingTaskId: string;
      conflictingTaskTitle: string;
      conflictStart: string;
      conflictEnd: string;
      severity: "overlap" | "back-to-back" | "gap-too-small";
    }>;
    hasConflicts: boolean;
    earliestTask: string | null;
    latestTask: string | null;
    freeTimeSlots: Array<{
      start: string;
      end: string;
      durationMinutes: number;
    }>;
  };

  secretaryNote: string;

  missingMeetings: Array<{
    title: string;
    start: string;
    end: string;
    reason: string;
  }>;

  status: AnalysisStatus;

  createdAt: Date;
  updatedAt: Date;
}

const DailyAnalysisSchema = new Schema<IDailyAnalysis>(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    summary: {
      totalTasks: { type: Number, default: 0 },
      totalDurationMinutes: { type: Number, default: 0 },
      totalDurationFormatted: { type: String, default: "0m" },
      workloadScore: { type: Number, default: 0 },
      tasksByPriority: {
        high: { type: Number, default: 0 },
        medium: { type: Number, default: 0 },
        low: { type: Number, default: 0 },
      },
      tasksByStatus: {
        pending: { type: Number, default: 0 },
        in_progress: { type: Number, default: 0 },
        completed: { type: Number, default: 0 },
      },
      conflicts: [
        {
          taskId: { type: String, required: true },
          taskTitle: { type: String, required: true },
          conflictingTaskId: { type: String, required: true },
          conflictingTaskTitle: { type: String, required: true },
          conflictStart: { type: String, required: true },
          conflictEnd: { type: String, required: true },
          severity: {
            type: String,
            enum: ["overlap", "back-to-back", "gap-too-small"],
            required: true,
          },
        },
      ],
      hasConflicts: { type: Boolean, default: false },
      earliestTask: { type: String, default: null },
      latestTask: { type: String, default: null },
      freeTimeSlots: [
        {
          start: { type: String, required: true },
          end: { type: String, required: true },
          durationMinutes: { type: Number, required: true },
        },
      ],
    },

    secretaryNote: {
      type: String,
      default: "",
    },

    missingMeetings: [
      {
        title: { type: String, required: true },
        start: { type: String, required: true },
        end: { type: String, required: true },
        reason: { type: String, required: true },
      },
    ],

    status: {
      type: String,
      enum: ["pending", "completed", "failed"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

const DailyAnalysis: Model<IDailyAnalysis> =
  mongoose.models.DailyAnalysis ||
  mongoose.model<IDailyAnalysis>("DailyAnalysis", DailyAnalysisSchema);

export default DailyAnalysis;
