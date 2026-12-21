import { File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { uid } from "../domain/models";

export const backgroundUri = (name: string) =>
  new File(Paths.document, name).uri;
export async function chooseBackground() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.8,
  });
  if (result.canceled) return;
  const source = new File(result.assets[0].uri);
  const name = "timer-" + uid() + source.extension;
  await source.copy(new File(Paths.document, name));
  return name;
}
export async function removeBackground(name: string) {
  if (/^timer-[a-z0-9-]+(\.[a-z0-9]+)?$/i.test(name)) {
    const file = new File(Paths.document, name);
    if (file.exists) await file.delete();
  }
}
