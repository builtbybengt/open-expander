/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@workspace/ui", "@workspace/core"],
  // Next blocks dev assets for hosts other than localhost; allow the loopback IP too.
  allowedDevOrigins: ["127.0.0.1"],
}

export default nextConfig
