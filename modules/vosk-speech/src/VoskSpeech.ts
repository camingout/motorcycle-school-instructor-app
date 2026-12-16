import { requireOptionalNativeModule } from 'expo-modules-core';

type VoskEventPayload = {
  text?: string;
  message?: string;
  downloadedBytes?: number;
  totalBytes?: number;
  progress?: number;
};

type VoskSpeechNativeModule = {
  isModelInstalled(): Promise<boolean>;
  downloadModel(): Promise<{ installed: boolean; sizeBytes: number }>;
  startRecognition(audioSource?: 'mic' | 'voice_recognition'): Promise<void>;
  stopRecognition(): void;
  unloadModel(): Promise<boolean>;
  addListener(
    eventName: string,
    listener: (payload: VoskEventPayload) => void
  ): { remove(): void };
};

const nativeModule = requireOptionalNativeModule<VoskSpeechNativeModule>('VoskSpeech');

export function isVoskModelInstalled(): Promise<boolean> {
  return nativeModule ? nativeModule.isModelInstalled() : Promise.resolve(false);
}

export function downloadVoskModel(): Promise<{ installed: boolean; sizeBytes: number }> {
  if (!nativeModule) return Promise.reject(new Error('vosk_native_module_unavailable'));
  return nativeModule.downloadModel();
}

export function startVoskRecognition(audioSource: 'mic' | 'voice_recognition' = 'mic'): Promise<void> {
  if (!nativeModule) return Promise.reject(new Error('vosk_native_module_unavailable'));
  return nativeModule.startRecognition(audioSource);
}

export function stopVoskRecognition(): void {
  nativeModule?.stopRecognition();
}

export function addVoskListener(
  eventName: string,
  listener: (payload: VoskEventPayload) => void
): { remove(): void } {
  return nativeModule?.addListener(eventName, listener) ?? { remove() {} };
}
