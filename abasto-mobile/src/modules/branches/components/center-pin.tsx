import { View } from 'react-native';
import { palette } from '@/constants/palette';

/** The fixed pin over the middle of the map: its tip marks the center and touches pass through. */
export function CenterPin() {
  return (
    <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <View style={{ alignItems: 'center', transform: [{ translateY: -20 }] }}>
        <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: palette.primary, borderWidth: 6, borderColor: '#fff' }} />
        <View style={{ width: 3, height: 14, backgroundColor: palette.primary }} />
      </View>
    </View>
  );
}
