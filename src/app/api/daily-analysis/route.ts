import { NextRequest, NextResponse } from "next/server";
import DailyAnalysis from "@/db/models/DailyAnalysis";
import { connectDB } from "@/lib/DB/mongodb";

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    const { searchParams } = new URL(req.url);
    const dateKey = searchParams.get("dateKey");

    if (!dateKey) {
      return NextResponse.json(
        { success: false, message: "dateKey is required." },
        { status: 400 }
      );
    }

    const analysis = await DailyAnalysis.findOne({ dateKey });

    return NextResponse.json({
      success: true,
      message: "Daily analysis fetched successfully.",
      data: analysis,
    });
  } catch (error) {
    console.error("GET /api/daily-analysis error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Failed to fetch daily analysis.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await connectDB();

    const body = await req.json();

    if (!body.dateKey) {
      return NextResponse.json(
        { success: false, message: "dateKey is required." },
        { status: 400 }
      );
    }

    const analysis = await DailyAnalysis.findOneAndUpdate(
      { dateKey: body.dateKey },
      { $set: body },
      { upsert: true, new: true, runValidators: true }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Daily analysis saved successfully.",
        data: analysis,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("POST /api/daily-analysis error:", error);
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : "Failed to save daily analysis.",
      },
      { status: 500 }
    );
  }
}
