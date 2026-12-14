"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type SoundPreferences = {
  soundEnabled: boolean;
  toggleSound: () => Promise<void>;
  playNotificationSound: () => void;
};

const SoundContext = createContext<SoundPreferences | null>(null);

export function NotificationSoundProvider({ children }: { children: ReactNode }) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      const enabled = window.localStorage.getItem("booking-request-sound") === "on";
      soundEnabledRef.current = enabled;
      setSoundEnabled(enabled);
    } catch {
      soundEnabledRef.current = false;
    }
  }, []);

  const toggleSound = useCallback(async () => {
    try {
      const AudioContextConstructor = window.AudioContext;
      if (!AudioContextConstructor) throw new Error("Audio is unavailable");
      const audioContext = audioContextRef.current ?? new AudioContextConstructor();
      audioContextRef.current = audioContext;
      if (soundEnabledRef.current) {
        soundEnabledRef.current = false;
        setSoundEnabled(false);
        window.localStorage.setItem("booking-request-sound", "off");
        return;
      }
      await audioContext.resume();
      if (audioContext.state !== "running") throw new Error("Audio is unavailable");
      soundEnabledRef.current = true;
      setSoundEnabled(true);
      window.localStorage.setItem("booking-request-sound", "on");
      const now = audioContext.currentTime;
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(660, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.17);
    } catch {
      soundEnabledRef.current = false;
      setSoundEnabled(false);
      try { window.localStorage.setItem("booking-request-sound", "off"); } catch {}
      window.dispatchEvent(new CustomEvent("notification-sound-error"));
    }
  }, []);

  const playNotificationSound = useCallback(() => {
    const audioContext = audioContextRef.current;
    if (!soundEnabledRef.current || !audioContext || audioContext.state !== "running") return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, now);
    oscillator.frequency.setValueAtTime(1174.66, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.25);
  }, []);

  return <SoundContext.Provider value={{ soundEnabled, toggleSound, playNotificationSound }}>{children}</SoundContext.Provider>;
}

export function useNotificationSound() {
  const value = useContext(SoundContext);
  if (!value) throw new Error("NotificationSoundProvider is missing");
  return value;
}
