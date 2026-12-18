import { randomUUID } from "node:crypto";
import path from "node:path";
import {
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";

const DEFAULT_DATA_DIRECTORY = path.join(process.cwd(), "data");

const INVALID_FILENAME_CHARACTERS = /[<>:"/\\|?*\u0000-\u001f]/;
const WINDOWS_RESERVED_NAME =
  /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

export class StorageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageValidationError";
  }
}

/**
 * 所有持久化文件都位于 DATA_DIR 下。
 * 默认开发环境使用项目根目录下的 data/，生产环境通过环境变量指定。
 */
export function getDataDirectory(): string {
  const configured = process.env.DATA_DIR?.trim();
  return path.resolve(configured || DEFAULT_DATA_DIRECTORY);
}

/**
 * 把项目内使用的相对路径转换为磁盘路径，并阻止越出 DATA_DIR。
 */
export function resolveDataPath(relativePath: string): string {
  if (typeof relativePath !== "string" || relativePath.trim() === "") {
    throw new StorageValidationError("文件路径不能为空");
  }
  if (relativePath.includes("\0")) {
    throw new StorageValidationError("文件路径包含非法字符");
  }

  const normalized = relativePath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    throw new StorageValidationError("文件路径必须使用相对路径");
  }

  const root = getDataDirectory();
  const target = path.resolve(root, normalized);
  const relative = path.relative(root, target);

  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new StorageValidationError("文件路径超出数据目录范围");
  }

  return target;
}

/**
 * 校验来自 HTTP 参数的文件名/目录名，防止路径穿越。
 */
export function assertSafeFilename(
  name: string,
  allowedExtensions?: readonly string[]
): string {
  if (typeof name !== "string" || name.length === 0 || name !== name.trim()) {
    throw new StorageValidationError("文件名不合法");
  }
  if (
    name === "." ||
    name === ".." ||
    name.endsWith(".") ||
    INVALID_FILENAME_CHARACTERS.test(name) ||
    WINDOWS_RESERVED_NAME.test(name) ||
    name !== path.basename(name)
  ) {
    throw new StorageValidationError("文件名不合法");
  }

  if (
    allowedExtensions &&
    !allowedExtensions.some((extension) =>
      name.toLowerCase().endsWith(extension.toLowerCase())
    )
  ) {
    throw new StorageValidationError("文件类型不支持");
  }

  return name;
}

/**
 * 把客户名等业务字段转换为可以安全用于文件名的片段。
 * 返回空字符串代表该片段不可用，由调用方决定是否报错。
 */
export function sanitizeFilenameSegment(value: string, maxLength = 100): string {
  if (typeof value !== "string") return "";

  const sanitized = value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .slice(0, maxLength);

  if (
    sanitized.length === 0 ||
    sanitized === "." ||
    sanitized === ".." ||
    WINDOWS_RESERVED_NAME.test(sanitized)
  ) {
    return "";
  }

  return sanitized;
}

export function isNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}

export async function readDataFile(relativePath: string): Promise<Buffer> {
  return readFile(resolveDataPath(relativePath));
}

export async function writeDataFile(
  relativePath: string,
  content: Buffer | Uint8Array | string
): Promise<void> {
  const target = resolveDataPath(relativePath);
  await mkdir(path.dirname(target), { recursive: true });

  const temporaryPath = `${target}.${process.pid}-${randomUUID()}.tmp`;

  try {
    await writeFile(temporaryPath, content);
    await rename(temporaryPath, target);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

export async function deleteDataFile(relativePath: string): Promise<void> {
  await unlink(resolveDataPath(relativePath));
}

export async function dataFileExists(relativePath: string): Promise<boolean> {
  try {
    const file = await stat(resolveDataPath(relativePath));
    return file.isFile();
  } catch (error) {
    if (isNotFoundError(error)) return false;
    throw error;
  }
}

export async function listDataFiles(
  relativeDirectory: string,
  extension?: string
): Promise<string[]> {
  const directory = resolveDataPath(relativeDirectory);

  try {
    const entries = await readdir(directory, { withFileTypes: true });

    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter(
        (name) =>
          !extension || name.toLowerCase().endsWith(extension.toLowerCase())
      )
      .sort((left, right) => left.localeCompare(right));
  } catch (error) {
    if (isNotFoundError(error)) return [];
    throw error;
  }
}
