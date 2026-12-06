import { AccountScreen } from '../../features/email/AccountScreen';
import { teamOnly } from '../../screens/Gate';

function EmailAccountSettings() {
  return <AccountScreen />;
}

export default teamOnly(EmailAccountSettings);
