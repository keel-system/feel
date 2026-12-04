// className on components that are not React Native's own: NativeWind turns it into their style.
// Imported once by the root layout; add here any other component that needs className.
import { Image } from 'expo-image';
import { cssInterop } from 'nativewind';

cssInterop(Image, { className: 'style' });
