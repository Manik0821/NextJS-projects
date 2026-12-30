import { SchedulerIntentResult } from "@/app/api/ai/scheduler/types";
import { callAI } from "@/services/ai";
import { getCachedPrompt } from "@/app/api/ai/scheduler/prompts";
import {
  isValidDate,
  isValidTime,
  cleanString,
  userMentionedExplicitDate,
  addDays,
  addMonths,
  addYears,
} from "@/lib/scheduler/validation";

export interface SchedulerExecutionOptions {
  message: string;
  selectedDate: string;
  currentDate: string;
  confirm?: boolean;
}

export interface SchedulerExecutionResult {
  intent: string;
  task?: any;
  result: any;
}

export class SchedulerService {
  async executeIntent(options: SchedulerExecutionOptions): Promise<SchedulerExecutionResult> {
    const { message, selectedDate, currentDate, confirm = false } = options;

    // Step 1: Extract intent from message
    const parsed = await this.extractIntent(message, selectedDate, currentDate);

    // Step 2: Normalize dates and fields
    const normalized = this.normalizeDates(parsed, message, selectedDate, currentDate);

    // Step 3: Normalize lookup fields
    const withLookup = this.normalizeLookupFields(normalized, selectedDate);

    // Step 4: Apply confirmation
    if (confirm) {
      withLookup.confirm = true;
    }

    // Step 5: Execute the action
    const result = await this.executeAction(withLookup, selectedDate);

    return {
      intent: withLookup.intent,
      task: withLookup.task,
      result,
    };
  }

