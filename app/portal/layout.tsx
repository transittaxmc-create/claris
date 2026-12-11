import type { Metadata } from "next"
export const metadata: Metadata = { robots: { index: false, follow: false }, title: "Secure upload — Brakha Services" }
export default function PortalLayout({ children }: { children: React.ReactNode }) { return children }
