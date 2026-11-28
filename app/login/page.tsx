import type { Metadata } from 'next';
import AuthScreen from '@/components/auth-form';

export const metadata: Metadata = { title: 'Masuk' };

export default function LoginPage() {
  return <AuthScreen portal="user" />;
}
