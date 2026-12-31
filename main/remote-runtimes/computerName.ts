/** macOS adds ".local" to a computer's name on some networks only, so it says nothing about which computer it is. */
export const plainComputerName = (name: string): string => name.trim().replace(/\.local$/i, "");

export const sameComputerName = (left: string, right: string): boolean =>
  plainComputerName(left).toLowerCase() === plainComputerName(right).toLowerCase();
