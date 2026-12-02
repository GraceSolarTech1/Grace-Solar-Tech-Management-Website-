import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Grace Solar Tech — Sales & Operations Management System',
  description:
    'Enterprise Sales, Solar Project Execution, Bank Loan & Payment Tracking, Marketing, and Branch Operations Platform for Grace Solar Tech.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#F7F9F6] text-[#193A30]">
        {children}
      </body>
    </html>
  );
}
