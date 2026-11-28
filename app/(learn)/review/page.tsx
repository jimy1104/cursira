import type { Metadata } from 'next';
import { ReviewDeck } from '@/components/learn/tutor/review-deck';

export const metadata: Metadata = { title: 'Flashcards' };

export default function ReviewPage() {
  return <ReviewDeck />;
}
