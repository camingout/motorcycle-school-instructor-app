import { requireOptionalNativeModule } from 'expo-modules-core';

type GoogleCalendarAuthNativeModule = {
  authorize(): Promise<string>;
  revokeAccess(email: string): Promise<void>;
};

const nativeModule = requireOptionalNativeModule<GoogleCalendarAuthNativeModule>('GoogleCalendarAuth');

export async function authorizeGoogleCalendar(): Promise<string> {
  if (!nativeModule) {
    throw new Error('google_calendar_android_only');
  }
  return nativeModule.authorize();
}

export async function revokeGoogleCalendarAccess(email: string): Promise<void> {
  if (!nativeModule) {
    throw new Error('google_calendar_android_only');
  }
  await nativeModule.revokeAccess(email);
}
