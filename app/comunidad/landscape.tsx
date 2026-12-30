import Image from "next/image";

const storage = process.env.NEXT_PUBLIC_SUPABASE_URL;

// La misma fotografía pública que abre el carrusel de la portada.
export function CommunityPhoto() {
  if (!storage) return null;
  return (
    <Image
      className="ms-photo"
      src={`${storage}/storage/v1/object/public/resenas/carrusel%20(1).jpg`}
      alt=""
      fill
      sizes="(max-width: 740px) 100vw, 68vw"
      loading="eager"
    />
  );
}
