import { NextRequest, NextResponse } from "next/server";
import { deleteMonitor, updateMonitor, ValidationError } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  try {
    const updated = updateMonitor(
      id,
      body as Parameters<typeof updateMonitor>[1]
    );
    if (!updated) {
      return NextResponse.json(
        { error: "Monitor not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ monitor: updated });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error(`[PulseWatch] PATCH /api/monitors/${id} error:`, err);
    return NextResponse.json(
      { error: "Failed to update monitor" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const deleted = deleteMonitor(id);

  if (!deleted) {
    return NextResponse.json({ error: "Monitor not found" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id });
}
