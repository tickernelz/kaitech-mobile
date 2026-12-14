import { TaskScreen } from '../../features/tasks/TaskDetail';
import { teamOnly } from '../../screens/Gate';

export default teamOnly(TaskScreen);
