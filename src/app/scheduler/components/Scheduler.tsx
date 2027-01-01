// src/app/scheduler/components/Scheduler.tsx
"use client";

import { useMemo, useState, useEffect } from "react";

import SchedulerHeader from "./SchedulerHeader";
import AddTaskDialog from "./AddTaskDialog";
import TaskDetailsDrawer from "./TaskDetailsDrawer";
import DayView from "./DayView";
import WeekView from "./WeekView";
import MonthView from "./MonthView";

import { SchedulerProvider } from "../provider";
import { useTasks } from "../hooks/useTasks";

import {
    getWeekStart,
    getWeekEnd,
} from "@/lib/scheduler/utils/week";

import {
    getMonthStart,
    getMonthEnd,
} from "@/lib/scheduler/utils/month";

import { formatDate } from "@/lib/scheduler/utils/date";
import AISchedulerButton from "./AISchedulerButton";

export default function Scheduler() {
    // Initialize date as null to avoid SSR/client hydration mismatch.
    // The client date is set after mount via useEffect.
    const [isClient, setIsClient] = useState(false);
    const [selectedDate, setSelectedDate] =
        useState<Date | null>(null);

    useEffect(() => {
        setIsClient(true);
        setSelectedDate(new Date());
    }, []);

    const [view, setView] = useState<
        "day" | "week" | "month"
    >("day");

    const [isAddOpen, setIsAddOpen] =
        useState(false);

    if (!selectedDate || !isClient) {
        return null;
    }

    const currentDate = selectedDate;

    const weekStart = useMemo(
        () => getWeekStart(currentDate),
        [currentDate]
    );

    const weekEnd = useMemo(
        () => getWeekEnd(currentDate),
        [currentDate]
    );

    const monthStart = useMemo(
        () => getMonthStart(currentDate),
        [currentDate]
    );

    const monthEnd = useMemo(
        () => getMonthEnd(currentDate),
        [currentDate]
    );

    const startDate =
        view === "month"
            ? formatDate(monthStart)
            : view === "week"
                ? formatDate(weekStart)
                : formatDate(currentDate);

    const endDate =
        view === "month"
            ? formatDate(monthEnd)
            : view === "week"
                ? formatDate(weekEnd)
                : formatDate(currentDate);

    const {
        tasks,
        loading,
        refreshTasks,
        createTask,
        updateTask,
        deleteTask,
    } = useTasks({
        startDate,
        endDate,
    });

    return (
        <SchedulerProvider
            tasks={tasks}
            loading={loading}
            refreshTasks={refreshTasks}
            createTask={createTask}
            updateTask={updateTask}
            deleteTask={deleteTask}
            changeDate={setSelectedDate}
            changeView={setView}
        >
            <div className="flex h-screen flex-col bg-gray-50">

                <SchedulerHeader
                    selectedDate={currentDate}
                    view={view}
                    onViewChange={setView}
                    onPreviousDay={() =>
                        setSelectedDate((prev) => {
                            if (!prev) return new Date();
                            const next = new Date(prev);

                            if (view === "day") {
                                next.setDate(next.getDate() - 1);
                            }

                            if (view === "week") {
                                next.setDate(next.getDate() - 7);
                            }

                            if (view === "month") {
                                next.setMonth(next.getMonth() - 1);
                            }

                            return next;
                        })
                    }
                    onNextDay={() =>
                        setSelectedDate((prev) => {
                            if (!prev) return new Date();
                            const next = new Date(prev);

                            if (view === "day") {
                                next.setDate(next.getDate() + 1);
                            }

                            if (view === "week") {
                                next.setDate(next.getDate() + 7);
                            }

                            if (view === "month") {
                                next.setMonth(next.getMonth() + 1);
                            }

                            return next;
                        })
                    }
                    onToday={() => setSelectedDate(new Date())}
                    onAddTask={() => setIsAddOpen(true)}
                />

                <div className="flex-1 overflow-hidden">

                    {view === "day" && (
                        <DayView
                            date={currentDate}
                            tasks={tasks}
                        />
                    )}

                    {view === "week" && (
                        <WeekView
                            date={currentDate}
                            tasks={tasks}
                        />
                    )}

                    {view === "month" && (
                        <MonthView
                            date={currentDate}
                            tasks={tasks}
                        />
                    )}

                </div>

                <AddTaskDialog
                    open={isAddOpen}
                    selectedDate={currentDate}
                    onClose={() => setIsAddOpen(false)}
                    onCreateTask={async (task) => {
                        await createTask(task);
                        await refreshTasks();
                    }}
                />

                <TaskDetailsDrawer />
                <AISchedulerButton
                    selectedDate={currentDate}
                    onDone={refreshTasks}
                />

            </div>
        </SchedulerProvider>
    );
}