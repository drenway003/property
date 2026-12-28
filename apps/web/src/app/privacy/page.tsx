import PrivacyNotice from '@/components/PrivacyNotice';
export const dynamic='force-dynamic';
export default function PrivacyPage(){
 return <PrivacyNotice operator={process.env.PB_OPERATOR_NAME} contact={process.env.PB_PRIVACY_CONTACT}/>;
}
