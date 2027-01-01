"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Task } from "@/lib/scheduler/types/task";
import { buildCalendarEvents } from "@/lib/scheduler/utils/taskLayout";
import { formatDate } from "@/lib/scheduler/utils/date";
import { getTaskDateKey } from "./dayView.helpers";
import DayViewEvent from "../../DayViewEvent";
import DailySummary from "../../DailySummary";
import styles from "./dayView.module.css";

const WEEKDAYS_LONG = [
  "Sunday", "Monday", "Tuesday", "Wednesday",
  "Thursday", "Friday", "Saturday",
];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function formatDayHeader(date: Date): string {
  return `${WEEKDAYS_LONG[date.getDay()]}, ${MONTHS_LONG[date.getMonth()]} ${date.getDate()}`;
}

interface DayViewProps {
  date: Date;
  tasks: Task[];
}

export default function DayView({
  date,
  tasks,
}: DayViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showSummary, setShowSummary] = useState(false);

  const selectedDate = formatDate(date);

  const dayTasks = useMemo(() => {
    return tasks.filter(
      (task) => getTaskDateKey(task) === selectedDate
    );
  }, [tasks, selectedDate]);

  const events = useMemo(() => {
    return buildCalendarEvents(dayTasks);
  }, [dayTasks]);

  useEffect(() => {
    if (!scrollRef.current) return;

    if (events.length === 0) {
      scrollRef.current.scrollTo({
        top: 0,
        behavior: "smooth",
      });
      return;
    }

    const firstEventTop = Math.min(
      ...events.map((event) => event.top)
    );

    scrollRef.current.scrollTo({
      top: Math.max(firstEventTop - 120, 0),
      behavior: "smooth",
    });
  }, [selectedDate, events]);

  return (
    <div className={styles.dayViewWrapper}>
      <div className={styles.dayViewHeader}>
        <h2 className={styles.dayViewTitle}>
          {formatDayHeader(date)}
        </h2>
        <button
          className={`${styles.summaryToggle} ${showSummary ? styles.active : ""}`}
          onClick={() => setShowSummary(!showSummary)}
        >
          {showSummary ? "Hide Summary" : "Show Summary"}
        </button>
      </div>

      <div className={styles.dayViewContent}>
        <div ref={scrollRef} className={styles.dayViewContainer}>
          <div className={styles.timeColumn}>
            <div className={styles.timeColumnBody}>
              {Array.from({ length: 24 }).map((_, hour) => (
                <div key={hour} className={styles.timeLabel}>
                  {String(hour).padStart(2, "0")}:00
                </div>
              ))}
            </div>
          </div>

          <div className={styles.timelineColumn}>
            <div className={styles.timelineCanvas}>
              {Array.from({ length: 24 }).map((_, hour) => (
                <div key={hour} className={styles.hourSlot} />
              ))}

              {events.map((event) => (
                <DayViewEvent key={event.task.id ?? event.task._id} event={event} />
              ))}
            </div>
          </div>
        </div>

        {showSummary && (
          <div className={styles.summaryPanel}>
            <DailySummary date={date} tasks={tasks} />
          </div>
        )}
      </div>
    </div>
  );
}