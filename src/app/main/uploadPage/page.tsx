"use client";
import React, { useState } from "react";
import {
  Button,
  FileInput,
  Group,
  Progress,
  Text,
} from "@mantine/core";
import { message } from "antd";

type UploadStatus = "idle" | "uploading" | "processing" | "success" | "error";

const PushDatePage = () => {
  const [flowerExcel, setFlowerExcel] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<UploadStatus>("idle");
  const [statusMessage, setStatusMessage] = useState("");

  const resetUploadState = () => {
    setProgress(0);
    setStatus("idle");
    setStatusMessage("");
  };

  const handleExcelChange = (file: File | null) => {
    setFlowerExcel(file);
    resetUploadState();
  };

  const handleZipChange = (file: File | null) => {
    setZipFile(file);
    resetUploadState();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!flowerExcel || !zipFile) {
      message.error("Excel 文件和图片压缩包必须同时传入");
      return;
    }

    setLoading(true);
    setProgress(0);
    setStatus("uploading");
    setStatusMessage("");

    const formData = new FormData();
    formData.append("flowerExcel", flowerExcel);
    formData.append("zipFile", zipFile);

    try {
      const result = await new Promise<{
        ok: boolean;
        status: number;
        body: { message?: string };
      }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/upload");
        xhr.setRequestHeader("Accept", "application/json");

        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable) return;
          // 100% 留给服务端处理完成之后再显示。
          const percent = Math.min(
            99,
            Math.round((event.loaded / event.total) * 100)
          );
          setProgress(percent);
        };

        xhr.upload.onload = () => {
          setProgress(100);
          setStatus("processing");
        };

        xhr.onload = () => {
          let body: { message?: string } = {};

          try {
            body = xhr.responseText ? JSON.parse(xhr.responseText) : {};
          } catch {
            body = {};
          }

          resolve({
            ok: xhr.status >= 200 && xhr.status < 300,
            status: xhr.status,
            body,
          });
        };

        xhr.onerror = () => {
          resolve({
            ok: false,
            status: 0,
            body: {
              message:
                "上传连接中断，请检查网络或关闭代理/VPN后重试",
            },
          });
        };

        xhr.onabort = () => {
          resolve({
            ok: false,
            status: 0,
            body: { message: "上传已取消" },
          });
        };

        xhr.send(formData);
      });

      if (result.ok) {
        setStatus("success");
        setProgress(100);
        setStatusMessage("上传成功");
        message.success("上传成功");
      } else {
        const errorMessage =
          result.body.message ||
          (result.status === 413
            ? "文件超过服务器上传限制"
            : result.status === 0
              ? "上传请求失败"
              : `上传失败（${result.status}）`);

        setStatus("error");
        setStatusMessage(errorMessage);
        message.error(errorMessage);
      }
    } catch (error) {
      console.error("上传数据失败:", error);
      setStatus("error");
      setStatusMessage("上传请求失败");
      message.error("上传请求失败");
    } finally {
      setLoading(false);
    }
  };

  const getStatusText = () => {
    if (status === "uploading") {
      return `正在上传文件… ${progress}%`;
    }
    if (status === "processing") {
      return "文件上传完成，服务器正在解压并处理图片和花材数据，请稍候…";
    }
    if (status === "success") {
      return "上传成功";
    }
    if (status === "error") {
      return statusMessage || "上传失败";
    }
    return "";
  };

  return (
    <div>
      <Text fw={700} size="xl">
        上传数据
      </Text>
      <br />
      <form onSubmit={handleSubmit}>
        <Group
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
          }}
        >
          <FileInput
            label="花数据的 Excel 文件"
            placeholder="请传入 Excel 文件"
            onChange={handleExcelChange}
            accept=".xlsx,.xls"
            style={{ width: "300px" }}
            disabled={loading}
            required
          />
          <FileInput
            label="花材图片 ZIP 压缩包"
            placeholder="请传入 ZIP 压缩包"
            onChange={handleZipChange}
            accept=".zip"
            style={{ width: "300px" }}
            disabled={loading}
            required
          />
          <Text
            size="sm"
            style={{
              color: "var(--mantine-color-dimmed)",
              maxWidth: "620px",
            }}
          >
            ZIP 中的图片可以直接放在根目录，也可以放在一层或多层文件夹内，
            系统会自动查找并提取所有图片。不需要额外上传占位图。
          </Text>

          {status !== "idle" && (
            <div style={{ width: "100%", maxWidth: "620px" }}>
              <Progress
                value={progress}
                color={
                  status === "error"
                    ? "red"
                    : status === "success"
                      ? "green"
                      : "blue"
                }
                size="lg"
                radius="xl"
                striped
                animated={
                  status === "uploading" || status === "processing"
                }
                transitionDuration={200}
              />
              <Text
                size="sm"
                mt="xs"
                style={{
                  color:
                    status === "error"
                      ? "var(--mantine-color-red-6)"
                      : status === "success"
                        ? "var(--mantine-color-green-6)"
                        : "var(--mantine-color-dimmed)",
                }}
              >
                {getStatusText()}
              </Text>
            </div>
          )}

          <Button
            type="submit"
            variant="gradient"
            gradient={{ from: "blue", to: "grape", deg: 90 }}
            loading={loading}
          >
            上传
          </Button>
        </Group>
      </form>
    </div>
  );
};

export default PushDatePage;
