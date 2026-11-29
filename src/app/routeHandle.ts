import type { UIMatch } from 'react-router';

/** Extra information a route can declare about itself via `handle`. */
export interface RouteHandle {
  /** Shows the reporting-month picker in the top bar. */
  usesReportingMonth?: boolean;
  /**
   * Shows "Add transaction" in the top bar. Only pages about transactions
   * offer it; every other page has its own add action instead.
   */
  offersAddTransaction?: boolean;
}

function routeHasFlag(matches: readonly UIMatch[], flag: keyof RouteHandle): boolean {
  return matches.some((match) => {
    const handle = match.handle as RouteHandle | undefined;
    return handle?.[flag] === true;
  });
}

export function routeUsesReportingMonth(matches: readonly UIMatch[]): boolean {
  return routeHasFlag(matches, 'usesReportingMonth');
}

export function routeOffersAddTransaction(matches: readonly UIMatch[]): boolean {
  return routeHasFlag(matches, 'offersAddTransaction');
}
