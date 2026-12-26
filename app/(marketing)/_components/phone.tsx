import Image, { type StaticImageData } from "next/image";

/**
 * A phone showing a real Subbies screen: a photo of the running app with
 * example data, never a drawing of one. Thin navy bezel, 40px corners.
 */
export function Phone({
  src,
  alt,
  bar = "dark",
  priority = false,
  className = "w-[17.5rem] xl:w-[19rem]",
}: {
  src: StaticImageData;
  alt: string;
  /** Colour of the status strip, to run on from the top of the screen. */
  bar?: "dark" | "light";
  priority?: boolean;
  /** The width. Height follows the screen. */
  className?: string;
}) {
  return (
    <div className={`relative rounded-[42px] bg-[#0b1220] p-[7px] shadow-xl ring-1 ring-black/10 ${className}`}>
      <div className="overflow-hidden rounded-[35px]">
        <div className={`flex h-7 items-center justify-center ${bar === "dark" ? "bg-[#050c18]" : "bg-[#edf1f7]"}`}>
          <span className={`h-4 w-16 rounded-full ${bar === "dark" ? "bg-black" : "bg-[#0b1220]"}`} />
        </div>
        <Image
          src={src}
          alt={alt}
          priority={priority}
          fetchPriority={priority ? "high" : undefined}
          sizes="(min-width: 1280px) 290px, 266px"
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}