  private async extractIntent(
    message: string,
    selectedDate: string,
    currentDate: string
  ): Promise<SchedulerIntentResult> {
    const prompt = await getCachedPrompt(
      "Next-JS/Scheduler/scheduler_intent_extractor"
    );

    const compiledPrompt = prompt.compile({ selectedDate, currentDate });
    const systemContent =
      Array.isArray(compiledPrompt) && compiledPrompt.length > 0
        ? compiledPrompt[0]?.content ?? ""
        : typeof compiledPrompt === "string"
          ? compiledPrompt
          : "";

    const result = await callAI({
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: message },
      ],
      model: process.env.NVIDIA_SCHEDULER_MODEL ?? "mistralai/mistral-large-4-1t-a52b",
      temperature: 0,
      maxTokens: 1000,
      traceName: "ai-scheduler-endpoint",
      generationName: "scheduler-intent-extraction",
    });

    const raw =
      result.text ??
      (result as any)?.reasoning_content ??
      "";

    const parsed = this.safeJsonParse<SchedulerIntentResult>(raw);

    if (!parsed) {
      return { intent: "unknown" };
    }

    return parsed;
  }

  private normalizeDates(
    parsed: SchedulerIntentResult,
    message: string,
    selectedDate: string,
    currentDate: string
  ): SchedulerIntentResult {
    const p = parsed as any;

    // Normalize intent variants
    const intentStr = String(p.intent ?? "").toLowerCase();
    if (
      intentStr.includes("create") ||
      intentStr.includes("schedule") ||
      intentStr === "create_meeting" ||
      intentStr === "create_event"
    ) {
      p.intent = "create";
    }

    // Map task_details to task
    if (!p.task && p.task_details) {
      p.task = p.task_details;
    }

    // Normalize snake_case fields
    if (p.task) {
      if (p.task.start_time && !p.task.startTime) {
        p.task.startTime = p.task.start_time;
      }
      if (p.task.end_time && !p.task.endTime) {
        p.task.endTime = p.task.end_time;
      }
      if (!p.task.title) {
        p.task.title =
          p.task.meeting_type ??
          p.task.meeting_name ??
          p.task.event_type ??
          "Untitled Task";
      }
    }

    const hasExplicitDate = userMentionedExplicitDate(message);
    const normalizedMessage = message.toLowerCase();

    if (p.intent === "create" && p.task) {
      if (!p.task.date || !hasExplicitDate || p.task.date < currentDate) {
        p.task.date = selectedDate;
      }

      if (p.task.repeat?.enabled) {
        if (normalizedMessage.includes("until next month")) {
          p.task.repeat.until = addMonths(p.task.date, 1);
          const hasExplicitFrequency =
            /\b(daily|every day|weekly|every week|monthly|every month|yearly|every year)\b/i.test(
              message
            );
          if (!hasExplicitFrequency) {
            p.task.repeat.frequency = "daily";
            p.task.repeat.interval = 1;
          }
        } else if (normalizedMessage.includes("until next week")) {
          p.task.repeat.until = addDays(p.task.date, 7);
        } else if (normalizedMessage.includes("until next year")) {
          p.task.repeat.until = addYears(p.task.date, 1);
        } else if (!p.task.repeat.until || p.task.repeat.until < p.task.date) {
          p.task.repeat.until = addDays(p.task.date, 7);
        }
      }
    }

    if (p.intent === "query") {
      if (!p.startDate || !p.endDate || !hasExplicitDate) {
        p.startDate = selectedDate;
        p.endDate = selectedDate;
      }
    }

    if (p.intent === "delete_occurrence" && !p.occurrenceDate) {
      p.occurrenceDate = selectedDate;
    }

    return parsed;
  }

  private normalizeLookupFields(
    parsed: SchedulerIntentResult,
    selectedDate: string
  ): SchedulerIntentResult {
    const p = parsed as any;

    p.taskId = cleanString(p.taskId);

    if (
      p.intent !== "delete_series" &&
      p.intent !== "delete_occurrence" &&
      p.intent !== "update"
    ) {
      return parsed;
    }

    const lookup = p.lookup ?? {};
    const task = p.task ?? {};

    const normalizedLookup = {
      title:
        cleanString(lookup.title) ??
        cleanString(parsed.title) ??
        cleanString(task.title),

      date:
        cleanString(lookup.date) ??
        cleanString(parsed.date) ??
        cleanString(task.date) ??
        cleanString(parsed.occurrenceDate) ??
        selectedDate,

      startTime:
        cleanString(lookup.startTime) ??
        cleanString(parsed.startTime) ??
        cleanString(task.startTime),

      endTime:
        cleanString(lookup.endTime) ??
        cleanString(parsed.endTime) ??
        cleanString(task.endTime),
    };

    const hasLookup =
      !!normalizedLookup.title ||
      !!normalizedLookup.startTime ||
      !!normalizedLookup.endTime;

    if (hasLookup) {
      p.lookup = normalizedLookup;
    }

    return parsed;
  }

  private async executeAction(
    parsed: SchedulerIntentResult,
    selectedDate: string
  ): Promise<any> {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";

    if (parsed.intent === "query") {
      if (!isValidDate(parsed.startDate) || !isValidDate(parsed.endDate)) {
        return { success: false, message: "Query requires startDate and endDate." };
      }

      const res = await fetch(
        `${baseUrl}/api/tasks?startDate=${parsed.startDate}&endDate=${parsed.endDate}`,
        { cache: "no-store" }
      );
      return res.json();
    }

    if (parsed.intent === "create") {
      const task = parsed.task;
      if (
        !task?.title ||
        !isValidDate(task.date) ||
        !isValidTime(task.startTime) ||
        !isValidTime(task.endTime)
      ) {
        return { success: false, message: "Create requires title, date, startTime, and endTime." };
      }

      const res = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: task.title,
          description: task.description ?? "",
          date: task.date,
          startTime: task.startTime,
          endTime: task.endTime,
          priority: task.priority ?? "medium",
          status: task.status ?? "pending",
          color: task.color ?? "#3B82F6",
          repeat: task.repeat ?? {
            enabled: false,
            frequency: "none",
            interval: 1,
            until: "",
          },
          aiMetadata: { createdBy: "ai", intent: "create" },
        }),
      });
      return res.json();
    }

    if (parsed.intent === "update") {
      let taskId = cleanString(parsed.taskId);

      if (!taskId && parsed.lookup) {
        const lookupResult = await this.findTaskIdFromLookup(
          parsed.lookup,
          parsed.lookup.date ?? selectedDate,
          baseUrl
        );
        if (!lookupResult.success) return lookupResult;
        taskId = lookupResult.taskId;
      }

      if (!taskId || !parsed.task) {
        return { success: false, message: "Update requires taskId/lookup and task payload.", parsed };
      }

      const res = await fetch(`${baseUrl}/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.task),
      });
      return res.json();
    }

    if (parsed.intent === "delete_occurrence") {
      let taskId = cleanString(parsed.taskId);
      let occurrenceDate = parsed.occurrenceDate;

      if (!taskId && parsed.lookup) {
        const lookupResult = await this.findTaskIdFromLookup(
          parsed.lookup,
          parsed.lookup.date ?? occurrenceDate ?? selectedDate,
          baseUrl
        );
        if (!lookupResult.success) return lookupResult;
        taskId = lookupResult.taskId;
        occurrenceDate = occurrenceDate ?? lookupResult.occurrenceDate;
      }

      if (!taskId || !isValidDate(occurrenceDate)) {
        return { success: false, message: "delete_occurrence requires taskId/lookup and occurrenceDate." };
      }

      const res = await fetch(
        `${baseUrl}/api/tasks/${taskId}?scope=occurrence&occurrenceDate=${occurrenceDate}`,
        { method: "DELETE" }
      );
      return res.json();
    }

    if (parsed.intent === "delete_series") {
      let taskId = cleanString(parsed.taskId);

      if (!taskId && parsed.lookup) {
        const lookupResult = await this.findTaskIdFromLookup(
          parsed.lookup,
          parsed.lookup.date ?? selectedDate,
          baseUrl
        );
        if (!lookupResult.success) return lookupResult;
        taskId = lookupResult.taskId;
      }

      if (!taskId) {
        return { success: false, message: "delete_series requires taskId or lookup fields.", parsed };
      }

      if (!parsed.confirm) {
        return {
          success: false,
          requiresConfirmation: true,
          message: "Deleting an entire recurring series requires confirmation.",
          preview: { ...parsed, taskId },
        };
      }

      const res = await fetch(`${baseUrl}/api/tasks/${taskId}?scope=series`, {
        method: "DELETE",
      });
      return res.json();
    }

    return { success: false, message: "I could not understand the scheduler action." };
  }

  private async findTaskIdFromLookup(
    lookup: any,
    fallbackDate: string,
    baseUrl: string
  ): Promise<any> {
    const searchStart = lookup.date ?? lookup.startDate ?? fallbackDate;
    const searchEnd = lookup.date ?? lookup.endDate ?? searchStart;

    const res = await fetch(
      `${baseUrl}/api/tasks?startDate=${searchStart}&endDate=${searchEnd}`,
      { cache: "no-store" }
    );
    const json = await res.json();
    const tasks = Array.isArray(json.data) ? json.data : [];

    const titleQuery = lookup.title?.toLowerCase().trim();

    const titleMatches = (task: any) => {
      if (!titleQuery) return true;
      return task.title?.toLowerCase().includes(titleQuery);
    };

    const exactTimeMatches = (task: any) => {
      const startMatches = lookup.startTime ? task.startTime === lookup.startTime : true;
      const endMatches = lookup.endTime ? task.endTime === lookup.endTime : true;
      return startMatches && endMatches;
    };

    const occurrenceMatches = () => true;

    let matches = tasks.filter(
      (task: any) =>
        titleMatches(task) && exactTimeMatches(task) && occurrenceMatches()
    );

    if (matches.length === 0 && titleQuery) {
      matches = tasks.filter(
        (task: any) => titleMatches(task) && occurrenceMatches()
      );
    }

    if (matches.length === 0) {
      return {
        success: false,
        message: "No matching task found for this title/date/time.",
        searched: { startDate: searchStart, endDate: searchEnd, title: lookup.title },
        availableTasks: tasks.map((task: any) => ({
          id: task.originalTaskId ?? task._id ?? task.id,
          title: task.title,
          date: task.dateKey ?? task.date,
          startTime: task.startTime,
          endTime: task.endTime,
        })),
      };
    }

    if (matches.length > 1) {
      return {
        success: false,
        requiresConfirmation: true,
        message: "Multiple matching tasks found. Please choose one.",
        matches: matches.map((task: any) => ({
          id: task.originalTaskId ?? task._id ?? task.id,
          title: task.title,
          date: task.dateKey ?? task.date,
          startTime: task.startTime,
          endTime: task.endTime,
        })),
      };
    }

    const task = matches[0];
    return {
      success: true,
      taskId: task.originalTaskId ?? task._id ?? task.id,
      occurrenceDate: task.dateKey ?? task.date,
      task,
    };
  }

  private safeJsonParse<T>(text: string): T | null {
    try {
      const cleaned = text.replace(/```json/g, "").replace(/```/g, "").trim();
      return JSON.parse(cleaned) as T;
    } catch {
      return null;
    }
  }
}

export const schedulerService = new SchedulerService();
