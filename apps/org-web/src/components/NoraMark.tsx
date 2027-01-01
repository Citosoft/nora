import darkMark from "@/assets/darkMark.svg";
import lightMark from "@/assets/lightMark.svg";

/** Nora's glass mark, lit for the visitor's light or dark setting. Leave `alt` empty where the name is written beside it. */
export function NoraMark({ size, alt }: { readonly size: number; readonly alt: string }) {
  return (
    <picture className="nora-mark">
      <source srcSet={darkMark} media="(prefers-color-scheme: dark)" />
      <img src={lightMark} alt={alt} width={size} height={size} />
    </picture>
  );
}
