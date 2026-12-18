import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { DATA_PATHS } from "@/lib/data-paths";
import { isNotFoundError, readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseExcelToJSON(workbook: XLSX.WorkBook) {
  const result: { [sheetName: string]: any[] } = {};

  workbook.SheetNames.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    result[sheetName] = XLSX.utils.sheet_to_json(sheet);
  });

  return result;
}

export async function GET() {
  try {
    const fileContent = await readDataFile(DATA_PATHS.flowerCatalog);
    const workbook = XLSX.read(fileContent, { type: "buffer" });

    return NextResponse.json(parseExcelToJSON(workbook));
  } catch (error) {
    if (isNotFoundError(error)) {
      return NextResponse.json(
        {
          error:
            "花材目录文件不存在，请先导入 DateBase/flawers/flower.xlsx",
        },
        { status: 404 }
      );
    }

    console.error("读取花材目录失败:", error);
    return NextResponse.json(
      { error: "读取花材目录失败" },
      { status: 500 }
    );
  }
}
