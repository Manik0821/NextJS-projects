import Task from "@/db/models/Task";
import { connectDB } from "@/lib/DB/mongodb";
import type { Task as TaskType } from "@/lib/scheduler/types/task";
import {
  formatDateKey,
  parseDateKey,
  timeToMinutes,
  normalizeRepeat,
} from "@/lib/scheduler/validation";
import { Types } from "mongoose";

export class TaskRepository {
  async findById(id: string): Promise<TaskType | null> {
    await connectDB();
    const task = await Task.findById(new Types.ObjectId(id));
    return task ? this.mapToTaskType(task) : null;
  }

  async findMany(filter: Record<string, any> = {}): Promise<TaskType[]> {
    await connectDB();
    const tasks = await Task.find(filter).sort({ date: 1, startTime: 1 });
    return tasks.map((t) => this.mapToTaskType(t));
  }

  async create(data: Partial<TaskType>): Promise<TaskType> {
    await connectDB();

    const dateKey = data.date?.substring(0, 10) || formatDateKey(new Date());
    const repeat = normalizeRepeat(data.repeat);

    const task = await Task.create({
      title: data.title || "",
      description: data.description ?? "",
      date: parseDateKey(dateKey),
      dateKey,
      startTime: data.startTime || "00:00",
      endTime: data.endTime || "00:00",
      startMinutes: data.startTime ? timeToMinutes(data.startTime) : 0,
      endMinutes: data.endTime ? timeToMinutes(data.endTime) : 0,
      priority: data.priority ?? "medium",
      status: data.status ?? "pending",
      color: data.color ?? "#3B82F6",
      repeat,
    });

    return this.mapToTaskType(task);
  }

  async update(
    id: string,
    data: Partial<TaskType>
  ): Promise<TaskType | null> {
    await connectDB();

    const update: Record<string, any> = { ...data };

    if (data.date) {
      const parsedDate = parseDateKey(data.date);
      update.date = parsedDate;
      update.dateKey = formatDateKey(parsedDate);
    }

    if (data.startTime || data.endTime) {
      const startTime = data.startTime;
      const endTime = data.endTime;
      if (startTime && endTime) {
        const startMinutes = timeToMinutes(startTime);
        const endMinutes = timeToMinutes(endTime);
        if (endMinutes <= startMinutes) {
          throw new Error("End time must be after start time.");
        }
        update.startMinutes = startMinutes;
        update.endMinutes = endMinutes;
      }
    }

    if (data.repeat !== undefined) {
      update.repeat = normalizeRepeat(data.repeat);
    }

    const updatedTask = await Task.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    });

    return updatedTask ? this.mapToTaskType(updatedTask) : null;
  }

  async delete(id: string): Promise<boolean> {
    await connectDB();
    const result = await Task.deleteOne({ _id: id });
    return result.deletedCount > 0;
  }

  async excludeOccurrence(
    id: string,
    occurrenceDate: string
  ): Promise<TaskType | null> {
    await connectDB();
    const dateKey = occurrenceDate.substring(0, 10);

    const result = await Task.collection.updateOne(
      { _id: new Types.ObjectId(id) },
      { $addToSet: { excludedDates: dateKey } }
    );

    if (result.matchedCount === 0) return null;

    const updatedTask = await Task.collection.findOne({ _id: new Types.ObjectId(id) });
    return updatedTask ? this.mapToTaskType(updatedTask) : null;
  }

  private mapToTaskType(task: any): TaskType {
    return {
      id: task._id?.toString(),
      _id: task._id?.toString(),
      originalTaskId: task._id?.toString(),
      title: task.title,
      description: task.description,
      date: task.dateKey || task.date?.toISOString().substring(0, 10),
      dateKey: task.dateKey,
      startTime: task.startTime,
      endTime: task.endTime,
      startMinutes: task.startMinutes,
      endMinutes: task.endMinutes,
      priority: task.priority,
      status: task.status,
      color: task.color,
      repeat: task.repeat,
      createdAt: task.createdAt?.toISOString(),
      updatedAt: task.updatedAt?.toISOString(),
      excludedDates: task.excludedDates,
      isRecurringOccurrence: task.isRecurringOccurrence,
    };
  }
}

export const taskRepository = new TaskRepository();
