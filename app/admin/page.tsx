import type { Metadata } from 'next';
import AuthScreen from '@/components/auth-form';

export const metadata: Metadata = { title: 'Masuk Admin' };

export default function AdminLoginPage() {
  return <AuthScreen portal="admin" />;
}
