/** The browser has no background location: only the foreground watch (see `use-outing-tracking`) runs. */
export const LOCATION_TASK = 'abasto-rider-location';

export const startBackgroundTracking = async (): Promise<boolean> => false;

export const stopBackgroundTracking = async () => {};
