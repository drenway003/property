import { DeleteAccountClient } from '@/components/DeleteAccountClient';

export const metadata = {
  title: 'Delete Account — Property Book',
  description: 'Request permanent deletion of your Property Book account and personal data.',
};

export default function DeleteAccountPage() {
  return <DeleteAccountClient />;
}
