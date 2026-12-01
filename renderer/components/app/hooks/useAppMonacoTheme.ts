import { APP_MONACO_THEME, defineAppMonacoTheme } from "@/components/app/logic/appMonacoTheme";
import type { Monaco } from "@monaco-editor/react";
import { useCallback, useEffect, useState } from "react";

/** The `<html>` attributes `applyTheme` writes: light/dark mode, color theme, and the inline accent overrides. */
const THEME_ATTRIBUTES = ["data-theme", "data-color-theme", "style"];

/**
 * Keeps {@link APP_MONACO_THEME} matched to the app's color theme and accent. Pass the returned callback as (or call
 * it from) the editor's `beforeMount` so the theme exists before first paint; while `active`, later theme changes
 * are re-applied to every open editor.
 */
export function useAppMonacoTheme(active: boolean): (monaco: Monaco) => void {
  const [monaco, setMonaco] = useState<Monaco | null>(null);
  const registerMonaco = useCallback((instance: Monaco) => {
    defineAppMonacoTheme(instance.editor);
    setMonaco(instance);
  }, []);

  useEffect(() => {
    if (!monaco || !active) return;
    const sync = () => {
      defineAppMonacoTheme(monaco.editor);
      monaco.editor.setTheme(APP_MONACO_THEME);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: THEME_ATTRIBUTES });
    return () => observer.disconnect();
  }, [active, monaco]);

  return registerMonaco;
}
