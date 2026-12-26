import {createCommRuntime, type CommRuntime, type CommRuntimeOptions} from './comm-runtime';

export type BindPageComm = (options: CommRuntimeOptions) => CommRuntime;

/** One COMM session per comparison page, with reads routed through the active map. */
export function createPageCommBinding(): BindPageComm {
  let comm: CommRuntime | undefined;
  return (options): CommRuntime => {
    if (comm) comm.bindMap(options);
    else comm = createCommRuntime(options, true);
    return comm;
  };
}
