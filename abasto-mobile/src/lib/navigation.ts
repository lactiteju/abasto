import { router, type Href } from 'expo-router';

/** `router.back()` throws on a deep link with no history; fall back to a sensible route. */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
