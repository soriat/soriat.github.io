export const gracePeriod = 30 * 60 * 1000;
export function inWindow(start, now=Date.now()){
  return Number.isFinite(start) && start >= now - gracePeriod;
}
