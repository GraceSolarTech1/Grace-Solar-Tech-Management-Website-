import { redirect } from 'next/navigation';
import { getServerAuthSession } from '@/lib/auth/session';

export default async function VerifyOtpPage() {
  const session = await getServerAuthSession();
  if (session) {
    redirect('/home');
  }
  redirect('/login');
}
