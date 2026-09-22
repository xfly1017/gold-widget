// 黄金价格统一数据结构。
// UI 只依赖这个结构；以后更换 API 提供商时，只需让 GoldPriceService
// 产出相同结构，UI 无需改动。

export interface GoldPrice {
  /** 国际现货黄金：美元 / 金衡盎司 */
  usdPerOunce: number;

  /** 人民币 / 克（由国际金价折算的参考价，非国内金店/交易所成交价） */
  cnyPerGram: number;

  /** 当日涨跌（美元/盎司，即 XAU/USD 的绝对变化），仅当 API 提供时有值 */
  changeUsd?: number;

  /** 当日涨跌幅（%），仅当 API 提供时有值 */
  changePercent?: number;

  /**
   * 当日开盘（人民币/克，CNY/g）。
   * 注意：服务层已按国际金价折算，单位与 cnyPerGram 一致，不是美元/盎司。
   */
  open?: number;

  /**
   * 当日最高（人民币/克，CNY/g）。
   * 服务层已折算，单位与 cnyPerGram 一致。
   */
  high?: number;

  /**
   * 当日最低（人民币/克，CNY/g）。
   * 服务层已折算，单位与 cnyPerGram 一致。
   */
  low?: number;

  /** 行情时间（毫秒时间戳）。优先使用数据本身的 timestamp，而非程序请求时间 */
  timestamp: number;
}
