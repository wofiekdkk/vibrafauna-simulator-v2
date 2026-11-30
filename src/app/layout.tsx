import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'VibraFauna Simulator V2', description: 'AIoT farm monitoring simulation' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
