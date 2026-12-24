import 'expo-router/entry';

import { AppRegistry, Platform } from 'react-native';

import { SMS_IMPORT_TASK } from './modules/sms';
import { smsImportTask } from './src/import/headlessTask';
import { registerWidgets } from './src/widget/register';

// Android starts this task without any UI when a watched sender's SMS arrives.
// Headless JS only exists on Android (react-native-web has no registerHeadlessTask).
if (Platform.OS === 'android') {
  AppRegistry.registerHeadlessTask(SMS_IMPORT_TASK, () => smsImportTask);
}

// Home-screen "Daily budget" widget (Android only; a no-op on web).
registerWidgets();
