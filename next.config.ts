import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel의 파일 트레이싱이 @sparticuz/chromium의 압축된 크로미움 바이너리(bin/*)를
  // 자동으로 포함시키지 못해 "bin does not exist" 오류가 발생하므로 명시적으로 포함시킨다.
  outputFileTracingIncludes: {
    "/api/portfolio/fetch-thumbnail": ["./node_modules/@sparticuz/chromium/bin/**/*"],
  },
};

export default nextConfig;
