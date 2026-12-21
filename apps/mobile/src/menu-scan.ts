/** Read a menu photo on the device. The picture is not uploaded. */
export async function readMenuPhoto(uri: string): Promise<string> {
  let extractor: typeof import("expo-text-extractor");
  try {
    extractor = await import("expo-text-extractor");
  } catch {
    throw new Error("unsupported");
  }
  if (!extractor.isSupported) throw new Error("unsupported");
  const lines = await extractor.extractTextFromImage(uri);
  return lines.join("\n");
}

export async function pickMenuPhoto(source: "camera" | "library"): Promise<{ uri: string; base64: string | null } | null> {
  let picker: typeof import("expo-image-picker");
  try {
    picker = await import("expo-image-picker");
  } catch {
    throw new Error("unsupported");
  }
  if (source === "camera") {
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error("camera-denied");
    const shot = await picker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.5, base64: true });
    if (shot.canceled) return null;
    const asset = shot.assets[0];
    return asset?.uri ? { uri: asset.uri, base64: asset.base64 ?? null } : null;
  }
  const shot = await picker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.5, base64: true });
  if (shot.canceled) return null;
  const asset = shot.assets[0];
  return asset?.uri ? { uri: asset.uri, base64: asset.base64 ?? null } : null;
}
