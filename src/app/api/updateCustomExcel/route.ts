import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  isNotFoundError,
  readDataFile,
  StorageValidationError,
  writeDataFile,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!Array.isArray(body?.orders)) {
      return NextResponse.json(
        { error: "orders 必须是数组" },
        { status: 400 }
      );
    }

    // 转换订单数据为符合要求的格式。
    const updatedData = body.orders.map((order: any) => {
      if (
        typeof order?.customer !== "string" ||
        !Array.isArray(order?.order)
      ) {
        throw new StorageValidationError("订单数据格式不正确");
      }

      return {
        name: order.customer,
        ...order.order.reduce(
          (accumulator: any, item: string, index: number) => ({
            ...accumulator,
            [`Order ${index + 1}`]: item,
          }),
          {}
        ),
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(updatedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");

    const fileContent = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    await writeDataFile(DATA_PATHS.customsExcel, fileContent);

    return NextResponse.json({
      message: "客户 Excel 更新成功",
    });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("更新客户 Excel 失败:", error);
    return NextResponse.json(
      { error: "更新客户 Excel 失败" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const fileContent = await readDataFile(DATA_PATHS.customsExcel);

    return NextResponse.json({
      fileBuffer: fileContent.toString("base64"),
    });
  } catch (error) {
    if (isNotFoundError(error)) {
      return NextResponse.json(
        { error: "客户 Excel 文件不存在，请先更新客户 Excel" },
        { status: 404 }
      );
    }

    console.error("读取客户 Excel 失败:", error);
    return NextResponse.json(
      { error: "读取客户 Excel 失败" },
      { status: 500 }
    );
  }
}
