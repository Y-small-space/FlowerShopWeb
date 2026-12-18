import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  assertSafeFilename,
  sanitizeFilenameSegment,
  StorageValidationError,
  writeDataFile,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function toNumber(value: unknown): number {
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  return Number.isFinite(parsed) ? parsed : 0;
}

function parseDatePart(
  value: unknown,
  minimum: number,
  maximum: number
): number {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new StorageValidationError("订单日期不合法");
  }

  return parsed;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const formValue = body?.formValue ?? {};
    const orders = Array.isArray(formValue.Order) ? formValue.Order : [];

    const rawCustomName =
      typeof body?.customName === "string" ? body.customName : "";
    const customName = sanitizeFilenameSegment(rawCustomName);

    if (!customName) {
      return NextResponse.json(
        { error: "客户姓名不能为空，且不能包含文件路径非法字符" },
        { status: 400 }
      );
    }

    const year = parseDatePart(body?.year, 2000, 9999);
    const month = parseDatePart(body?.month, 1, 12);
    const day = parseDatePart(body?.day, 1, 31);

    const customFee = toNumber(formValue.customFee);
    const shippingFee = toNumber(formValue.shippingFee);
    const packagingFee = toNumber(formValue.packagingFee);
    const certificateFee = toNumber(formValue.certificateFee);
    const fumigationFee = toNumber(formValue.fumigationFee);

    const totalMiscFee =
      customFee +
      shippingFee +
      packagingFee +
      certificateFee +
      fumigationFee;

    const totalNumber = orders.reduce(
      (accumulator: number, order: any) =>
        accumulator + toNumber(order?.Number),
      0
    );

    const summary = {
      CustomFee: customFee.toFixed(2),
      ShippingFee: shippingFee.toFixed(2),
      PackagingFee: packagingFee.toFixed(2),
      CertificateFee: certificateFee.toFixed(2),
      FumigationFee: fumigationFee.toFixed(2),
      TotalMiscFee: totalMiscFee.toFixed(2),
      TotalNumber: totalNumber,
      Money: formValue.money,
    };

    const rows = orders.map((order: any) => ({
      PackageID: order.PackageID,
      FlowerSpecies: order.FlowerSpecies,
      FlowerName: order.FlowerName,
      FlowerPacking: order.FlowerPacking,
      FlowerWeight: order.FlowerWeight,
      Number: order.Number,
      InPrice: order.InPrice,
      OutPrice: order.OutPrice,
      Amount: order.Amount,
      TotalWeight: order.TotalWeight,
      AdjustedPrice: order.AdjustedPrice,
      TotalPrice: order.TotalPrice,
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const summaryWorksheet = XLSX.utils.json_to_sheet([summary], {
      header: Object.keys(summary),
    });
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Orders");
    XLSX.utils.book_append_sheet(workbook, summaryWorksheet, "Summary");

    const filename = assertSafeFilename(
      `${customName}_${year}-${month}-${day}.xlsx`,
      [".xlsx"]
    );
    const fileContent = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    await writeDataFile(
      `${DATA_PATHS.ordersDirectory}/${filename}`,
      fileContent
    );

    return NextResponse.json({
      message: "订单保存成功",
      fileName: filename,
    });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    console.error("保存订单失败:", error);
    return NextResponse.json(
      { error: "保存订单失败" },
      { status: 500 }
    );
  }
}
