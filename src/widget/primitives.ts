/**
 * The widget building blocks, imported from their own files instead of the package root: the root
 * also loads the native module (TurboModuleRegistry.getEnforcing), which throws on web. These files
 * are plain functions, so the same widget components can be drawn by the web gallery (Preview.tsx).
 */
export { FlexWidget } from 'react-native-android-widget/src/widgets/FlexWidget';
export { OverlapWidget } from 'react-native-android-widget/src/widgets/OverlapWidget';
export { SvgWidget } from 'react-native-android-widget/src/widgets/SvgWidget';
export { TextWidget } from 'react-native-android-widget/src/widgets/TextWidget';
