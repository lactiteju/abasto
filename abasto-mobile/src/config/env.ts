/** Base URL of abasto-web (`/api/auth` and `/api/mobile/v1`). Set `EXPO_PUBLIC_API_URL` to override. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3200').replace(/\/+$/, '');
