import { NextResponse } from "next/server";
import { DATA_PATHS } from "@/lib/data-paths";
import { listDataFiles } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const fileNames = await listDataFiles(
      DATA_PATHS.ordersDirectory,
      ".xlsx"
    );

    return NextResponse.json(fileNames);
  } catch (error) {
    console.error("读取订单列表失败:", error);
    return NextResponse.json(
      { error: "读取订单列表失败" },
      { status: 500 }
    );
  }
}
