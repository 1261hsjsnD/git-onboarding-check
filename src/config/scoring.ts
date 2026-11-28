import type { ScoreDimensionKey } from "@/types/scan";

export const DIMENSION_MAX: Record<ScoreDimensionKey, number> = {
  documentation: 25,
  dependencies: 20,
  startup: 20,
  portability: 15,
  security: 20
};

export const DIMENSION_LABELS: Record<ScoreDimensionKey, string> = {
  documentation: "文档完整度",
  dependencies: "依赖可复现性",
  startup: "启动与测试",
  portability: "跨平台可移植性",
  security: "安全卫生"
};
