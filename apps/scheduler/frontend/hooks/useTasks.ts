"use client";

import { useCallback, useEffect, useState } from "react";
import { Task } from "@scheduler/backend/lib/types/task";

interface UseTasksProps {
  startDate: string;
  endDate: string;
}

async function fetchTasks(startDate: string, endDate: string): Promise<Task[]> {
  const res = await fetch(
    `/api/tasks?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
    { cache: "no-store" }
  );
  const json = await res.json();
  return Array.isArray(json.data) ? json.data : [];
}

async function createTaskApi(task: Partial<Task>): Promise<Task> {
  const res = await fetch("/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });
  const json = await res.json();
  return json.data;
}

async function updateTaskApi(id: string, task: Partial<Task>): Promise<Task> {
  const res = await fetch(`/api/tasks/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(task),
  });
  const json = await res.json();
  return json.data;
}

async function deleteTaskApi(
  id: string,
  options?: { scope?: "occurrence" | "series"; occurrenceDate?: string }
): Promise<void> {
  const params = new URLSearchParams();
  if (options?.scope) params.set("scope", options.scope);
  if (options?.occurrenceDate) params.set("occurrenceDate", options.occurrenceDate);

  await fetch(`/api/tasks/${id}${params.toString() ? `?${params.toString()}` : ""}`, {
    method: "DELETE",
  });
}

export function useTasks({ startDate, endDate }: UseTasksProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshTasks = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchTasks(startDate, endDate);
      setTasks(data);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    refreshTasks();
  }, [refreshTasks]);

  async function createTask(task: Partial<Task>) {
    await createTaskApi(task);
    await refreshTasks();
  }

  async function updateTask(id: string, task: Partial<Task>) {
    await updateTaskApi(id, task);
    await refreshTasks();
  }

  async function deleteTask(
    id: string,
    options?: { scope?: "occurrence" | "series"; occurrenceDate?: string }
  ) {
    await deleteTaskApi(id, options);
    await refreshTasks();
  }

  return { tasks, loading, refreshTasks, createTask, updateTask, deleteTask };
}
