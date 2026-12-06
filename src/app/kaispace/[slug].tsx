import { RoomScreen } from '../../features/kaispace/RoomScreen';
import { RoomWebScreen } from '../../features/kaispace/RoomWebScreen';
import { roomScreenKind } from '../../features/kaispace/roomScreen';

export default roomScreenKind === 'native' ? RoomScreen : RoomWebScreen;
