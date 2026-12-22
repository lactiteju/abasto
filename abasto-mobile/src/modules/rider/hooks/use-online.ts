import NetInfo from '@react-native-community/netinfo';
import { useEffect, useState } from 'react';

/** False only when the phone says it has no network. */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => NetInfo.addEventListener(state => setOnline(state.isConnected !== false)), []);
  return online;
}
