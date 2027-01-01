import { NextRequest, NextResponse } from "next/server";
import { taskRepository } from "@scheduler/backend/lib/task.repository";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const task = await taskRepository.findById(id);

    if (!task) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: task }, { status: 200 });
  } catch (error) {
    console.error("GET /api/tasks/:id error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to fetch task." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const updatedTask = await taskRepository.update(id, body);

    if (!updatedTask) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: "Task updated successfully.", data: updatedTask },
      { status: 200 }
    );
  } catch (error) {
    console.error("PATCH /api/tasks/:id error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Unable to update task.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);

    const scope = searchParams.get("scope") ?? "series";
    const occurrenceDate = searchParams.get("occurrenceDate");

    if (scope === "occurrence" && occurrenceDate) {
      const updatedTask = await taskRepository.excludeOccurrence(id, occurrenceDate);

      if (!updatedTask) {
        return NextResponse.json(
          { success: false, message: "Task not found." },
          { status: 404 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          message: "Occurrence deleted successfully.",
          deletedOccurrence: occurrenceDate,
        },
        { status: 200 }
      );
    }

    const deleted = await taskRepository.delete(id);

    if (!deleted) {
      return NextResponse.json(
        { success: false, message: "Task not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: "Task series deleted successfully.", deletedId: id },
      { status: 200 }
    );
  } catch (error) {
    console.error("DELETE /api/tasks/:id error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Unable to delete task.",
      },
      { status: 500 }
    );
  }
}
