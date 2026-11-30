import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  reactStrictMode: true, poweredByHeader: false,
  async headers() {
    return ["/admin/:path*", "/counsellor/:path*", "/student/:path*", "/login", "/register", "/forgot-password", "/reset-password"].map(source => ({
      source, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    }));
  },
  async rewrites() {
    const api = process.env.API_URL ?? "http://127.0.0.1:4000";
    return [
      ...["admin", "student", "counsellor"].flatMap(portal => ["commercial", "engagement"].map(area => ({
        source: `/api/v1/${portal}/${area}/:path*`, destination: `${api}/api/v1/${portal}/${area}/:path*`,
      }))),
      ...["admin","counsellor","student"].map(portal => ({source:`/api/v1/${portal}/crm/:path*`,destination:`${api}/api/v1/${portal}/crm/:path*`})),
      { source: "/api/v1/neet/:path*", destination: api + "/api/v1/neet/:path*" },
      { source: "/api/v1/admin/neet/:path*", destination: api + "/api/v1/admin/neet/:path*" },
      { source: "/api/v1/enquiries", destination: api + "/api/v1/enquiries" },
      { source: "/api/v1/public/site", destination: api + "/api/v1/public/site" },
      { source: "/api/v1/public/media/:path*", destination: api + "/api/v1/public/media/:path*" },
      { source: "/api/v1/admin/site", destination: api + "/api/v1/admin/site" },
      { source: "/api/v1/admin/analytics/:path*", destination: api + "/api/v1/admin/analytics/:path*" },
      { source: "/api/v1/admin/content/:path*", destination: api + "/api/v1/admin/content/:path*" },
      { source: "/api/v1/student/portal/:path*", destination: api + "/api/v1/student/portal/:path*" },
      { source: "/api/v1/records/:path*", destination: api + "/api/v1/records/:path*" },
      { source: "/api/auth/:path*", destination: api + "/api/auth/:path*" },
    ];
  },
};
export default nextConfig;
