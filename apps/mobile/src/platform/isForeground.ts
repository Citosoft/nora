import { AppState } from "react-native";

/** Native: whether the user can see the app right now. */
export const isForeground = (): boolean => AppState.currentState === "active";
