import type { Metadata } from 'next';
import { ProfileView } from '@/components/learn/rewards/profile-view';

export const metadata: Metadata = {
  title: 'Profile',
  description: 'Your medals, coupons and Valko, your diving buddy.',
};

export default function ProfilePage() {
  return (
    <div className="relative bg-transparent">
      <ProfileView />
    </div>
  );
}
