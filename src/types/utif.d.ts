declare module "utif" {
  export interface IFD {
    width: number;
    height: number;
    [key: string]: unknown;
  }

  /** Decodes TIFF file directory entries from an ArrayBuffer. */
  export function decode(data: ArrayBuffer | Uint8Array): IFD[];

  /** Decodes pixel data for the supplied TIFF image directory. */
  export function decodeImage(
    data: ArrayBuffer | Uint8Array,
    ifd: IFD,
    imageData?: unknown,
  ): void;

  /** Converts a decoded TIFF image directory to an RGBA byte array. */
  export function toRGBA8(ifd: IFD): Uint8Array;
}
