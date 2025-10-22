
export interface KolParams {
  kolName: string;
  profitRateB: number;
  guaranteeAmount: number;
  thresholdAmount: number;
  upgradedProfitRate: number;
  bonusAmount: number;
  kolPrice: number;
  normalPrice: number;
}

export interface ScenarioResult {
  revenue: number;
  estimatedSales: number;
  revenueDifference: number;
  isBreakeven?: boolean;
  mainResult: {
    original: number;
    actual: number;
  };
  planA: {
    original: number;
    actual: number;
  };
  planB: {
    original: number;
    actual: number;
  };
  planC: {
    original: number;
    actual: number;
  };
}

export type CalculationResult = ScenarioResult[];

export interface Preset {
  id: string;
  name: string;
  data: Partial<KolParams>;
}
