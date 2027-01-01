import { NextRequest, NextResponse } from "next/server";
import { taskRepository } from "@scheduler/backend/lib/task.repository";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);

    const date = searchParams.get("date");
    const startDate = date ?? searchParams.get("startDate");
    const endDate = date ?? searchParams.get("endDate");

    const rangeStart = startDate ?? new Date().toISOString().substring(0, 10);
    const rangeEnd = endDate ?? rangeStart;

    const tasks = await taskRepository.findMany({
      dateKey: { $gte: rangeStart, $lte: rangeEnd },
    });

    return NextResponse.json({
      success: true,
      message: "Tasks fetched successfully",
      data: tasks,
    });
  } catch (error) {
    console.error("GET /api/tasks error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch tasks.",
        data: [],
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    if (!body.title || !body.date || !body.startTime || !body.endTime) {
      return NextResponse.json(
        { success: false, message: "Missing required fields." },
        { status: 400 }
      );
    }

    const task = await taskRepository.create(body);

    return NextResponse.json(
      {
        success: true,
        message: "Task created successfully.",
        data: task,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/tasks error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Task creation failed.",
      },
      { status: 500 }
    );
  }
}
