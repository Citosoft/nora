import { Share } from "react-native";
import type { ShareText } from "@/types/platform.types";

export const shareText: ShareText | null = async (text) => {
  await Share.share({ message: text }).catch(() => undefined);
};
