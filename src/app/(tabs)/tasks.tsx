import { TasksScreen } from '../../features/tasks/TasksScreen';
import { teamOnly } from '../../screens/Gate';

export default teamOnly(TasksScreen);
