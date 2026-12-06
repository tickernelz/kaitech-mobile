import { useResource } from '../../api/resource';
import { listPath, readList, type ContractList } from './api';

export function useContractList(enabled = true) {
  return useResource<ContractList>(enabled ? listPath : null, readList, 30_000, true);
}
