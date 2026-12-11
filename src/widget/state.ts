import type { HistoryResult } from "../lib/history";

/** Load state of one coin in the widget. */
export interface CoinState {
  loading: boolean;
  result?: HistoryResult;
  unavailable?: boolean;
  error?: string;
}
