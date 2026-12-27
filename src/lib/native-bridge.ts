"use client";

import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { isNativeCapacitor } from "@/lib/api-url";

export type NativeMediaAction = "play" | "pause" | "next" | "previous" | "stop";

export interface LivingQuranNativePluginInterface {
  updateMediaSession(options: {
    isPlaying: boolean;
    title: string;
    artist: string;
    album?: string;
  }): Promise<void>;
  stopMediaSession(): Promise<void>;
  saveToGallery(options: {
    base64: string;
    mimeType: string;
    fileName: string;
    album?: string;
  }): Promise<{ contentUri: string; displayName: string }>;
  shareMedia(options: {
    contentUri: string;
    mimeType: string;
    title?: string;
  }): Promise<void>;
  saveBackupFile(options: {
    jsonText: string;
    fileName: string;
  }): Promise<{ contentUri: string; displayName: string }>;
  getAppVersion(): Promise<{ versionCode: number; versionName: string }>;
  downloadVerifyAndInstallApk(options: {
    apkUrl: string;
    expectedSha256: string;
    versionName: string;
  }): Promise<{ installed: boolean; sha256: string }>;
  exitApp(): Promise<void>;
  addListener(
    eventName: "mediaAction",
    listenerFunc: (event: { action: NativeMediaAction }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "backButton",
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "apkDownloadProgress",
    listenerFunc: (event: { percent: number; receivedBytes: number; totalBytes: number }) => void
  ): Promise<PluginListenerHandle>;
}

const NativePlugin = registerPlugin<LivingQuranNativePluginInterface>("LivingQuranNative");

export function getNativePlugin(): LivingQuranNativePluginInterface | null {
  if (!isNativeCapacitor()) return null;
  return NativePlugin;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
