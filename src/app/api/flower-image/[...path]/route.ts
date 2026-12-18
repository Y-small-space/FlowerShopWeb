import { NextResponse } from "next/server";
import { DATA_PATHS } from "@/lib/data-paths";
import {
  assertSafeFilename,
  isNotFoundError,
  readDataFile,
  StorageValidationError,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const ALLOWED_EXTENSIONS = Object.keys(CONTENT_TYPES);

export async function GET(
  _request: Request,
  {
    params,
  }: {
    params: { path: string[] };
  }
) {
  try {
    const segments = params.path;

    if (!Array.isArray(segments) || segments.length === 0) {
      return NextResponse.json(
        { error: "缺少图片路径" },
        { status: 400 }
      );
    }

    const safeSegments = segments.map((segment) =>
      assertSafeFilename(segment)
    );
    const lastSegment = safeSegments[safeSegments.length - 1];
    const extension = lastSegment.slice(lastSegment.lastIndexOf(".")).toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      return NextResponse.json(
        { error: "不支持的图片类型" },
        { status: 400 }
      );
    }

    const fileContent = await readDataFile(
      `${DATA_PATHS.flowersDirectory}/${safeSegments.join("/")}`
    );

    return new Response(new Uint8Array(fileContent), {
      status: 200,
      headers: {
        "Content-Type":
          CONTENT_TYPES[extension] ?? "application/octet-stream",
        "Content-Length": String(fileContent.byteLength),
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    if (error instanceof StorageValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (isNotFoundError(error)) {
      return NextResponse.json(
        { error: "图片不存在" },
        { status: 404 }
      );
    }

    console.error("读取花材图片失败:", error);
    return NextResponse.json(
      { error: "读取花材图片失败" },
      { status: 500 }
    );
  }
}
