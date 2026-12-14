import { Avatar, Style } from "@dicebear/core";
import lorelei from "@dicebear/styles/lorelei.json" with { type: "json" };

const style = new Style(lorelei);

export function createLoreleiAvatar(seed: string): string {
  return new Avatar(style, { seed, size: 128 }).toDataUri();
}
