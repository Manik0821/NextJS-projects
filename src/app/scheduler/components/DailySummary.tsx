"use client";

import { useMemo } from "react";
import { Task } from "@/lib/scheduler/types/task";
import { generateDailySummary, getDailySummaryText } from "@/lib/scheduler/utils/conflicts";
import { formatDate } from "@/lib/scheduler/utils/date";
import styles from "./DailySummary.module.css";

const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday",
];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDailySummaryDate(date: Date): string {
  return `${WEEKDAYS_LONG[date.getDay()]}, ${MONTHS_LONG[date.getMonth()]} ${date.getDate()}`;
}

interface DailySummaryProps {
  date: Date;
  tasks: Task[];
  dayStart?: string;
  dayEnd?: string;
}

export default function DailySummary({
  date,
  tasks,
  dayStart = "06:00",
  dayEnd = "22:00",
}: DailySummaryProps) {
  const dateKey = formatDate(date);
  const dayTasks = useMemo(() => 
    tasks.filter((task) => task.dateKey === dateKey || task.date === dateKey),
    [tasks, dateKey]
  );

  const summary = useMemo(() => 
    generateDailySummary(dayTasks, dateKey, { dayStart, dayEnd }),
    [dayTasks, dateKey, dayStart, dayEnd]
  );

  if (dayTasks.length === 0) {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyIcon}>📅</div>
        <p className={styles.emptyText}>No tasks scheduled for this day</p>
        <p className={styles.emptySubtext}>Enjoy your free time!</p>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h3 className={styles.title}>Daily Summary</h3>
        <span className={styles.date}>{formatDailySummaryDate(date)}</span>
      </div>

      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{summary.totalTasks}</span>
          <span className={styles.statLabel}>Total Tasks</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{summary.totalDurationFormatted}</span>
          <span className={styles.statLabel}>Total Time</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{summary.workloadScore}%</span>
          <span className={styles.statLabel}>Workload</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statValue}>{summary.freeTimeSlots.length}</span>
          <span className={styles.statLabel}>Free Slots</span>
        </div>
      </div>

      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>By Priority</h4>
        <div className={styles.priorityBars}>
          <div className={styles.priorityBar}>
            <div className={styles.priorityLabel}>
              <span className={`${styles.priorityDot} ${styles.high}`}></span>
              High
            </div>
            <div className={styles.barContainer}>
              <div 
                className={`${styles.bar} ${styles.high}`}
                style={{ width: `${summary.totalTasks > 0 ? (summary.tasksByPriority.high / summary.totalTasks) * 100 : 0}%` }}
              ></div>
            </div>
            <span className={styles.priorityCount}>{summary.tasksByPriority.high}</span>
          </div>
          <div className={styles.priorityBar}>
            <div className={styles.priorityLabel}>
              <span className={`${styles.priorityDot} ${styles.medium}`}></span>
              Medium
            </div>
            <div className={styles.barContainer}>
              <div 
                className={`${styles.bar} ${styles.medium}`}
                style={{ width: `${summary.totalTasks > 0 ? (summary.tasksByPriority.medium / summary.totalTasks) * 100 : 0}%` }}
              ></div>
            </div>
            <span className={styles.priorityCount}>{summary.tasksByPriority.medium}</span>
          </div>
          <div className={styles.priorityBar}>
            <div className={styles.priorityLabel}>
              <span className={`${styles.priorityDot} ${styles.low}`}></span>
              Low
            </div>
            <div className={styles.barContainer}>
              <div 
                className={`${styles.bar} ${styles.low}`}
                style={{ width: `${summary.totalTasks > 0 ? (summary.tasksByPriority.low / summary.totalTasks) * 100 : 0}%` }}
              ></div>
            </div>
            <span className={styles.priorityCount}>{summary.tasksByPriority.low}</span>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <h4 className={styles.sectionTitle}>By Status</h4>
        <div className={styles.statusGrid}>
          <div className={`${styles.statusCard} ${styles.pending}`}>
            <span className={styles.statusCount}>{summary.tasksByStatus.pending}</span>
            <span className={styles.statusLabel}>Pending</span>
          </div>
          <div className={`${styles.statusCard} ${styles.inProgress}`}>
            <span className={styles.statusCount}>{summary.tasksByStatus.in_progress}</span>
            <span className={styles.statusLabel}>In Progress</span>
          </div>
          <div className={`${styles.statusCard} ${styles.completed}`}>
            <span className={styles.statusCount}>{summary.tasksByStatus.completed}</span>
            <span className={styles.statusLabel}>Completed</span>
          </div>
        </div>
      </div>

      {summary.earliestTask && summary.latestTask && (
        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>Schedule Range</h4>
          <div className={styles.scheduleRange}>
            <span className={styles.timeRange}>
              {summary.earliestTask} - {summary.latestTask}
            </span>
          </div>
        </div>
      )}

      {summary.hasConflicts && (
        <div className={`${styles.section} ${styles.conflictsSection}`}>
          <h4 className={`${styles.sectionTitle} ${styles.conflictTitle}`}>
            ⚠️ Conflicts Detected ({summary.conflicts.length})
          </h4>
          <div className={styles.conflictsList}>
            {summary.conflicts.map((conflict, index) => (
              <div key={index} className={`${styles.conflictItem} ${styles[conflict.severity]}`}>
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

      {!summary.hasConflicts && dayTasks.length > 0 && (
        <div className={`${styles.section} ${styles.noConflicts}`}>
          <div className={styles.noConflictsContent}>
            <span className={styles.successIcon}>✅</span>
            <span>No conflicts detected</span>
          </div>
        </div>
      )}

      {summary.freeTimeSlots.length > 0 && (
        <div className={styles.section}>
          <h4 className={styles.sectionTitle}>🆓 Free Time Slots</h4>
          <div className={styles.freeSlots}>
            {summary.freeTimeSlots.map((slot, index) => (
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

      <div className={styles.actions}>
        <button 
          className={styles.copyButton}
          onClick={() => navigator.clipboard.writeText(getDailySummaryText(summary))}
        >
          📋 Copy Summary
        </button>
      </div>
    </div>
  );
}