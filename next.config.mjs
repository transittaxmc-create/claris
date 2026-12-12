/** @type {import('next').NextConfig} */
const nextConfig = {
  // Auditoría integral 2026-12-12 (Miguel): ningún error se
  // ignora para compilar. Si hay error de tipos, el build FALLA
  // en voz alta. Prohibido reponer ignoreBuildErrors.
  images: {
    unoptimized: true,
  },
  // Hora de build: la app la compara con la de producción para distinguir una
  // copia vieja de una versión de prueba más nueva (ver lib/version-check.ts).
  env: {
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
}

export default nextConfig
