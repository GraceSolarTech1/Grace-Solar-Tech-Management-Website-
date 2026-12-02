import { redirect } from 'next/navigation';
import { getServerAuthSession } from '@/lib/auth/session';

export default async function RootPage() {
  const session = await getServerAuthSession();

  if (!session) {
    redirect('/login');
  }

  redirect('/home');
}
