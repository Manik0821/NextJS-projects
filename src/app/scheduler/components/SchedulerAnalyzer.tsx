"use client";

import { useEffect, useMemo, useState } from "react";

import { Task } from "@/lib/scheduler/types/task";
import {
  generateDailySummary,
  detectConflicts,
  findFreeTimeSlots,
  DailySummary,
  ConflictInfo,
} from "@/lib/scheduler/utils/conflicts";
import { formatDate } from "@/lib/scheduler/utils/date";
import styles from "./SchedulerAnalyzer.module.css";

const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday",
];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatAnalyzerDate(date: Date): string {
  return `${WEEKDAYS_LONG[date.getDay()]}, ${MONTHS_LONG[date.getMonth()]} ${date.getDate()}`;
}

interface SchedulerAnalyzerProps {
  date: Date;
  tasks: Task[];
}

interface MissingMeeting {
  title: string;
  start: string;
  end: string;
  reason: string;
}

export default function SchedulerAnalyzer({
  date,
  tasks,
}: SchedulerAnalyzerProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<DailySummary | null>(null);
  const [secretaryNote, setSecretaryNote] = useState<string>("");
  const [missingMeetings, setMissingMeetings] = useState<MissingMeeting[]>([]);

  const dateKey = formatDate(date);

  const dayTasks = useMemo(() => {
    return tasks.filter(
      (task) => task.dateKey === dateKey || task.date === dateKey
    );
  }, [tasks, dateKey]);

  const summary = useMemo(() => {
    if (dayTasks.length === 0) {
      return null;
    }
    return generateDailySummary(dayTasks, dateKey);
  }, [dayTasks, dateKey]);

  const conflicts = useMemo(() => {
    if (dayTasks.length === 0) return [];
    return detectConflicts(dayTasks);
  }, [dayTasks]);

  const freeSlots = useMemo(() => {
    if (dayTasks.length === 0) return [];
    return findFreeTimeSlots(dayTasks);
  }, [dayTasks]);

  useEffect(() => {
    if (dayTasks.length > 0) {
      loadOrGenerateAnalysis();
    }
  }, [dayTasks, dateKey]);

  async function loadOrGenerateAnalysis() {
    setLoading(true);
    setError(null);

    try {
      // Try to load existing analysis from DB
      const res = await fetch(
        `/api/daily-analysis?dateKey=${encodeURIComponent(dateKey)}`,
        { cache: "no-store" }
      );

      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.summary) {
          setAnalysis(json.data.summary);
          setSecretaryNote(json.data.secretaryNote || generateSecretaryNote(summary!, conflicts, missingMeetings));
          setMissingMeetings(
            json.data.missingMeetings || generateMissingMeetings(dayTasks, freeSlots)
          );
          setLoading(false);
          return;
        }
      }

      // Generate fresh analysis
      const missing = generateMissingMeetings(dayTasks, freeSlots);
      const note = generateSecretaryNote(summary!, conflicts, missing);

      const analysisData = {
        dateKey,
        summary: summary!,
        secretaryNote: note,
        missingMeetings: missing,
        status: "completed" as const,
      };

      // Save to DB
      const saveRes = await fetch("/api/daily-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(analysisData),
      });

      if (saveRes.ok) {
        setAnalysis(summary!);
        setSecretaryNote(note);
        setMissingMeetings(missing);
      } else {
        setAnalysis(summary!);
        setSecretaryNote(note);
        setMissingMeetings(missing);
        setError("Analysis generated but could not be saved to database.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analysis.");
      // Fall back to in-memory analysis
      if (summary) {
        setAnalysis(summary);
        setSecretaryNote(generateSecretaryNote(summary, conflicts, missingMeetings));
        setMissingMeetings(generateMissingMeetings(dayTasks, freeSlots));
      }
    } finally {
      setLoading(false);
    }
  }

  function generateSecretaryNote(
    sum: DailySummary,
    conflicts: ConflictInfo[],
    missing: MissingMeeting[]
  ): string {
    const lines: string[] = [];

    if (sum.totalTasks === 0) {
      lines.push("Good news — your day is completely clear! No meetings or tasks scheduled.");
      return lines.join("\n");
    }

    lines.push(`Hello! Here's your personal secretary summary for ${formatAnalyzerDate(date)}.`);

    lines.push(
      `You have ${sum.totalTasks} task${sum.totalTasks !== 1 ? "s" : ""} scheduled today, totaling ${sum.totalDurationFormatted} of focused time. Your workload score is ${sum.workloadScore}%.`
    );

    if (sum.earliestTask && sum.latestTask) {
      lines.push(`Your day runs from ${sum.earliestTask} to ${sum.latestTask}.`);
    }

    if (conflicts.length > 0) {
      lines.push(
        `⚠️ Heads up: I detected ${conflicts.length} conflict${conflicts.length !== 1 ? "s" : ""} in your schedule.`
      );
      for (const c of conflicts) {
        const icon =
          c.severity === "overlap"
            ? "🔴"
            : c.severity === "back-to-back"
              ? "🟡"
              : "🟠";
        lines.push(
          `${icon} "${c.taskTitle}" ${c.severity.replace("-", " ")} "${c.conflictingTaskTitle}" at ${c.conflictStart}–${c.conflictEnd}.`
        );
      }
    } else {
      lines.push("✅ No scheduling conflicts detected — your day looks clean!");
    }

    if (missing.length > 0) {
      lines.push(
        `📌 I also noticed ${missing.length} potential missing meeting${missing.length !== 1 ? "s" : ""} you may want to schedule:`
      );
      for (const m of missing) {
        lines.push(`• ${m.title} — ${m.reason} (${m.start}–${m.end})`);
      }
    }

    if (sum.freeTimeSlots.length > 0) {
      lines.push(
        `🆓 You have ${sum.freeTimeSlots.length} free time slot${sum.freeTimeSlots.length !== 1 ? "s" : ""} available today.`
      );
      for (const slot of sum.freeTimeSlots.slice(0, 3)) {
        lines.push(
          `  • ${slot.start}–${slot.end} (${slot.durationMinutes < 60 ? slot.durationMinutes + "min" : Math.floor(slot.durationMinutes / 60) + "h"})`
        );
      }
    }

    const pending = sum.tasksByStatus.pending;
    if (pending > 0) {
      lines.push(`📋 Don't forget: you have ${pending} pending task${pending !== 1 ? "s" : ""} to complete today.`);
    }

    lines.push("Have a productive day!");

    return lines.join("\n");
  }

  function generateMissingMeetings(
    dayTasks: Task[],
    slots: typeof freeSlots
  ): MissingMeeting[] {
    const missing: MissingMeeting[] = [];

    // Look for large free slots (> 2 hours) where a meeting could fit
    const bigSlots = slots.filter((s) => s.durationMinutes >= 120);

    for (const slot of bigSlots.slice(0, 3)) {
      missing.push({
        title: "Team Sync / Catch-up",
        start: slot.start,
        end: slot.end,
        reason: `Large free window of ${slot.durationMinutes} minutes — good for a team sync or 1:1`,
      });
    }

    // Check for tasks with no description (potential missing details)
    const vagueTasks = dayTasks.filter((t) => !t.description || t.description.trim() === "");
    for (const t of vagueTasks.slice(0, 2)) {
      missing.push({
        title: t.title,
        start: t.startTime,
        end: t.endTime,
        reason: "Meeting has no description — consider adding an agenda",
      });
    }

    return missing;
  }

  if (error && !analysis) {
    return (
      <div className={styles.errorState}>
        <div className={styles.errorIcon}>⚠️</div>
        <p className={styles.errorText}>Analysis Unavailable</p>
        <p className={styles.errorSubtext}>{error}</p>
        <button
          type="button"
          className={styles.retryButton}
          onClick={() => loadOrGenerateAnalysis()}
        >
          Retry
        </button>
      </div>
    );
  }

  if (loading && !analysis) {
    return (
      <div className={styles.loadingState}>
        <div className={styles.spinner}></div>
        <p className={styles.loadingText}>Analyzing your day...</p>
      </div>
    );
  }

  if (!analysis || dayTasks.length === 0) {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyIcon}>📅</div>
        <p className={styles.emptyText}>No tasks scheduled for this day</p>
        <p className={styles.emptySubtext}>Enjoy your free time!</p>
      </div>
    );
  }

  return (
    <div className={styles.analyzerPanel}>
      <div className={styles.analyzerHeader}>
        <div className={styles.analyzerHeaderLeft}>
          <h3 className={styles.analyzerTitle}>
            <svg
              className={styles.analyzerIconLarge}
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            Day Analysis
          </h3>
        </div>
        <div className={styles.analyzerHeaderRight}>
          <button
            onClick={() => window.close()}
            className={styles.closeButton}
            aria-label="Close analysis"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
        <span className={styles.analyzerDate}>
          {formatAnalyzerDate(date)}
        </span>
      </div>

      <div className={styles.analyzerSecretary}>
        <div className={styles.secretaryAvatar}>👔</div>
        <p className={styles.secretaryNote}>{secretaryNote}</p>
      </div>

      <div className={styles.analyzerStats}>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analysis.totalTasks}</span>
          <span className={styles.statLabel}>Total Tasks</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analysis.totalDurationFormatted}</span>
          <span className={styles.statLabel}>Total Time</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analysis.workloadScore}%</span>
          <span className={styles.statLabel}>Workload</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{analysis.freeTimeSlots.length}</span>
          <span className={styles.statLabel}>Free Slots</span>
        </div>
      </div>

      {analysis.hasConflicts && (
        <div className={styles.conflictsSection}>
          <h4 className={styles.conflictTitle}>
            <span className={styles.sectionIcon}>⚠️</span>
            Conflicts Detected ({analysis.conflicts.length})
          </h4>
          <div className={styles.conflictsList}>
            {analysis.conflicts.map((conflict, index) => (
              <div
                key={index}
                className={`${styles.conflictItem} ${styles[conflict.severity]}`}
              >
                <div className={styles.conflictIcon}>
                  {conflict.severity === "overlap" && "🔴"}
                  {conflict.severity === "back-to-back" && "🟡"}
                  {conflict.severity === "gap-too-small" && "🟠"}
                </div>
                <div className={styles.conflictDetails}>
                  <div className={styles.conflictMain}>
                    <strong>"{conflict.taskTitle}"</strong>
                    <span className={styles.conflictType}>
                      {conflict.severity === "overlap" && "overlaps"}
                      {conflict.severity === "back-to-back" && "is back-to-back with"}
                      {conflict.severity === "gap-too-small" && "has small gap with"}
                    </span>
                    <strong>"{conflict.conflictingTaskTitle}"</strong>
                  </div>
                  <div className={styles.conflictTime}>
                    {conflict.conflictStart} - {conflict.conflictEnd}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!analysis.hasConflicts && analysis.totalTasks > 0 && (
        <div className={styles.noConflicts}>
          <div className={styles.noConflictsContent}>
            <span className={styles.successIcon}>✅</span>
            <span>No conflicts detected</span>
          </div>
        </div>
      )}

      {missingMeetings.length > 0 && (
        <div className={styles.missingMeetings}>
          <h4 className={styles.missingTitle}>
            <span className={styles.sectionIcon}>📌</span>
            Potential Missing Meetings ({missingMeetings.length})
          </h4>
          <div className={styles.missingList}>
            {missingMeetings.map((meeting, index) => (
              <div key={index} className={styles.missingItem}>
                <div className={styles.missingIcon}>📌</div>
                <div className={styles.missingDetails}>
                  <div className={styles.missingMain}>
                    <strong>"{meeting.title}"</strong>
                  </div>
                  <div className={styles.missingTime}>
                    {meeting.reason} ({meeting.start}–{meeting.end})
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {analysis.freeTimeSlots.length > 0 && (
        <div className={styles.analyzerSection}>
          <h4 className={styles.sectionTitle}>
            <span className={styles.sectionIcon}>🆓</span>
            Free Time Slots
          </h4>
          <div className={styles.freeSlots}>
            {analysis.freeTimeSlots.map((slot, index) => (
              <div key={index} className={styles.freeSlot}>
                <span className={styles.slotTime}>
                  {slot.start} - {slot.end}
                </span>
                <span className={styles.slotDuration}>
                  {slot.durationMinutes < 60
                    ? `${slot.durationMinutes}min`
                    : `${Math.floor(slot.durationMinutes / 60)}h ${slot.durationMinutes % 60}min`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
