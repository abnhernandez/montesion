import Image from "next/image";

const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;

export default function MonteSionLogo({
  size,
  className,
  alt = "",
}: {
  size: number;
  className?: string;
  alt?: string;
}) {
  if (!storage) return null;
  return (
    <Image
      src={`${storage}/storage/v1/object/public/branding/logo.png`}
      alt={alt}
      width={size}
      height={size}
      unoptimized
      loading="eager"
      className={className}
    />
  );
}
