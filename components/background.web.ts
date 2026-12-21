import * as ImagePicker from "expo-image-picker";
export const backgroundUri = (name: string) => name;
export async function chooseBackground() {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
  });
  if (result.canceled) return;
  const image = new Image();
  image.src = result.assets[0].uri;
  await image.decode();
  const scale = Math.min(1, 1440 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}
export async function removeBackground(_name: string) {}
