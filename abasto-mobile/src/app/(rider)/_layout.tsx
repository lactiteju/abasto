import { Stack } from 'expo-router';

/** Rider profile: only reachable with a rider session (guarded in the root layout). */
export default function RiderLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
