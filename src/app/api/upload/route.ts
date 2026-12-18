import { randomUUID } from "node:crypto";
import path from "node:path";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  assertSafeFilename,
  isNotFoundError,
  resolveDataPath,
  StorageValidationError,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif"] as const;
const MAX_IMAGE_COUNT = 5000;

const DEFAULT_MAX_UPLOAD_BYTES = 500 * 1024 * 1024;
const DEFAULT_MAX_EXTRACTED_BYTES = 1024 * 1024 * 1024;

function getByteLimit(environmentName: string, fallback: number): number {
  const configured = Number.parseInt(
    process.env[environmentName] ?? "",
    10
  );

  return Number.isFinite(configured) && configured > 0
    ? configured
    : fallback;
}

function isUploadedFile(value: FormDataEntryValue | null): value is File {
  return (
    value !== null &&
    typeof value === "object" &&
    "arrayBuffer" in value &&
    "name" in value &&
    "size" in value
  );
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch (error) {
    if (isNotFoundError(error)) return false;
    throw error;
  }
}

async function installCatalog(
  stagingDirectory: string,
  flowersDirectory: string,
  backupDirectory: string
): Promise<void> {
  let movedExistingDirectory = false;

  if (await pathExists(flowersDirectory)) {
    // 只保留一份上一次的目录，便于误上传时人工恢复。
    await rm(backupDirectory, { recursive: true, force: true });
    await rename(flowersDirectory, backupDirectory);
    movedExistingDirectory = true;
  }

  try {
    await rename(stagingDirectory, flowersDirectory);
  } catch (error) {
    if (movedExistingDirectory) {
      await rename(backupDirectory, flowersDirectory).catch(
        (rollbackError) => {
          console.error("恢复旧花材目录失败:", rollbackError);
        }
      );
    }

    throw error;
  }
}

export async function POST(request: NextRequest) {
  let stagingDirectory: string | undefined;

  try {
    const formData = await request.formData();
    const flowerExcel = formData.get("flowerExcel");
    const zipFile = formData.get("zipFile");

    if (!isUploadedFile(flowerExcel) || !isUploadedFile(zipFile)) {
      return NextResponse.json(
        { message: "必须同时上传花材 Excel 和图片压缩包" },
        { status: 400 }
      );
    }

    if (flowerExcel.size === 0 || zipFile.size === 0) {
      return NextResponse.json(
        { message: "上传的文件不能为空" },
        { status: 400 }
      );
    }

    const maxUploadBytes = getByteLimit(
      "MAX_UPLOAD_BYTES",
      DEFAULT_MAX_UPLOAD_BYTES
    );

    if (flowerExcel.size + zipFile.size > maxUploadBytes) {
      return NextResponse.json(
        { message: "上传文件总大小超过限制" },
        { status: 413 }
      );
    }

    const excelExtension = path.extname(flowerExcel.name).toLowerCase();
    const zipExtension = path.extname(zipFile.name).toLowerCase();

    if (excelExtension !== ".xlsx" && excelExtension !== ".xls") {
      return NextResponse.json(
        { message: "花材目录必须是 Excel 文件" },
        { status: 400 }
      );
    }

    if (zipExtension !== ".zip") {
      return NextResponse.json(
        { message: "图片文件必须是 ZIP 压缩包" },
        { status: 400 }
      );
    }

    const flowerExcelBuffer = Buffer.from(
      await flowerExcel.arrayBuffer()
    );
    const zipBuffer = Buffer.from(await zipFile.arrayBuffer());

    try {
      const workbook = XLSX.read(flowerExcelBuffer, { type: "buffer" });
      if (workbook.SheetNames.length === 0) {
        throw new Error("empty workbook");
      }
    } catch {
      return NextResponse.json(
        { message: "花材 Excel 无法解析" },
        { status: 400 }
      );
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(zipBuffer);
    } catch {
      return NextResponse.json(
        { message: "ZIP 压缩包无法解析" },
        { status: 400 }
      );
    }

    const flowersDirectory = resolveDataPath(DATA_PATHS.flowersDirectory);
    const dataBaseDirectory = path.dirname(flowersDirectory);
    const backupDirectory = path.join(
      dataBaseDirectory,
      ".flawers-backup"
    );

    stagingDirectory = path.join(
      dataBaseDirectory,
      `.flawers-upload-${randomUUID()}`
    );

    await mkdir(stagingDirectory, { recursive: true });
    await writeFile(
      path.join(stagingDirectory, "flower.xlsx"),
      flowerExcelBuffer
    );

    const maxExtractedBytes = getByteLimit(
      "MAX_EXTRACTED_BYTES",
      DEFAULT_MAX_EXTRACTED_BYTES
    );
    const seenImageNames = new Set<string>();
    let imageCount = 0;
    let extractedBytes = 0;

    for (const [entryName, entry] of Object.entries(zip.files)) {
      if (entry.dir) continue;

      const normalizedEntryName = entryName.replace(/\\/g, "/");
      if (
        normalizedEntryName.startsWith("__MACOSX/") ||
        normalizedEntryName
          .split("/")
          .some((segment) => segment.startsWith("."))
      ) {
        continue;
      }

      const baseName = path.posix.basename(normalizedEntryName);
      const extension = path.posix.extname(baseName).toLowerCase();

      if (
        !(IMAGE_EXTENSIONS as readonly string[]).includes(extension)
      ) {
        continue;
      }

      imageCount += 1;
      if (imageCount > MAX_IMAGE_COUNT) {
        return NextResponse.json(
          { message: "压缩包中的图片数量超过限制" },
          { status: 413 }
        );
      }

      const safeName = assertSafeFilename(baseName, IMAGE_EXTENSIONS);
      const deduplicationKey = safeName.toLowerCase();

      if (seenImageNames.has(deduplicationKey)) {
        throw new StorageValidationError(
          `压缩包中存在重名图片: ${safeName}`
        );
      }

      seenImageNames.add(deduplicationKey);

      const imageBuffer = await entry.async("nodebuffer");
      extractedBytes += imageBuffer.length;

      if (extractedBytes > maxExtractedBytes) {
        return NextResponse.json(
          { message: "压缩包解压后的图片总大小超过限制" },
          { status: 413 }
        );
      }

      await writeFile(
        path.join(stagingDirectory, safeName),
        imageBuffer
      );
    }

    if (imageCount === 0) {
      return NextResponse.json(
        { message: "压缩包中没有找到支持的图片文件" },
        { status: 400 }
      );
    }

    await installCatalog(
      stagingDirectory,
      flowersDirectory,
      backupDirectory
    );

    return NextResponse.json({
      message: "花材目录和图片上传成功",
      imageCount,
    });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json(
        { message: error.message },
        { status: 400 }
      );
    }

    console.error("上传花材数据失败:", error);
    return NextResponse.json(
      { message: "上传花材数据失败" },
      { status: 500 }
    );
  } finally {
    if (stagingDirectory) {
      await rm(stagingDirectory, {
        recursive: true,
        force: true,
      }).catch(() => undefined);
    }
  }
}
