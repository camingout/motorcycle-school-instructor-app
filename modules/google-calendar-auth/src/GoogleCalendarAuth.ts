import { requireOptionalNativeModule } from 'expo-modules-core';

type GoogleCalendarAuthNativeModule = {
  authorize(): Promise<string>;
  authorizeIdentity(): Promise<string>;
};

const nativeModule = requireOptionalNativeModule<GoogleCalendarAuthNativeModule>('GoogleCalendarAuth');

export async function authorizeGoogleIdentity(): Promise<string> {
  if (!nativeModule) {
    throw new Error('google_identity_android_only');
  }
  return nativeModule.authorizeIdentity();
}

export async function authorizeGoogleCalendar(): Promise<string> {
  if (!nativeModule) {
    throw new Error('google_calendar_android_only');
  }
  return nativeModule.authorize();
}

export async function revokeGoogleCalendarAccess(accessToken: string): Promise<void> {
  const response = await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `token=${encodeURIComponent(accessToken)}`,
  });
  if (!response.ok) {
    throw new Error('google_calendar_revoke_failed');
  }
}
