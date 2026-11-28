import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Photos are shrunk to this width before upload (they are kept in the database, so small matters). */
const MAX_WIDTH = 1000;
const QUALITY = 0.7;

export interface PickedPhoto {
  /** Base64 JPEG, ready for `checkInPhoto`. */
  base64: string;
  /** A data: URI to preview it. */
  uri: string;
}

/** A data: URI for a photo from the API (or a picked one). */
export const photoUri = (base64: string, contentType = 'image/jpeg') => `data:${contentType};base64,${base64}`;

/**
 * Take a photo with the camera or pick one from the library, then shrink it to a JPEG of at most MAX_WIDTH. Resolves with
 * null when the person cancels; throws with a friendly message when permission is refused. On web, call it straight from
 * a button press (browsers only open the picker on a user action).
 */
export async function pickPhoto(source: 'camera' | 'library'): Promise<PickedPhoto | null> {
  if (Platform.OS !== 'web') {
    const permission =
      source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error(source === 'camera' ? 'Allow camera access in Settings to take a photo.' : 'Allow photo access in Settings to pick a photo.');
    }
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: QUALITY };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];

  const context = ImageManipulator.manipulate(asset.uri);
  // Both sides are given: the web version can't work out a missing one (it fails with "source height is zero").
  if (asset.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH, height: Math.round((asset.height * MAX_WIDTH) / asset.width) });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY, base64: true });
  if (!saved.base64) throw new Error('That photo could not be read. Try another one.');
  return { base64: saved.base64, uri: photoUri(saved.base64) };
}
