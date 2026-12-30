import { Task } from "@/lib/scheduler/types/task";
import { getStartMinutes, getEndMinutes } from "./time";

export interface ConflictInfo {
  taskId: string;
  taskTitle: string;
  conflictingTaskId: string;
  conflictingTaskTitle: string;
  conflictStart: string;
  conflictEnd: string;
  severity: "overlap" | "back-to-back" | "gap-too-small";
}

export interface DailySummary {
  date: string;
  totalTasks: number;
  totalDurationMinutes: number;
  totalDurationFormatted: string;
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
  conflicts: ConflictInfo[];
  hasConflicts: boolean;
  earliestTask: string | null;
  latestTask: string | null;
  freeTimeSlots: Array<{
    start: string;
    end: string;
    durationMinutes: number;
  }>;
  workloadScore: number; // 0-100, higher = more packed
}

function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

/**
 * Detects conflicts between tasks on the same day
 */
export function detectConflicts(tasks: Task[]): ConflictInfo[] {
  const conflicts: ConflictInfo[] = [];
  const sorted = [...tasks].sort((a, b) => 
    getStartMinutes(a) - getStartMinutes(b)
  );

  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const taskA = sorted[i];
      const taskB = sorted[j];

      const startA = getStartMinutes(taskA);
      const endA = getEndMinutes(taskA);
      const startB = getStartMinutes(taskB);
      const endB = getEndMinutes(taskB);

      // Check for overlap
      if (startA < endB && endA > startB) {
        const conflictStart = minutesToTime(Math.max(startA, startB));
        const conflictEnd = minutesToTime(Math.min(endA, endB));
        
        conflicts.push({
          taskId: taskA.id ?? taskA._id ?? "",
          taskTitle: taskA.title,
          conflictingTaskId: taskB.id ?? taskB._id ?? "",
          conflictingTaskTitle: taskB.title,
          conflictStart,
          conflictEnd,
          severity: "overlap",
        });
      }
      // Check for back-to-back (no gap)
      else if (endA === startB) {
        conflicts.push({
          taskId: taskA.id ?? taskA._id ?? "",
          taskTitle: taskA.title,
          conflictingTaskId: taskB.id ?? taskB._id ?? "",
          conflictingTaskTitle: taskB.title,
          conflictStart: minutesToTime(endA),
          conflictEnd: minutesToTime(startB),
          severity: "back-to-back",
        });
      }
      // Check for gap too small (< 15 minutes)
      else if (startB - endA < 15) {
        conflicts.push({
          taskId: taskA.id ?? taskA._id ?? "",
          taskTitle: taskA.title,
          conflictingTaskId: taskB.id ?? taskB._id ?? "",
          conflictingTaskTitle: taskB.title,
          conflictStart: minutesToTime(endA),
          conflictEnd: minutesToTime(startB),
          severity: "gap-too-small",
        });
      }
    }
  }

  return conflicts;
}

/**
 * Finds free time slots in a day (gaps >= 30 minutes)
 */
export function findFreeTimeSlots(tasks: Task[], dayStart = "06:00", dayEnd = "22:00"): Array<{
  start: string;
  end: string;
  durationMinutes: number;
}> {
  const sorted = [...tasks].sort((a, b) => 
    getStartMinutes(a) - getStartMinutes(b)
  );

  const slots: Array<{ start: string; end: string; durationMinutes: number }> = [];
  const dayStartMin = timeToMinutes(dayStart);
  const dayEndMin = timeToMinutes(dayEnd);

  let currentTime = dayStartMin;

  for (const task of sorted) {
    const taskStart = getStartMinutes(task);
    const taskEnd = getEndMinutes(task);

    if (taskStart > currentTime) {
      const gap = taskStart - currentTime;
      if (gap >= 30) {
        slots.push({
          start: minutesToTime(currentTime),
          end: minutesToTime(taskStart),
          durationMinutes: gap,
        });
      }
    }
    currentTime = Math.max(currentTime, taskEnd);
  }

  // Check for free time after last task
  if (dayEndMin > currentTime) {
    const gap = dayEndMin - currentTime;
    if (gap >= 30) {
      slots.push({
        start: minutesToTime(currentTime),
        end: minutesToTime(dayEndMin),
        durationMinutes: gap,
      });
    }
  }

  return slots;
}

