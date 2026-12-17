import { z } from "zod";

export const PixabayKind = z.enum(["photo", "video"]);
export type PixabayKindT = z.infer<typeof PixabayKind>;
export const PixabayCount = z.number().int().min(15).max(500);
export const PIXABAY_COUNTS = [15, 50, 100, 200, 500] as const;
export type PixabayItem = {
  id: number;
  kind: PixabayKindT;
  title: string;
  pageUrl: string;
  preview: string;
  media: string;
  width: number;
  height: number;
  user: string;
};
export function pixabaySource(kind: PixabayKindT, id: number) {
  return `pixabay-${kind}:${id}`;
}
export function pixabayPostId(kind: PixabayKindT, id: number) {
  return `pix-${kind}-${id}`;
}
export function pixabayPage(source: string): string | null {
  const m = /^pixabay-(photo|video):(\d+)$/.exec(source);
  return m ? `https://pixabay.com/${m[1] === "video" ? "videos" : "photos"}/id-${m[2]}/` : null;
}
export function audiblePeak(output: string): boolean {
  const m = /max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/.exec(output);
  return !!m && Number(m[1]) > -60;
}
export function soundEligible(audible: boolean, width: number, height: number): boolean {
  return audible && width > 0 && height > 0 && width / height < 0.9;
}
