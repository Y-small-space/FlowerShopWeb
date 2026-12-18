"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Form, Space, Select, message, Row, Col } from "antd";
import {
  MinusCircleOutlined,
  PlusOutlined,
  UserOutlined,
} from "@ant-design/icons";
import { Text } from "@mantine/core";
import Loading from "@/app/components/loading";
import { useSearchParams } from "next/navigation";
import { throttle } from "lodash";

interface OrderDateParts {
  year: number;
  month: number;
  day: number;
}

function getOrderDateParts(dateValue: string): OrderDateParts {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(dateValue);
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    };
  }

  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

const EditOrderPage: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [customName, setCustomName] = useState("");
  const [time, setTime] = useState("");
  const [flowerDateOption, setFlowerDateOption] = useState<any>();
  const [summary, setSummary] = useState<any>({});
  const [form] = Form.useForm();
  const searchParams = useSearchParams();
  const item = searchParams.get("item");
  const [saveStatus, setSaveStatus] = useState<
    "success" | "failed" | "pending"
  >("pending");

  const saveData = async (formValue: any, showSuccess = false) => {
    if (!customName.trim()) {
      message.error("客户姓名为必填！！！");
      return;
    }

    const dateParts = getOrderDateParts(time);
    const formValueWithSummary = {
      ...formValue,
      customFee: formValue?.customFee ?? summary?.CustomFee ?? 0,
      shippingFee: formValue?.shippingFee ?? summary?.ShippingFee ?? 0,
      packagingFee: formValue?.packagingFee ?? summary?.PackagingFee ?? 0,
      certificateFee:
        formValue?.certificateFee ?? summary?.CertificateFee ?? 0,
      fumigationFee:
        formValue?.fumigationFee ?? summary?.FumigationFee ?? 0,
      money: formValue?.money ?? summary?.Money ?? "",
    };

    setSaveStatus("pending");

    try {
      const response = await fetch("/api/uploadOrderExcel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customName,
          year: dateParts.year,
          month: dateParts.month,
          day: dateParts.day,
          formValue: formValueWithSummary,
        }),
        cache: "no-store",
      });

      const result = await response.json().catch(() => ({}));

      if (response.ok) {
        setSaveStatus("success");
        if (showSuccess) {
          message.success("保存成功");
        }
      } else {
        setSaveStatus("failed");
        if (showSuccess) {
          message.error(result.error || "保存失败");
        }
      }
    } catch (error) {
      setSaveStatus("failed");
      console.error("保存订单失败:", error);
      if (showSuccess) {
        message.error("保存请求失败");
      }
    }
  };

  // 保留节流函数，但每次执行时读取最新的客户名、日期和汇总数据。
  const saveDataRef = useRef(saveData);
  useEffect(() => {
    saveDataRef.current = saveData;
  });

  const throttledSaveData = useMemo(
    () =>
      throttle((values: any) => {
        void saveDataRef.current(values);
      }, 2000),
    []
  );

  useEffect(() => {
    return () => {
      throttledSaveData.cancel();
    };
  }, [throttledSaveData]);

  const onValuesChange = (_changedValues: any, allValues: any) => {
    setSaveStatus("pending");
    throttledSaveData(allValues);
  };

  useEffect(() => {
    let cancelled = false;

    async function loadOrder() {
      if (!item) {
        if (!cancelled) {
          message.error("缺少订单参数");
          setLoading(false);
        }
        return;
      }

      setLoading(true);

      try {
        const [flowerResponse, orderResponse] = await Promise.all([
          fetch("/api/getFlowerDate", { cache: "no-store" }),
          fetch(
            `/api/getOneExcel?filePath=${encodeURIComponent(item)}`,
            { cache: "no-store" }
          ),
        ]);

        const flowerData = await flowerResponse.json().catch(() => null);
        const orderData = await orderResponse.json().catch(() => null);

        if (!flowerResponse.ok) {
          throw new Error(flowerData?.error || "读取花材目录失败");
        }
        if (!orderResponse.ok) {
          throw new Error(orderData?.error || "读取订单失败");
        }

        const result: any[] = [];
        Object.values(flowerData || {}).forEach((sheet: any) => {
          if (Array.isArray(sheet)) {
            result.push(...sheet);
          }
        });

        if (cancelled) return;

        setFlowerDateOption(
          result
            .filter((flower) => flower?.Name)
            .map((i: any) => ({
              key: `${i.Name}`,
              value: `${i.id}_${i.Name}_${i.Name_En}_${i.BotanicalName}_${i.Packing}${i.Packing_Unit}`,
              label: `${i.Name}_${i.Name_En}_${i.BotanicalName}`,
            }))
        );
        setCustomName(item.split("_")[0] || "");
        setTime(item.split("_")[1]?.split(".")[0] || "");
        setSummary(orderData?.summary || {});
        form.setFieldsValue({
          Order: orderData?.orders || [],
        });
      } catch (error) {
        console.error("加载编辑订单失败:", error);
        if (!cancelled) {
          message.error(
            error instanceof Error ? error.message : "加载订单失败"
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadOrder();

    return () => {
      cancelled = true;
    };
  }, [form, item]);

  const getSaveStatusColor = () => {
    if (saveStatus === "success") {
      return "green";
    }
    if (saveStatus === "failed") {
      return "red";
    }
    return "orange";
  };

  const handleKeyDown = (e: any) => {
    if (e.key === "Enter") {
      e.preventDefault();
    }
  };

  return (
    <>
      {loading ? (
        <Loading />
      ) : (
        <div>
          <Text fw={700} size="xl">
            编辑订单
          </Text>
          <br />
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} md={8}>
              <Input
                size="large"
                placeholder="客户姓名"
                prefix={<UserOutlined />}
                onChange={(e) => setCustomName(e.target.value)}
                value={customName}
              />
            </Col>
            <Col xs={24} sm={12} md={8}>
              <Input
                disabled={true}
                size="large"
                value={time}
              />
            </Col>
            <Col xs={24} sm={12} md={8}>
              <div style={{ display: "flex", alignItems: "center" }}>
                <span>保存状态：</span>
                <div
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    backgroundColor: getSaveStatusColor(),
                    marginLeft: "8px",
                  }}
                ></div>
              </div>
            </Col>
          </Row>
          <Form
            name="dynamic_form_nest_item"
            onValuesChange={onValuesChange}
            onFinish={(values) => {
              void saveData(values, true);
            }}
            autoComplete="off"
            layout="vertical"
            form={form}
            onKeyDown={handleKeyDown}
          >
            <Form.List name="Order">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name, ...restField }) => (
                    <Space
                      key={key}
                      style={{ display: "flex", marginBottom: 8 }}
                      align="baseline"
                    >
                      <Form.Item {...restField} name={[name, "PackageID"]}>
                        <Input
                          style={{ minWidth: "4rem", maxWidth: "8rem" }}
                          placeholder="PackageID"
                        />
                      </Form.Item>
                      <Form.Item
                        {...restField}
                        name={[name, "FlowerName"]}
                        rules={[{ required: true, message: "花的名称为必填" }]}
                      >
                        <Select
                          showSearch
                          filterOption={(input: any, option: any) =>
                            (option?.label ?? "")
                              .toLowerCase()
                              .includes(input.toLowerCase())
                          }
                          placeholder="选择花的名称"
                          style={{ maxWidth: "20rem" }}
                          options={flowerDateOption}
                        ></Select>
                      </Form.Item>
                      <Form.Item
                        {...restField}
                        name={[name, "Number"]}
                        rules={[{ required: true, message: "数量为必填" }]}
                      >
                        <Input style={{ width: "4rem" }} placeholder="数量" />
                      </Form.Item>
                      <Form.Item>
                        <div
                          style={{
                            width: "10px",
                            height: "10px",
                            borderRadius: "50%",
                            backgroundColor: getSaveStatusColor(),
                            marginLeft: "8px",
                          }}
                        ></div>
                      </Form.Item>
                      <MinusCircleOutlined onClick={() => remove(name)} />
                    </Space>
                  ))}
                  <Form.Item>
                    <Button
                      type="dashed"
                      onClick={() => {
                        add();
                        add();
                        add();
                        add();
                        add();
                        add();
                        add();
                        add();
                        add();
                        add();
                      }}
                      block
                      icon={<PlusOutlined />}
                    >
                      增加订单
                    </Button>
                  </Form.Item>
                </>
              )}
            </Form.List>
            <Form.Item>
              <Button type="primary" htmlType="submit">
                保存
              </Button>
            </Form.Item>
          </Form>
        </div>
      )}
    </>
  );
};

export default EditOrderPage;
