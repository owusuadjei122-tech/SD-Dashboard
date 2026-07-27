import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Avatar/document uploads go through Server Actions as FormData.
  // Default is 1 MB, which throws a opaque production 500 for normal photos.
  serverActions: {
    bodySizeLimit: "22mb",
  },
};

export default nextConfig;
