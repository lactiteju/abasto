import { SafeAreaView as RNSafeAreaView } from 'react-native-safe-area-context';
import { withUniwind } from 'uniwind';

// Uniwind only styles React Native core components; third-party ones need withUniwind.
export const SafeAreaView = withUniwind(RNSafeAreaView);