/**
 * Generates a comprehensive daily summary with conflict detection
 */
export function generateDailySummary(
  tasks: Task[],
  date: string,
  options: {
    dayStart?: string;
    dayEnd?: string;
  } = {}
): DailySummary {
  const { dayStart = "06:00", dayEnd = "22:00" } = options;

  const conflicts = detectConflicts(tasks);
  const freeTimeSlots = findFreeTimeSlots(tasks, dayStart, dayEnd);

  const totalDurationMinutes = tasks.reduce(
    (sum, task) => sum + (getEndMinutes(task) - getStartMinutes(task)),
    0
  );

  const tasksByPriority = {
    high: tasks.filter((t) => t.priority === "high").length,
    medium: tasks.filter((t) => t.priority === "medium").length,
    low: tasks.filter((t) => t.priority === "low").length,
  };

  const tasksByStatus = {
    pending: tasks.filter((t) => t.status === "pending").length,
    in_progress: tasks.filter((t) => t.status === "in_progress").length,
    completed: tasks.filter((t) => t.status === "completed").length,
  };

  const sorted = [...tasks].sort((a, b) => 
    getStartMinutes(a) - getStartMinutes(b)
  );

  const earliestTask = sorted.length > 0 ? sorted[0].startTime : null;
  const latestTask = sorted.length > 0 ? sorted[sorted.length - 1].endTime : null;

  // Calculate workload score (0-100)
  // Based on: total hours / available hours * 100, capped at 100
  const availableMinutes = timeToMinutes(dayEnd) - timeToMinutes(dayStart);
  const workloadScore = Math.min(
    Math.round((totalDurationMinutes / availableMinutes) * 100),
    100
  );

  return {
    date,
    totalTasks: tasks.length,
    totalDurationMinutes,
    totalDurationFormatted: formatDuration(totalDurationMinutes),
    tasksByPriority,
    tasksByStatus,
    conflicts,
    hasConflicts: conflicts.length > 0,
    earliestTask,
    latestTask,
    freeTimeSlots,
    workloadScore,
  };
}

/**
 * Gets a human-readable summary string for display
 */
export function getDailySummaryText(summary: DailySummary): string {
  const lines: string[] = [];
  
  lines.push(`📅 Daily Summary for ${summary.date}`);
  lines.push(`━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  lines.push(`📋 Total Tasks: ${summary.totalTasks}`);
  lines.push(`⏱️  Total Time: ${summary.totalDurationFormatted}`);
  lines.push(`📊 Workload: ${summary.workloadScore}%`);
  lines.push(``);
  
  lines.push(`🎯 By Priority:`);
  lines.push(`   High: ${summary.tasksByPriority.high} | Medium: ${summary.tasksByPriority.medium} | Low: ${summary.tasksByPriority.low}`);
  
  lines.push(`📈 By Status:`);
  lines.push(`   Pending: ${summary.tasksByStatus.pending} | In Progress: ${summary.tasksByStatus.in_progress} | Completed: ${summary.tasksByStatus.completed}`);
  
  if (summary.earliestTask && summary.latestTask) {
    lines.push(`🕐 Schedule: ${summary.earliestTask} - ${summary.latestTask}`);
  }
  
  if (summary.hasConflicts) {
    lines.push(`⚠️  CONFLICTS DETECTED: ${summary.conflicts.length}`);
    for (const conflict of summary.conflicts) {
      const icon = conflict.severity === "overlap" ? "🔴" : conflict.severity === "back-to-back" ? "🟡" : "🟠";
      lines.push(`   ${icon} "${conflict.taskTitle}" ${conflict.severity} "${conflict.conflictingTaskTitle}" (${conflict.conflictStart}-${conflict.conflictEnd})`);
    }
  } else {
    lines.push(`✅ No conflicts detected`);
  }
  
  if (summary.freeTimeSlots.length > 0) {
    lines.push(`🆓 Free Slots:`);
    for (const slot of summary.freeTimeSlots) {
      lines.push(`   ${slot.start} - ${slot.end} (${formatDuration(slot.durationMinutes)})`);
    }
  }
  
  return lines.join("\n");
}