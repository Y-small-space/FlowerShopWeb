import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  assertSafeFilename,
  isNotFoundError,
  readDataFile,
  StorageValidationError,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const filePath = request.nextUrl.searchParams.get("filePath");

  if (!filePath) {
    return NextResponse.json(
      { error: "缺少 filePath 参数" },
      { status: 400 }
    );
  }

  try {
    const safeFilename = assertSafeFilename(filePath, [".xlsx"]);
    const fileContent = await readDataFile(
      `${DATA_PATHS.ordersDirectory}/${safeFilename}`
    );
    const workbook = XLSX.read(fileContent, { type: "buffer" });

    const orderSheet = workbook.Sheets["Orders"];
    const summarySheet = workbook.Sheets["Summary"];

    if (!orderSheet) {
      throw new Error("Orders sheet not found.");
    }

    const jsonData = XLSX.utils.sheet_to_json(orderSheet);
    const summaryData = summarySheet
      ? XLSX.utils.sheet_to_json(summarySheet)
      : [];

    // 兼容原有数据结构，把规格的两个字段合并成 guige。
    const processedData = jsonData.map((item: any) => ({
      ...item,
      guige: {
        number: item.guige_number,
        currency: item.guige_currency,
      },
      guige_number: undefined,
      guige_currency: undefined,
    }));

    return NextResponse.json({
      orders: processedData,
      summary: summaryData[0] || {},
    });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (isNotFoundError(error)) {
      return NextResponse.json(
        { error: "订单文件不存在" },
        { status: 404 }
      );
    }

    console.error("读取订单文件失败:", error);
    return NextResponse.json(
      { error: "读取订单文件失败" },
      { status: 500 }
    );
  }
}
