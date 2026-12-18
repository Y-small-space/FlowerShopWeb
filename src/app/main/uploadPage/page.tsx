"use client";
import React, { useState } from "react";
import { Button, FileInput, Group, Text } from "@mantine/core";
import { message } from "antd";
import Loading from "@/app/components/loading";

const PushDatePage = () => {
  const [flowerExcel, setFlowerExcel] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!flowerExcel || !zipFile) {
      message.error("Excel 文件和图片压缩包必须同时传入");
      return;
    }

    setLoading(true);
    const formData = new FormData();
    formData.append("flowerExcel", flowerExcel);
    formData.append("zipFile", zipFile);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        message.success("上传成功");
      } else {
        message.error(result.message || `上传失败（${response.status}）`);
      }
    } catch (error) {
      console.error("上传数据失败:", error);
      message.error("上传请求失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Text fw={700} size="xl">
        上传数据
      </Text>
      <br />
      {loading ? (
        <Loading />
      ) : (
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
              onChange={setFlowerExcel}
              accept=".xlsx,.xls"
              style={{ width: "300px" }}
              required
            />
            <FileInput
              label="花材图片 ZIP 压缩包"
              placeholder="请传入 ZIP 压缩包"
              onChange={setZipFile}
              accept=".zip"
              style={{ width: "300px" }}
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
      )}
    </div>
  );
};

export default PushDatePage;
