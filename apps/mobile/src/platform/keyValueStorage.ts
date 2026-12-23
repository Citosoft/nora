import AsyncStorage from "@react-native-async-storage/async-storage";
import type { KeyValueStorage } from "@/types/storage.types";

// Drafts, queued messages and push registration can be sensitive. Keep this storage out of diagnostics.
// Clerk session tokens use the separate SecureStore adapter.
export const keyValueStorage: KeyValueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key)
};
