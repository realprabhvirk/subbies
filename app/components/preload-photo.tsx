import { getImageProps } from "next/image";

/**
 * Preloads a `fill` photo, only where the media query matches. next/image's
 * own `preload` has no media option, so a photo that is display:none at some
 * widths would be downloaded there for nothing. The <Image> itself stays lazy
 * (hidden ones never load) and must be given the same src and sizes.
 *
 * A plain <link>, not react-dom's preload(): that one also fires when another
 * page prefetches this route.
 */
export function PreloadPhoto({ src, sizes, media }: { src: string; sizes: string; media: string }) {
  const { props } = getImageProps({ src, alt: "", fill: true, sizes });
  return (
    <link
      rel="preload"
      as="image"
      imageSrcSet={props.srcSet}
      imageSizes={props.sizes}
      media={media}
      fetchPriority="high"
    />
  );
}
