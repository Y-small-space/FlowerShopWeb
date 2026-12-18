import { NextRequest, NextResponse } from "next/server";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  assertSafeFilename,
  dataFileExists,
  deleteDataFile,
  StorageValidationError,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest) {
  const filePath = request.nextUrl.searchParams.get("filePath");

  if (!filePath) {
    return NextResponse.json(
      { error: "缺少 filePath 参数" },
      { status: 400 }
    );
  }

  try {
    const safeFilename = assertSafeFilename(filePath, [".xlsx"]);
    const relativePath = `${DATA_PATHS.ordersDirectory}/${safeFilename}`;

    if (!(await dataFileExists(relativePath))) {
      return NextResponse.json(
        { error: "订单文件不存在" },
        { status: 404 }
      );
    }

    await deleteDataFile(relativePath);

    return NextResponse.json({ message: "订单删除成功" });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("删除订单失败:", error);
    return NextResponse.json(
      { error: "删除订单失败" },
      { status: 500 }
    );
  }
}
