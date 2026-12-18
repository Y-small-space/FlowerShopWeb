/**
 * 数据目录沿用原来的 DateBase 结构，方便直接从 GitHub 仓库迁移。
 * 注意：flawers 是线上已有目录名，不要为了修拼写而改名。
 */
export const DATA_PATHS = {
  flowersDirectory: "DateBase/flawers",
  flowerCatalog: "DateBase/flawers/flower.xlsx",
  ordersDirectory: "DateBase/orders",
  customsDirectory: "DateBase/customs",
  customsExcel: "DateBase/customs/customs.xlsx",
} as const;
